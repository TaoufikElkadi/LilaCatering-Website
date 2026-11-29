// Validation for the editable price set. Pure (no server or React imports) so
// the /admin editor can run the same checks in the browser as the server does.
// Error messages are Dutch and keyed by the field path, e.g.
// "dishSurcharges.app-warm-1", "guestTiers.2.multiplier", "discountCodes.0.code".

import { menuItems } from '@/data/menuData';
import { DECORATION_IDS } from '@/lib/decoration';
import { DEFAULT_PRICES, MAX_POPULAR_DISHES, type PriceConfig } from '@/lib/price-config';

export type PriceErrors = Record<string, string>;

export type ParsedPrices = { ok: true; config: PriceConfig } | { ok: false; errors: PriceErrors };

const MAX_PER_PERSON = 1000;
const MAX_FLAT = 20000;
const MAX_PER_TABLE = 5000;
const MAX_PER_KM = 100;
const MAX_TIERS = 20;
const MAX_CODES = 50;

const FLAT_FEE_DISHES = new Set(menuItems.filter((i) => i.flatFee).map((i) => i.id));
const DISH_IDS = new Set(menuItems.map((i) => i.id));

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Max length of a dish name set on /admin. */
export const MAX_DISH_NAME = 60;

/** Name maps (dishNames / dishNameDrafts): keep existing dish ids, trim, drop empty names. */
function nameMap(v: unknown, fallback: Record<string, string>): Record<string, string> {
  if (v === undefined || v === null) return { ...fallback };
  if (!isObj(v)) return v as Record<string, string>; // wrong type: validation reports it
  const out: Record<string, string> = {};
  for (const [id, name] of Object.entries(v)) {
    if (!DISH_IDS.has(id)) continue;
    if (typeof name !== 'string') out[id] = name as string;
    else if (name.trim()) out[id] = name.trim().replace(/\s+/g, ' ');
  }
  return out;
}

/** Merge `over` onto `base` for the keys `base` has; unknown keys are dropped. */
function mergeKeys<T extends Obj>(base: T, over: unknown): T {
  if (!isObj(over)) return { ...base };
  const out: Obj = { ...base };
  for (const k of Object.keys(base)) if (k in over && over[k] !== undefined) out[k] = over[k];
  return out as T;
}

/**
 * Deep-merge an untrusted (stored or submitted) price set over DEFAULT_PRICES:
 * missing keys get their default, unknown keys and dish ids that no longer
 * exist in the menu are dropped. Wrong types are KEPT so validation reports them.
 */
export function mergeOverDefaults(raw: unknown): PriceConfig {
  const r: Obj = isObj(raw) ? raw : {};
  const d = DEFAULT_PRICES;
  const top = mergeKeys(d as unknown as Obj, r) as unknown as PriceConfig;
  return {
    ...top,
    schemaVersion: 1,
    dishSurcharges: mergeKeys(d.dishSurcharges, r.dishSurcharges),
    // Ids of dishes that no longer exist are dropped (like dishSurcharges);
    // non-strings are kept so validation reports them.
    popularDishIds: Array.isArray(r.popularDishIds)
      ? (r.popularDishIds.filter((id) => typeof id !== 'string' || DISH_IDS.has(id)) as string[])
      : r.popularDishIds === undefined
        ? [...d.popularDishIds]
        : (r.popularDishIds as string[]),
    dishNames: nameMap(r.dishNames, d.dishNames),
    dishNameDrafts: nameMap(r.dishNameDrafts, d.dishNameDrafts),
    tableExtras: mergeKeys(d.tableExtras, r.tableExtras),
    teaShows: mergeKeys(d.teaShows, r.teaShows),
    decorationPerTable: mergeKeys(d.decorationPerTable, r.decorationPerTable),
    guestTiers: Array.isArray(r.guestTiers)
      ? (r.guestTiers.map((t) => (isObj(t) ? { minGuests: t.minGuests, multiplier: t.multiplier } : t)) as PriceConfig['guestTiers'])
      : d.guestTiers.map((t) => ({ ...t })),
    discountCodes: Array.isArray(r.discountCodes)
      ? (r.discountCodes.map((x) => (isObj(x) ? { code: x.code, percent: x.percent, active: x.active } : x)) as PriceConfig['discountCodes'])
      : d.discountCodes.map((x) => ({ ...x })),
  };
}

const fmt = (n: number) => n.toLocaleString('nl-NL');

function amount(errors: PriceErrors, path: string, v: unknown, max: number) {
  if (typeof v !== 'number' || !Number.isFinite(v)) errors[path] = 'Vul een geldig bedrag in.';
  else if (v < 0) errors[path] = 'Het bedrag mag niet negatief zijn.';
  else if (v > max) errors[path] = `Het bedrag mag niet hoger zijn dan € ${fmt(max)}.`;
}

function integer(errors: PriceErrors, path: string, v: unknown, min: number, max: number) {
  if (typeof v !== 'number' || !Number.isInteger(v)) errors[path] = 'Vul een heel getal in.';
  else if (v < min || v > max) errors[path] = `Kies een getal tussen ${fmt(min)} en ${fmt(max)}.`;
}

function fraction(errors: PriceErrors, path: string, v: unknown, max: number) {
  if (typeof v !== 'number' || !Number.isFinite(v)) errors[path] = 'Vul een geldig percentage in.';
  else if (v < 0 || v > max) errors[path] = `Het percentage moet tussen 0 en ${fmt(max * 100)}% liggen.`;
}

/** Field-level validation of a complete price set. Empty object = valid. */
export function validatePrices(c: PriceConfig): PriceErrors {
  const e: PriceErrors = {};

  amount(e, 'basePricePerPerson', c.basePricePerPerson, MAX_PER_PERSON);
  integer(e, 'minGuests', c.minGuests, 1, 5000);
  integer(e, 'guestStep', c.guestStep, 1, 1000);

  if (!Array.isArray(c.guestTiers) || c.guestTiers.length === 0) {
    e.guestTiers = 'Er moet minstens één staffel zijn.';
  } else if (c.guestTiers.length > MAX_TIERS) {
    e.guestTiers = `Maximaal ${MAX_TIERS} staffels.`;
  } else {
    c.guestTiers.forEach((t, i) => {
      const p = `guestTiers.${i}`;
      if (!isObj(t)) {
        e[p] = 'Ongeldige staffel.';
        return;
      }
      integer(e, `${p}.minGuests`, t.minGuests, 0, 100000);
      const m = t.multiplier;
      if (typeof m !== 'number' || !Number.isFinite(m)) e[`${p}.multiplier`] = 'Vul een geldige factor in.';
      else if (m < 0.5 || m > 3) e[`${p}.multiplier`] = 'De factor moet tussen 0,5 en 3 liggen.';
      const prev = c.guestTiers[i - 1];
      if (i > 0 && !e[`${p}.minGuests`] && isObj(prev) && typeof prev.minGuests === 'number' && t.minGuests <= prev.minGuests) {
        e[`${p}.minGuests`] = 'Elke staffel moet bij meer gasten beginnen dan de vorige.';
      }
    });
    const first = c.guestTiers[0];
    if (isObj(first) && typeof first.minGuests === 'number' && typeof c.minGuests === 'number' && first.minGuests > c.minGuests && !e['guestTiers.0.minGuests']) {
      e['guestTiers.0.minGuests'] = 'De eerste staffel moet beginnen bij of onder het minimum aantal gasten.';
    }
  }

  if (!isObj(c.dishSurcharges)) e.dishSurcharges = 'Ongeldige gerechtenprijzen.';
  else
    for (const [id, v] of Object.entries(c.dishSurcharges)) {
      amount(e, `dishSurcharges.${id}`, v, FLAT_FEE_DISHES.has(id) ? MAX_FLAT : MAX_PER_PERSON);
    }

  if (!Array.isArray(c.popularDishIds)) e.popularDishIds = 'Ongeldige lijst met populaire gerechten.';
  else if (c.popularDishIds.length > MAX_POPULAR_DISHES) e.popularDishIds = `Maximaal ${MAX_POPULAR_DISHES} populaire gerechten.`;
  else if (c.popularDishIds.some((id) => typeof id !== 'string' || !DISH_IDS.has(id))) e.popularDishIds = 'Een populair gerecht bestaat niet (meer).';
  else if (new Set(c.popularDishIds).size !== c.popularDishIds.length) e.popularDishIds = 'Een gerecht staat dubbel in de populaire lijst.';

  for (const key of ['dishNames', 'dishNameDrafts'] as const) {
    const map = c[key];
    if (!isObj(map)) {
      e[key] = 'Ongeldige lijst met gerechtnamen.';
      continue;
    }
    for (const [id, name] of Object.entries(map)) {
      const p = `${key}.${id}`;
      if (typeof name !== 'string') e[p] = 'Ongeldige naam.';
      else if (name.length > MAX_DISH_NAME) e[p] = `Maximaal ${MAX_DISH_NAME} tekens.`;
      // Quotes, the contract and the calendar join dish names with ", ".
      else if (/[,<>]/.test(name)) e[p] = 'Een naam mag geen komma of < > bevatten.';
    }
  }

  amount(e, 'coffeeLuxePerGuest', c.coffeeLuxePerGuest, MAX_PER_PERSON);
  amount(e, 'cookiesLuxePerGuest', c.cookiesLuxePerGuest, MAX_PER_PERSON);
  for (const [k, v] of Object.entries(c.tableExtras ?? {})) amount(e, `tableExtras.${k}`, v, MAX_PER_PERSON);
  for (const [k, v] of Object.entries(c.teaShows ?? {})) amount(e, `teaShows.${k}`, v, MAX_FLAT);
  amount(e, 'cookieBuffetFee', c.cookieBuffetFee, MAX_FLAT);

  integer(e, 'guestsPerTable', c.guestsPerTable, 1, 50);
  for (const id of DECORATION_IDS) {
    const v = c.decorationPerTable?.[id];
    if (v === 'included' || v === 'onrequest') continue;
    if (typeof v === 'number') amount(e, `decorationPerTable.${id}`, v, MAX_PER_TABLE);
    else e[`decorationPerTable.${id}`] = 'Kies een prijs, "inbegrepen" of "op aanvraag".';
  }

  amount(e, 'transportAmsterdamFlat', c.transportAmsterdamFlat, MAX_FLAT);
  amount(e, 'transportPerKm', c.transportPerKm, MAX_PER_KM);

  fraction(e, 'depositRate', c.depositRate, 1);
  amount(e, 'depositMinimum', c.depositMinimum, MAX_FLAT);
  fraction(e, 'vatRate', c.vatRate, 0.3);

  if (!Array.isArray(c.discountCodes)) e.discountCodes = 'Ongeldige kortingscodes.';
  else if (c.discountCodes.length > MAX_CODES) e.discountCodes = `Maximaal ${MAX_CODES} kortingscodes.`;
  else {
    const seen = new Set<string>();
    c.discountCodes.forEach((d, i) => {
      const p = `discountCodes.${i}`;
      if (!isObj(d)) {
        e[p] = 'Ongeldige kortingscode.';
        return;
      }
      if (typeof d.code !== 'string' || !/^[A-Z0-9]{3,20}$/.test(d.code)) {
        e[`${p}.code`] = 'Gebruik 3 tot 20 hoofdletters of cijfers (A-Z, 0-9).';
      } else if (seen.has(d.code)) {
        e[`${p}.code`] = 'Deze code bestaat al.';
      } else seen.add(d.code);
      if (typeof d.percent !== 'number' || !Number.isFinite(d.percent) || d.percent < 0 || d.percent > 100) {
        e[`${p}.percent`] = 'Het percentage moet tussen 0 en 100 liggen.';
      }
      if (typeof d.active !== 'boolean') e[`${p}.active`] = 'Kies actief of inactief.';
    });
  }

  return e;
}

/** Merge over the defaults, then validate. */
export function parsePrices(raw: unknown): ParsedPrices {
  const config = mergeOverDefaults(raw);
  const errors = validatePrices(config);
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, config };
}
