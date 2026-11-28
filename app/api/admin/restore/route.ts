import { NextRequest, NextResponse } from 'next/server';
import { jsonError, requireAdmin } from '@/lib/admin-auth';
import { getHistory, restoreVersion } from '@/lib/priceStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Body: { id: string } */
export async function POST(req: NextRequest) {
  const auth = requireAdmin(req, { mutating: true });
  if ('response' in auth) return auth.response;
  let body: { id?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'Ongeldig verzoek.');
  }
  if (typeof body.id !== 'string' || body.id.length > 64) return jsonError(400, 'Ongeldige versie.');
  const result = await restoreVersion(body.id, auth.user);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({ ...result.current, history: await getHistory() }, { headers: { 'Cache-Control': 'no-store' } });
}
