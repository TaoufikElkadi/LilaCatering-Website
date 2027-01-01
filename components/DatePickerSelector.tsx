'use client';

import { memo, useState, useEffect, useMemo } from 'react';
import { useLanguage } from './LanguageProvider';
import { flow } from './flow/FlowKit';
import MonthCalendar, { toDateStr } from './flow/MonthCalendar';

interface DatePickerSelectorProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
}

interface Availability {
  counts: Record<string, number>;
  capacity: number;
}

function DatePickerSelector({ selectedDate, onDateChange }: DatePickerSelectorProps) {
  const { t } = useLanguage();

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
  const { todayStr, maxStr } = useMemo(() => {
    const now = new Date();
    const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
    const max = new Date(y + 1, m, d);
    return { todayStr: toDateStr(y, m, d), maxStr: toDateStr(max.getFullYear(), max.getMonth(), max.getDate()) };
  }, []);

  const capacity = avail?.capacity ?? 2;

  return (
      <div className="pb-6 pt-4">
        <MonthCalendar
          selected={selectedDate}
          min={todayStr}
          max={maxStr}
          markerId="date-picker-selected"
          onPick={onDateChange}
          dayState={(date) => {
            if (date < todayStr || date > maxStr) return { disabled: true };
            const remaining = capacity - (avail?.counts[date] ?? 0);
            if (remaining <= 0) return { disabled: true, struck: true, title: t('menuBuilder.datePicker.fullyBooked') };
            if (remaining === 1) return { dot: true, title: t('menuBuilder.datePicker.oneSpotLeft') };
            return {};
          }}
        />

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
