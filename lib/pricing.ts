// Central pricing logic for the Catering Lila menu builder.
//
// Every function takes the price set it should use (lib/price-config.ts) — no
// module-level price constants live here, so the admin-edited prices apply
// everywhere. Imported by client components, so it holds only the PUBLIC
// formulas: the group-size factor and the full total live in lib/quote.ts,
// which the browser never loads (the total comes from POST /api/quote).

import type { MenuItem } from '@/data/menuData';
import type { DecorationId } from '@/lib/decoration';
import type {
  PublicPrices,
  TableExtraId,
  TeaShowId,
} from '@/lib/price-config';

export type { TableExtraId, TeaShowId };

/** Round a guest count to the nearest valid step, clamped to the minimum. */
export function normalizeGuestCount(
  count: number,
  prices: Pick<PublicPrices, 'minGuests' | 'guestStep'>
): number {
  if (!Number.isFinite(count)) return prices.minGuests;
  const step = prices.guestStep > 0 ? prices.guestStep : 1;
  const stepped = Math.round(count / step) * step;
  return Math.max(prices.minGuests, stepped);
}

/** Live per-person surcharge of a dish (config overlay; falls back to menuData). */
export function dishSurcharge(item: MenuItem, prices: Pick<PublicPrices, 'dishSurcharges'>): number {
  const s = prices.dishSurcharges[item.id];
  return typeof s === 'number' && Number.isFinite(s) ? s : item.surcharge;
}

/** Name set on /admin for a dish (one for every language), or undefined. */
export function customDishName(id: string, prices: Partial<Pick<PublicPrices, 'dishNames'>>): string | undefined {
  const n = prices.dishNames?.[id];
  return typeof n === 'string' && n.trim() ? n : undefined;
}

/**
 * A menuData item with its live surcharge (and /admin name, if set) applied.
 * A dish priced at 0 reads as "included"; a dish with a price shows it.
 */
export function withLivePrice<T extends MenuItem>(
  item: T,
  prices: Pick<PublicPrices, 'dishSurcharges'> & Partial<Pick<PublicPrices, 'dishNames'>>
): T {
  const surcharge = dishSurcharge(item, prices);
  const name = customDishName(item.id, prices);
  if (surcharge === item.surcharge && (!name || name === item.name)) return item;
  return { ...item, surcharge, included: surcharge === 0, ...(name ? { name, customName: name } : {}) };
}

/**
 * Per-person price from the selected dishes: base price plus the surcharge of
 * every selected non-flat-fee dish. Flat-fee items are excluded here and added
 * once in the total.
 */
export function getPerPersonPrice(
  selectedItems: MenuItem[],
  prices: Pick<PublicPrices, 'basePricePerPerson' | 'dishSurcharges'>
): number {
  return selectedItems.reduce(
    (total, item) => total + (item.flatFee ? 0 : dishSurcharge(item, prices)),
    prices.basePricePerPerson
  );
}

/** Sum of all one-time flat fees among the selected dishes. */
export function getFlatFeesTotal(
  selectedItems: MenuItem[],
  prices: Pick<PublicPrices, 'dishSurcharges'>
): number {
  return selectedItems.reduce(
    (total, item) => total + (item.flatFee ? dishSurcharge(item, prices) : 0),
    0
  );
}

/** Table-extra ids in the order the config lists them. */
export function tableExtraIds(prices: Pick<PublicPrices, 'tableExtras'>): TableExtraId[] {
  return Object.keys(prices.tableExtras) as TableExtraId[];
}

/** Tea-show ids in the order the config lists them. */
export function teaShowIds(prices: Pick<PublicPrices, 'teaShows'>): TeaShowId[] {
  return Object.keys(prices.teaShows) as TeaShowId[];
}

export interface ServiceOptions {
  /** Upgrade the included coffee service to the luxe selection (+per guest). */
  coffeeLuxe?: boolean;
  /** Upgrade the included Moroccan cookies to the luxe assortment (+per guest). */
  cookiesLuxe?: boolean;
  /** Selected per-guest table extras / soups (each adds its price × guests). */
  tableExtras?: TableExtraId[];
  /** One-time tea-show fee (added as-is, not scaled with the group size). */
  teaShowFee?: number;
  /** Cookie buffet (koekjesbuffet, 5 cookies p.p.) — one-time flat fee. */
  cookieBuffet?: boolean;
  /** Decoration fee (tables × per-table price) — scaled like the menu (see lib/quote.ts). */
  decorationFee?: number;
  /** One-time transport fee (added as-is, not scaled with the group size). */
  transportFee?: number;
}

/** Transport cost for a venue (partner → 0; Amsterdam → flat; else km × rate). */
export function getTransportCost(
  venue: { isAmsterdam?: boolean; distanceKm: number; isPartner?: boolean } | null | undefined,
  prices: Pick<PublicPrices, 'transportAmsterdamFlat' | 'transportPerKm'>
): number {
  if (!venue) return 0;
  // Recommended partner venues: service/transport is arranged separately, not charged here.
  if (venue.isPartner) return 0;
  if (venue.isAmsterdam) return prices.transportAmsterdamFlat;
  return venue.distanceKm * prices.transportPerKm;
}

/** Per-guest surcharge for the chosen service upgrades (0 when all standard). */
export function getServicePerGuest(
  service: ServiceOptions,
  prices: Pick<PublicPrices, 'coffeeLuxePerGuest' | 'cookiesLuxePerGuest' | 'tableExtras'>
): number {
  const extras = (service.tableExtras ?? []).reduce(
    (sum, id) => sum + (prices.tableExtras[id] ?? 0),
    0
  );
  return (
    (service.coffeeLuxe ? prices.coffeeLuxePerGuest : 0) +
    (service.cookiesLuxe ? prices.cookiesLuxePerGuest : 0) +
    extras
  );
}

export interface DecorationCost {
  /** Number of tables: ceil(guests / guestsPerTable). */
  tables: number;
  /** Per-table price as configured ('included' / 'onrequest' / euros). */
  perTable: number | 'included' | 'onrequest';
  /** tables × per-table price; 0 for 'included' and 'onrequest'. */
  fee: number;
}

/** Decoration cost for a collection at a guest count. */
export function getDecorationCost(
  decoration: DecorationId | null | undefined,
  guestCount: number,
  prices: Pick<PublicPrices, 'guestsPerTable' | 'decorationPerTable'>
): DecorationCost | null {
  if (!decoration) return null;
  const perTable = prices.decorationPerTable[decoration] ?? 'onrequest';
  const per = prices.guestsPerTable > 0 ? prices.guestsPerTable : 10;
  const tables = Math.ceil(Math.max(0, guestCount) / per);
  const fee = typeof perTable === 'number' ? perTable * tables : 0;
  return { tables, perTable, fee };
}

/** VAT contained in a VAT-inclusive amount: amount × rate / (1 + rate), rounded to cents. */
export function includedVat(amountIncl: number, vatRate: number): number {
  return Math.round(((amountIncl * vatRate) / (1 + vatRate)) * 100) / 100;
}

/** Format a number as a euro string, e.g. 38.95 → "€38,95". */
export function formatEuro(amount: number): string {
  return `€${amount.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
