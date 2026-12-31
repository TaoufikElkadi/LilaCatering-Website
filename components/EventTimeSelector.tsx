'use client';

import { memo } from 'react';
import { Clock, UtensilsCrossed, Moon, ChevronDown } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { flow } from './flow/FlowKit';

interface EventTimeSelectorProps {
  eventStart: string;
  eventEnd: string;
  foodTime: string;
  onEventStartChange: (v: string) => void;
  onEventEndChange: (v: string) => void;
  onFoodTimeChange: (v: string) => void;
}

function EventTimeSelector({
  eventStart,
  eventEnd,
  foodTime,
  onEventStartChange,
  onEventEndChange,
  onFoodTimeChange,
}: EventTimeSelectorProps) {
  const { t } = useLanguage();

  const fields = [
    { Icon: Clock, label: t('menuBuilder.eventTime.startLabel'), value: eventStart, onChange: onEventStartChange },
    { Icon: UtensilsCrossed, label: t('menuBuilder.eventTime.foodLabel'), value: foodTime, onChange: onFoodTimeChange },
    { Icon: Moon, label: t('menuBuilder.eventTime.endLabel'), value: eventEnd, onChange: onEventEndChange },
  ];

  return (
      <div>
        {fields.map(({ label, value, onChange }) => (
          <label
            key={label}
            className={`relative flex min-h-[80px] lg:min-h-[clamp(96px,13vh,124px)] items-center justify-between gap-4 py-5 ${flow.row}`}
          >
            <span className={`min-w-0 flex-1 ${flow.name} lg:!text-[25px]`}>{label}</span>
            {/* The time is drawn here; the real input lies transparent over the
                whole row, so any tap opens the native picker and iOS cannot
                restyle it. It also keeps its 16px size, so iOS never zooms. */}
            <span aria-hidden="true" className="flex shrink-0 items-center gap-3.5">
              <span className={`font-serif text-[32px] leading-none lg:text-[52px] tabular-nums ${value ? 'text-[#1f1f1f]' : 'text-[#6c655b]'}`}>
                {value || '--:--'}
              </span>
              <ChevronDown className="h-5 w-5 text-[#7d5f31]" strokeWidth={1.5} />
            </span>
            <input
              type="time"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="peer absolute inset-0 m-0 block h-full w-full min-w-0 cursor-pointer appearance-none border-0 bg-transparent p-0 text-right opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:p-0"
            />
            {/* focus state on the row, because the input itself is invisible */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 bg-[#a47c3e] opacity-0 transition-opacity duration-200 peer-focus-visible:opacity-100"
            />
          </label>
        ))}
        <p className={`pt-5 ${flow.meta}`}>{t('menuBuilder.eventTime.note')}</p>
      </div>
    );
}

export default memo(EventTimeSelector);
