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

