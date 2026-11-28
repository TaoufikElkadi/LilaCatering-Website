// Server-side quoting shared by POST /api/quote and POST /api/payments/create:
// venue resolution (coordinates re-derived server-side, never trusted from the
// client) and the full "selection + discount code → total / deposit" pipeline
// against the live price set.

import 'server-only';
import { getPrices } from '@/lib/priceStore';
import type { PriceConfig } from '@/lib/price-config';
import { parseSelection, computeQuote, venueFromPlace, type Quote, type QuoteSelection, type ResolvedVenue, type VenueRef } from '@/lib/quote';
import { findPartnerVenue } from '@/lib/venues';
import { resolvePlaceId, type ResolvedPlace } from '@/lib/places-server';
import { getDepositAmount } from '@/lib/booking';
import { applyDiscount, type AppliedDiscount } from '@/lib/discount';

// The builder re-quotes on every change, so cache place lookups briefly: a
// venue's coordinates don't change, and each miss is a billed Places call.
const PLACE_TTL_MS = 30 * 60 * 1000;
const PLACE_CACHE_MAX = 500;
const placeCache = new Map<string, { at: number; place: ResolvedPlace }>();

async function resolvePlaceCached(placeId: string): Promise<ResolvedPlace | null> {
  const hit = placeCache.get(placeId);
  if (hit && Date.now() - hit.at < PLACE_TTL_MS) return hit.place;
  const place = await resolvePlaceId(placeId);
  if (place) {
    if (placeCache.size >= PLACE_CACHE_MAX) {
      const oldest = placeCache.keys().next().value;
      if (oldest !== undefined) placeCache.delete(oldest);
    }
    placeCache.set(placeId, { at: Date.now(), place });
  }
  return place;
}

/** Resolve a validated venue reference to server-side facts; null if a place can't be resolved. */
export async function resolveVenue(ref: VenueRef): Promise<ResolvedVenue | null> {
  if (ref.kind === 'unknown') {
    return { label: '', isPartner: false, isAmsterdam: false, distanceKm: 0, onRequest: true };
  }
  if (ref.kind === 'partner') {
    const p = findPartnerVenue(ref.name);
    if (!p) return null;
    return { label: `${p.name} · ${p.city}`, isPartner: true, isAmsterdam: false, distanceKm: 0, onRequest: false };
  }
  const place = await resolvePlaceCached(ref.placeId);
  if (!place) return null;
  return venueFromPlace(ref.label, place);
}

export type PricedSelection =
  | {
      ok: true;
      prices: PriceConfig;
      selection: QuoteSelection;
      quote: Quote;
      /** Present only when a known, active code was given. */
      discount: AppliedDiscount | null;
      /** Total after discount (= quote.total when no discount). */
      chargedTotal: number;
      /** Deposit on the charged total. */
      deposit: number;
    }
  | { ok: false; error: string; status: number };

/** Validate + price an untrusted builder selection with the live prices. */
export async function priceSelection(rawSelection: unknown, discountCode?: unknown): Promise<PricedSelection> {
  const prices = await getPrices();
  const parsed = parseSelection(rawSelection, prices);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const venue = await resolveVenue(parsed.selection.venue);
  if (!venue) return { ok: false, error: 'venue_unresolved', status: 400 };
  const quote = computeQuote(parsed.selection, venue, prices);
  const discount =
    typeof discountCode === 'string' ? applyDiscount(quote.total, discountCode, prices.discountCodes) : null;
  const chargedTotal = discount ? discount.discountedTotal : quote.total;
  return {
    ok: true,
    prices,
    selection: parsed.selection,
    quote,
    discount,
    chargedTotal,
    deposit: getDepositAmount(chargedTotal, prices),
  };
}
