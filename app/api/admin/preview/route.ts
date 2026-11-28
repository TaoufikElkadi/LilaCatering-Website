import { NextRequest, NextResponse } from 'next/server';
import { jsonError, requireAdmin } from '@/lib/admin-auth';
import { getCurrentPrices, getPrices } from '@/lib/priceStore';
import { parsePrices } from '@/lib/price-validate';
import { computeQuote, type QuoteSelection, type ResolvedVenue } from '@/lib/quote';
import { getDepositAmount } from '@/lib/booking';
import { menuItems, type MenuCategory } from '@/data/menuData';
import { PARTNER_VENUES } from '@/lib/venues';
import { getTranslatedMenuItem } from '@/utils/translations';
import type { PriceConfig } from '@/lib/price-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Example event: 100 guests, one included dish per course (hapje, voorgerecht,
// hoofdgerecht), Classic decoration, a partner venue, no extras.
const firstIncluded = (c: MenuCategory) => menuItems.find((i) => i.category === c && i.included && !i.flatFee)!;
const EXAMPLE_DISHES = (['appetizer', 'starter', 'main'] as const).map(firstIncluded).filter(Boolean);
const PARTNER = PARTNER_VENUES[0];

const SELECTION: QuoteSelection = {
  dishIds: EXAMPLE_DISHES.map((d) => d.id),
  guestCount: 100,
  coffeeLuxe: false,
  cookiesLuxe: false,
  tableExtras: [],
  cookieBuffet: false,
  teaShow: 'standard',
  decoration: 'classic',
  venue: { kind: 'partner', name: PARTNER.name },
};
const VENUE: ResolvedVenue = { label: PARTNER.name, isPartner: true, isAmsterdam: false, distanceKm: 0, onRequest: false };

function example(prices: PriceConfig) {
  const q = computeQuote(SELECTION, VENUE, prices);
  return { total: q.total, deposit: getDepositAmount(q.total, prices) };
}

/**
 * Body: { config: PriceConfig } (the draft).
 * Returns the example total with the live prices (`before`), with the draft
 * (`after`), and what the site itself currently serves via getPrices() (`live`).
 */
export async function POST(req: NextRequest) {
  const auth = requireAdmin(req, { mutating: true });
  if ('response' in auth) return auth.response;
  let body: { config?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'Ongeldig verzoek.');
  }
  const draft = parsePrices(body.config);
  if (!draft.ok) return jsonError(400, 'Niet alle velden zijn geldig.', { errors: draft.errors });
  const { config: current } = await getCurrentPrices();
  try {
    return NextResponse.json(
      {
        example: {
          guests: SELECTION.guestCount,
          dishes: EXAMPLE_DISHES.map((d) => getTranslatedMenuItem('nl', d.id)?.name ?? d.name),
          decoration: 'Classic Collection',
          venue: PARTNER.name,
        },
        before: example(current),
        after: example(draft.config),
        live: example(await getPrices()),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[admin/preview] computeQuote failed:', err);
    return jsonError(500, 'Het voorbeeld kon niet worden berekend.');
  }
}
