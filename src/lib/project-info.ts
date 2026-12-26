export const PROJECT_INFO = {
  name: "أثَرة",
  englishName: "ATHARA",
  ownerName: "Ansaf Soliman",
  creatorName: "Ansaf Soliman",
  // Documents the ATHARA design milestone, not the original repository creation.
  atharaDesignedAt: "2026-10-25T13:59:27+03:00",
  designLocation: "Egypt",
  documentedAt: "2026-11-01",
} as const;

export function projectCreationDetails() {
  return `ATHARA creation: ${PROJECT_INFO.atharaDesignedAt} (Egypt local time).`;
}
