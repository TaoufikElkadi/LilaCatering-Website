// Text helpers that carry no texts themselves, so client code can import them
// without shipping any language. The texts live in utils/locales/.

export type Lang = 'en' | 'fr' | 'nl';

/** All texts of one language. */
export type Dictionary = Record<string, any>;

/** The text at a dotted path ("menuBuilder.title"), or undefined. */
export function translate(dictionary: Dictionary, path: string): any {
  let current: any = dictionary;
  for (const part of path.split('.')) {
    if (!current || !(part in current)) return undefined;
    current = current[part];
  }
  return current;
}

// ---- Price placeholders ------------------------------------------------------
// Copy that mentions an amount uses {placeholders}, filled at render time from
// the live prices so an admin price change never leaves stale text behind.

/** Locale money text: NL "€1.000" / "€3,50", EN "€1,000" / "€3.50", FR "1 000 €" / "3,50 €". */
export function formatPriceText(lang: Lang, amount: number): string {
  const whole = Number.isInteger(amount);
  const fixed = whole ? String(Math.abs(amount)) : Math.abs(amount).toFixed(2);
  const [int, dec] = fixed.split('.');
  const groupSep = lang === 'en' ? ',' : lang === 'fr' ? ' ' : '.';
  const decSep = lang === 'en' ? '.' : ',';
  // Plain spaces (not U+202F): this text also lands in jsPDF's WinAnsi fonts.
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
  const num = `${amount < 0 ? '-' : ''}${grouped}${dec ? decSep + dec : ''}`;
  return lang === 'fr' ? `${num} €` : `€${num}`;
}

/** 0.1 → "10%", 0.125 → "12,5%" (EN "12.5%"). */
export function formatPercentText(lang: Lang, rate: number): string {
  const n = Math.round(rate * 10000) / 100;
  return `${lang === 'en' ? String(n) : String(n).replace('.', ',')}%`;
}

export interface PriceTextValues {
  depositRate: number;
  depositMinimum: number;
  vatRate: number;
  transportAmsterdamFlat: number;
  transportPerKm: number;
}

/**
 * Fill the price placeholders in a translated string:
 * {depositPercent} {depositMinimum} {vatPercent} {transportFlat} {transportPerKm},
 * plus any `extra` {key} values. Unknown placeholders are left as-is.
 */
export function fillPriceText(
  text: string,
  lang: Lang,
  prices: PriceTextValues | null | undefined,
  extra: Record<string, string | number> = {}
): string {
  if (typeof text !== 'string') return text;
  const values: Record<string, string> = {};
  if (prices) {
    values.depositPercent = formatPercentText(lang, prices.depositRate);
    values.depositMinimum = formatPriceText(lang, prices.depositMinimum);
    values.vatPercent = formatPercentText(lang, prices.vatRate);
    values.transportFlat = formatPriceText(lang, prices.transportAmsterdamFlat);
    values.transportPerKm = formatPriceText(lang, prices.transportPerKm);
  }
  for (const [k, v] of Object.entries(extra)) values[k] = String(v);
  return text.replace(/\{(\w+)\}/g, (m, key: string) => (key in values ? values[key] : m));
}
