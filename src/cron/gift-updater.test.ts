import { afterEach, describe, expect, it, vi } from "vitest";

import { GIFT_CATALOG } from "../data/gift-catalog";
import { getGiftPrices, refreshGiftPrices } from "./gift-updater";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("gift price updater", () => {
  it("revalues the full guide monthly and returns localized prices and exchange rates", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T04:00:00Z"));
    const stored = new Map<string, string>();
    const env = {
      SCANNER_CACHE: {
        get: async (key: string) => {
          const value = stored.get(key);
          return value ? JSON.parse(value) : null;
        },
        put: async (key: string, value: string) => {
          stored.set(key, value);
        },
      },
    };
    const rateSets = [
      { USD: 0.02, EUR: 0.018, GBP: 0.015, CNY: 0.12, JPY: 3, TRY: 0.72, KRW: 24, RUB: 1.5, SAR: 0.07, AED: 0.068, CAD: 0.026, AUD: 0.028 },
      { USD: 0.01, EUR: 0.009, GBP: 0.0075, CNY: 0.06, JPY: 1.5, TRY: 0.36, KRW: 12, RUB: 0.75, SAR: 0.035, AED: 0.034, CAD: 0.013, AUD: 0.014 },
    ];
    let responseIndex = 0;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      result: "success",
      time_last_update_utc: "Thu, 24 Dec 2026 00:02:31 +0000",
      rates: rateSets[responseIndex++],
    })));

    await refreshGiftPrices(env, true);
    const first = await getGiftPrices(env, "zh");
    const giza = first.gifts.find((gift) => gift.id === "mini-giza-sphinx-pyramid");
    expect(first.gifts.length).toBeGreaterThanOrEqual(GIFT_CATALOG.length);
    expect(first.exchangeRates.CNY).toBe(0.12);
    expect(giza).toMatchObject({
      name: "狮身人面像与金字塔模型",
      priceEGP: { min: 250, max: 290 },
    });

    vi.setSystemTime(new Date("2027-01-25T04:00:00Z"));
    await refreshGiftPrices(env, true);
    const nextMonth = await getGiftPrices(env, "en");
    const scorpion = nextMonth.gifts.find((gift) => gift.id === "golden-scorpion-keychain");
    expect(scorpion?.priceEGP.min).toBe(400);
    expect(nextMonth.exchangeRates.USD).toBe(0.01);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
