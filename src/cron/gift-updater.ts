import giftData from "../data/gift-prices.json";
import { GIFT_CATALOG } from "../data/gift-catalog";

const CACHE_KEY = "gift-prices-v3";
const REFRESH_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
const EXCHANGE_URL = "https://open.er-api.com/v6/latest/EGP";
const CURRENCY_CODES = ["USD", "EUR", "GBP", "CNY", "JPY", "KRW", "RUB", "SAR", "AED", "CAD", "AUD"] as const;
const LANG_FIELDS: Record<string, string> = {
  ar: "nameAr",
  en: "nameEn",
  es: "nameEs",
  fr: "nameFr",
  de: "nameDe",
  it: "nameIt",
  zh: "nameZh",
  ja: "nameJa",
  ko: "nameKo",
  ru: "nameRu",
};

type CurrencyCode = (typeof CURRENCY_CODES)[number];
type ExchangeRates = Record<CurrencyCode, number>;
type GiftRecord = {
  id: string;
  names: Record<string, string>;
  category: string;
  image: string;
  imageSource: string;
  priceEGP_min: number;
  priceEGP_max: number;
  qualityTip: Record<string, string>;
  negotiationTip: Record<string, string>;
  lastUpdated: string;
  priceBasis: string;
  priceSource: string;
  priceSourceUrl: string;
};
type GiftCache = {
  records: GiftRecord[];
  rates: ExchangeRates;
  updatedAt: string;
  rateUpdatedAt: string;
  nextUpdateAt: string;
  source: string;
  pricesAreIndicative: true;
};
type KV = {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl: number }): Promise<void>;
};
type Env = { SCANNER_CACHE?: KV };

function getBundledRecords(): GiftRecord[] {
  const catalogRecords: GiftRecord[] = GIFT_CATALOG.map((gift) => ({
    id: gift.id,
    names: gift.name,
    category: gift.category,
    image: gift.image,
    imageSource: gift.imageSource,
    priceEGP_min: gift.priceEGP_min,
    priceEGP_max: gift.priceEGP_max,
    qualityTip: gift.qualityTip,
    negotiationTip: gift.negotiationTip,
    lastUpdated: gift.lastUpdated,
    priceBasis: "monthly-fx-adjusted-indicative-market-range",
    priceSource: "Curated indicative estimate adjusted monthly using exchange rates",
    priceSourceUrl: "https://bazzarka.com/product-category/souvenirs/",
  }));
  const catalogIds = new Set(catalogRecords.map((gift) => gift.id));
  const additionalRecords: GiftRecord[] = giftData.records
    .filter((gift) => !catalogIds.has(gift.id))
    .map((gift) => ({
      id: gift.id,
      names: {
        ar: gift.nameAr,
        en: gift.nameEn,
        es: gift.nameEs,
        fr: gift.nameFr,
        de: gift.nameDe,
        it: gift.nameIt,
        zh: gift.nameZh,
        ja: gift.nameJa,
        ko: gift.nameKo,
        ru: gift.nameRu,
      },
      category: gift.category,
      image: gift.image,
      imageSource: "ATHARA illustration",
      priceEGP_min: gift.priceEGP_min,
      priceEGP_max: gift.priceEGP_max,
      qualityTip: { ar: gift.qualityTip, en: gift.qualityTip },
      negotiationTip: { ar: gift.negotiationTip, en: gift.negotiationTip },
      lastUpdated: gift.lastUpdated,
      priceBasis: gift.priceBasis,
      priceSource: gift.priceSource,
      priceSourceUrl: gift.priceSourceUrl,
    }));

  return [...catalogRecords, ...additionalRecords];
}

function readExchangeRates(payload: unknown): ExchangeRates {
  const ratesPayload = (payload as { rates?: Record<string, unknown> })?.rates;
  if (!ratesPayload) throw new Error("Exchange-rate response has no rates");

  const rates = {} as ExchangeRates;
  for (const currency of CURRENCY_CODES) {
    const rate = Number(ratesPayload[currency]);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error(`Exchange-rate response is missing ${currency}`);
    }
    rates[currency] = rate;
  }
  return rates;
}

function readCache(value: unknown): GiftCache | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<GiftCache>;
  return Array.isArray(candidate.records) && candidate.rates && candidate.updatedAt
    ? (candidate as GiftCache)
    : null;
}

export async function refreshGiftPrices(env: Env, force = false) {
  if (!env.SCANNER_CACHE) throw new Error("SCANNER_CACHE KV binding is unavailable");
  const previous = readCache(await env.SCANNER_CACHE.get(CACHE_KEY, "json"));
  const now = Date.now();
  if (!force && previous?.updatedAt && now - Date.parse(previous.updatedAt) < REFRESH_INTERVAL_MS) {
    return { updated: false, updatedAt: previous.updatedAt };
  }

  const response = await fetch(EXCHANGE_URL, {
    signal: AbortSignal.timeout(10_000),
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("Exchange-rate API returned HTTP " + response.status);
  const payload = (await response.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, unknown>;
  };
  if (payload.result !== "success") throw new Error("Exchange-rate API reported an unsuccessful response");
  const rates = readExchangeRates(payload);
  const rateTimestamp = Date.parse(payload.time_last_update_utc || "");
  const rateUpdatedAt = Number.isFinite(rateTimestamp)
    ? new Date(rateTimestamp).toISOString()
    : new Date(now).toISOString();
  const previousRecords = new Map((previous?.records ?? []).map((gift) => [gift.id, gift]));
  const previousUsdRate = Number(previous?.rates?.USD);
  const egpAdjustment = previousUsdRate > 0 ? previousUsdRate / rates.USD : 1;
  const updatedDate = new Date(now).toISOString().slice(0, 10);
  const records = getBundledRecords().map((gift) => {
    const previousGift = previousRecords.get(gift.id);
    const min = previousGift ? previousGift.priceEGP_min * egpAdjustment : gift.priceEGP_min;
    const max = previousGift ? previousGift.priceEGP_max * egpAdjustment : gift.priceEGP_max;
    return {
      ...gift,
      priceEGP_min: Math.round(min),
      priceEGP_max: Math.round(max),
      lastUpdated: updatedDate,
    };
  });
  const result: GiftCache = {
    records,
    rates,
    updatedAt: new Date(now).toISOString(),
    rateUpdatedAt,
    nextUpdateAt: new Date(now + REFRESH_INTERVAL_MS).toISOString(),
    source: "Curated indicative ranges adjusted monthly using open.er-api.com",
    pricesAreIndicative: true,
  };
  await env.SCANNER_CACHE.put(CACHE_KEY, JSON.stringify(result), { expirationTtl: 60 * 60 * 24 * 120 });
  console.log("Gift price estimates and exchange rates updated: " + result.updatedAt);
  return { updated: true, updatedAt: result.updatedAt, count: records.length };
}

export async function getGiftPrices(env: Env, lang = "en") {
  let data: GiftCache | null = null;
  try {
    data = readCache(await env.SCANNER_CACHE?.get(CACHE_KEY, "json"));
  } catch (error) {
    console.warn("ATHARA gift-price cache read failed:", String(error).slice(0, 160));
  }

  if (!data) {
    try {
      await refreshGiftPrices(env);
      data = readCache(await env.SCANNER_CACHE?.get(CACHE_KEY, "json"));
    } catch (error) {
      console.warn("ATHARA initial gift-price refresh failed:", String(error).slice(0, 160));
    }
  }

  if (!data) {
    data = {
      records: getBundledRecords(),
      rates: Object.fromEntries(CURRENCY_CODES.map((currency) => [currency, 0])) as ExchangeRates,
      updatedAt: "",
      rateUpdatedAt: "",
      nextUpdateAt: "",
      source: "Bundled indicative estimates; exchange rates unavailable",
      pricesAreIndicative: true,
    };
  }

  const language = LANG_FIELDS[lang] ? lang : "en";
  return {
    updatedAt: data.updatedAt,
    rateUpdatedAt: data.rateUpdatedAt,
    nextUpdateAt: data.nextUpdateAt,
    source: data.source,
    pricesAreIndicative: true,
    exchangeRates: data.rates,
    gifts: data.records.map((gift) => ({
      id: gift.id,
      name: gift.names[language] || gift.names["en"] || gift.names["ar"],
      names: gift.names,
      nameAr: gift.names["ar"],
      category: gift.category,
      image: gift.image,
      imageSource: gift.imageSource,
      priceEGP: { min: gift.priceEGP_min, max: gift.priceEGP_max },
      qualityTip: gift.qualityTip,
      negotiationTip: gift.negotiationTip,
      lastUpdated: gift.lastUpdated,
      priceBasis: gift.priceBasis,
      priceSource: gift.priceSource,
      priceSourceUrl: gift.priceSourceUrl,
    })),
  };
}
