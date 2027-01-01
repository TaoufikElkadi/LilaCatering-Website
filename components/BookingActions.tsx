'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { formatEuro } from '@/lib/pricing';
import AppointmentPicker, { slotText } from './AppointmentPicker';
import { readContact, saveContact, savePayment } from '@/lib/builder-draft';
import { usePriceText } from './PricesProvider';
import { FlowBox, flow } from './flow/FlowKit';

/** A discount code the server accepted for a given total (codes never reach the browser). */
interface AppliedDiscount {
  code: string;
  discountAmount: number;
  discountedTotal: number;
  /** Deposit on the discounted total, as the server computed it. */
  deposit: number;
  /** The undiscounted total this was computed for; stale once the total changes. */
  forTotal: number;
}

interface Props {
  /** Server-computed total (POST /api/quote). */
  totalPrice: number;
  /** Server-computed deposit on that total. */
  deposit: number;
  eventDate: string;
  eventType: string;
  guestCount: number;
  eventStart?: string;
  eventEnd?: string;
  foodTime?: string;
  offerteSummary: string;
  /** The builder selection; the server recomputes the total from this. */
  quoteSelection: unknown;
  /** The last payment attempt was cancelled, refused or expired. */
  paymentFailed?: boolean;
  /** Opens the date step, when the chosen event date turns out to be full. */
  onChangeDate: () => void;
}


type PayError = 'error' | 'unavailable' | 'dateFull' | 'slotTaken' | 'calendar' | 'tooMany';
/** Server answer → what to tell the customer. */
const PAY_ERRORS: Record<string, PayError> = {
  payments_not_configured: 'unavailable',
  calendar_unavailable: 'calendar',
  date_full: 'dateFull',
  slot_unavailable: 'slotTaken',
  rate_limited: 'tooMany',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function BookingActions({
  totalPrice,
  deposit: baseDeposit,
  eventDate,
  eventType,
  guestCount,
  eventStart,
  eventEnd,
  foodTime,
  offerteSummary,
  quoteSelection,
  paymentFailed,
  onChangeDate,
}: Props) {
  const { t, lang } = useLanguage();
  const pt = usePriceText();
  const [saved] = useState(readContact);
  const [firstName, setFirstName] = useState(saved?.firstName ?? '');
  const [lastName, setLastName] = useState(saved?.lastName ?? '');
  const [email, setEmail] = useState(saved?.email ?? '');
  const [phone, setPhone] = useState(saved?.phone ?? '');
  const [address, setAddress] = useState(saved?.address ?? '');
  const [postcode, setPostcode] = useState(saved?.postcode ?? '');
  const [city, setCity] = useState(saved?.city ?? '');
  const [slotISO, setSlotISO] = useState(saved?.slotISO ?? '');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'submitting' | PayError>('idle');

  useEffect(() => {
    saveContact({ firstName, lastName, email, phone, address, postcode, city, slotISO });
  }, [firstName, lastName, email, phone, address, postcode, city, slotISO]);

  // Browser Back from the payment page can bring this page back as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setStatus('idle');
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  // Discount code: validated by the server (POST /api/quote) — the codes never
  // ship to the browser — and re-applied server-side again before charging.
  const [discountCode, setDiscountCode] = useState('');
  const [appliedRaw, setApplied] = useState<AppliedDiscount | null>(null);
  const [discountError, setDiscountError] = useState(false);
  const [checkingCode, setCheckingCode] = useState(false);
  // A discount computed for another total (the selection changed) no longer applies.
  const applied = appliedRaw && appliedRaw.forTotal === totalPrice ? appliedRaw : null;

  const effectiveTotal = applied ? applied.discountedTotal : totalPrice;
  const deposit = applied ? applied.deposit : baseDeposit;

  const applyCode = async () => {
    const code = discountCode.trim();
    if (!code || checkingCode) return;
    setCheckingCode(true);
    try {
      const res = await fetch('/api/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selection: quoteSelection, discountCode: code }),
      });
      const data = res.ok ? await res.json() : null;
      if (data?.discount) {
        setApplied({
          code: data.discount.code,
          discountAmount: data.discount.amount,
          discountedTotal: data.discount.discountedTotal,
          deposit: data.deposit,
          forTotal: data.total,
        });
        setDiscountError(false);
      } else {
        setApplied(null);
        setDiscountError(true);
      }
    } catch {
      setApplied(null);
      setDiscountError(true);
    } finally {
      setCheckingCode(false);
    }
  };

  // Contact + address details are required; the email must be well-formed.
  const emailValid = EMAIL_RE.test(email.trim());
  const phoneValid = phone.replace(/\D/g, '').length >= 6 && /^[0-9+\-() ]+$/.test(phone.trim());
  const detailsDone =
    firstName.trim() !== '' && phoneValid && emailValid && address.trim() !== '' && postcode.trim() !== '' && city.trim() !== '';
  const canSubmit = slotISO !== '' && detailsDone && termsAccepted;
  // What is still needed, named under the button while it is disabled.
  const missing = !slotISO ? 'appointment' : !detailsDone ? 'details' : !termsAccepted ? 'terms' : null;

  const startPayment = async () => {
    if (!canSubmit || status === 'submitting') return;
    setStatus('submitting');
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    try {
      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selection: quoteSelection,
          // Preview only: the server recomputes the real total from `selection`.
          clientTotal: totalPrice,
          eventDate,
          eventType,
          guestCount,
          eventStart,
          eventEnd,
          foodTime,
          discountCode: applied?.code,
          appointmentISO: slotISO,
          customer: {
            name: fullName,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            address: address.trim(),
            postcode: postcode.trim(),
            city: city.trim(),
          },
          termsAccepted,
          summary: offerteSummary,
          lang,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.checkoutUrl) {
        // Remembered so the reservation is found again, whichever way the customer returns.
        if (data.paymentId) savePayment(data.paymentId);
        window.location.href = data.checkoutUrl;
        return;
      }
      const reason = PAY_ERRORS[data.error] ?? 'error';
      if (reason === 'slotTaken') setSlotISO('');
      setStatus(reason);
    } catch {
      setStatus('error');
    }
  };

  const field = 'min-h-[52px] rounded-[4px] border border-[#c9b58f] bg-transparent px-4 text-[16px] text-[#1f1f1f] outline-none placeholder:text-[#6c655b] focus:border-[#7d5f31] focus:ring-1 focus:ring-[#7d5f31]';
  const errorText = 'text-[15px] leading-snug text-[#a03c33]';
  const part = (n: number, title: string, done: boolean, body: ReactNode) => (
    <section className="border-t border-[#e2d6c0] py-6">
      <h4 className={`flex items-center gap-3 ${flow.name}`}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[15px] ${
            done ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-[#7d5f31]'
          }`}
        >
          {done ? <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /> : n}
        </span>
        {title}
      </h4>
      {body}
    </section>
  );

  return (
    <div className="mt-10">
      <div className="mb-6">
        <h3 className={flow.heading}>{t('menuBuilder.booking.sectionTitle')}</h3>
        <p className="mt-1 text-[16px] leading-relaxed text-[#6c655b]">{t('menuBuilder.booking.sectionSubtitle')}</p>
      </div>

      {paymentFailed && status === 'idle' && (
        <div role="alert" className="border-t border-[#d9a89f] py-4">
          <p className="text-[16px] font-medium text-[#a03c33]">{t('menuBuilder.booking.paid.failedTitle')}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-[#6c655b]">{t('menuBuilder.booking.paid.failedBody')}</p>
        </div>
      )}

      {part(1, t('menuBuilder.booking.parts.appointment'), slotISO !== '', (
        <AppointmentPicker value={slotISO} onChange={setSlotISO} eventDate={eventDate} />
      ))}

      {part(2, t('menuBuilder.booking.parts.details'), detailsDone, (
        <div className="space-y-3 pt-3">
          <p className={flow.meta}>{t('menuBuilder.booking.form.requiredNote')}</p>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={`${t('menuBuilder.booking.form.firstName')} *`} autoComplete="given-name"
            className={`w-full ${field}`} />
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t('menuBuilder.booking.form.lastName')} autoComplete="family-name"
            className={`w-full ${field}`} />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={`${t('menuBuilder.booking.form.email')} *`} autoComplete="email"
            className={`w-full ${field}`} />
          {email.trim() !== '' && !emailValid && (
            <p className={errorText}>{t('menuBuilder.booking.form.emailInvalid')}</p>
          )}
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={`${t('menuBuilder.booking.form.phone')} *`} autoComplete="tel"
            className={`w-full ${field}`} />
          {phone.trim() !== '' && !phoneValid && (
            <p className={errorText}>{t('menuBuilder.booking.form.phoneInvalid')}</p>
          )}
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={`${t('menuBuilder.booking.form.address')} *`} autoComplete="street-address"
            className={`w-full ${field}`} />
          <div className="flex gap-2">
            <input value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder={`${t('menuBuilder.booking.form.postcode')} *`} autoComplete="postal-code"
              className={`w-1/3 ${field}`} />
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder={`${t('menuBuilder.booking.form.city')} *`} autoComplete="address-level2"
              className={`flex-1 ${'min-w-0 '}${field}`} />
          </div>
        </div>
      ))}

      {part(3, t('menuBuilder.booking.parts.deposit'), false, (
        <div className="space-y-3 pt-3">
          <p className={'pb-1 text-[16px] leading-relaxed text-[#6c655b]'}>
            {pt('menuBuilder.booking.reserve.depositNote')}: <strong className="text-[#1f1f1f]">{formatEuro(deposit)}</strong>{' '}
            ({t('menuBuilder.review.estimatedTotal')}:{' '}
            {applied ? (
              <>
                <span className={'line-through text-[#6c655b]'}>{formatEuro(totalPrice)}</span>{' '}
                <span className="text-[#1f1f1f]">{formatEuro(effectiveTotal)}</span>
              </>
            ) : (
              formatEuro(totalPrice)
            )}
            )
          </p>
          {/* Discount code */}
          <div className="flex gap-2">
            <input
              value={discountCode}
              onChange={(e) => { setDiscountCode(e.target.value); setDiscountError(false); }}
              placeholder={t('menuBuilder.booking.form.discountPlaceholder')}
              className={
                `min-w-0 flex-1 ${field}`
              }
            />
            <button
              type="button"
              onClick={applyCode}
              disabled={discountCode.trim() === '' || checkingCode}
              className={
                `shrink-0 rounded-[4px] border border-[#c9b58f] px-4 text-[16px] text-[#1f1f1f] disabled:opacity-50 ${flow.focus}`
              }
            >
              {t('menuBuilder.booking.form.discountApply')}
            </button>
          </div>
          {applied && (
            <p className={'text-[15px] leading-snug text-[#2f6b42]'}>
              {t('menuBuilder.booking.form.discountApplied')} {applied.code} · −{formatEuro(applied.discountAmount)}
            </p>
          )}
          {discountError && (
            <p className={errorText}>{t('menuBuilder.booking.form.discountInvalid')}</p>
          )}

          {/* Algemene voorwaarden — required before paying */}
          {(
            <label className="relative flex min-h-[48px] cursor-pointer select-none items-start gap-3 rounded-[3px] py-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#9E7F57]">
              <input type="checkbox" checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="sr-only" />
              <FlowBox on={termsAccepted} />
              <span className="text-[15px] leading-snug text-[#1f1f1f]">{t('menuBuilder.booking.form.terms')}</span>
            </label>
          )}

          {status !== 'idle' && status !== 'submitting' && (
            <div role="alert">
              <p className={errorText}>
                {status === 'error'
                  ? t('menuBuilder.booking.scheduler.error')
                  : status === 'unavailable'
                  ? t('menuBuilder.booking.reserve.notConfigured')
                  : t(`menuBuilder.booking.errors.${status}`)}
              </p>
              {status === 'dateFull' && (
                <button type="button" onClick={onChangeDate} className={`min-h-11 text-[16px] text-[#7d5f31] underline decoration-[#c9b58f] underline-offset-4 ${flow.focus}`}>
                  {t('menuBuilder.booking.errors.chooseDate')}
                </button>
              )}
            </div>
          )}
          <button
            onClick={startPayment}
            disabled={!canSubmit || status === 'submitting'}
            className={
              `relative w-full min-h-[56px] rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-6 py-3 text-[16px] font-medium leading-snug text-[#1f1f1f] transition-[opacity,transform] active:scale-[0.98] disabled:opacity-50 ${flow.focus}`
            }
          >
            <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
            {status === 'submitting'
              ? t('menuBuilder.booking.form.submitting')
              : `${t('menuBuilder.booking.reserve.payButton')} ${formatEuro(deposit)}`}
          </button>
          {missing && <p className={`text-center ${flow.meta}`}>{t(`menuBuilder.booking.missing.${missing}`)}</p>}
        </div>
      ))}
    </div>
  );
}

const localeTag = (lang: string) => (lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US');

export interface PaymentInfo {
  status?: string;
  paymentId?: string;
  deposit?: number;
  eventDate?: string;
  appointment?: 'booked' | 'pending' | 'needed';
  appointmentISO?: string;
}

/** After the payment: date fixed, deposit received, and the office appointment. */
export function ReservationStatus({
  info,
  eventDate,
  onAppointment,
  onStartOver,
}: {
  info: PaymentInfo | null;
  /** From the saved menu, for when the server has not answered yet. */
  eventDate: string;
  onAppointment: (startISO: string) => void;
  onStartOver: () => void;
}) {
  const { t, lang } = useLanguage();
  const [slotISO, setSlotISO] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error' | 'slotTaken'>('idle');
  const ok = info?.status === 'paid' || info?.status === 'authorized';
  const date = info?.eventDate || eventDate;
  const needsTime = ok && info?.appointment === 'needed';
  const complete = ok && info?.appointment === 'booked';

  const confirm = async () => {
    if (!slotISO || status === 'submitting') return;
    setStatus('submitting');
    try {
      const res = await fetch('/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: info?.paymentId, startISO: slotISO }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.startISO) return onAppointment(data.startISO);
      if (data.error === 'slot_unavailable') {
        setSlotISO('');
        return setStatus('slotTaken');
      }
      setStatus('error');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="mt-10" aria-live="polite">
      <span
        className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full border ${
          complete ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-[#7d5f31]'
        }`}
      >
        <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <h3 className="font-serif text-[26px] leading-tight text-[#1f1f1f]">
        {t(`menuBuilder.booking.paid.${!ok ? 'pendingTitle' : needsTime ? 'timeTitle' : 'successTitle'}`)}
      </h3>
      {ok && (
        <div className="mt-5 space-y-4 border-y border-[#e2d6c0] py-4">
          {date && (
            <div>
              <p className={flow.meta}>{t('menuBuilder.booking.paid.dateLocked')}</p>
              <p className={`mt-0.5 first-letter:uppercase ${flow.name}`}>
                {new Date(`${date}T00:00:00`).toLocaleDateString(localeTag(lang), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            </div>
          )}
          {!!info?.deposit && (
            <p className={flow.price}>
              {t('menuBuilder.booking.paid.depositReceived')} {formatEuro(info.deposit)}
            </p>
          )}
          {!needsTime && (
            <div>
              <p className={flow.meta}>{t('menuBuilder.booking.paid.appointment')}</p>
              <p className={`mt-0.5 first-letter:uppercase ${flow.name}`}>
                {complete && info?.appointmentISO ? slotText(info.appointmentISO, lang) : t('menuBuilder.booking.paid.appointmentPending')}
              </p>
            </div>
          )}
        </div>
      )}
      <p className={`mt-4 ${flow.body}`}>
        {t(`menuBuilder.booking.paid.${!ok ? 'pendingBody' : needsTime ? 'timeBody' : 'body'}`)}
      </p>

      {needsTime && (
        <div className="mt-6 border-t border-[#e2d6c0] pt-5">
          <h4 className={flow.heading}>{t('menuBuilder.booking.parts.appointment')}</h4>
          <AppointmentPicker value={slotISO} onChange={setSlotISO} eventDate={date} />
          {(status === 'error' || status === 'slotTaken') && (
            <p role="alert" className="mt-3 text-[15px] leading-snug text-[#a03c33]">
              {t(status === 'error' ? 'menuBuilder.booking.scheduler.error' : 'menuBuilder.booking.errors.slotTaken')}
            </p>
          )}
          <button
            type="button"
            onClick={confirm}
            disabled={!slotISO || status === 'submitting'}
            className={`relative mt-5 min-h-[56px] w-full rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-6 py-3 text-[16px] font-medium leading-snug text-[#1f1f1f] transition-[opacity,transform] active:scale-[0.98] disabled:opacity-50 ${flow.focus}`}
          >
            <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
            {t(status === 'submitting' ? 'menuBuilder.booking.form.submitting' : 'menuBuilder.booking.scheduler.confirm')}
          </button>
        </div>
      )}

      {complete && (
        <button type="button" onClick={onStartOver} className={`mt-6 min-h-11 text-[16px] text-[#7d5f31] underline decoration-[#c9b58f] underline-offset-4 ${flow.focus}`}>
          {t('menuBuilder.booking.paid.startOver')}
        </button>
      )}
    </div>
  );
}
