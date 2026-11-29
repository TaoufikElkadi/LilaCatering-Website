// Editor model for /admin: PriceConfig <-> form text, plus a readable diff.
// Percentages are shown as 10 (not 0.1) and converted back on save.

import { DECORATION_IDS, type DecorationId } from '@/lib/decoration';
import type { DiscountCode, PriceConfig } from '@/lib/price-config';
import { validatePrices, type PriceErrors } from '@/lib/price-validate';
import { formatEuro, formatEuroInput, formatNumber, parseDutchNumber, roundCents } from '@/lib/admin-format';

export type FieldKind = 'eur' | 'int' | 'pct';

export interface DishInfo {
  id: string;
  name: string;
  image: string;
  category: 'appetizer' | 'starter' | 'main' | 'dessert';
  flatFee: boolean;
}

/** Dutch labels, built on the server from the translations. */
export interface AdminLabels {
  dishes: DishInfo[];
  tableExtras: Record<string, string>;
  teaShows: Record<string, string>;
  decorations: Record<DecorationId, string>;
}

export interface ScalarField {
  path: string;
  kind: FieldKind;
  label: string;
}

export interface TierRow {
  key: string;
  minGuests: string;
  multiplier: string;
}

export interface CodeRow {
  key: string;
  code: string;
  percent: string;
  active: boolean;
}

export type DecoMode = 'price' | 'included' | 'onrequest';

export interface FormState {
  v: Record<string, string>;
  tiers: TierRow[];
  codes: CodeRow[];
  deco: Record<DecorationId, { mode: DecoMode; price: string }>;
  /** Dish ids in the builder's "Populair" group, in the order they were turned on. */
  popular: string[];
  /** Live dish names (empty/absent = the standard name). */
  names: Record<string, string>;
  /** Alternative dish names, kept on /admin only. */
  drafts: Record<string, string>;
}

let keySeq = 0;
export const newKey = () => `k${++keySeq}`;

export function scalarFields(config: PriceConfig, labels: AdminLabels): ScalarField[] {
  const dishName = new Map(labels.dishes.map((d) => [d.id, d.name]));
  return [
    { path: 'basePricePerPerson', kind: 'eur', label: 'Basisprijs per persoon' },
    { path: 'minGuests', kind: 'int', label: 'Minimum aantal gasten' },
    { path: 'guestStep', kind: 'int', label: 'Stapgrootte gasten' },
    ...Object.keys(config.dishSurcharges).map(
      (id): ScalarField => ({ path: `dishSurcharges.${id}`, kind: 'eur', label: `Gerecht: ${dishName.get(id) ?? id}` }),
    ),
    { path: 'coffeeLuxePerGuest', kind: 'eur', label: 'Luxe koffie per gast' },
    { path: 'cookiesLuxePerGuest', kind: 'eur', label: 'Luxe koekjes per gast' },
    ...Object.keys(config.tableExtras).map(
      (k): ScalarField => ({ path: `tableExtras.${k}`, kind: 'eur', label: `Extra op tafel: ${labels.tableExtras[k] ?? k}` }),
    ),
    ...Object.keys(config.teaShows).map(
      (k): ScalarField => ({ path: `teaShows.${k}`, kind: 'eur', label: `Theeshow: ${labels.teaShows[k] ?? k}` }),
    ),
    { path: 'cookieBuffetFee', kind: 'eur', label: 'Koekjesbuffet (eenmalig)' },
    { path: 'guestsPerTable', kind: 'int', label: 'Gasten per tafel' },
    { path: 'transportAmsterdamFlat', kind: 'eur', label: 'Transport Amsterdam (vast bedrag)' },
    { path: 'transportPerKm', kind: 'eur', label: 'Transport per km' },
    { path: 'depositRate', kind: 'pct', label: 'Aanbetaling (percentage)' },
    { path: 'depositMinimum', kind: 'eur', label: 'Minimale aanbetaling' },
    { path: 'vatRate', kind: 'pct', label: 'BTW-percentage' },
  ];
}

function getPath(obj: unknown, path: string): unknown {
  const i = path.indexOf('.');
  const o = obj as Record<string, unknown>;
  return i < 0 ? o[path] : (o[path.slice(0, i)] as Record<string, unknown>)[path.slice(i + 1)];
}

function setPath(obj: unknown, path: string, value: unknown) {
  const i = path.indexOf('.');
  const o = obj as Record<string, Record<string, unknown>>;
  if (i < 0) (o as Record<string, unknown>)[path] = value;
  else o[path.slice(0, i)][path.slice(i + 1)] = value;
}

function formatField(kind: FieldKind, n: number): string {
  if (kind === 'eur') return formatEuroInput(n);
  if (kind === 'pct') return formatNumber(n * 100, 2);
  return String(n);
}

export function toForm(config: PriceConfig, fields: ScalarField[]): FormState {
  const v: Record<string, string> = {};
  for (const f of fields) v[f.path] = formatField(f.kind, getPath(config, f.path) as number);
  const deco = {} as FormState['deco'];
  for (const id of DECORATION_IDS) {
    const p = config.decorationPerTable[id];
    deco[id] = typeof p === 'number' ? { mode: 'price', price: formatEuroInput(p) } : { mode: p, price: '' };
  }
  return {
    v,
    tiers: config.guestTiers.map((t) => ({ key: newKey(), minGuests: String(t.minGuests), multiplier: formatNumber(t.multiplier) })),
    codes: config.discountCodes.map((d) => ({ key: newKey(), code: d.code, percent: formatNumber(d.percent, 2), active: d.active })),
    deco,
    popular: [...config.popularDishIds],
    names: { ...config.dishNames },
    drafts: { ...config.dishNameDrafts },
  };
}

const PARSE_MSG: Record<FieldKind, string> = {
  eur: 'Vul een bedrag in, bijvoorbeeld 4,50.',
  int: 'Vul een heel getal in.',
  pct: 'Vul een percentage in, bijvoorbeeld 10.',
};

function parseField(kind: FieldKind, text: string): number | null {
  const n = parseDutchNumber(text);
  if (n === null) return null;
  if (kind === 'eur') return roundCents(n);
  if (kind === 'pct') return Math.round(n * 10000) / 1000000; // 10 -> 0.1, keeps 2 decimals of a percent
  return n;
}

/** Form -> config. Unparseable fields keep the base value and get an error. */
export function fromForm(form: FormState, base: PriceConfig, fields: ScalarField[]): { config: PriceConfig; errors: PriceErrors } {
  const config: PriceConfig = JSON.parse(JSON.stringify(base));
  const errors: PriceErrors = {};
  for (const f of fields) {
    const n = parseField(f.kind, form.v[f.path] ?? '');
    if (n === null) errors[f.path] = PARSE_MSG[f.kind];
    else setPath(config, f.path, n);
  }
  config.guestTiers = form.tiers.map((t, i) => {
    const minGuests = parseDutchNumber(t.minGuests);
    const multiplier = parseDutchNumber(t.multiplier);
    if (minGuests === null) errors[`guestTiers.${i}.minGuests`] = 'Vul een heel getal in.';
    if (multiplier === null) errors[`guestTiers.${i}.multiplier`] = 'Vul een factor in, bijvoorbeeld 1,2.';
    return { minGuests: minGuests ?? 0, multiplier: multiplier ?? 1 };
  });
  config.discountCodes = form.codes.map((c, i) => {
    const percent = parseDutchNumber(c.percent);
    if (percent === null) errors[`discountCodes.${i}.percent`] = 'Vul een percentage in, bijvoorbeeld 10.';
    return { code: c.code.trim().toUpperCase(), percent: percent ?? 0, active: c.active };
  });
  for (const id of DECORATION_IDS) {
    const d = form.deco[id];
    if (d.mode !== 'price') config.decorationPerTable[id] = d.mode;
    else {
      const n = parseDutchNumber(d.price);
      if (n === null) errors[`decorationPerTable.${id}`] = PARSE_MSG.eur;
      else config.decorationPerTable[id] = roundCents(n);
    }
  }
  config.popularDishIds = [...form.popular];
  const clean = (m: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(m)
        .map(([id, n]) => [id, n.trim().replace(/\s+/g, ' ')] as const)
        .filter(([, n]) => n),
    );
  config.dishNames = clean(form.names);
  config.dishNameDrafts = clean(form.drafts);
  const validation = validatePrices(config);
  return { config, errors: { ...validation, ...errors } };
}

// ── Diff ──────────────────────────────────────────────────────────────────

export interface Change {
  key: string;
  label: string;
  from: string;
  to: string;
}

const codeText = (d: DiscountCode) => `${formatNumber(d.percent, 2)}% · ${d.active ? 'actief' : 'inactief'}`;

function describe(config: PriceConfig, fields: ScalarField[], labels: AdminLabels): Map<string, { label: string; text: string }> {
  const out = new Map<string, { label: string; text: string }>();
  for (const f of fields) {
    const n = getPath(config, f.path) as number;
    const text = f.kind === 'eur' ? formatEuro(n) : f.kind === 'pct' ? `${formatNumber(n * 100, 2)}%` : String(n);
    out.set(f.path, { label: f.label, text });
    // Keep tiers right after the guest fields.
    if (f.path === 'guestStep') {
      config.guestTiers.forEach((t, i) => {
        out.set(`guestTiers.${i}`, { label: `Staffel ${i + 1}`, text: `vanaf ${t.minGuests} gasten × ${formatNumber(t.multiplier)}` });
      });
    }
    if (f.path === 'guestsPerTable') {
      for (const id of DECORATION_IDS) {
        const p = config.decorationPerTable[id];
        const text = typeof p === 'number' ? `${formatEuro(p)} per tafel` : p === 'included' ? 'Inbegrepen' : 'Op aanvraag';
        out.set(`decorationPerTable.${id}`, { label: `Decoratie: ${labels.decorations[id] ?? id}`, text });
      }
    }
  }
  const popular = new Set(config.popularDishIds);
  for (const d of labels.dishes) {
    out.set(`popularDishIds.${d.id}`, { label: `Populair: ${d.name}`, text: popular.has(d.id) ? 'aan' : 'uit' });
    out.set(`dishNames.${d.id}`, { label: `Naam op de site: ${d.name}`, text: config.dishNames[d.id] ?? `${d.name} (standaard)` });
    out.set(`dishNameDrafts.${d.id}`, { label: `Alternatieve naam: ${d.name}`, text: config.dishNameDrafts[d.id] ?? '—' });
  }
  for (const d of config.discountCodes) out.set(`discountCodes.${d.code}`, { label: `Kortingscode ${d.code}`, text: codeText(d) });
  return out;
}

export function diffConfigs(a: PriceConfig, b: PriceConfig, fields: ScalarField[], labels: AdminLabels): Change[] {
  const da = describe(a, fields, labels);
  const db = describe(b, fields, labels);
  const changes: Change[] = [];
  for (const key of new Set([...da.keys(), ...db.keys()])) {
    const x = da.get(key);
    const y = db.get(key);
    if (x?.text === y?.text) continue;
    changes.push({ key, label: (y ?? x)!.label, from: x?.text ?? '—', to: y?.text ?? 'verwijderd' });
  }
  return changes;
}
