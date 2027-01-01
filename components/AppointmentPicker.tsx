'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from './LanguageProvider';
import type { Slot } from '@/lib/booking';
import { OFFICE_SCHEDULE, OFFICE_TIMEZONE } from '@/lib/booking';
import { flow } from './flow/FlowKit';
import MonthCalendar, { localeTag } from './flow/MonthCalendar';

interface Props {
  /** Start of the chosen slot ('' = none yet). */
  value: string;
  onChange: (startISO: string) => void;
  /** YYYY-MM-DD: the appointment has to be before the event. */
  eventDate: string;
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

export function slotText(startISO: string, lang: string): string {
  return new Date(startISO).toLocaleString(localeTag(lang), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: OFFICE_TIMEZONE,
  });
}

/** Office appointment: pick a day, then a time. Folds to one line once chosen. */
export default function AppointmentPicker({ value, onChange, eventDate }: Props) {
  const { t, lang } = useLanguage();
  const [all, setAll] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [open, setOpen] = useState(!value);
  const timeRef = useRef<HTMLDivElement>(null);

  // On mobile the times render below the fold: bring them into view.
  useEffect(() => {
    if (selectedDate) timeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedDate]);

  useEffect(() => {
    let active = true;
    fetch('/api/appointments/availability')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('unavailable'))))
      .then((d) => active && setAll(Array.isArray(d.slots) ? d.slots : []))
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, []);

  const slots = useMemo(() => all?.filter((s) => s.date < eventDate) ?? null, [all, eventDate]);

  // The remembered time may be gone by now (or fall after a changed event date).
  useEffect(() => {
    if (!slots || !value || slots.some((s) => s.startISO === value)) return;
    onChange('');
    setOpen(true);
  }, [slots, value, onChange]);

  // A cleared choice (e.g. the time was just taken) opens the calendar again.
  useEffect(() => {
    if (!value) setOpen(true);
  }, [value]);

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
    new Date(`${d}T12:00:00`).toLocaleDateString(localeTag(lang), { weekday: 'long', day: 'numeric', month: 'long' });

  const call = (
    <a href="tel:+31203635478" className={`inline-flex min-h-11 items-center rounded-[3px] text-[16px] text-[#7d5f31] underline decoration-[#c9b58f] underline-offset-4 ${flow.focus}`}>
      020 363 5478
    </a>
  );
  const notice = 'pt-3 text-[16px] leading-relaxed text-[#6c655b]';

  if (loadError) return <div><p role="alert" className={notice}>{t('menuBuilder.booking.scheduler.unavailable')}</p>{call}</div>;
  if (slots === null) return <p className={notice}>…</p>;
  if (slots.length === 0) return <div><p className={notice}>{t('menuBuilder.booking.scheduler.noSlots')}</p>{call}</div>;

  if (value && !open) {
    return (
      <div className="flex items-start justify-between gap-4 pt-3">
        <p className="text-[17px] leading-snug text-[#1f1f1f] first-letter:uppercase">{slotText(value, lang)}</p>
        <button type="button" onClick={() => setOpen(true)} className={`-my-2.5 -mr-2 flex min-h-11 shrink-0 items-center px-2 text-[15px] text-[#7d5f31] ${flow.focus}`}>
          {t('menuBuilder.booking.change')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-3">
      <div>
        <p className={`mb-4 ${flow.meta}`}>{AVAILABLE_ON[lang].replace('{days}', officeDays(localeTag(lang)))}</p>
        <MonthCalendar
          selected={selectedDate}
          min={dates[0]}
          max={dates[dates.length - 1]}
          markerId="appointment-date-selected"
          onPick={setSelectedDate}
          dayState={(d) => (byDate.has(d) ? { highlight: true } : { disabled: true })}
        />
      </div>

      {selectedDate && byDate.has(selectedDate) && (
        <div ref={timeRef} className="scroll-mt-24">
          <p className={flow.heading}>{t('menuBuilder.booking.scheduler.pickTime')}</p>
          <p className={`mb-3 mt-1 first-letter:uppercase ${flow.meta}`}>{fmtDate(selectedDate)}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {(byDate.get(selectedDate) ?? []).map((s) => {
              const on = value === s.startISO;
              return (
                <button
                  key={s.startISO}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    onChange(s.startISO);
                    setOpen(false);
                  }}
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
    </div>
  );
}
