import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, jsonError, sameOrigin } from '@/lib/admin-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return jsonError(403, 'Ongeldige herkomst van het verzoek.');
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  clearSessionCookie(res);
  return res;
}
