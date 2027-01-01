import { NextRequest, NextResponse } from 'next/server';
import { createMollieClient } from '@mollie/api-client';
import { isCalendarConfigured } from '@/lib/appleCalendar';
import { appointmentText, bookAppointment, OFFICE_ADDRESS } from '@/lib/office-appointment';
import { sendMail, OFFICE_EMAIL } from '@/lib/mailer';
import { escapeHtml, clientIp, rateLimit, tooManyRequests } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Chooses the office appointment of a PAID reservation that has none yet: the
// time picked at checkout was taken by someone else meanwhile. Name, email and
// phone come from the payment, never from the request.
export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.MOLLIE_API_KEY;
    if (!apiKey || !isCalendarConfigured()) {
      return NextResponse.json({ error: 'calendar_unavailable' }, { status: 503 });
    }
    if (!(await rateLimit('appt:ip', clientIp(request), 10, 3600))) return tooManyRequests();

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const paymentId = String(body.paymentId ?? '');
    const startISO = String(body.startISO ?? '');
    if (!/^tr_[A-Za-z0-9]{5,40}$/.test(paymentId) || !startISO) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
    }

    const payment = await createMollieClient({ apiKey }).payments.get(paymentId).catch(() => null);
    const m = (payment?.metadata ?? {}) as Record<string, unknown>;
    const testAllowed = process.env.MOLLIE_ALLOW_TEST_PAYMENTS === 'true' || process.env.NODE_ENV !== 'production';
    if (!payment || payment.status !== 'paid' || m.kind !== 'reservation' || (payment.mode !== 'live' && !testAllowed)) {
      return NextResponse.json({ error: 'deposit_required' }, { status: 403 });
    }

    const name = String(m.name ?? '');
    const email = String(m.email ?? '');
    const result = await bookAppointment({
      paymentId,
      startISO,
      eventDate: String(m.eventDate ?? ''),
      name,
      email,
      phone: String(m.phone ?? ''),
      summary: String(m.summary ?? ''),
    });
    if (result.state === 'taken') return NextResponse.json({ error: 'slot_unavailable' }, { status: 409 });

    if (result.isNew && result.ics) {
      const when = appointmentText(result.startISO);
      await sendMail({
        to: [email, OFFICE_EMAIL].filter(Boolean),
        subject: `Afspraak Lila Catering: ${when}`,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background:#1f1f1f;padding:20px;text-align:center;">
          <h1 style="color:#C19A5B;margin:0;letter-spacing:2px;">LILA CATERING</h1>
        </div>
        <div style="background:#f7f3ec;padding:30px;color:#1f1f1f;">
          <h2 style="margin-top:0;">Afspraak bevestigd</h2>
          <p>Beste ${escapeHtml(name)},</p>
          <p>Uw afspraak op kantoor is ingepland:</p>
          <p style="font-size:16px;"><strong>${when}</strong><br/>${escapeHtml(OFFICE_ADDRESS)}</p>
          <p>De afspraak vindt u als bijlage om aan uw agenda toe te voegen. Tot snel!</p>
        </div>
      </div>`,
        ics: { content: result.ics, method: 'REQUEST' },
      }).catch((e) => console.error('[book] email failed:', paymentId, e));
    }
    return NextResponse.json({ ok: true, startISO: result.startISO });
  } catch (err) {
    console.error('[book]', err);
    return NextResponse.json({ error: 'booking_failed' }, { status: 500 });
  }
}
