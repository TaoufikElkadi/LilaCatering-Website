import { NextRequest, NextResponse } from 'next/server';
import { createMollieClient } from '@mollie/api-client';
import { clientIp, rateLimit } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Lightweight status lookup for the confirmation page. The payment id is read
// from the `lila-payment` cookie set at checkout (or an explicit ?id=).
// Returns ONLY status + deposit: payment ids appear in return URLs and browser
// history, so no customer details are exposed here.
export async function GET(req: NextRequest) {
  const apiKey = process.env.MOLLIE_API_KEY;
  const id = req.nextUrl.searchParams.get('id') || req.cookies.get('lila-payment')?.value || '';
  if (!apiKey || !/^tr_[A-Za-z0-9]{5,40}$/.test(id)) return NextResponse.json({ status: 'unknown' });
  if (!(await rateLimit('paystatus:ip', clientIp(req), 60, 600))) {
    return NextResponse.json({ status: 'unknown' }, { status: 429 });
  }
  try {
    const mollie = createMollieClient({ apiKey });
    const p = await mollie.payments.get(id);
    const m = (p.metadata ?? {}) as Record<string, unknown>;
    return NextResponse.json({ status: p.status, deposit: Number(m.deposit ?? 0) });
  } catch {
    return NextResponse.json({ status: 'unknown' });
  }
}
