import { getTranslatedMenuItem } from '@/utils/translations';
// The customer's builder selection, as sent to the server, and the server-side
// recomputation of the estimated total from it. The browser never computes the
// total itself (the guest multiplier is secret): it asks POST /api/quote, and
// the deposit, contract and Mollie metadata always use this figure.
//
// Pure (no server-only imports) so the admin preview can call computeQuote with
// a draft price set. It holds no price values: everything comes from `prices`.
// The group-size multiplier lives HERE, not in lib/pricing.ts: the public
// builder never imports this module, so the multiplier logic stays server-side.

import { menuItems, type MenuItem, type MenuCategory } from '@/data/menuData';
import {
  getTransportCost,
  getDecorationCost,
  getPerPersonPrice,
  getServicePerGuest,
  getFlatFeesTotal,
  normalizeGuestCount,
  dishSurcharge,
  withLivePrice,
  type DecorationCost,
  type ServiceOptions,
} from '@/lib/pricing';
import { DECORATION_IDS, type DecorationId } from '@/lib/decoration';
import { findPartnerVenue } from '@/lib/venues';
import { estimateDistanceKm } from '@/lib/geocode';
import type { GuestTier, PriceConfig, PublicPrices, TableExtraId, TeaShowId } from '@/lib/price-config';

/**
 * Per-guest price multiplier: the highest tier whose `minGuests` is <= guests.
 * Internal pricing factor — never shown to the customer. Falls back to 1 when
 * no tier applies (misconfigured / empty tier list).
 */
export function getGuestMultiplier(guestCount: number, tiers: GuestTier[]): number {
  let best: GuestTier | null = null;
  for (const tier of tiers) {
    if (tier.minGuests <= guestCount && (!best || tier.minGuests >= best.minGuests)) best = tier;
  }
  return best ? best.multiplier : 1;
}


/**
 * Full estimated total. The guest multiplier is an internal pricing factor
 * (NOT shown to the customer) applied to the WHOLE menu/service total:
 *
 *   ( per-person menu price × guests
 *     + per-person service upgrades × guests
 *     + one-time flat dish fees
 *     + decoration (tables × per-table price) ) × multiplier
 *   + transport fee + tea-show fee + cookie buffet   (pass-through, not marked up)
 *
 * Needs the full PriceConfig (guest tiers) — server / admin only.
 */
export function getEstimatedTotal(
  selectedItems: MenuItem[],
  guestCount: number,
  service: ServiceOptions,
  prices: PriceConfig,
  /** Separate women/men menu: dishes are charged per group (see getSplitMenuTotal). */
  split?: MenuSplit | null
): number {
  const guests = Math.max(0, guestCount);
  const multiplier = getGuestMultiplier(guests, prices.guestTiers);

  const menuTotal = split
    ? getSplitMenuTotal(split, guests, prices)
    : getPerPersonPrice(selectedItems, prices) * guests;
  const serviceTotal = getServicePerGuest(service, prices) * guests;

  const flatFees = getFlatFeesTotal(selectedItems, prices);
  const decorationFee = service.decorationFee ?? 0;
  const transportFee = service.transportFee ?? 0;
  const teaShowFee = service.teaShowFee ?? 0;
  const cookieBuffetFee = service.cookieBuffet ? prices.cookieBuffetFee : 0;

  return (
    (menuTotal + serviceTotal + flatFees + decorationFee) * multiplier +
    transportFee +
    teaShowFee +
    cookieBuffetFee
  );
}

/** A separate menu for the women and for the men (counts add up to the guest count). */
export interface MenuSplit {
  women: number;
  men: number;
  womenItems: MenuItem[];
  menItems: MenuItem[];
}

/**
 * Per-person part of the menu with a separate women/men menu. The base price is
 * charged for every guest; a dish both groups get is charged for all guests
 * (exactly as without a split), a dish for one group only for that group's
 * count. Flat-fee dishes are excluded here (added once via the union).
 */
export function getSplitMenuTotal(
  split: MenuSplit,
  guests: number,
  prices: Pick<PublicPrices, 'basePricePerPerson' | 'dishSurcharges'>
): number {
  const w = new Set(split.womenItems.map((i) => i.id));
  const m = new Set(split.menItems.map((i) => i.id));
  const union = new Map<string, MenuItem>();
  for (const i of [...split.womenItems, ...split.menItems]) union.set(i.id, i);
  let total = prices.basePricePerPerson * guests;
  for (const [id, item] of union) {
    if (item.flatFee) continue;
    const count = w.has(id) && m.has(id) ? guests : w.has(id) ? split.women : split.men;
    total += dishSurcharge(item, prices) * count;
  }
  return total;
}

export type VenueRef =
  | { kind: 'unknown' }
  | { kind: 'partner'; name: string }
  | { kind: 'place'; placeId: string; label: string };

export interface QuoteSelection {
  /** All chosen dishes (with a split: the union of both groups). */
  dishIds: string[];
  guestCount: number;
  /** Separate women/men menu; null (or absent) = one menu for everyone. */
  split?: {
    women: number;
    men: number;
    dishIdsWomen: string[];
    dishIdsMen: string[];
    /** Each group's own decoration collection (tables per group). */
    decorationWomen: DecorationId | null;
    decorationMen: DecorationId | null;
  } | null;
  coffeeLuxe: boolean;
  cookiesLuxe: boolean;
  tableExtras: TableExtraId[];
  cookieBuffet: boolean;
  teaShow: TeaShowId;
  decoration: DecorationId | null;
  venue: VenueRef;
}

const MENU_BY_ID = new Map(menuItems.map((i) => [i.id, i]));
const MAX_GUESTS = 5000;

type Parsed = { ok: true; selection: QuoteSelection } | { ok: false; error: string };

const own = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
const isDecoration = (v: unknown): v is DecorationId | null =>
  v === null || (typeof v === 'string' && (DECORATION_IDS as readonly string[]).includes(v));

/**
 * Validate an untrusted selection against the given price set. Unknown ids are
 * rejected, not ignored: a dish must exist in menuData AND be priced in
 * `prices.dishSurcharges`; extras / tea shows must be keys of the config.
 */
/** One main course per menu (the builder replaces the previous pick). */
const tooManyMains = (ids: string[]) =>
  [...new Set(ids)].filter((id) => MENU_BY_ID.get(id)?.category === 'main').length > 1;

export function parseSelection(raw: unknown, prices: PublicPrices): Parsed {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'selection_missing' };
  const r = raw as Record<string, unknown>;

  const validIds = (v: unknown): v is string[] =>
    Array.isArray(v) &&
    v.length <= 100 &&
    v.every((x) => typeof x === 'string' && MENU_BY_ID.has(x) && own(prices.dishSurcharges, x));

  if (r.split != null && typeof r.split !== 'boolean') return { ok: false, error: 'split_invalid' };
  const isSplit = r.split === true;

  // With a split, `dishIds` is optional (the union is derived below).
  const ids = isSplit && r.dishIds == null ? [] : r.dishIds;
  if (!validIds(ids)) return { ok: false, error: 'dishes_invalid' };
  if (!isSplit && tooManyMains(ids)) return { ok: false, error: 'dishes_invalid' };
  const guests = typeof r.guestCount === 'number' ? r.guestCount : NaN;
  if (!Number.isFinite(guests) || guests < prices.minGuests || guests > MAX_GUESTS) {
    return { ok: false, error: 'guests_invalid' };
  }

  let split: QuoteSelection['split'] = null;
  if (isSplit) {
    const women = r.women;
    const men = r.men;
    const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
    if (!isCount(women) || !isCount(men) || women + men !== guests) {
      return { ok: false, error: 'split_invalid' };
    }
    const w = r.dishIdsWomen;
    const m = r.dishIdsMen;
    if (!validIds(w) || !validIds(m)) return { ok: false, error: 'dishes_invalid' };
    if (tooManyMains(w) || tooManyMains(m)) return { ok: false, error: 'dishes_invalid' };
    // A group without guests can't have dishes of its own.
    if ((women === 0 && w.length > 0) || (men === 0 && m.length > 0)) {
      return { ok: false, error: 'split_invalid' };
    }
    // Decoration per group; a missing field falls back to the shared `decoration`.
    // (A group without guests gets none.)
    const dw = r.decorationWomen === undefined ? (women > 0 ? r.decoration ?? null : null) : r.decorationWomen;
    const dm = r.decorationMen === undefined ? (men > 0 ? r.decoration ?? null : null) : r.decorationMen;
    if (!isDecoration(dw) || !isDecoration(dm)) return { ok: false, error: 'decoration_invalid' };
    if ((women === 0 && dw !== null) || (men === 0 && dm !== null)) {
      return { ok: false, error: 'split_invalid' };
    }
    split = {
      women,
      men,
      dishIdsWomen: Array.from(new Set(w)),
      dishIdsMen: Array.from(new Set(m)),
      decorationWomen: dw,
      decorationMen: dm,
    };
  }
  const extras = r.tableExtras == null ? [] : r.tableExtras;
  if (
    !Array.isArray(extras) ||
    extras.length > 50 ||
    !extras.every((x) => typeof x === 'string' && own(prices.tableExtras, x))
  ) {
    return { ok: false, error: 'extras_invalid' };
  }
  const teaShow = r.teaShow == null ? 'standard' : r.teaShow;
  if (typeof teaShow !== 'string' || !own(prices.teaShows, teaShow)) {
    return { ok: false, error: 'teashow_invalid' };
  }
  const decoration = r.decoration == null ? null : r.decoration;
  if (decoration !== null && (typeof decoration !== 'string' || !(DECORATION_IDS as readonly string[]).includes(decoration))) {
    return { ok: false, error: 'decoration_invalid' };
  }

  const v = (r.venue ?? {}) as Record<string, unknown>;
  let venue: VenueRef;
  if (v.kind === 'unknown') venue = { kind: 'unknown' };
  else if (v.kind === 'partner' && typeof v.name === 'string' && findPartnerVenue(v.name)) {
    venue = { kind: 'partner', name: v.name };
  } else if (v.kind === 'place' && typeof v.placeId === 'string' && v.placeId && v.placeId.length <= 512) {
    venue = { kind: 'place', placeId: v.placeId, label: String(v.label ?? '').slice(0, 200) };
  } else return { ok: false, error: 'venue_invalid' };

  return {
    ok: true,
    selection: {
      dishIds: split
        ? Array.from(new Set([...split.dishIdsWomen, ...split.dishIdsMen]))
        : Array.from(new Set(ids as string[])),
      guestCount: normalizeGuestCount(guests, prices),
      ...(split ? { split } : {}),
      coffeeLuxe: r.coffeeLuxe === true,
      cookiesLuxe: r.cookiesLuxe === true,
      tableExtras: Array.from(new Set(extras as TableExtraId[])),
      cookieBuffet: r.cookieBuffet === true,
      teaShow: teaShow as TeaShowId,
      decoration: decoration as DecorationId | null,
      venue,
    },
  };
}

export interface GroupDecoration {
  id: DecorationId | null;
  cost: DecorationCost | null;
}

export interface ResolvedVenue {
  label: string;
  isPartner: boolean;
  isAmsterdam: boolean;
  distanceKm: number;
  /** Transport priced on request (venue not known yet). */
  onRequest: boolean;
}

export interface Quote {
  /** Final estimated total incl. VAT, rounded to cents. */
  total: number;
  /** Selected dishes with their live surcharge applied. */
  items: MenuItem[];
  transportFee: number;
  /** Decoration tables × per-table price (null when none chosen). Already inside `total`. */
  decoration: DecorationCost | null;
  /**
   * Separate women/men decoration (each group's collection, tables = ceil(group /
   * guestsPerTable)); null without a split. With a split `decoration` is null.
   */
  decorationSplit: { women: GroupDecoration; men: GroupDecoration } | null;
  venue: ResolvedVenue;
  /** Separate women/men menu (live prices applied); null for one menu for everyone. */
  split: MenuSplit | null;
}

/** Recompute the estimated total from a validated selection + resolved venue. */
export function computeQuote(sel: QuoteSelection, venue: ResolvedVenue, prices: PriceConfig): Quote {
  const toItems = (ids: string[]) =>
    ids
      .map((id) => MENU_BY_ID.get(id))
      .filter((i): i is MenuItem => !!i)
      .map((i) => withLivePrice(i, prices));
  const items = toItems(sel.dishIds);
  const split: MenuSplit | null = sel.split
    ? {
        women: sel.split.women,
        men: sel.split.men,
        womenItems: toItems(sel.split.dishIdsWomen),
        menItems: toItems(sel.split.dishIdsMen),
      }
    : null;
  const transportFee = venue.onRequest
    ? 0
    : getTransportCost(
        { isPartner: venue.isPartner, isAmsterdam: venue.isAmsterdam, distanceKm: venue.distanceKm },
        prices
      );
  const sp = sel.split;
  const decorationSplit = sp
    ? {
        women: { id: sp.decorationWomen, cost: getDecorationCost(sp.decorationWomen, sp.women, prices) },
        men: { id: sp.decorationMen, cost: getDecorationCost(sp.decorationMen, sp.men, prices) },
      }
    : null;
  const decoration = sp ? null : getDecorationCost(sel.decoration, sel.guestCount, prices);
  const decorationFee = decorationSplit
    ? (decorationSplit.women.cost?.fee ?? 0) + (decorationSplit.men.cost?.fee ?? 0)
    : decoration?.fee ?? 0;
  const total = getEstimatedTotal(
    items,
    sel.guestCount,
    {
      coffeeLuxe: sel.coffeeLuxe,
      cookiesLuxe: sel.cookiesLuxe,
      tableExtras: sel.tableExtras,
      cookieBuffet: sel.cookieBuffet,
      teaShowFee: prices.teaShows[sel.teaShow] ?? 0,
      decorationFee,
      transportFee,
    },
    prices,
    split
  );
  return { total: Math.round(total * 100) / 100, items, transportFee, decoration, decorationSplit, venue, split };
}

/** Venue facts for a resolved place (coordinates from the server, not the client). */
export function venueFromPlace(label: string, place: { lat: number; lon: number; city: string }): ResolvedVenue {
  return {
    label,
    isPartner: false,
    isAmsterdam: place.city.trim().toLowerCase() === 'amsterdam',
    distanceKm: estimateDistanceKm({ lat: place.lat, lon: place.lon }),
    onRequest: false,
  };
}

/** Contract menu grouped by course, built from server-side dish data. */
export function contractMenu(items: MenuItem[]) {
  // The contract is Dutch: use the Dutch dish names (menuData holds English).
  const nlName = (i: MenuItem) => i.customName || getTranslatedMenuItem('nl', i.id)?.name || i.name;
  const by = (c: MenuCategory) => items.filter((i) => i.category === c).map(nlName);
  return { hapjes: by('appetizer'), voorgerecht: by('starter'), hoofdgerecht: by('main'), nagerecht: by('dessert') };
}

/** Per-group contract menus for a separate women/men menu (null without a split). */
export function contractMenuSplit(
  split: MenuSplit | null,
  decorationSplit: Quote['decorationSplit'] = null
) {
  if (!split) return null;
  return {
    women: split.women,
    men: split.men,
    womenMenu: contractMenu(split.womenItems),
    menMenu: contractMenu(split.menItems),
    womenDecoration: decorationSplit?.women ?? null,
    menDecoration: decorationSplit?.men ?? null,
  };
}

/**
 * Compact per-course kitchen line for a split menu, e.g.
 * "Hapjes: Iedereen (100) Kiploempia; Vrouwen (60) Tapas board; Mannen (40) Briouats".
 * Dutch, built from server-side data (calendar / office summaries).
 */
export function splitMenuLines(split: MenuSplit, guests: number): string[] {
  const nlName = (i: MenuItem) => i.customName || getTranslatedMenuItem('nl', i.id)?.name || i.name;
  const courses: [MenuCategory, string][] = [
    ['appetizer', 'Hapjes'],
    ['starter', 'Voorgerecht'],
    ['main', 'Hoofdgerecht'],
    ['dessert', 'Nagerecht'],
  ];
  const lines: string[] = [];
  for (const [cat, label] of courses) {
    const w = split.womenItems.filter((i) => i.category === cat);
    const m = split.menItems.filter((i) => i.category === cat);
    const mIds = new Set(m.map((i) => i.id));
    const wIds = new Set(w.map((i) => i.id));
    const both = w.filter((i) => mIds.has(i.id));
    const wOnly = w.filter((i) => !mIds.has(i.id));
    const mOnly = m.filter((i) => !wIds.has(i.id));
    const parts = [
      both.length ? `Iedereen (${guests}) ${both.map(nlName).join(', ')}` : '',
      wOnly.length ? `Vrouwen (${split.women}) ${wOnly.map(nlName).join(', ')}` : '',
      mOnly.length ? `Mannen (${split.men}) ${mOnly.map(nlName).join(', ')}` : '',
    ].filter(Boolean);
    if (parts.length) lines.push(`${label}: ${parts.join('; ')}`);
  }
  return lines;
}
