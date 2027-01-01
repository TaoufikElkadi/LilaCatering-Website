'use client';

/*
 * The month calendar of the menu flow: used for the event date and for the
 * office appointment. The owner of the data decides what each day looks like.
 */

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../LanguageProvider';
import { FLOW_EASE, flow } from './FlowKit';

export const localeTag = (lang: string) => (lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US');

const pad = (n: number) => String(n).padStart(2, '0');
export const toDateStr = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

export interface DayState {
  disabled?: boolean;
  struck?: boolean;
  /** Small gold diamond under the number. */
  dot?: boolean;
  /** Soft tint, for when only a few days can be chosen. */
  highlight?: boolean;
  title?: string;
}

interface Props {
  selected: string | null;
  /** First and last day (YYYY-MM-DD) whose months can be opened. */
  min: string;
  max: string;
  dayState: (date: string) => DayState;
  onPick: (date: string) => void;
  /** Unique per calendar on the page: the brown marker slides between days. */
  markerId: string;
  children?: ReactNode;
}

const monthOf = (date: string) => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) - 1 });

export default function MonthCalendar({ selected, min, max, dayState, onPick, markerId, children }: Props) {
  const { t, lang } = useLanguage();
  const locale = localeTag(lang);

  const [view, setView] = useState(() => monthOf(selected || min));
  // Direction of the last month change, so the grid slides the way you navigate.
  const [monthDir, setMonthDir] = useState(1);

  const viewMonth = toDateStr(view.year, view.month, 1).slice(0, 7);
  const atMinMonth = viewMonth <= min.slice(0, 7);
  const atMaxMonth = viewMonth >= max.slice(0, 7);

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

  const arrow = `flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] text-[#7d5f31] transition-transform enabled:active:scale-90 disabled:opacity-30 ${flow.focus}`;

  return (
    <div>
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
            key={viewMonth}
            initial={{ opacity: 0, x: monthDir * 36 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: monthDir * -36 }}
            transition={{ duration: 0.38, ease: FLOW_EASE }}
            className="grid grid-cols-7 p-1"
          >
            {cells.map((day, i) => {
              if (day === null) return <div key={i} />;
              const dateStr = toDateStr(view.year, view.month, day);
              const { disabled = false, struck, dot, highlight, title } = dayState(dateStr);
              const isSelected = dateStr === selected;

              return (
                <button
                  key={i}
                  type="button"
                  disabled={disabled}
                  aria-pressed={isSelected}
                  aria-label={formatDisplayDate(dateStr)}
                  onClick={() => !disabled && onPick(dateStr)}
                  title={title}
                  className={`relative flex h-12 items-center justify-center rounded-[3px] font-serif text-[18px] lg:h-[clamp(50px,7.4vh,68px)] lg:text-[20px] transition-[color,transform] duration-200 ${flow.focus} ${
                    isSelected
                      ? 'text-[#f0d6a6]'
                      : disabled
                      ? 'cursor-not-allowed text-[#a99d87]'
                      : 'text-[#1f1f1f] active:scale-90'
                  }`}
                >
                  {highlight && (
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                      <span className="h-10 w-10 rounded-[3px] border border-[#c9b58f] bg-[#efe6d6] lg:h-12 lg:w-12" />
                    </span>
                  )}
                  {/* the brown marker springs to whichever day is chosen */}
                  {isSelected && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <motion.span
                        layoutId={markerId}
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                        className="h-10 w-10 rounded-[3px] bg-[#33231c] lg:h-12 lg:w-12"
                      />
                    </span>
                  )}
                  <span className={`relative ${struck && !isSelected ? 'line-through' : ''}`}>{day}</span>
                  {dot && !isSelected && (
                    <span className="pointer-events-none absolute bottom-1 left-1/2 h-[5px] w-[5px] -translate-x-1/2 rotate-45 bg-[#a47c3e]" />
                  )}
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      {children}
    </div>
  );
}
