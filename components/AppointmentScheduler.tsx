'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from './LanguageProvider';
import type { Slot } from '@/lib/booking';
import { OFFICE_SCHEDULE } from '@/lib/booking';
import { flow } from './flow/FlowKit';
import MonthCalendar, { localeTag } from './flow/MonthCalendar';

interface Props {
  offerteSummary: string;
}

const AVAILABLE_ON = {
  nl: 'Afspraken op kantoor kunnen op {days}.',
  en: 'Office appointments are possible on {days}.',
  fr: 'Les rendez-vous au bureau sont possibles les {days}.',
} as const;

/** The office weekdays as text, e.g. "dinsdag en woensdag". */
function officeDays(locale: string): string {
  // 2024-01-07 was a Sunday (weekday 0).
  const names = Object.keys(OFFICE_SCHEDULE).map((day) =>
    new Date(2024, 0, 7 + Number(day)).toLocaleDateString(locale, { weekday: 'long' })
  );
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
}

export default function AppointmentScheduler({ offerteSummary }: Props) {
  const { t, lang } = useLanguage();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selected, setSelected] = useState<Slot | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');

  // On mobile the time/contact sections render below the fold; auto-scroll them
  // into view so people don't miss the next step after picking a day/time.
  const timeRef = useRef<HTMLDivElement>(null);
  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedDate) timeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedDate]);

  useEffect(() => {
    if (selected) contactRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selected]);

  useEffect(() => {
    let active = true;
    fetch('/api/appointments/availability')
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setSlots(Array.isArray(d.slots) ? d.slots : []);
      })
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, []);

  // Group slots by date, preserving order.
  const byDate = useMemo(() => {
    const map = new Map<string, Slot[]>();
    (slots ?? []).forEach((s) => {
      const arr = map.get(s.date) ?? [];
      arr.push(s);
      map.set(s.date, arr);
    });
    return map;
  }, [slots]);

  const dates = useMemo(() => Array.from(byDate.keys()), [byDate]);

  const fmtDate = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(localeTag(lang), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

  const submit = async () => {
    if (!selected || !name || !email) return;
    setStatus('submitting');
    try {
      const res = await fetch('/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, startISO: selected.startISO, offerteSummary }),
      });
      if (!res.ok) throw new Error('failed');
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  const notice = 'py-4 text-[16px] leading-relaxed text-[#6c655b]';

  if (status === 'done') {
    return (
      <div className={'border-y border-[#e2d6c0] py-5'}>
        <p className={`mb-1 ${flow.heading}`}>{t('menuBuilder.booking.scheduler.success')}</p>
        <p className={'text-[16px] leading-relaxed text-[#6c655b]'}>{t('menuBuilder.booking.scheduler.successDesc')}</p>
      </div>
    );
  }

  if (loadError) {
    return <p className={notice}>{t('menuBuilder.booking.scheduler.error')}</p>;
  }

  if (slots === null) {
    return <p className={notice}>…</p>;
  }

  if (slots.length === 0) {
    return <p className={notice}>{t('menuBuilder.booking.scheduler.noSlots')}</p>;
  }

  const field =
      'w-full min-h-[52px] rounded-[4px] border border-[#c9b58f] bg-transparent px-4 text-[16px] text-[#1f1f1f] outline-none placeholder:text-[#6c655b] focus:border-[#7d5f31] focus:ring-1 focus:ring-[#7d5f31]';
return (
      <div className="space-y-8">
        <div>
          <p className={`border-b border-[#e2d6c0] pb-3 ${flow.heading}`}>{t('menuBuilder.booking.scheduler.pickDate')}</p>
          <p className={`mb-4 mt-3 ${flow.meta}`}>{AVAILABLE_ON[lang].replace('{days}', officeDays(localeTag(lang)))}</p>
          <MonthCalendar
            selected={selectedDate}
            min={dates[0]}
            max={dates[dates.length - 1]}
            markerId="appointment-date-selected"
            onPick={(d) => {
              setSelectedDate(d);
              setSelected(null);
            }}
            dayState={(d) => (byDate.has(d) ? { highlight: true } : { disabled: true })}
          />
        </div>

        {selectedDate && (
          <div ref={timeRef} className="scroll-mt-24">
            <p className={flow.heading}>{t('menuBuilder.booking.scheduler.pickTime')}</p>
            <p className={`mb-3 mt-1 first-letter:uppercase ${flow.meta}`}>{fmtDate(selectedDate)}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {(byDate.get(selectedDate) ?? []).map((s) => {
                const on = selected?.startISO === s.startISO;
                return (
                  <button
                    key={s.startISO}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected(s)}
                    className={`min-h-[48px] rounded-[4px] border text-[17px] tabular-nums transition-colors ${flow.focus} ${
                      on ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-[#1f1f1f] active:bg-[#efe6d6]'
                    }`}
                  >
                    {s.time}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selected && (
          <div ref={contactRef} className="scroll-mt-24 space-y-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('menuBuilder.booking.form.name')} className={field} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('menuBuilder.booking.form.email')} className={field} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('menuBuilder.booking.form.phone')} className={field} />
            {status === 'error' && (
              <p className="text-[15px] leading-snug text-[#a03c33]">{t('menuBuilder.booking.scheduler.error')}</p>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={!name || !email || status === 'submitting'}
              className={`relative min-h-[56px] w-full rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-6 py-3 text-[16px] font-medium leading-snug text-[#1f1f1f] transition-[opacity,transform] active:scale-[0.98] disabled:opacity-50 ${flow.focus}`}
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
              {status === 'submitting'
                ? t('menuBuilder.booking.form.submitting')
                : t('menuBuilder.booking.scheduler.confirm')}
            </button>
          </div>
        )}
      </div>
    );
}
