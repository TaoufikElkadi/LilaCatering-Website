import { NextRequest, NextResponse } from 'next/server';
import { createMollieClient } from '@mollie/api-client';
import { isCalendarConfigured } from '@/lib/appleCalendar';
import { getAppointment } from '@/lib/office-appointment';
import { clientIp, rateLimit } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** How long the webhook gets to write the appointment before the customer is asked to choose again. */
const WEBHOOK_GRACE_MS = 40_000;

// Status lookup for the confirmation. The payment id is read from ?id= or the
// `lila-payment` cookie set at checkout. Payment ids appear in return URLs and
// browser history, so no customer details are exposed here: only the status,
// the deposit, the event date and the time of the office appointment.
//   appointment: 'booked' | 'pending' (being written) | 'needed' (choose a time)
export async function GET(req: NextRequest) {
  const apiKey = process.env.MOLLIE_API_KEY;
  const id = req.nextUrl.searchParams.get('id') || req.cookies.get('lila-payment')?.value || '';
  if (!apiKey || !/^tr_[A-Za-z0-9]{5,40}$/.test(id)) return NextResponse.json({ status: 'unknown' });
  if (!(await rateLimit('paystatus:ip', clientIp(req), 120, 600))) {
    return NextResponse.json({ status: 'unknown' }, { status: 429 });
  }
  try {
    const p = await createMollieClient({ apiKey }).payments.get(id);
    const m = (p.metadata ?? {}) as Record<string, unknown>;
    const base = { status: p.status, paymentId: id, deposit: Number(m.deposit ?? 0), eventDate: String(m.eventDate ?? '') };
    if (p.status !== 'paid' || m.kind !== 'reservation') return NextResponse.json(base);

    const chosen = String(m.appt ?? '');
    // Local development has neither a calendar nor a webhook: show the chosen time.
    if (!isCalendarConfigured() && process.env.NODE_ENV !== 'production') {
      return NextResponse.json({ ...base, appointment: chosen ? 'booked' : 'needed', appointmentISO: chosen });
    }
    try {
      const booked = await getAppointment(id);
      if (booked) return NextResponse.json({ ...base, appointment: 'booked', appointmentISO: booked });
      const waiting = chosen && Date.now() - new Date(p.paidAt ?? 0).getTime() < WEBHOOK_GRACE_MS;
      return NextResponse.json({ ...base, appointment: waiting ? 'pending' : 'needed', appointmentISO: '' });
    } catch (e) {
      console.error('[payments/status] calendar unavailable:', e);
      return NextResponse.json({ ...base, appointment: 'pending', appointmentISO: '' });
    }
  } catch {
    return NextResponse.json({ status: 'unknown' });
  }
}
