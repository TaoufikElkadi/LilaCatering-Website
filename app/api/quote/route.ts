// POST /api/quote — the builder's live total. The guest multiplier and the
// discount codes stay on the server: the browser sends its selection (and an
// optional discount code) and gets back only the resulting amounts.
//
//   body:     { selection, discountCode? }
//   response: { total, deposit, discount?: { code, amount, discountedTotal } }
//
// `deposit` is on the discounted total when a valid code is given (what the
// payment route would charge). An unknown code yields no `discount`, not an error.

import { NextRequest, NextResponse } from 'next/server';
import { priceSelection } from '@/lib/quote-server';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request);
    if (!(await rateLimit('quote:ip', ip, 600, 600))) return tooManyRequests();

    let body: { selection?: unknown; discountCode?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'bad_json' }, { status: 400 });
    }

    const code = typeof body?.discountCode === 'string' ? body.discountCode.slice(0, 64) : undefined;
    // Discount guesses are throttled much harder than plain re-quotes.
    if (code && code.trim() && !(await rateLimit('quote:code', ip, 20, 600))) return tooManyRequests();

    const priced = await priceSelection(body?.selection, code);
    if (!priced.ok) {
      return NextResponse.json({ error: priced.error }, { status: priced.status });
    }

    const res: {
      total: number;
      deposit: number;
      discount?: { code: string; amount: number; discountedTotal: number };
    } = { total: priced.quote.total, deposit: priced.deposit };
    if (priced.discount) {
      res.discount = {
        code: priced.discount.code,
        amount: priced.discount.discountAmount,
        discountedTotal: priced.discount.discountedTotal,
      };
    }
    return NextResponse.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[api/quote]', err);
    return NextResponse.json({ error: 'quote_failed' }, { status: 500 });
  }
}
