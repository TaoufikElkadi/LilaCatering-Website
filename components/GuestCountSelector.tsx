'use client';

import { memo } from 'react';
import type { CSSProperties } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { RollingNumber } from './MenuDecor';
import { flow, FlowSwitch } from './flow/FlowKit';

// Split step and per-gender slider range.
const SPLIT_STEP = 10;
const GENDER_MAX = 400;
export const WOMEN_COLOR = '#c98a8a';
export const MEN_COLOR = '#7f9bcc';

// Slider colours and thumb size (px, incl. its 3px sheet-coloured edge) of the
// mobile view; the thumb classes in FlowGenderRow use the same 34px.
const FLOW_WOMEN = '#a47c3e';
const FLOW_MEN = '#33231c';
const FLOW_TRACK = '#d9c8a5';
const FLOW_THUMB = 34;



interface GuestCountSelectorProps {
  guestCount: number;
  onGuestCountChange: (count: number) => void;
  women: number;
  men: number;
  onWomenChange: (n: number) => void;
  onMenChange: (n: number) => void;
  /** Optional separate menu for women and men (off by default). */
  splitMenu: boolean;
  onSplitMenuChange: (on: boolean) => void;
}

function GuestCountSelector({
  guestCount,
  onGuestCountChange,
  women,
  men,
  onWomenChange,
  onMenChange,
  splitMenu,
  onSplitMenuChange,
}: GuestCountSelectorProps) {
  const { t } = useLanguage();

  const presetCounts = [40, 80, 100, 150, 200, 250, 300, 500];
  const total = women + men;

  // Per-10-guests split, rounded so the two add up to 10.
  const womenPer10 = total > 0 ? Math.round((women / total) * 10) : 5;
  const menPer10 = 10 - womenPer10;

  // Always whole tens (10 guests = 1 table), also for older saved values like 25.
  const clamp = (n: number) => Math.max(0, Math.min(GENDER_MAX, Math.round(n / SPLIT_STEP) * SPLIT_STEP));

  return (
      <div>
        <div role="group" aria-label={t('menuBuilder.guestCount.chooseLabel')} className="grid grid-cols-4 gap-x-3.5 gap-y-2 lg:gap-x-6 lg:gap-y-3.5">
          {presetCounts.map((count) => {
            const isActive = guestCount === count;
            return (
              <button
                key={count}
                type="button"
                aria-pressed={isActive}
                onClick={() => onGuestCountChange(count)}
                className={`relative flex min-h-[48px] items-center justify-center border-b border-[#d9c8a5] font-serif text-[18px] lg:min-h-[52px] lg:text-[21px] transition-[color,transform] duration-200 active:scale-95 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[#a47c3e] after:transition-opacity after:duration-200 ${
                  isActive ? 'font-medium text-[#7d5f31] after:opacity-100' : 'text-[#1f1f1f] after:opacity-0'
                } ${flow.focus}`}
              >
                {count}
              </button>
            );
          })}
        </div>

        <h4 className={`${flow.heading} mt-8`}>{t('menuBuilder.guestCount.splitLabel')}</h4>
        <FlowGenderRow
          label={t('menuBuilder.guestCount.women')}
          value={women}
          color={FLOW_WOMEN}
          onChange={(n) => onWomenChange(clamp(n))}
        />
        <FlowGenderRow
          label={t('menuBuilder.guestCount.men')}
          value={men}
          color={FLOW_MEN}
          onChange={(n) => onMenChange(clamp(n))}
        />

        <div className={`space-y-1.5 py-4 ${flow.row} ${flow.meta}`}>
          <p>
            {t('menuBuilder.guestCount.stepHint')}: {womenPer10} {t('menuBuilder.guestCount.womenWord')} &amp; {menPer10}{' '}
            {t('menuBuilder.guestCount.menWord')}
          </p>
          <p>
            {t('menuBuilder.guestCount.splitInfo1')} {t('menuBuilder.guestCount.splitInfo2')}
          </p>
        </div>

        <FlowSplitToggle
          on={splitMenu && women > 0 && men > 0}
          available={women > 0 && men > 0}
          onChange={onSplitMenuChange}
          title={t('menuBuilder.split.title')}
          text={t('menuBuilder.split.text')}
          needsBoth={t('menuBuilder.split.needsBoth')}
          onNote={t('menuBuilder.split.onNote')}
        />
      </div>
    );
}

/** One group as a row with − / + and its slider underneath. */
function FlowGenderRow({
  label,
  value,
  color,
  onChange,
}: {
  label: string;
  value: number;
  color: string;
  onChange: (n: number) => void;
}) {
  // The thumb's centre travels from half a thumb to 100% minus half a thumb.
  const fill = `calc(${FLOW_THUMB / 2}px + (100% - ${FLOW_THUMB}px) * ${value / GENDER_MAX})`;
  return (
    <div className={`pb-2 pt-4 ${flow.row}`}>
      <div className="flex items-center gap-2">
        <span className={`min-w-0 flex-1 ${flow.name}`}>{label}</span>
        <button
          type="button"
          onClick={() => onChange(value - SPLIT_STEP)}
          disabled={value <= 0}
          aria-label={`${label} -${SPLIT_STEP}`}
          className={`${flow.stepper} ${flow.focus}`}
        >
          <Minus className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="flex w-16 justify-center lg:w-24">
          <RollingNumber value={value} className="font-serif text-[26px] leading-tight text-[#1f1f1f] lg:text-[34px]" />
        </span>
        <button
          type="button"
          onClick={() => onChange(value + SPLIT_STEP)}
          disabled={value >= GENDER_MAX}
          aria-label={`${label} +${SPLIT_STEP}`}
          className={`${flow.stepper} ${flow.focus}`}
        >
          <Plus className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={GENDER_MAX}
        step={SPLIT_STEP}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className={`mt-1 block h-11 w-full cursor-pointer touch-pan-y appearance-none rounded-[4px] bg-transparent [&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:h-[34px] [&::-moz-range-thumb]:w-[34px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-[#f7f3ec] [&::-moz-range-thumb]:bg-[var(--fill)] [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:[background:var(--track)] [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:[background:var(--track)] [&::-webkit-slider-thumb]:-mt-[14px] [&::-webkit-slider-thumb]:box-border [&::-webkit-slider-thumb]:h-[34px] [&::-webkit-slider-thumb]:w-[34px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-[#f7f3ec] [&::-webkit-slider-thumb]:bg-[var(--fill)] ${flow.focus}`}
        style={
          {
            '--fill': color,
            '--track': `linear-gradient(to right, ${color} ${fill}, ${FLOW_TRACK} ${fill})`,
          } as CSSProperties
        }
      />
    </div>
  );
}

/** The separate-menu switch as a plain hairline row. */
function FlowSplitToggle({
  on,
  available,
  onChange,
  title,
  text,
  needsBoth,
  onNote,
}: {
  on: boolean;
  available: boolean;
  onChange: (on: boolean) => void;
  title: string;
  text: string;
  needsBoth: string;
  onNote: string;
}) {
  return (
    <div className={flow.row}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={!available}
        onClick={() => onChange(!on)}
        className={`flex w-full items-center gap-5 rounded-[3px] py-5 text-left disabled:cursor-not-allowed ${flow.focus}`}
      >
        <span className="min-w-0 flex-1">
          <span className={`block ${flow.name}`}>{title}</span>
          <span className={`mt-1 block ${flow.meta}`}>{available ? text : needsBoth}</span>
        </span>
        <span className={available ? '' : 'opacity-50'}>
          <FlowSwitch on={on} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {on && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden text-[14px] leading-snug text-[#7d5f31]"
          >
            <span className="block pb-5">{onNote}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}




export default memo(GuestCountSelector);
