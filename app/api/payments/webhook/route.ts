import { NextRequest, NextResponse } from 'next/server';
import { createMollieClient, PaymentStatus } from '@mollie/api-client';
import { createBookingObject, isCalendarConfigured } from '@/lib/appleCalendar';
import { sendMail, OFFICE_EMAIL } from '@/lib/mailer';
import { buildAllDayEventICS } from '@/lib/ics';
import { formatEuro, getDecorationCost, withLivePrice } from '@/lib/pricing';
import { startTransaction, isSignhostConfigured } from '@/lib/signhost';
import { escapeHtml, rateLimit } from '@/lib/security';
import { splitMenuLines } from '@/lib/quote';
import { menuItems } from '@/data/menuData';
import { DECORATION_IDS, type DecorationId } from '@/lib/decoration';
import { getPrices } from '@/lib/priceStore';
import { getTranslation } from '@/utils/translations';
import { appointmentText, bookAppointment, OFFICE_ADDRESS } from '@/lib/office-appointment';
import { signReturn } from '@/lib/gate';

const MENU_BY_ID = new Map(menuItems.map((i) => [i.id, i]));

/** Separate women/men menu from the compact metadata ("60/40" + id lists); null when absent/malformed. */
function splitFromMetadata(m: Record<string, unknown>, guestCount: number, prices: Awaited<ReturnType<typeof getPrices>>) {
  const match = /^(\d{1,4})\/(\d{1,4})$/.exec(String(m.split ?? ''));
  if (!match) return null;
  const women = Number(match[1]);
  const men = Number(match[2]);
  const items = (v: unknown) =>
    String(v ?? '')
      .split(',')
      .map((id) => MENU_BY_ID.get(id.trim()))
      .filter((i): i is NonNullable<typeof i> => !!i)
      .map((i) => withLivePrice(i, prices));
  const lines = splitMenuLines({ women, men, womenItems: items(m.mw), menItems: items(m.mm) }, guestCount);
  const deco = (v: unknown): DecorationId | null =>
    (DECORATION_IDS as readonly string[]).includes(String(v ?? '')) ? (String(v) as DecorationId) : null;
  return { women, men, lines, decorationWomen: deco(m.dw), decorationMen: deco(m.dm) };
}

/** "Vrouwen (60) Flower Collection, 6 tafels × €65,00; Mannen (40) Classic Collection, 4 tafels (inbegrepen)". */
async function splitDecorationLine(s: NonNullable<ReturnType<typeof splitFromMetadata>>): Promise<string> {
  if (!s.decorationWomen && !s.decorationMen) return '';
  const prices = await getPrices();
  const part = (label: string, count: number, id: DecorationId | null) => {
    if (!id) return `${label} (${count}) -`;
    const name = String(getTranslation('nl', `menuBuilder.decoration.collections.${id}.name`) || id);
    const c = getDecorationCost(id, count, prices);
    const price = !c
      ? ''
      : c.perTable === 'included'
      ? `${c.tables} tafels (inbegrepen)`
      : c.perTable === 'onrequest'
      ? `${c.tables} tafels (op aanvraag)`
      : `${c.tables} tafels × ${formatEuro(c.perTable)}`;
    return `${label} (${count}) ${name}${price ? `, ${price}` : ''}`;
  };
  return `Decoratie: ${part('Vrouwen', s.women, s.decorationWomen)}; ${part('Mannen', s.men, s.decorationMen)}`;
}

// Test-mode payments can be "paid" by anyone on Mollie's test checkout, so they
// must never create real bookings/contracts in production. Set
// MOLLIE_ALLOW_TEST_PAYMENTS=true only on environments used for testing.
const ALLOW_TEST = process.env.MOLLIE_ALLOW_TEST_PAYMENTS === 'true' || process.env.NODE_ENV !== 'production';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.MOLLIE_API_KEY;
    if (!apiKey) return NextResponse.json({ ok: true }); // nothing to do

    const form = await request.formData();
    const id = form.get('id') as string | null;
    if (!id || !/^tr_[A-Za-z0-9]{5,40}$/.test(id)) return NextResponse.json({ ok: true });

    // Never trust the posted body: re-fetch the payment from Mollie.
    const mollie = createMollieClient({ apiKey });
    const payment = await mollie.payments.get(id);
    if (payment.status !== PaymentStatus.paid) return NextResponse.json({ ok: true });
    if (payment.mode !== 'live' && !ALLOW_TEST) {
      console.warn('[webhook] ignoring test-mode payment in production:', payment.id);
      return NextResponse.json({ ok: true });
    }

    const m = (payment.metadata ?? {}) as Record<string, unknown>;
    if (m.kind !== 'reservation') return NextResponse.json({ ok: true });
    // The paid amount must be the deposit we asked for.
    if (Math.abs(Number(payment.amount?.value) - Number(m.deposit ?? NaN)) > 0.005) {
      console.warn('[webhook] amount/deposit mismatch, ignoring:', payment.id);
      return NextResponse.json({ ok: true });
    }
    const eventDate = String(m.eventDate ?? '');
    const eventStart = String(m.eventStart ?? '');
    const eventEnd = String(m.eventEnd ?? '');
    const foodTime = String(m.foodTime ?? '');
    const name = String(m.name ?? '');
    const email = String(m.email ?? '');
    const phone = String(m.phone ?? '');
    const address = String(m.address ?? '');
    const postcode = String(m.postcode ?? '');
    const city = String(m.city ?? '');
    const eventType = String(m.eventType ?? '');
    const guestCount = Number(m.guestCount ?? 0);
    const totalPrice = Number(m.totalPrice ?? 0);
    const deposit = Number(m.deposit ?? 0);
    const summary = String(m.summary ?? '');
    const signhostTransactionId = String(m.signhostTransactionId ?? '');
    if (!eventDate) return NextResponse.json({ ok: true });
    const split = splitFromMetadata(m, guestCount, await getPrices());
    let splitDecoration = '';
    if (split) {
      try {
        splitDecoration = await splitDecorationLine(split);
      } catch (e) {
        console.error('[webhook] split decoration line failed (continuing):', e);
      }
    }

    // Deterministic UID → repeated webhook calls won't create duplicate events.
    const uid = `lila-reservation-${payment.id}`;

    // The office appointment chosen with the reservation. Repeating this is
    // harmless, so it also runs on retries where the rest is already done.
    let appointment: Awaited<ReturnType<typeof bookAppointment>> | null = null;
    let appointmentFailed = false;
    const chosenTime = String(m.appt ?? '');
    if (chosenTime && isCalendarConfigured()) {
      try {
        appointment = await bookAppointment({ paymentId: payment.id, startISO: chosenTime, eventDate, name, email, phone, summary });
        if (appointment.state === 'taken') console.warn('[webhook] appointment time taken meanwhile, customer must choose again:', payment.id);
      } catch (e) {
        appointmentFailed = true;
        console.error('[webhook] APPOINTMENT WRITE FAILED, Mollie will retry:', payment.id, chosenTime, e);
      }
    }
    const appointmentLine =
      appointment?.state === 'booked'
        ? `Afspraak op kantoor: ${appointmentText(appointment.startISO)}`
        : appointment?.state === 'taken'
        ? 'Afspraak op kantoor: NOG TE KIEZEN (gekozen tijd was net bezet)'
        : chosenTime
        ? `Afspraak op kantoor: ${appointmentText(chosenTime)} (nog niet in de agenda gezet)`
        : '';
    // 500 makes Mollie call again, until the appointment is in the calendar.
    const done = () =>
      appointmentFailed
        ? NextResponse.json({ error: 'appointment_pending' }, { status: 500 })
        : NextResponse.json({ ok: true });

    if (isCalendarConfigured()) {
      const description = [
        `GERESERVEERD via website (aanbetaling betaald).`,
        `Klant: ${name}`,
        (address || postcode || city) ? `Adres: ${[address, [postcode, city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}` : '',
        `E-mail: ${email}`,
        `Telefoon: ${phone || '-'}`,
        `Type: ${eventType || '-'}`,
        split
          ? `Aantal gasten: ${guestCount} (${split.women} vrouwen / ${split.men} mannen) — apart menu`
          : `Aantal gasten: ${guestCount}`,
        split && split.lines.length ? `Menu per groep:\n${split.lines.join('\n')}` : '',
        splitDecoration,
        (eventStart || foodTime || eventEnd)
          ? `Tijden: ${[eventStart && `aanvang ${eventStart}`, foodTime && `serveren ${foodTime}`, eventEnd && `einde ${eventEnd}`].filter(Boolean).join(' · ')}`
          : '',
        appointmentLine,
        `Geschat totaal: ${formatEuro(totalPrice)}`,
        `Aanbetaling: ${formatEuro(deposit)} (betaald)`,
        `Mollie: ${payment.id}`,
        '',
        summary ? `Offerte:\n${summary}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const ics = buildAllDayEventICS({
        uid,
        date: eventDate,
        summary: `GERESERVEERD — ${name}${eventType ? ` (${eventType})` : ''} · ${guestCount}p`,
        description,
        organizer: { name: 'Lila Catering', email: OFFICE_EMAIL },
      });
      // Idempotency gate: the deterministic uid already exists on a replay, so
      // nothing below (contract, emails) runs twice. Other failures throw, and
      // the 500 makes Mollie retry later.
      let written: 'created' | 'exists' | 'failed';
      try {
        written = await createBookingObject(uid, ics);
      } catch (e) {
        // Calendar down (e.g. expired iCloud app password): don't block the
        // contract/emails — log loudly so the office books it by hand.
        console.error('[webhook] CALENDAR WRITE FAILED — book manually:', payment.id, eventDate, name, e);
        written = 'failed';
      }
      if (written === 'exists') return done();
      // Also counted on the first success, so a retry after a calendar failure
      // doesn't send the contract and the emails twice.
      if (!(await rateLimit('webhook:processed', payment.id, 1, 365 * 86400))) return done();
    } else if (!(await rateLimit('webhook:processed', payment.id, 1, 365 * 86400))) {
      return NextResponse.json({ ok: true }); // no calendar: best-effort once-only guard
    }

    // Kick off the contract signing: payment is in, so email the customer the
    // Signhost contract. Best-effort — never break the confirmation flow.
    if (signhostTransactionId && isSignhostConfigured()) {
      try {
        await startTransaction(signhostTransactionId);
      } catch (e) {
        console.error('[webhook] signhost start failed:', e);
      }
    }

    // Time taken meanwhile: a link back to the confirmation, where a new one can be chosen.
    let chooseAgain = '';
    if (appointment?.state === 'taken') {
      const base = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
      const lang = ['en', 'fr'].includes(String(m.lang)) ? String(m.lang) : 'nl';
      const token = process.env.SITE_COMING_SOON !== 'false' ? process.env.SITE_PREVIEW_TOKEN || '' : '';
      chooseAgain = `${base}/${lang}?paid=1&pid=${payment.id}${token ? `&rt=${await signReturn(payment.id, token)}` : ''}`;
    }
    const appointmentHtml =
      appointment?.state === 'booked'
        ? `<p>Uw afspraak op kantoor: <strong>${appointmentText(appointment.startISO)}</strong><br/>${escapeHtml(OFFICE_ADDRESS)}</p>`
        : chooseAgain
        ? `<p>De tijd die u koos voor de afspraak op kantoor is net door iemand anders geboekt. <a href="${escapeHtml(chooseAgain)}">Kies hier een nieuwe tijd</a>.</p>`
        : '';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background:#1f1f1f;padding:20px;text-align:center;">
          <h1 style="color:#C19A5B;margin:0;letter-spacing:2px;">LILA CATERING</h1>
        </div>
        <div style="background:#f7f3ec;padding:30px;color:#1f1f1f;">
          <h2 style="margin-top:0;">Reservering bevestigd</h2>
          <p>Beste ${escapeHtml(name)},</p>
          <p>Bedankt! Uw datum <strong>${escapeHtml(eventDate)}</strong> is gereserveerd en uw aanbetaling van
          <strong>${formatEuro(deposit)}</strong> is ontvangen.</p>
          ${appointmentHtml}
          <p>Geschat totaal: ${formatEuro(totalPrice)} · ${guestCount} gasten${eventType ? ` · ${escapeHtml(eventType)}` : ''}.</p>
          <p>We nemen binnenkort contact met u op om alle details af te stemmen.</p>
        </div>
      </div>`;

    try {
      await sendMail({
        to: [email, OFFICE_EMAIL].filter(Boolean),
        subject: `Reservering bevestigd — ${eventDate} (Lila Catering)`,
        html,
        ...(appointment?.state === 'booked' && appointment.ics ? { ics: { content: appointment.ics, method: 'REQUEST' as const } } : {}),
      });
    } catch (e) {
      console.error('[webhook] confirmation email failed:', payment.id, e);
    }

    return done();
  } catch (err) {
    console.error('[payments/webhook]', err);
    // 500 → Mollie retries (calendar/network hiccups). Replays are safe: the
    // calendar write above is the idempotency gate.
    return NextResponse.json({ error: 'webhook_failed' }, { status: 500 });
  }
}
