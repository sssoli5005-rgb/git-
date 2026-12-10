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
