// Decoration collections and their per-table prices. Shared (no React) so the
// server-side quote uses the same data as the decoration step.

export const DECORATION_IDS = [
  'classic', 'basic', 'grace', 'flower', 'bohemian', 'hermes',
  'royal', 'beldi', 'ballroom', 'gisprkuid', 'mosaic', 'lghrib',
  'red', 'royalblue', 'royalgreen', 'blue', 'pink', 'black',
] as const;
export type DecorationId = (typeof DECORATION_IDS)[number];

// Price per table. A number is euros per table; 'included' = no extra charge;
// 'onrequest' = day price / quoted by the office.
export type DecorationPrice = number | 'included' | 'onrequest';
export const DECORATION_PRICING: Record<DecorationId, DecorationPrice> = {
  // Klassiek & Elegant
  classic: 'included',
  basic: 'included',
  grace: 'included',
  flower: 65,
  bohemian: 45,
  hermes: 95,
  // Royal & Goud
  royal: 'onrequest',
  beldi: 55,
  ballroom: 25,
  gisprkuid: 45,
  mosaic: 45,
  lghrib: 85,
  // Kleurrijk
  red: 'included',
  royalblue: 25,
  royalgreen: 'included',
  blue: 25,
  pink: 'included',
  black: 'onrequest',
};

/** Decoration is priced per table and finalized by the office, so no line-item total here. */
export function decorationFeeFor(_selection: DecorationId | null): number {
  return 0;
}


// Photo gallery per collection, shown when the customer opens a collection in
// the decoration step. The first photo is also the card photo. To add photos:
// drop the files in public/images/decorations/ (e.g. flower-2.jpg) and append
// their paths here, e.g. flower: ['/images/decorations/flower.jpg', '/images/decorations/flower-2.jpg'].
export const DECORATION_GALLERY: Record<DecorationId, string[]> = {
  classic: ['/images/decorations/classic.jpg'],
  basic: ['/images/decorations/basic.jpg'],
  grace: ['/images/decorations/grace.jpg'],
  flower: ['/images/decorations/flower.jpg'],
  bohemian: ['/images/decorations/bohemian.jpg'],
  hermes: ['/images/decorations/hermes.jpg'],
  royal: ['/images/decorations/royal.jpg'],
  beldi: ['/images/decorations/beldi.jpg'],
  ballroom: ['/images/decorations/ballroom.jpg'],
  gisprkuid: ['/images/decorations/gisprkuid.jpg'],
  mosaic: ['/images/decorations/mosaic.jpg'],
  lghrib: ['/images/decorations/lghrib.jpg'],
  red: ['/images/decorations/red.jpg'],
  royalblue: ['/images/decorations/royalblue.jpg'],
  royalgreen: ['/images/decorations/royalgreen.jpg'],
  blue: ['/images/decorations/blue.jpg'],
  pink: ['/images/decorations/pink.jpg'],
  black: ['/images/decorations/black.jpg'],
};

/** Gallery photos for a collection; never empty (falls back to the card photo). */
export function decorationImages(id: DecorationId): string[] {
  const list = DECORATION_GALLERY[id];
  return list?.length ? list : [`/images/decorations/${id}.jpg`];
}
