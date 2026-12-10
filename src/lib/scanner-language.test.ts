import { describe, expect, it } from "vitest";

import { hasRepeatedScannerGuideContent } from "./scanner-language";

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
