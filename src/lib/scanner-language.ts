export function extractScannerStory(analysis: string): string {
  const text = analysis.trim();
  const isStructured = /^\d+\.\s/m.test(text);
  const storySection = text
    .split(/(?=^\d+\.\s)/m)
    .find((section) => /^3\.\s/m.test(section.trimStart()));

  return storySection
    ? storySection.replace(/^\s*3\.\s*[^\r\n]*(?:\r?\n|$)/, "").trim()
    : isStructured ? "" : text;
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
