import { describe, expect, it } from "vitest";

import {
  extractScannerStory,
  needsOfficialArtifactTranslation,
} from "@/lib/scanner-language";

describe("extractScannerStory", () => {
  it("keeps only the narrative section from a structured scan result", () => {
    const result = extractScannerStory([
      "1. ما الذي نراه؟\nنقش على جدار.",
      "2. الموقع\nوادي الملوك.",
      "3. القصة والخلفية التاريخية\nيوثق النقش طقس تقديم القرابين.",
      "4. أهم ما يميزها\nعلامات واضحة.",
    ].join("\n\n"));

    expect(result).toBe("يوثق النقش طقس تقديم القرابين.");
    expect(result).not.toContain("وادي الملوك");
    expect(result).not.toContain("علامات واضحة");
  });

  it("preserves plain narrative text", () => {
    expect(extractScannerStory("يحكي النقش قصة طقس جنائزي."))
      .toBe("يحكي النقش قصة طقس جنائزي.");
  });

  it("does not expose guesses when a structured result has no story section", () => {
    expect(extractScannerStory("1. ما الذي نراه؟\nمعبد الكرنك\n\n2. الموقع\nالأقصر"))
      .toBe("");
  });
});

describe("needsOfficialArtifactTranslation", () => {
  it("translates English Ministry pages for the selected interface language", () => {
    expect(
      needsOfficialArtifactTranslation(
        "https://egymonuments.gov.eg/en/collections/statue-of-osiris-6/",
        "ar",
      ),
    ).toBe(true);
    expect(
      needsOfficialArtifactTranslation(
        "https://egymonuments.gov.eg/collections/the-mummy-of-masaharti-7/",
        "es",
      ),
    ).toBe(true);
  });

  it("skips translation when the source already matches or is not a known Ministry page", () => {
    expect(
      needsOfficialArtifactTranslation("https://egymonuments.gov.eg/ar/collections/temple/", "ar"),
    ).toBe(false);
    expect(needsOfficialArtifactTranslation("https://example.org/en/collection/", "ar")).toBe(
      false,
    );
    expect(needsOfficialArtifactTranslation("not a URL", "ar")).toBe(false);
  });
});
