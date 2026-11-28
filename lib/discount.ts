// Discount codes for the reservation deposit flow. SERVER ONLY: the codes live
// in the price config (PriceConfig.discountCodes) and must never reach the
// browser. The builder validates a code through POST /api/quote; the payment
// route re-applies it authoritatively (never trust a client-sent amount).

import 'server-only';
import type { DiscountCode } from '@/lib/price-config';

/** Look up an active code (case-insensitive, trimmed). Returns null if unknown/inactive. */
export function lookupDiscount(
  code: string | null | undefined,
  codes: DiscountCode[]
): DiscountCode | null {
  if (!code || typeof code !== 'string') return null;
  const wanted = code.trim().toUpperCase();
  if (!wanted) return null;
  const hit = codes.find((c) => c.active && c.code.trim().toUpperCase() === wanted);
  if (!hit || !Number.isFinite(hit.percent) || hit.percent <= 0 || hit.percent > 100) return null;
  return hit;
}

export interface AppliedDiscount {
  /** Normalised (upper-case) code that was applied. */
  code: string;
  /** Amount subtracted from the original total. */
  discountAmount: number;
  /** Total after the discount. */
  discountedTotal: number;
}

/**
 * Apply a discount code to a total. Returns null if the code is unknown or
 * inactive. Rounds to cents.
 */
export function applyDiscount(
  total: number,
  code: string | null | undefined,
  codes: DiscountCode[]
): AppliedDiscount | null {
  const discount = lookupDiscount(code, codes);
  if (!discount) return null;
  const discountAmount = Math.round(total * (discount.percent / 100) * 100) / 100;
  const discountedTotal = Math.round((total - discountAmount) * 100) / 100;
  return { code: discount.code.trim().toUpperCase(), discountAmount, discountedTotal };
}
