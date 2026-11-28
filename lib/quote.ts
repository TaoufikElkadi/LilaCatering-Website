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
  prices: PriceConfig
): number {
  const guests = Math.max(0, guestCount);
  const multiplier = getGuestMultiplier(guests, prices.guestTiers);

  const menuTotal = getPerPersonPrice(selectedItems, prices) * guests;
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

export type VenueRef =
  | { kind: 'unknown' }
  | { kind: 'partner'; name: string }
  | { kind: 'place'; placeId: string; label: string };

export interface QuoteSelection {
  dishIds: string[];
  guestCount: number;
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

/**
 * Validate an untrusted selection against the given price set. Unknown ids are
 * rejected, not ignored: a dish must exist in menuData AND be priced in
 * `prices.dishSurcharges`; extras / tea shows must be keys of the config.
 */
export function parseSelection(raw: unknown, prices: PublicPrices): Parsed {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'selection_missing' };
  const r = raw as Record<string, unknown>;

  const ids = Array.isArray(r.dishIds) ? r.dishIds : null;
  if (
    !ids ||
    ids.length > 100 ||
    !ids.every((x) => typeof x === 'string' && MENU_BY_ID.has(x) && own(prices.dishSurcharges, x))
  ) {
    return { ok: false, error: 'dishes_invalid' };
  }
  const guests = typeof r.guestCount === 'number' ? r.guestCount : NaN;
  if (!Number.isFinite(guests) || guests < prices.minGuests || guests > MAX_GUESTS) {
    return { ok: false, error: 'guests_invalid' };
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
      dishIds: Array.from(new Set(ids as string[])),
      guestCount: normalizeGuestCount(guests, prices),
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
  venue: ResolvedVenue;
}

/** Recompute the estimated total from a validated selection + resolved venue. */
export function computeQuote(sel: QuoteSelection, venue: ResolvedVenue, prices: PriceConfig): Quote {
  const items = sel.dishIds
    .map((id) => MENU_BY_ID.get(id))
    .filter((i): i is MenuItem => !!i)
    .map((i) => withLivePrice(i, prices));
  const transportFee = venue.onRequest
    ? 0
    : getTransportCost(
        { isPartner: venue.isPartner, isAmsterdam: venue.isAmsterdam, distanceKm: venue.distanceKm },
        prices
      );
  const decoration = getDecorationCost(sel.decoration, sel.guestCount, prices);
  const total = getEstimatedTotal(
    items,
    sel.guestCount,
    {
      coffeeLuxe: sel.coffeeLuxe,
      cookiesLuxe: sel.cookiesLuxe,
      tableExtras: sel.tableExtras,
      cookieBuffet: sel.cookieBuffet,
      teaShowFee: prices.teaShows[sel.teaShow] ?? 0,
      decorationFee: decoration?.fee ?? 0,
      transportFee,
    },
    prices
  );
  return { total: Math.round(total * 100) / 100, items, transportFee, decoration, venue };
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
  const nlName = (i: MenuItem) => getTranslatedMenuItem('nl', i.id)?.name || i.name;
  const by = (c: MenuCategory) => items.filter((i) => i.category === c).map(nlName);
  return { hapjes: by('appetizer'), voorgerecht: by('starter'), hoofdgerecht: by('main'), nagerecht: by('dessert') };
}
