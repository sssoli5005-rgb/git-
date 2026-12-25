import { describe, expect, it } from "vitest";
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
    expect(normalizeCatalogLanguage(null)).toBe("ar");
    expect(normalizeCatalogLanguage("xx")).toBe("ar");
  });

  it("serves a localized gifts response", async () => {
    const response = await handleCatalogApiRequest(
      new Request("https://athara.test/api/gifts?lang=fr"),
      {},
      fetch,
    );
    expect(response?.status).toBe(200);
    const body = await response!.json() as { count: number; currency: string; items: Array<{ nameLocalized: string }> };
    expect(body.count).toBe(GIFT_CATALOG.length);
    expect(body.currency).toBe("EUR");
    expect(body.items[0].nameLocalized).toBe(GIFT_CATALOG[0].name.fr);
  });
});
