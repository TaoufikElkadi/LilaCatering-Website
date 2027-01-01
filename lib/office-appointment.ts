// The office appointment that belongs to a reservation. It is chosen before the
// deposit is paid and written to the calendar once the deposit is in.
import 'server-only';
import { createCalendarObject, findAppointmentStart, getBusyRanges } from '@/lib/appleCalendar';
import { buildTimedEventICS } from '@/lib/ics';
import { OFFICE_EMAIL } from '@/lib/mailer';
import { APPOINTMENT_DURATION_MIN, BOOKING_WINDOW_DAYS, OFFICE_TIMEZONE, generateAvailableSlots, type Slot } from '@/lib/booking';

export const OFFICE_ADDRESS = process.env.OFFICE_ADDRESS || 'Lila Catering, Amsterdam';

/** One appointment per payment: the calendar refuses a second object with this uid. */
const uidFor = (paymentId: string) => `lila-appt-${paymentId}`;

/** The slot if it is a real office slot, still free, and before the event; otherwise null. */
export async function findFreeSlot(startISO: string, eventDate: string, leadMs?: number): Promise<Slot | null> {
  const now = new Date();
  const end = new Date(now.getTime() + (BOOKING_WINDOW_DAYS + 2) * 86400000);
  const busy = await getBusyRanges(now, end);
  return generateAvailableSlots(busy, now, leadMs).find((s) => s.startISO === startISO && s.date < eventDate) ?? null;
}

/** Start of the appointment booked for this payment, or null. */
export const getAppointment = (paymentId: string) => findAppointmentStart(uidFor(paymentId));

export interface AppointmentInput {
  paymentId: string;
  startISO: string;
  eventDate: string;
  name: string;
  email: string;
  phone: string;
  summary: string;
}

export type AppointmentResult =
  | { state: 'booked'; startISO: string; isNew: boolean; ics?: string }
  /** Somebody else has this time by now: the customer has to choose another one. */
  | { state: 'taken' };

/** Writes the appointment. Safe to repeat. Throws when the calendar can't be reached. */
export async function bookAppointment(input: AppointmentInput): Promise<AppointmentResult> {
  const existing = await getAppointment(input.paymentId);
  if (existing) return { state: 'booked', startISO: existing, isNew: false };

  // The customer chose this before paying, so the 24-hour lead time was checked then.
  const slot = await findFreeSlot(input.startISO, input.eventDate, 0);
  if (!slot) return { state: 'taken' };

  const uid = uidFor(input.paymentId);
  const start = new Date(slot.startISO);
  const ics = buildTimedEventICS({
    uid,
    start,
    end: new Date(start.getTime() + APPOINTMENT_DURATION_MIN * 60000),
    summary: `Lila Catering <> ${input.name}`,
    description: [
      `Afspraak bij reservering ${input.eventDate} (aanbetaling betaald).`,
      input.summary ? `\nOfferte van de klant:\n${input.summary}` : '',
      '\nContact:',
      input.name,
      `Tel: ${input.phone || '-'}`,
      `E-mail: ${input.email}`,
      `Mollie: ${input.paymentId}`,
    ]
      .filter(Boolean)
      .join('\n'),
    location: OFFICE_ADDRESS,
    organizer: { name: 'Lila Catering', email: OFFICE_EMAIL },
    attendee: { name: input.name, email: input.email },
    method: 'REQUEST',
  });
  if ((await createCalendarObject(uid, ics)) === 'exists') {
    return { state: 'booked', startISO: (await getAppointment(input.paymentId)) ?? slot.startISO, isNew: false };
  }
  return { state: 'booked', startISO: slot.startISO, isNew: true, ics };
}

/** "dinsdag 5 januari 2027, 16:00 uur" */
export function appointmentText(startISO: string): string {
  const d = new Date(startISO);
  const date = d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: OFFICE_TIMEZONE });
  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: OFFICE_TIMEZONE });
  return `${date}, ${time} uur`;
}

