// Dutch number input/output for the /admin editor (browser + server safe).

/**
 * Parse a Dutch-notation number: "4,50", "1.000,00", "1000", "4.5", "€ 12".
 * With a comma, dots are thousands separators. Without one, "1.000" (groups of
 * three) is a thousand and any other dot is a decimal point. Returns null when
 * the text is not a number.
 */
export function parseDutchNumber(text: string): number | null {
  let s = text.replace(/[€\s ]/g, '').replace(/^\+/, '');
  if (!s) return null;
  if (s.includes(',')) {
    if (!/^-?\d{1,3}(\.\d{3})*(,\d*)?$/.test(s) && !/^-?\d+(,\d*)?$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else if (!/^-?\d+(\.\d*)?$/.test(s) && !/^-?\.\d+$/.test(s)) {
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** "1.000,00" */
export function formatEuroInput(n: number): string {
  return n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "€ 1.000,00" */
export function formatEuro(n: number): string {
  return `€ ${formatEuroInput(n)}`;
}

/** Plain number, Dutch decimal comma, no grouping: "1,4", "9", "12,5". */
export function formatNumber(n: number, maxDecimals = 4): string {
  return n.toLocaleString('nl-NL', { maximumFractionDigits: maxDecimals, useGrouping: false });
}

export const roundCents = (n: number) => Math.round(n * 100) / 100;

/** "28 nov. 2026, 14:05" in Amsterdam time. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
