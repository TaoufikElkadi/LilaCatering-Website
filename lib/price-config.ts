// The complete, editable price set for Lila Catering. SHARED CONTRACT between
// the pricing engine (lib/pricing.ts, lib/quote.ts), the price store
// (lib/priceStore.ts) and the /admin editor. All amounts are euros, VAT
// INCLUDED (9%). Do not change the shape without updating all three.

import { menuItems } from '@/data/menuData';
import { DECORATION_PRICING, type DecorationId, type DecorationPrice } from '@/lib/decoration';

/** Upper bound for PriceConfig.popularDishIds. */
export const MAX_POPULAR_DISHES = 12;

export interface GuestTier {
  /** Tier applies from this guest count (inclusive) up to the next tier. */
  minGuests: number;
  /** Internal multiplier on the whole menu/service total. SECRET: never sent to the browser. */
  multiplier: number;
}

export interface DiscountCode {
  /** Upper-case code, e.g. "LILA10". */
  code: string;
  /** Percentage off, 0–100. */
  percent: number;
  active: boolean;
}

export interface PriceConfig {
  /** Bump when the shape changes; stored sets with another version are migrated/merged over defaults. */
  schemaVersion: 1;

  // Base & guests
  basePricePerPerson: number;
  minGuests: number;
  guestStep: number;
  /** Sorted ascending by minGuests; first tier's minGuests should be <= minGuests. SECRET. */
  guestTiers: GuestTier[];

  // Dishes: per-person surcharge on top of the base price, keyed by menuData id.
  dishSurcharges: Record<string, number>;
  /** Dishes shown in the builder's "Populair" group (menuData ids, max MAX_POPULAR_DISHES). */
  popularDishIds: string[];
  /**
   * Live display names set on /admin, keyed by menuData id. One name for every
   * language (it replaces the translated name). Absent = the normal name.
   */
  dishNames: Record<string, string>;
  /** Alternative names kept on /admin only (ideas, not live). Never sent to the browser. */
  dishNameDrafts: Record<string, string>;

  // Service & extras
  coffeeLuxePerGuest: number;
  cookiesLuxePerGuest: number;
  tableExtras: {
    macarons: number;
    bonbons: number;
    fekkasGhribia: number;
    mocktailTable: number;
    redVelvet: number;
    harira: number;
    fishSoup: number;
  };
  /** One-time, NOT multiplied. */
  teaShows: { standard: number; jbala: number; chleuh: number };
  /** One-time, NOT multiplied. */
  cookieBuffetFee: number;

  // Decoration: per table. Tables = ceil(guests / guestsPerTable). Added INSIDE the multiplier.
  guestsPerTable: number;
  decorationPerTable: Record<DecorationId, DecorationPrice>;

  // Transport (NOT multiplied)
  transportAmsterdamFlat: number;
  transportPerKm: number;

  // Deposit, VAT, discounts
  /** Fraction, e.g. 0.1 = 10%. */
  depositRate: number;
  depositMinimum: number;
  /** Fraction, e.g. 0.09. Prices are INCLUDING this VAT; used to show the VAT share. */
  vatRate: number;
  discountCodes: DiscountCode[];
}

export type TableExtraId = keyof PriceConfig['tableExtras'];
export type TeaShowId = keyof PriceConfig['teaShows'];

/** Today's prices (as hardcoded before the admin existed). Fallback when the store is empty/unreachable. */
export const DEFAULT_PRICES: PriceConfig = {
  schemaVersion: 1,
  basePricePerPerson: 38.95,
  minGuests: 40,
  guestStep: 10,
  guestTiers: [
    { minGuests: 0, multiplier: 1.4 },
    { minGuests: 100, multiplier: 1.3 },
    { minGuests: 150, multiplier: 1.2 },
    { minGuests: 250, multiplier: 1.0 },
    { minGuests: 510, multiplier: 0.95 },
  ],
  dishSurcharges: Object.fromEntries(menuItems.map((i) => [i.id, i.surcharge])),
  // Empty: the builder's "Populair" group stays hidden until the admin picks dishes.
  popularDishIds: [],
  dishNames: {},
  // Proposed dessert names (2026-11-29), not live yet: shown on /admin only.
  dishNameDrafts: {
    'dessert-1': 'Classic Glacé',
    'dessert-2': 'Signature Glacé',
    'dessert-6': 'Signature Tasting',
    'dessert-3': 'Prestige Coupe',
    'dessert-4': 'Prestige Patisserie',
    'dessert-10': 'Prestige Duo',
    'dessert-5': 'Grand Baba',
    'dessert-8': "Grand M'hencha",
    'dessert-7': 'Grand Dessert Platter',
    'dessert-11': 'Royal Beldi Trio',
    'dessert-9': 'Royal Chocolate Sphère',
  },
  coffeeLuxePerGuest: 4.5,
  cookiesLuxePerGuest: 3,
  tableExtras: {
    macarons: 2,
    bonbons: 1.5,
    fekkasGhribia: 2.5,
    mocktailTable: 3.5,
    redVelvet: 2,
    harira: 3.5,
    fishSoup: 4.5,
  },
  teaShows: { standard: 0, jbala: 450, chleuh: 300 },
  cookieBuffetFee: 250,
  guestsPerTable: 10,
  decorationPerTable: { ...DECORATION_PRICING },
  transportAmsterdamFlat: 150,
  transportPerKm: 3.5,
  depositRate: 0.1,
  depositMinimum: 1000,
  vatRate: 0.09,
  discountCodes: [{ code: 'LILA10', percent: 10, active: true }],
};

/**
 * The subset of prices that may be shown in the browser (menu cards, extras,
 * decoration labels, transport rate). Excludes the guest multiplier tiers,
 * discount codes and the admin-only alternative dish names.
 */
export type PublicPrices = Omit<PriceConfig, 'guestTiers' | 'discountCodes' | 'dishNameDrafts'>;

export function toPublicPrices(c: PriceConfig): PublicPrices {
  const rest: Partial<PriceConfig> = { ...c };
  delete rest.guestTiers;
  delete rest.discountCodes;
  delete rest.dishNameDrafts;
  return rest as PublicPrices;
}
