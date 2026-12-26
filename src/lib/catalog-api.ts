import { GIFT_CATALOG, type GiftLanguage } from "../data/gift-catalog";
import { ARCHAEOLOGICAL_DISCOVERIES } from "../data/archaeological-discoveries";

type KvBinding = {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
};

type CatalogEnv = Record<string, unknown> & {
  CATALOG_KV?: KvBinding;
};

const SUPPORTED_LANGUAGES: GiftLanguage[] = ["ar", "en", "es", "fr", "de", "it", "zh", "ja", "ko", "ru", "tr", "pt", "nl", "pl", "hi", "el"];

const LANGUAGE_CURRENCIES: Record<GiftLanguage, { code: string; locale: string }> = {
  ar: { code: "EGP", locale: "ar-EG" },
  en: { code: "USD", locale: "en-US" },
  es: { code: "EUR", locale: "es-ES" },
  fr: { code: "EUR", locale: "fr-FR" },
  de: { code: "EUR", locale: "de-DE" },
  it: { code: "EUR", locale: "it-IT" },
  zh: { code: "CNY", locale: "zh-CN" },
  ja: { code: "JPY", locale: "ja-JP" },
  ko: { code: "KRW", locale: "ko-KR" },
  ru: { code: "RUB", locale: "ru-RU" },
  tr: { code: "TRY", locale: "tr-TR" },
  pt: { code: "EUR", locale: "pt-PT" },
  nl: { code: "EUR", locale: "nl-NL" },
  pl: { code: "EUR", locale: "pl-PL" },
  hi: { code: "USD", locale: "hi-IN" },
  el: { code: "EUR", locale: "el-GR" },
};

export function normalizeCatalogLanguage(value: string | null): GiftLanguage {
  const normalized = value?.trim().toLowerCase().slice(0, 2);
  return SUPPORTED_LANGUAGES.includes(normalized as GiftLanguage)
    ? normalized as GiftLanguage
    : "ar";
}

async function getExchangeRates(env: CatalogEnv, fetcher: typeof fetch): Promise<Record<string, number>> {
  const cacheKey = "catalog:exchange-rates-v2";
  if (env.CATALOG_KV) {
    const cached = await env.CATALOG_KV.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as Record<string, number>;
      } catch {
        // Ignore corrupted cache and refresh below.
      }
    }
  }

  try {
    const response = await fetcher("https://api.frankfurter.app/latest?from=EGP&to=USD,EUR,CNY,JPY,TRY,KRW,RUB", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Exchange-rate request returned ${response.status}`);
    const payload = await response.json() as { rates?: Record<string, number> };
    const rates: Record<string, number> = { EGP: 1, ...(payload.rates ?? {}) };
    if (env.CATALOG_KV) {
      await env.CATALOG_KV.put(cacheKey, JSON.stringify(rates), { expirationTtl: 21 * 24 * 60 * 60 });
    }
    return rates;
  } catch {
    return { EGP: 1, USD: 1 / 53.88, EUR: 0.0173, CNY: 0.15, JPY: 3.03, TRY: 0.0094, KRW: 25.84, RUB: 1.38 };
  }
}

function convertFromEgp(amount: number, currency: string, rates: Record<string, number>): number {
  if (currency === "EGP") return Math.round(amount);
  const rate = rates[currency];
  if (!Number.isFinite(rate)) return Math.round(amount);
  return Math.max(1, Math.round(amount * rate));
}

function formatPrice(min: number, max: number, currency: string, locale: string, rates: Record<string, number>): string {
  const minValue = convertFromEgp(min, currency, rates);
  const maxValue = convertFromEgp(max, currency, rates);
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" || currency === "KRW" ? 0 : 2,
  });
  return `${formatter.format(minValue)} - ${formatter.format(maxValue)}`;
}

export async function handleCatalogApiRequest(
  request: Request,
  env: unknown,
  fetcher: typeof fetch,
): Promise<Response | null> {
  const url = new URL(request.url);
  const catalogEnv = env && typeof env === "object" ? env as CatalogEnv : {};

  if (request.method !== "GET") {
    if (url.pathname === "/api/gifts" || url.pathname === "/api/discoveries") {
      return Response.json({ code: "method_not_allowed" }, { status: 405 });
    }
    return null;
  }

  if (url.pathname === "/api/gifts") {
    const language = normalizeCatalogLanguage(url.searchParams.get("lang"));
    const category = url.searchParams.get("category");
    const { code: currency, locale } = LANGUAGE_CURRENCIES[language];
    const rates = await getExchangeRates(catalogEnv, fetcher);
    const localizedItems = GIFT_CATALOG
      .filter((item) => !category || item.category === category)
      .map((item) => ({
        ...item,
        nameLocalized: item.name[language],
        qualityTipLocalized: item.qualityTip[language === "ar" ? "ar" : "en"],
        negotiationTipLocalized: item.negotiationTip[language === "ar" ? "ar" : "en"],
        price: formatPrice(item.priceEGP_min, item.priceEGP_max, currency, locale, rates),
        currency,
        exchangeRatesUpdated: "automatic",
      }));
    const gifts = localizedItems.map((item) => ({
      id: item.id,
      name: item.nameLocalized,
      names: item.name,
      nameAr: item.name.ar,
      qualityTip: item.qualityTip,
      negotiationTip: item.negotiationTip,
      priceEGP: { min: item.priceEGP_min, max: item.priceEGP_max },
      image: item.image,
      imageSource: item.imageSource,
    }));
    const responseBody = {
      language,
      currency,
      lastUpdated: "2026-12-26",
      rateUpdatedAt: "2026-12-26",
      count: localizedItems.length,
      items: localizedItems,
      gifts,
      exchangeRates: rates,
    };
    if (catalogEnv.CATALOG_KV) await catalogEnv.CATALOG_KV.put("catalog:gifts:latest-v2", JSON.stringify(responseBody), { expirationTtl: 7 * 24 * 60 * 60 });
    return Response.json(responseBody);
  }

  if (url.pathname === "/api/discoveries") {
    const language = normalizeCatalogLanguage(url.searchParams.get("lang"));
    const items = ARCHAEOLOGICAL_DISCOVERIES.map((item) => ({
      ...item,
      titleLocalized: item.title[language] ?? item.title.en,
      summaryLocalized: item.summary[language] ?? item.summary.en,
    }));
    const responseBody = { language, count: items.length, items };
    if (catalogEnv.CATALOG_KV) await catalogEnv.CATALOG_KV.put("catalog:discoveries:latest", JSON.stringify(responseBody), { expirationTtl: 21 * 24 * 60 * 60 });
    return Response.json(responseBody);
  }

  if (url.pathname === "/api/catalog/status") {
    return Response.json({
      gifts: GIFT_CATALOG.length,
      discoveries: ARCHAEOLOGICAL_DISCOVERIES.length,
      refreshIntervalDays: 21,
      currencies: Object.values(LANGUAGE_CURRENCIES).map((value) => value.code),
      kvConfigured: Boolean(catalogEnv.CATALOG_KV),
    });
  }

  return null;
}

export async function refreshCatalogKv(env: unknown): Promise<{ gifts: number; discoveries: number }> {
  const catalogEnv = env && typeof env === "object" ? env as CatalogEnv : {};
  if (!catalogEnv.CATALOG_KV) throw new Error("CATALOG_KV binding is unavailable");
  await catalogEnv.CATALOG_KV.put("catalog:gifts:source", JSON.stringify(GIFT_CATALOG), { expirationTtl: 21 * 24 * 60 * 60 });
  await catalogEnv.CATALOG_KV.put("catalog:discoveries:source", JSON.stringify(ARCHAELOGICAL_DISCOVERIES), { expirationTtl: 21 * 24 * 60 * 60 });
  await catalogEnv.CATALOG_KV.put("catalog:last-refresh", new Date().toISOString(), { expirationTtl: 21 * 24 * 60 * 60 });
  return { gifts: GIFT_CATALOG.length, discoveries: ARCHAEOLOGICAL_DISCOVERIES.length };
}
