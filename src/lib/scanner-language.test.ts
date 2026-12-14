import { describe, expect, it } from "vitest";

import {
  formatHieroglyphReading,
  hasRepeatedScannerGuideContent,
} from "./scanner-language";

describe("formatHieroglyphReading", () => {
  it("pairs visible English text with an Arabic translation", () => {
    expect(formatHieroglyphReading({
      visibleText: "THE HEART OF ANI BEING WEIGHED IN THE BALANCE",
      translation: "قلب أني يُوزن في الميزان",
      interpretation: "مشهد وزن القلب في كتاب الموتى",
    }, "ar")).toBe(
      "النص المطبوع: THE HEART OF ANI BEING WEIGHED IN THE BALANCE\nترجمة النص المطبوع: قلب أني يُوزن في الميزان\nالمعنى: مشهد وزن القلب في كتاب الموتى",
    );
  });

  it("does not display English text without an Arabic translation", () => {
    expect(formatHieroglyphReading({
      visibleText: "THE HEART OF ANI BEING WEIGHED IN THE BALANCE",
    }, "ar")).toBe("");
  });
});

describe("hasRepeatedScannerGuideContent", () => {
  it("rejects repeated guide sentences", () => {
    const repeated = [
      "Osiris كان إله الزراعة والتحت الأرض.",
      "Osiris كان إله الزراعة والتحت الأرض.",
      "كان مرتبطًا بالبعث والحياة بعد الموت.",
    ].join("\n");

    expect(hasRepeatedScannerGuideContent(repeated)).toBe(true);
  });

  it("accepts a concise guide without repeated sentences", () => {
    const guide =
      "أوزير إله الزراعة والبعث في الديانة المصرية القديمة. ارتبط بموت الملك وتجديد الحياة. تظهر صورته في مشاهد جنائزية مرتبطة بالمومياء والقيامة.";

    expect(hasRepeatedScannerGuideContent(guide)).toBe(false);
  });
});
