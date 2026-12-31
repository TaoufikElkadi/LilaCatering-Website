'use client';

import { memo } from 'react';
import Image from 'next/image';
import { useLanguage } from './LanguageProvider';
import { FLOW_EVENT_IMAGES, FlowMark, flow } from './flow/FlowKit';

export type EventType = 'wedding' | 'engagement' | 'henna' | 'birth' | 'other';


// Same gold as the header's Offerte CTA.

interface EventTypeSelectorProps {
  selectedEventType: EventType | null;
  onEventTypeChange: (eventType: EventType) => void;
}

function EventTypeSelector({ selectedEventType, onEventTypeChange }: EventTypeSelectorProps) {
  const { t } = useLanguage();

  const eventTypeIds: EventType[] = ['wedding', 'engagement', 'henna', 'birth', 'other'];

  return (
      <div className="pt-2">
        {eventTypeIds.map((id) => {
          const isSelected = selectedEventType === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onEventTypeChange(id)}
              aria-pressed={isSelected}
              className={`flex w-full items-center gap-4 py-[11px] text-left transition-opacity active:opacity-70 lg:gap-7 lg:py-4 lg:hover:opacity-75 ${flow.row} ${flow.focus}`}
            >
              <span className="relative h-14 w-14 shrink-0 lg:h-[92px] lg:w-[132px] overflow-hidden rounded-[3px] bg-[#e2d6c0]">
                <Image src={FLOW_EVENT_IMAGES[id]} alt="" fill sizes="(min-width: 1024px) 132px, 56px" className="object-cover" />
              </span>
              <span className={`min-w-0 flex-1 break-words ${flow.name} lg:!text-[27px]`}>
                {t(`menuBuilder.eventType.types.${id}.name`)}
              </span>
              <FlowMark on={isSelected} />
            </button>
          );
        })}
      </div>
    );
}

export default memo(EventTypeSelector);
