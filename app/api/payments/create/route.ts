import { NextRequest, NextResponse } from 'next/server';
import { createMollieClient } from '@mollie/api-client';
import { todayInZone, OFFICE_TIMEZONE } from '@/lib/booking';
import { generateContractPdf, buildContractBooking } from '@/lib/contractPdf';
import { createContractTransaction, isSignhostConfigured } from '@/lib/signhost';
import { OFFICE_EMAIL } from '@/lib/mailer';
import { contractMenu, contractMenuSplit } from '@/lib/quote';
import { priceSelection } from '@/lib/quote-server';
import { toPublicPrices } from '@/lib/price-config';
import { getTranslation } from '@/utils/translations';
import { cleanLine, cleanText, isValidEmail, isValidPhone, isIsoDate, isHhMm, clientIp, rateLimit, tooManyRequests } from '@/lib/security';
import { signReturn } from '@/lib/gate';
import { getBookingCountsByDate, isCalendarConfigured, BOOKING_CAPACITY_PER_DAY } from '@/lib/appleCalendar';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The customer's service choices, as Dutch labels for the contract. */
function contractService(sel: {
  coffeeLuxe: boolean;
  cookiesLuxe: boolean;
  tableExtras: string[];
  teaShow: string;
  cookieBuffet: boolean;
}) {
  const nl = (key: string, fallback: string) => {
    const v = getTranslation('nl', key);
    return typeof v === 'string' && v ? v : fallback;
  };
  return {
    coffee: sel.coffeeLuxe ? 'Luxe koffie' : 'Standaard koffie',
    cookies: sel.cookiesLuxe ? 'Luxe Marokkaanse koekjes' : "Lila's Moroccan Sweets",
    extras: sel.tableExtras.map((id) => nl(`menuBuilder.extras.items.${id}`, id)),
    teaShow: nl(`menuBuilder.extras.teaShows.${sel.teaShow}`, 'Marokkaanse theeshow'),
    cookieBuffet: sel.cookieBuffet,
  };
}

function isPublicUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname;
    return !(h === 'localhost' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/.test(h));
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.MOLLIE_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'payments_not_configured' }, { status: 503 });
    }

    if (!(await rateLimit('pay:ip', clientIp(request), 10, 3600))) return tooManyRequests();

    const body = await request.json();
    const {
      selection: rawSelection,
      clientTotal,
      eventDate,
      eventType,
      eventStart,
      eventEnd,
      foodTime,
      discountCode,
      customer,
      termsAccepted,
      summary,
      lang,
    } = body as {
      selection?: unknown;
      clientTotal?: number;
      eventDate?: string;
      eventType?: string;
      eventStart?: string;
      eventEnd?: string;
      foodTime?: string;
      discountCode?: string;
      customer?: { name?: string; firstName?: string; lastName?: string; email?: string; phone?: string; address?: string; postcode?: string; city?: string };
      termsAccepted?: boolean;
      summary?: string;
      lang?: string;
    };

    const firstName = cleanLine(customer?.firstName, 60);
    const lastName = cleanLine(customer?.lastName, 80);
    const fullName = cleanLine(customer?.name, 140);
    const email = String(customer?.email ?? '').trim();
    const phone = String(customer?.phone ?? '').trim();
    const address = cleanLine(customer?.address, 120);
    const postcode = cleanLine(customer?.postcode, 12);
    const city = cleanLine(customer?.city, 80);

    // First name, phone and a valid email are all mandatory.
    if (!eventDate || !(firstName || fullName) || !isValidEmail(email) || !isValidPhone(phone)) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
    }
    // Event date: a real YYYY-MM-DD, not in the past, within 3 years. Times HH:MM.
    const today = todayInZone(OFFICE_TIMEZONE);
    const maxDate = `${Number(today.slice(0, 4)) + 3}${today.slice(4)}`;
    if (!isIsoDate(eventDate) || eventDate < today || eventDate > maxDate) {
      return NextResponse.json({ error: 'invalid_date' }, { status: 400 });
    }
    for (const t of [eventStart, eventEnd, foodTime]) {
      if (t && !isHhMm(t)) return NextResponse.json({ error: 'invalid_time' }, { status: 400 });
    }
    if (!(await rateLimit('pay:email', email.toLowerCase(), 3, 86400))) return tooManyRequests();

    // Refuse dates that are already fully booked.
    // Best-effort: if the calendar is unreachable (e.g. expired iCloud app
    // password) the payment still goes through — the office confirms dates anyway.
    if (isCalendarConfigured()) {
      try {
        const day = new Date(`${eventDate}T12:00:00Z`);
        const counts = await getBookingCountsByDate(new Date(day.getTime() - 86400000), new Date(day.getTime() + 86400000));
        if ((counts[eventDate] ?? 0) >= BOOKING_CAPACITY_PER_DAY) {
          return NextResponse.json({ error: 'date_full' }, { status: 409 });
        }
      } catch (e) {
        console.error('[payments/create] capacity check skipped, calendar unavailable:', e);
      }
    }
    const safeEventType = cleanLine(eventType, 80);

    // Recompute the total SERVER-SIDE from the selection with the live prices —
    // never trust a client-sent amount. The venue is re-resolved here too, so
    // transport is priced from server-side coordinates, and the discount code is
    // re-applied against the server's code list (lib/quote-server.ts).
    const priced = await priceSelection(rawSelection, discountCode);
    if (!priced.ok) {
      return NextResponse.json({ error: priced.error }, { status: priced.status });
    }
    const { selection: sel, quote, discount, chargedTotal, deposit, prices } = priced;
    const venue = quote.venue;
    const totalPrice = quote.total;
    console.info('[payments/create] server total', { totalPrice, chargedTotal, deposit, discount: discount?.code ?? null });
    if (typeof clientTotal === 'number' && Math.abs(clientTotal - totalPrice) > 0.5) {
      console.warn('[payments/create] client total differs from server total', { clientTotal, totalPrice });
    }
    const guestCount = sel.guestCount;

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const locale = lang === 'fr' ? 'fr' : lang === 'en' ? 'en' : 'nl';
    // While the coming-soon gate is up, the return URL carries `rt` = a server
    // signature over the payment id (lib/gate.ts), which middleware accepts in
    // place of the preview cookie. The preview token itself never leaves the server.
    const gateOn = process.env.SITE_COMING_SOON !== 'false';
    const previewToken = process.env.SITE_PREVIEW_TOKEN || '';

    // Create the Signhost contract transaction now (generate PDF + upload), but
    // DON'T start it — the webhook starts it on payment success. Never block the
    // payment if Signhost is unconfigured or errors.
    let signhostTransactionId = '';
    if (isSignhostConfigured()) {
      try {
        const booking = buildContractBooking({
          customer: {
            firstName,
            lastName,
            name: fullName || firstName,
            email,
            phone,
            address,
            postcode,
            city,
          },
          eventDateISO: eventDate!,
          eventStart,
          eventEnd,
          foodTime,
          guestCount,
          venue: venue.label || undefined,
          menu: contractMenu(quote.items),
          menuSplit: contractMenuSplit(quote.split, quote.decorationSplit),
          decoration: sel.decoration,
          decorationCost: quote.decoration,
          service: contractService(sel),
          total: chargedTotal,
          deposit,
          prices: toPublicPrices(prices),
          todayISO: todayInZone(OFFICE_TIMEZONE),
        });
        const pdf = await generateContractPdf(booking);
        signhostTransactionId = await createContractTransaction({
          pdf,
          customer: { name: fullName || firstName, email },
          office: { name: 'Lila Catering', email: OFFICE_EMAIL },
          message:
            'Gelieve de overeenkomst voor uw evenement bij Lila Catering digitaal te ondertekenen.',
          postbackUrl: `${baseUrl}/api/signhost/webhook`,
          reference: `${eventDate} ${fullName || firstName}`.slice(0, 100),
        });
      } catch (e) {
        console.error('[payments/create] signhost setup failed (continuing):', e);
      }
    }

    // Separate women/men menu: keep Mollie's ~1 KB metadata small — the counts
    // and the two short id lists (the webhook rebuilds the kitchen lines from
    // them), and the free-text summary shrinks by the same amount.
    const splitMeta = sel.split
      ? {
          split: `${sel.split.women}/${sel.split.men}`,
          mw: sel.split.dishIdsWomen.join(','),
          mm: sel.split.dishIdsMen.join(','),
          // decoration collection id per group ('' = none)
          dw: sel.split.decorationWomen ?? '',
          dm: sel.split.decorationMen ?? '',
        }
      : null;
    const splitMetaLen = splitMeta
      ? splitMeta.split.length + splitMeta.mw.length + splitMeta.mm.length + splitMeta.dw.length + splitMeta.dm.length + 50
      : 0;

    const mollie = createMollieClient({ apiKey });
    const payment = await mollie.payments.create({
      amount: { currency: 'EUR', value: deposit.toFixed(2) },
      description: `Aanbetaling reservering ${eventDate} — Lila Catering`,
      redirectUrl: `${baseUrl}/${locale}?paid=1`,
      // Mollie rejects webhook URLs it can't reach (localhost / LAN), which made
      // checkout impossible in local dev. Locally we skip the webhook: the
      // payment flow works, but no booking/contract is created (that's the
      // webhook's job, which only runs on a public deployment).
      ...(isPublicUrl(baseUrl) ? { webhookUrl: `${baseUrl}/api/payments/webhook` } : {}),
      metadata: {
        kind: 'reservation',
        eventDate,
        eventStart: eventStart ?? '',
        eventEnd: eventEnd ?? '',
        foodTime: foodTime ?? '',
        eventType: safeEventType,
        guestCount,
        totalPrice,
        discountCode: discount ? discount.code : '',
        discountAmount: discount ? discount.discountAmount : 0,
        chargedTotal,
        deposit,
        name: fullName || firstName,
        firstName,
        lastName,
        email,
        phone,
        address,
        postcode,
        city,
        signhostTransactionId,
        termsAccepted: termsAccepted ? 1 : 0,
        // Mollie metadata is capped at ~1 KB; keep the free-text summary short.
        summary: cleanText(summary, Math.max(150, 450 - splitMetaLen)),
        ...(splitMeta ?? {}),
      },
    });

    const checkoutUrl = payment.getCheckoutUrl();
    if (!checkoutUrl) {
      return NextResponse.json({ error: 'no_checkout_url' }, { status: 502 });
    }

    // Put the payment id IN the return URL (via update, now that we have the id)
    // so the confirmation resolves the real status without relying on cookies or
    // sessionStorage — both of which can be dropped on the Mollie round-trip.
    try {
      const rt = gateOn && previewToken ? `&rt=${await signReturn(payment.id, previewToken)}` : '';
      await mollie.payments.update(payment.id, {
        redirectUrl: `${baseUrl}/${locale}?paid=1&pid=${payment.id}${rt}`,
      });
    } catch (e) {
      console.error('[payments/create] redirectUrl update failed (non-fatal):', e);
    }
    // Stash the payment id so the confirmation can look up its status when Mollie
    // redirects back (it doesn't echo the id). Returned in the body too, so the
    // client can keep it in sessionStorage — resilient to cookies being dropped.
    const res = NextResponse.json({ checkoutUrl, paymentId: payment.id });
    res.cookies.set('lila-payment', payment.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60,
    });
    return res;
  } catch (err) {
    console.error('[payments/create]', err);
    return NextResponse.json({ error: 'payment_create_failed' }, { status: 500 });
  }
}
