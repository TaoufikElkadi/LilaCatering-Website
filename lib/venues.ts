// Recommended partner venues — shown as cards in the location step. No
// transport/service cost is charged for these (arranged separately). Shared by
// the UI and the server-side quote so a "partner" claim can be verified.
export const PARTNER_VENUES: { name: string; city: string; address: string }[] = [
  { name: 'Rey Events', city: 'Almere', address: 'Trekweg 21, 1338 GA Almere' },
  { name: 'Simplicity Zalenverhuur', city: 'Rijen', address: 'Rijksweg 112, 5121 RC Rijen' },
  { name: 'Noor Paleis', city: 'Almere', address: 'Markerkant 10 136d, 1316 AL Almere' },
  { name: 'de Koning', city: 'Amsterdam', address: 'Isolatorweg 29, 1014 AS Amsterdam' },
];

export function findPartnerVenue(name: string | null | undefined) {
  if (!name) return null;
  return PARTNER_VENUES.find((v) => v.name === name) ?? null;
}
