import { scannerResultCopy } from "@/i18n/translations";

export function extractScannerStory(analysis: string): string {
  const text = analysis.trim();
  const sections = text.split(/(?=^\d+\.\s)/m);
  const storySection = sections.find((section) => /^3\.\s/m.test(section.trimStart()));

  if (storySection) {
    return storySection.replace(/^\s*3\.\s*[^\r\n]*(?:\r?\n|$)/, "").trim();
  }
  if (!/^\d+\.\s/m.test(text)) return text;

  const visualDescription = sections[0]?.match(
    /(?:^|\n)(?:الوصف|Description)\s*[:：]\s*([\s\S]*)$/i,
  );
  return visualDescription?.[1]?.trim() || "";
}

export function formatHieroglyphReading(
  value: unknown,
  language: keyof typeof scannerResultCopy,
): string {
  if (!value || typeof value !== "object") return "";
  const visual = value as {
    visibleText?: string;
    transliteration?: string;
    translation?: string;
    printedLabels?: string;
    printedTextTranslation?: string;
    interpretation?: string;
  };
  const visibleText = typeof visual.visibleText === "string" ? visual.visibleText.trim() : "";
  const transliteration = typeof visual.transliteration === "string" ? visual.transliteration.trim() : "";
  const translation = typeof visual.translation === "string" ? visual.translation.trim() : "";
  const visibleTextIsLatin = /[A-Za-z]/u.test(visibleText);
  const translationIsArabic = /[\u0600-\u06FF]/u.test(translation);
  const canShowForeignText = language === "en" ||
    (Boolean(translation) && (language !== "ar" || translationIsArabic));
  const resultLabels = scannerResultCopy[language];
  const printedLabels = typeof visual.printedLabels === "string" ? visual.printedLabels.trim() : "";
  const printedTextTranslation = typeof visual.printedTextTranslation === "string"
    ? visual.printedTextTranslation.trim()
    : "";
  const interpretation = typeof visual.interpretation === "string" ? visual.interpretation.trim() : "";
  const printedText = printedLabels || (visibleTextIsLatin ? visibleText : "");
  const printedTextHasLatin = /[A-Za-z]/u.test(printedText);
  const printedTranslation = printedTextTranslation || translation;
  const canShowPrintedText = language === "en" ||
    !printedTextHasLatin ||
    (Boolean(printedTranslation) &&
      (language !== "ar" || /[\u0600-\u06FF]/u.test(printedTranslation)));

  const lines: string[] = [];
  if (printedText && canShowPrintedText) {
    lines.push(`${resultLabels.printedTextLabel}: ${printedText}`);
  }
  if (visibleText && !visibleTextIsLatin && visibleText !== printedText) {
    lines.push(`${resultLabels.readableSignsLabel}: ${visibleText}`);
  }
  if (transliteration && (!/[A-Za-z]/u.test(transliteration) || canShowForeignText)) {
    lines.push(`${resultLabels.transliterationLabel}: ${transliteration}`);
  }
  if (printedText && printedTranslation && canShowPrintedText) {
    lines.push(`${resultLabels.printedTextTranslationLabel}: ${printedTranslation}`);
  } else if (translation && canShowForeignText && !printedText) {
    lines.push(`${resultLabels.proposedTranslationLabel}: ${translation}`);
  }
  if (interpretation && (language !== "ar" || !/[A-Za-z]/u.test(interpretation))) {
    lines.push(`${resultLabels.interpretationLabel}: ${interpretation}`);
  }

  return lines.join("\n");
}

export function hasRepeatedScannerGuideContent(text: string): boolean {
  const sentences = String(text || "")
    .split(/[.!?؟\n]+/)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim().toLocaleLowerCase())
    .filter((sentence) => sentence.length >= 24);
  return new Set(sentences).size !== sentences.length;
}

export function needsOfficialArtifactTranslation(sourceUrl: string, language: string) {
  try {
    const url = new URL(sourceUrl);
    if (url.hostname !== "egymonuments.gov.eg") return false;
    const locale =
      url.pathname.match(/^\/(ar|en)(?:\/|$)/)?.[1] ??
      (url.pathname.startsWith("/collections/") ? "en" : null);
    return Boolean(locale && locale !== language);
  } catch {
    return false;
  }
}
