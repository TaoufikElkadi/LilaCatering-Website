import { NextRequest, NextResponse } from 'next/server';
import { jsonError, requireAdmin } from '@/lib/admin-auth';
import { getCurrentPrices, getHistory, savePrices, storeConfigured } from '@/lib/priceStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const current = await getCurrentPrices();
  return NextResponse.json({ ...current, storeConfigured: storeConfigured() }, { headers: noStore });
}

/** Body: { config: PriceConfig, baseVersion: string | null } */
export async function PUT(req: NextRequest) {
  const auth = requireAdmin(req, { mutating: true });
  if ('response' in auth) return auth.response;
  let body: { config?: unknown; baseVersion?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'Ongeldig verzoek.');
  }
  const baseVersion = typeof body.baseVersion === 'string' ? body.baseVersion : body.baseVersion === null ? null : undefined;
  const result = await savePrices(body.config, auth.user, { baseVersion });
  if (!result.ok) return jsonError(result.status, result.error, result.errors ? { errors: result.errors } : undefined);
  return NextResponse.json({ ...result.current, history: await getHistory() }, { headers: noStore });
}
