'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { memo, useState, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { FLOW_EASE, flow } from './flow/FlowKit';

interface DatePickerSelectorProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
}

const localeTag = (lang: string) => (lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US');

const pad = (n: number) => String(n).padStart(2, '0');
const toStr = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

interface Availability {
  counts: Record<string, number>;
  capacity: number;
}

function DatePickerSelector({ selectedDate, onDateChange }: DatePickerSelectorProps) {
  const { t, lang } = useLanguage();
  const locale = localeTag(lang);

  const [avail, setAvail] = useState<Availability | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/event-availability')
      .then((r) => r.json())
      .then((d) => {
        if (active) setAvail({ counts: d.counts ?? {}, capacity: d.capacity ?? 2 });
      })
      .catch(() => active && setAvail({ counts: {}, capacity: 2 }));
    return () => {
      active = false;
    };
  }, []);

  // Bounds: from today to 12 months out (browser-local calendar dates).
  const now = useMemo(() => new Date(), []);
  const todayStr = toStr(now.getFullYear(), now.getMonth(), now.getDate());
  const maxDate = useMemo(() => {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() + 1);
    return d;
  }, [now]);
  const maxStr = toStr(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate());

  // Visible month — initialise on the selected date if any, else this month.
  const initial = selectedDate ? new Date(selectedDate + 'T12:00:00') : now;
  const [view, setView] = useState({ year: initial.getFullYear(), month: initial.getMonth() });
  // Direction of the last month change, so the grid slides the way you navigate.
  const [monthDir, setMonthDir] = useState(1);

  const atMinMonth = view.year === now.getFullYear() && view.month === now.getMonth();
  const atMaxMonth = view.year === maxDate.getFullYear() && view.month === maxDate.getMonth();

  const prevMonth = useCallback(() => {
    setMonthDir(-1);
    setView((v) => (v.month === 0 ? { year: v.year - 1, month: 11 } : { ...v, month: v.month - 1 }));
  }, []);
  const nextMonth = useCallback(() => {
    setMonthDir(1);
    setView((v) => (v.month === 11 ? { year: v.year + 1, month: 0 } : { ...v, month: v.month + 1 }));
  }, []);

  // Monday-first weekday headers, localized (2024-01-01 was a Monday).
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' })
      ),
    [locale]
  );

  // Build the grid for the current view month (Monday-first).
  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const offset = (first.getDay() + 6) % 7; // 0 = Monday
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const out: (number | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= daysInMonth; d++) out.push(d);
    return out;
  }, [view]);

  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  const formatDisplayDate = (dateStr: string) =>
    new Date(dateStr + 'T00:00:00').toLocaleDateString(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  const capacity = avail?.capacity ?? 2;

  const arrow = `flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] text-[#7d5f31] transition-transform enabled:active:scale-90 disabled:opacity-30 ${flow.focus}`;
return (
      <div className="pb-6 pt-4">
        {/* Month navigation */}
        <div className="-mx-3 mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={prevMonth}
            disabled={atMinMonth}
            aria-label={t('menuBuilder.datePicker.prevMonth')}
            className={arrow}
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <span className="relative h-8 flex-1 overflow-hidden text-center lg:h-10">
            <AnimatePresence initial={false} mode="popLayout" custom={monthDir}>
              <motion.span
                key={monthLabel}
                custom={monthDir}
                initial={{ opacity: 0, y: monthDir * 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: monthDir * -14 }}
                transition={{ duration: 0.35, ease: FLOW_EASE }}
                className="absolute inset-0 font-serif text-[21px] leading-8 lg:text-[27px] lg:leading-10 text-[#1f1f1f] first-letter:uppercase"
              >
                {monthLabel}
              </motion.span>
            </AnimatePresence>
          </span>
          <button
            type="button"
            onClick={nextMonth}
            disabled={atMaxMonth}
            aria-label={t('menuBuilder.datePicker.nextMonth')}
            className={arrow}
          >
            <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7">
          {weekdays.map((w, i) => (
            <div key={i} className="py-1.5 text-center text-[13px] text-[#6c655b] lg:py-3 lg:text-[15px]">
              {w}
            </div>
          ))}
        </div>

        {/* Day grid; the extra 4px around it keeps focus rings from being clipped */}
        <div className="relative -mx-1 overflow-hidden">
          <AnimatePresence initial={false} mode="popLayout" custom={monthDir}>
            <motion.div
              key={`${view.year}-${view.month}`}
              initial={{ opacity: 0, x: monthDir * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: monthDir * -36 }}
              transition={{ duration: 0.38, ease: FLOW_EASE }}
              className="grid grid-cols-7 p-1"
            >
              {cells.map((day, i) => {
                if (day === null) return <div key={i} />;
                const dateStr = toStr(view.year, view.month, day);
                const outOfRange = dateStr < todayStr || dateStr > maxStr;
                const remaining = capacity - (avail?.counts[dateStr] ?? 0);
                const full = remaining <= 0;
                const disabled = outOfRange || full;
                const isSelected = dateStr === selectedDate;
                const showFull = full && !outOfRange;
                const showOneLeft = remaining === 1 && !outOfRange;

                return (
                  <button
                    key={i}
                    type="button"
                    disabled={disabled}
                    aria-pressed={isSelected}
                    aria-label={formatDisplayDate(dateStr)}
                    onClick={() => !disabled && onDateChange(dateStr)}
                    title={
                      showFull
                        ? t('menuBuilder.datePicker.fullyBooked')
                        : showOneLeft
                        ? t('menuBuilder.datePicker.oneSpotLeft')
                        : undefined
                    }
                    className={`relative flex h-12 items-center justify-center rounded-[3px] font-serif text-[18px] lg:h-[clamp(50px,7.4vh,68px)] lg:text-[20px] transition-[color,transform] duration-200 ${flow.focus} ${
                      isSelected
                        ? 'text-[#f0d6a6]'
                        : disabled
                        ? 'cursor-not-allowed text-[#a99d87]'
                        : 'text-[#1f1f1f] active:scale-90'
                    }`}
                  >
                    {/* the brown marker springs to whichever day is chosen */}
                    {isSelected && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <motion.span
                          layoutId="date-picker-selected"
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                          className="h-10 w-10 rounded-[3px] bg-[#33231c] lg:h-12 lg:w-12"
                        />
                      </span>
                    )}
                    <span className={`relative ${showFull && !isSelected ? 'line-through' : ''}`}>{day}</span>
                    {showOneLeft && !isSelected && (
                      <span className="pointer-events-none absolute bottom-1 left-1/2 h-[5px] w-[5px] -translate-x-1/2 rotate-45 bg-[#a47c3e]" />
                    )}
                  </button>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#6c655b] lg:text-[15px]">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-[5px] w-[5px] rotate-45 bg-[#a47c3e]" />
            {t('menuBuilder.datePicker.oneSpotLeft')}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-px w-3.5 bg-[#a99d87]" />
            {t('menuBuilder.datePicker.fullyBooked')}
          </span>
        </div>

        <div className="mt-5 border-t border-[#e2d6c0] pt-4">
          <p className={flow.meta}>{t('menuBuilder.datePicker.fullNote')}</p>
          <a
            href="tel:+31203635478"
            className={`inline-flex min-h-11 items-center rounded-[3px] text-[16px] text-[#7d5f31] underline decoration-[#c9b58f] underline-offset-4 ${flow.focus}`}
          >
            020 363 5478
          </a>
          <p className={`mt-1 ${flow.meta}`}>{t('menuBuilder.datePicker.recommendation')}</p>
        </div>
      </div>
    );
}

export default memo(DatePickerSelector);
