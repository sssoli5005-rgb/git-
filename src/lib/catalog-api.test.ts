import { describe, expect, it, vi } from "vitest";
import { GIFT_CATALOG } from "../data/gift-catalog";
import { handleCatalogApiRequest, normalizeCatalogLanguage } from "./catalog-api";

describe("gift catalog", () => {
  it("contains at least 35 unique real souvenir listings", () => {
    expect(GIFT_CATALOG.length).toBeGreaterThanOrEqual(35);
    expect(new Set(GIFT_CATALOG.map((item) => item.id)).size).toBe(GIFT_CATALOG.length);
    expect(new Set(GIFT_CATALOG.map((item) => item.image)).size).toBe(GIFT_CATALOG.length);
    for (const item of GIFT_CATALOG) {
      expect(item.image).toContain("https://bazzarka.com/");
      expect(item.imageSource).toContain("Bazzarka");
      expect(item.priceEGP_min).toBeGreaterThan(0);
      expect(item.priceEGP_max).toBeGreaterThanOrEqual(item.priceEGP_min);
    }
  });

  it("normalizes unsupported languages to Arabic", () => {
    expect(normalizeCatalogLanguage("fr")).toBe("fr");
    expect(normalizeCatalogLanguage("tr")).toBe("tr");
    expect(normalizeCatalogLanguage("pt")).toBe("pt");
    expect(normalizeCatalogLanguage("ko")).toBe("ko");
    expect(normalizeCatalogLanguage("nl")).toBe("nl");
    expect(normalizeCatalogLanguage("pl")).toBe("pl");
    expect(normalizeCatalogLanguage("hi")).toBe("hi");
    expect(normalizeCatalogLanguage("el")).toBe("el");
    expect(normalizeCatalogLanguage(null)).toBe("ar");
    expect(normalizeCatalogLanguage("xx")).toBe("ar");
  });

  it("serves a localized gifts response", async () => {
    const response = await handleCatalogApiRequest(
      new Request("https://athara.test/api/gifts?lang=fr"),
      {},
      vi.fn(async () => Response.json({
        rates: { USD: 1 / 53.88, EUR: 0.0173, CNY: 0.15, JPY: 3.03, TRY: 0.0094, KRW: 25.84, RUB: 1.38 },
      })),
    );
    expect(response?.status).toBe(200);
    const body = await response!.json() as {
      count: number;
      currency: string;
      exchangeRates: Record<string, number>;
      gifts: Array<{ id: string; priceEGP: { min: number; max: number } }>;
      items: Array<{ nameLocalized: string }>;
    };
    expect(body.count).toBe(GIFT_CATALOG.length);
    expect(body.currency).toBe("EUR");
    expect(body.items[0].nameLocalized).toBe(GIFT_CATALOG[0].name.fr);
    expect(body.exchangeRates.USD).toBeCloseTo(1 / 53.88, 6);
    const giza = body.gifts.find((item) => item.id === "mini-giza-sphinx-pyramid");
    expect(giza?.priceEGP).toEqual({ min: 250, max: 290 });
    expect(Math.round(250 * body.exchangeRates.USD)).toBe(5);
    expect(Math.round(290 * body.exchangeRates.USD)).toBe(5);
  });
});
