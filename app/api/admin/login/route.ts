import { NextRequest, NextResponse } from 'next/server';
import { attemptLogin, jsonError, sameOrigin, setSessionCookie } from '@/lib/admin-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return jsonError(403, 'Ongeldige herkomst van het verzoek.');
  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'Ongeldig verzoek.');
  }
  const result = await attemptLogin(req, body?.username, body?.password);
  if (!result.ok) return jsonError(result.status, result.error);
  const res = NextResponse.json({ ok: true, user: result.user }, { headers: { 'Cache-Control': 'no-store' } });
  setSessionCookie(res, result.token);
  return res;
}
