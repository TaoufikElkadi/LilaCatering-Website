'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { memo, useState, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { StepHeader, StarSeal } from './MenuDecor';
import { FLOW_EASE, flow, useFlowMobile } from './flow/FlowKit';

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
  const mobile = useFlowMobile();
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

  if (mobile) {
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
          <span className="relative h-8 flex-1 overflow-hidden text-center">
            <AnimatePresence initial={false} mode="popLayout" custom={monthDir}>
              <motion.span
                key={monthLabel}
                custom={monthDir}
                initial={{ opacity: 0, y: monthDir * 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: monthDir * -14 }}
                transition={{ duration: 0.35, ease: FLOW_EASE }}
                className="absolute inset-0 font-serif text-[21px] leading-8 text-[#1f1f1f] first-letter:uppercase"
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
            <div key={i} className="py-1.5 text-center text-[13px] text-[#6c655b]">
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
                    className={`relative flex h-12 items-center justify-center rounded-[3px] font-serif text-[18px] transition-[color,transform] duration-200 ${flow.focus} ${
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
                          className="h-10 w-10 rounded-[3px] bg-[#33231c]"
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
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#6c655b]">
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

  return (
    <div className="space-y-5 sm:space-y-12 sm:px-6 overflow-x-hidden">
      <StepHeader title={t('menuBuilder.datePicker.title')} subtitle={t('menuBuilder.datePicker.subtitle')} />

      <div className="max-w-2xl mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="group relative overflow-hidden rounded-[3px] border border-[#e7ddcb] bg-gradient-to-br from-[#fdfbf7] to-[#f6f1e8] shadow-[0_16px_44px_-22px_rgba(80,60,30,0.34)] px-3 py-4 sm:p-8 md:p-10"
        >
          <span className="pointer-events-none absolute inset-[6px] rounded-[2px] border border-[#C19A5B]/25" />
          <StarSeal className="pointer-events-none absolute -top-5 -right-5 w-28 h-28 text-[#C19A5B]/[0.05]" />

          <div className="relative">
            <label className="hidden sm:flex items-center justify-center gap-3 text-[11px] tracking-[0.28em] text-[#a8824a] mb-6 text-center uppercase">
              <StarSeal className="w-2.5 h-2.5 text-[#C19A5B]" />
              {t('menuBuilder.datePicker.selectLabel')}
              <StarSeal className="w-2.5 h-2.5 text-[#C19A5B]" />
            </label>

            {/* Month navigation */}
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={prevMonth}
                disabled={atMinMonth}
                aria-label={t('menuBuilder.datePicker.prevMonth')}
                className="group/arrow p-3 sm:p-2 rounded-full text-[#C19A5B] hover:bg-[#C19A5B]/10 enabled:active:scale-90 disabled:opacity-25 disabled:hover:bg-transparent transition-[background-color,transform] duration-200"
              >
                <ChevronLeft className="w-5 h-5 transition-transform duration-300 group-enabled/arrow:group-hover/arrow:-translate-x-0.5" strokeWidth={1.75} />
              </button>
              <span className="relative h-7 flex-1 overflow-hidden text-center">
                <AnimatePresence initial={false} mode="popLayout" custom={monthDir}>
                  <motion.span
                    key={monthLabel}
                    custom={monthDir}
                    initial={{ opacity: 0, y: monthDir * 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: monthDir * -14 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 text-base sm:text-lg font-serif text-[#1f1f1f] tracking-[0.04em] capitalize"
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
                className="group/arrow p-3 sm:p-2 rounded-full text-[#C19A5B] hover:bg-[#C19A5B]/10 enabled:active:scale-90 disabled:opacity-25 disabled:hover:bg-transparent transition-[background-color,transform] duration-200"
              >
                <ChevronRight className="w-5 h-5 transition-transform duration-300 group-enabled/arrow:group-hover/arrow:translate-x-0.5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mb-1">
              {weekdays.map((w, i) => (
                <div
                  key={i}
                  className="text-center text-[10px] sm:text-xs sm:tracking-[0.12em] text-[#a8824a] uppercase py-1"
                >
                  {w}
                </div>
              ))}
            </div>

            {/* Day grid — slides in the direction of navigation */}
            <div className="relative overflow-hidden">
            <AnimatePresence initial={false} mode="popLayout" custom={monthDir}>
            <motion.div
              key={`${view.year}-${view.month}`}
              initial={{ opacity: 0, x: monthDir * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: monthDir * -36 }}
              transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-7 gap-0.5 sm:gap-1"
            >
              {cells.map((day, i) => {
                if (day === null) return <div key={i} />;
                const dateStr = toStr(view.year, view.month, day);
                const outOfRange = dateStr < todayStr || dateStr > maxStr;
                const count = avail?.counts[dateStr] ?? 0;
                const remaining = capacity - count;
                const full = remaining <= 0;
                const oneLeft = remaining === 1;
                const disabled = outOfRange || full;
                const isSelected = dateStr === selectedDate;

                return (
                  <button
                    key={i}
                    type="button"
                    disabled={disabled}
                    aria-pressed={isSelected}
                    aria-label={formatDisplayDate(dateStr)}
                    onClick={() => !disabled && onDateChange(dateStr)}
                    title={
                      full
                        ? t('menuBuilder.datePicker.fullyBooked')
                        : oneLeft
                        ? t('menuBuilder.datePicker.oneSpotLeft')
                        : undefined
                    }
                    className={[
                      'relative min-h-11 sm:aspect-square flex items-center justify-center rounded-[3px] text-lg sm:text-2xl font-serif transition-[color,background-color,transform] duration-200',
                      isSelected
                        ? 'text-white'
                        : disabled
                        ? 'text-[#cdbfa6] cursor-not-allowed'
                        : 'text-[#1f1f1f] hover:bg-[#C19A5B]/12 hover:text-[#8a6a2f] active:scale-[0.9] cursor-pointer',
                    ].join(' ')}
                  >
                    {/* the gold marker springs to whichever day is chosen */}
                    {isSelected && (
                      <motion.span
                        layoutId="date-picker-selected"
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                        className="absolute inset-0 rounded-[3px] bg-[#9E7F57] shadow-[0_6px_16px_-6px_rgba(110,80,40,0.75)]"
                      />
                    )}
                    <span className="relative">{day}</span>
                    {full && !outOfRange && !isSelected && (
                      <span className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 h-px bg-[#cdbfa6]/80" />
                    )}
                    {oneLeft && !isSelected && (
                      <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#C19A5B]" />
                    )}
                  </button>
                );
              })}
            </motion.div>
            </AnimatePresence>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mt-6 text-[10px] tracking-[0.12em] text-[#8a8275] uppercase">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C19A5B]" />
                {t('menuBuilder.datePicker.oneSpotLeft')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="relative w-3.5 h-3.5 inline-block">
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[#cdbfa6]" />
                </span>
                {t('menuBuilder.datePicker.fullyBooked')}
              </span>
            </div>

            {/* No spot? call us — we can often still help for smaller occasions. */}
            <p className="mt-5 text-center text-[12px] leading-relaxed text-[#6c655b]">
              {t('menuBuilder.datePicker.fullNote')}{' '}
              <a href="tel:+31203635478" className="font-medium text-[#a8824a] hover:text-[#C19A5B] whitespace-nowrap transition-colors">
                020 363 5478
              </a>
            </p>

            {/* Selected date */}
            {selectedDate && (
              <motion.div
                key={selectedDate}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="text-center pt-6 mt-6 border-t border-[#e7ddcb]"
              >
                <p className="text-[11px] tracking-[0.28em] text-[#a8824a] uppercase mb-2">
                  {t('menuBuilder.datePicker.yourDate')}
                </p>
                <p className="text-lg font-serif text-[#1f1f1f] tracking-[0.06em]">
                  {formatDisplayDate(selectedDate)}
                </p>
              </motion.div>
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-8 text-center"
        >
          <p className="text-[11px] text-[#8a8275] tracking-[0.22em] font-light uppercase">
            {t('menuBuilder.datePicker.recommendation')}
          </p>
        </motion.div>
      </div>
    </div>
  );
}

export default memo(DatePickerSelector);
