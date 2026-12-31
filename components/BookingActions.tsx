'use client';

import { useState } from 'react';
import { CalendarCheck, CreditCard, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { formatEuro } from '@/lib/pricing';
import AppointmentScheduler from './AppointmentScheduler';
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
  /** Set when the customer just returned from a successful/attempted payment. */
  paid?: { status?: string; deposit?: number } | null;
}

const localeTag = (lang: string) => (lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US');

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
  paid,
}: Props) {
  const { t, lang } = useLanguage();
  const pt = usePriceText();
  const [mode, setMode] = useState<'choose' | 'reserve' | 'appointment'>('choose');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postcode, setPostcode] = useState('');
  const [city, setCity] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error' | 'unavailable'>('idle');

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
  const canSubmit =
    firstName.trim() !== '' &&
    phone.trim() !== '' &&
    emailValid &&
    address.trim() !== '' &&
    postcode.trim() !== '' &&
    city.trim() !== '' &&
    termsAccepted;

  const startPayment = async () => {
    if (!canSubmit) return;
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
      if (res.status === 503) {
        setStatus('unavailable');
        return;
      }
      const data = await res.json();
      if (data.checkoutUrl) {
        // Keep the payment id in sessionStorage (survives the Mollie round-trip
        // even if cookies are dropped) so the return can show the real status.
        try {
          if (data.paymentId) sessionStorage.setItem('lila-payment-id', data.paymentId);
        } catch {
          /* storage unavailable — status falls back to the cookie */
        }
        window.location.href = data.checkoutUrl;
        return;
      }
      setStatus('error');
    } catch {
      setStatus('error');
    }
  };

  // Payment-return phase (Mollie redirects back for every outcome, so map it).
  // 'unknown' means we couldn't resolve the status — treat it as "processing",
  // NOT failed, since the webhook is the source of truth and a real success must
  // never be shown as a failure.
  const paidPhase: 'paid' | 'pending' | 'failed' | null = !paid
    ? null
    : !paid.status || paid.status === 'unknown'
      ? 'pending'
      : paid.status === 'paid' || paid.status === 'authorized'
        ? 'paid'
        : paid.status === 'open' || paid.status === 'pending'
          ? 'pending'
          : 'failed';

  const lockedDate = eventDate
    ? new Date(`${eventDate}T00:00:00`).toLocaleDateString(localeTag(lang), {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const paidDeposit = paid?.deposit && paid.deposit > 0 ? paid.deposit : deposit;

  const field = 'min-h-[52px] rounded-[4px] border border-[#c9b58f] bg-transparent px-4 text-[16px] text-[#1f1f1f] outline-none placeholder:text-[#6c655b] focus:border-[#7d5f31] focus:ring-1 focus:ring-[#7d5f31]';
  const errorText = 'text-[15px] leading-snug text-[#a03c33]';
  const backButton = (
    <button
      type="button"
      onClick={() => setMode('choose')}
      className={`-ml-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] pr-2 text-[16px] text-[#7d5f31] ${flow.focus}`}
    >
      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      {t('menuBuilder.booking.back')}
    </button>
  );

  // Confirmed / processing: show a locked-in banner + the appointment scheduler.
  if (paidPhase === 'paid' || paidPhase === 'pending') {
    const ok = paidPhase === 'paid';
    return (
        <div className="mt-10">
          <span
            className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full border ${
              ok ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-[#7d5f31]'
            }`}
          >
            <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <h3 className="font-serif text-[26px] leading-tight text-[#1f1f1f]">
            {ok ? t('menuBuilder.booking.paid.successTitle') : t('menuBuilder.booking.paid.pendingTitle')}
          </h3>
          {ok && lockedDate && (
            <div className="mt-5 border-y border-[#e2d6c0] py-4">
              <p className={flow.meta}>{t('menuBuilder.booking.paid.dateLocked')}</p>
              <p className={`mt-0.5 ${flow.name}`}>{lockedDate}</p>
              <p className={`mt-1 ${flow.price}`}>
                {t('menuBuilder.booking.paid.depositReceived')} {formatEuro(paidDeposit)}
              </p>
            </div>
          )}
          <p className={`mt-4 ${flow.body}`}>
            {ok ? t('menuBuilder.booking.paid.body') : t('menuBuilder.booking.paid.pendingBody')}
          </p>

          <div className="mt-8 border-t border-[#e2d6c0] pt-7">
            <h4 className={flow.heading}>{t('menuBuilder.booking.paid.scheduleTitle')}</h4>
            <p className="mb-6 mt-1 text-[16px] leading-relaxed text-[#6c655b]">
              {t('menuBuilder.booking.paid.scheduleSubtitle')}
            </p>
            <AppointmentScheduler offerteSummary={offerteSummary} />
          </div>
        </div>
      );
}

  return (
    <div className={'mt-10'}>
      <div className={'mb-4'}>
        <h3 className={flow.heading}>
          {t('menuBuilder.booking.sectionTitle')}
        </h3>
        <p className={'mt-1 text-[16px] leading-relaxed text-[#6c655b]'}>
          {t('menuBuilder.booking.sectionSubtitle')}
        </p>
      </div>

      {paidPhase === 'failed' && (
        <div className={'border-t border-[#d9a89f] py-4'}>
          <p className={'text-[16px] font-medium text-[#a03c33]'}>{t('menuBuilder.booking.paid.failedTitle')}</p>
          <p className={'mt-1 text-[15px] leading-relaxed text-[#6c655b]'}>{t('menuBuilder.booking.paid.failedBody')}</p>
        </div>
      )}

      {mode === 'choose' && (
        <div className="border-t border-[#e2d6c0]">
          {[
            {
              id: 'reserve' as const,
              Icon: CreditCard,
              note: `${pt('menuBuilder.booking.reserve.depositNote')} · ${formatEuro(deposit)}`,
            },
            { id: 'appointment' as const, Icon: CalendarCheck, note: t('menuBuilder.booking.appointment.openButton') },
          ].map(({ id, Icon, note }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`flex w-full items-center gap-4 py-5 text-left transition-colors active:bg-[#efe6d6] ${flow.row} ${flow.focus}`}
            >
              <Icon className="h-6 w-6 shrink-0 self-start text-[#7d5f31]" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={`block ${flow.name}`}>{t(`menuBuilder.booking.${id}.title`)}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-[#6c655b]">{t(`menuBuilder.booking.${id}.desc`)}</span>
                <span className={`mt-1.5 block ${flow.price}`}>{note}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#7d5f31]" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      

      {mode === 'reserve' && (
        <div className={'space-y-3'}>
          {(
            backButton
          )}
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
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={`${t('menuBuilder.booking.form.address')} *`} autoComplete="street-address"
            className={`w-full ${field}`} />
          <div className="flex gap-2">
            <input value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder={`${t('menuBuilder.booking.form.postcode')} *`} autoComplete="postal-code"
              className={`w-1/3 ${field}`} />
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder={`${t('menuBuilder.booking.form.city')} *`} autoComplete="address-level2"
              className={`flex-1 ${'min-w-0 '}${field}`} />
          </div>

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

          {status === 'unavailable' && (
            <p className={flow.meta}>{t('menuBuilder.booking.reserve.notConfigured')}</p>
          )}
          {status === 'error' && <p className={errorText}>{t('menuBuilder.booking.scheduler.error')}</p>}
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
        </div>
      )}

      {mode === 'appointment' && (
        <div className={undefined}>
          {(
            backButton
          )}
          <AppointmentScheduler offerteSummary={offerteSummary} />
        </div>
      )}
    </div>
  );
}
