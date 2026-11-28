import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getHistory } from '@/lib/priceStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  return NextResponse.json({ history: await getHistory() }, { headers: { 'Cache-Control': 'no-store' } });
}
