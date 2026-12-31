'use client';

import { memo, type ReactNode } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { Coffee, Cookie, Check } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import {
  formatEuro,
  tableExtraIds,
  teaShowIds,
  type TableExtraId,
  type TeaShowId,
} from '@/lib/pricing';
import { usePrices } from './PricesProvider';
import { StepHeader, StarSeal } from './MenuDecor';
import { flow, FlowBox, FlowMark, useFlowMobile } from './flow/FlowKit';

/** Thumbnails of the luxe upgrades in the mobile view. */
const UPGRADE_IMAGES: Record<string, string> = {
  coffee: '/gallery/g-03.jpg',
  cookies: '/gallery/g-34.jpg',
};

interface ServiceSelectorProps {
  coffeeLuxe: boolean;
  cookiesLuxe: boolean;
  onCoffeeLuxeToggle: (value: boolean) => void;
  onCookiesLuxeToggle: (value: boolean) => void;
  tableExtras: TableExtraId[];
  onToggleTableExtra: (id: TableExtraId) => void;
  cookieBuffet: boolean;
  onCookieBuffetToggle: (value: boolean) => void;
  teaShow: TeaShowId;
  onTeaShowChange: (id: TeaShowId) => void;
}

function ServiceSelector({
  coffeeLuxe,
  cookiesLuxe,
  onCoffeeLuxeToggle,
  onCookiesLuxeToggle,
  tableExtras,
  onToggleTableExtra,
  cookieBuffet,
  onCookieBuffetToggle,
  teaShow,
  onTeaShowChange,
}: ServiceSelectorProps) {
  const { t } = useLanguage();
  const prices = usePrices();
  const mobile = useFlowMobile();

  const includedKeys = ['included6', 'included1', 'included2', 'included3', 'included4', 'included5'];

  const upgrades = [
    {
      key: 'coffee',
      icon: Coffee,
      name: t('menuBuilder.extras.coffeeName'),
      luxe: coffeeLuxe,
      toggle: onCoffeeLuxeToggle,
      standardDesc: t('menuBuilder.extras.coffeeStandardDesc'),
      luxeDesc: t('menuBuilder.extras.coffeeLuxeDesc'),
      price: prices.coffeeLuxePerGuest,
    },
    {
      key: 'cookies',
      icon: Cookie,
      name: t('menuBuilder.extras.cookiesName'),
      luxe: cookiesLuxe,
      toggle: onCookiesLuxeToggle,
      standardDesc: t('menuBuilder.extras.cookiesStandardDesc'),
      luxeDesc: t('menuBuilder.extras.cookiesLuxeDesc'),
      price: prices.cookiesLuxePerGuest,
    },
  ];

  if (mobile) {
    return (
      <div className="space-y-9">
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h4 className={flow.heading}>{t('menuBuilder.extras.includedTitle')}</h4>
            <span className={flow.meta}>{t('menuBuilder.extras.includedTag')}</span>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
            {includedKeys.map((k) => (
              <li key={k} className="flex items-start gap-2.5 text-[15px] leading-snug text-[#1f1f1f]">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#a47c3e]" strokeWidth={2} aria-hidden="true" />
                <span className="min-w-0 break-words">{t(`menuBuilder.extras.${k}`)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h4 className={flow.heading}>{t('menuBuilder.extras.upgradeLabel')}</h4>
          {upgrades.map(({ key, name, luxe, toggle, luxeDesc, price }) => (
            <div key={key} className={flow.row}>
              <button
                type="button"
                aria-pressed={luxe}
                onClick={() => toggle(!luxe)}
                className={`flex w-full items-center gap-4 rounded-[3px] py-4 text-left transition-opacity active:opacity-70 ${flow.focus}`}
              >
                <span className="relative h-[92px] w-[76px] shrink-0 overflow-hidden rounded-[3px] bg-[#e2d6c0]">
                  <Image src={UPGRADE_IMAGES[key]} alt="" fill sizes="76px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words ${flow.name}`}>
                    {t(`menuBuilder.pdf.extras.${key}Luxe`)}
                  </span>
                  <span className={`mt-0.5 block ${flow.meta}`}>{luxeDesc}</span>
                  <span className={`mt-1 block ${flow.price}`}>
                    +{formatEuro(price)} {t('menuBuilder.extras.perGuest')}
                  </span>
                </span>
                <FlowMark on={luxe} />
              </button>
            </div>
          ))}
        </section>

        <section>
          <h4 className={flow.heading}>{t('menuBuilder.extras.tableExtrasLabel')}</h4>
          {tableExtraIds(prices).map((id) => (
            <FlowOption
              key={id}
              active={tableExtras.includes(id)}
              onClick={() => onToggleTableExtra(id)}
              label={t(`menuBuilder.extras.items.${id}`)}
              price={`+${formatEuro(prices.tableExtras[id])}`}
              unit={t('menuBuilder.extras.perGuest')}
            />
          ))}
        </section>

        <section>
          <h4 className={flow.heading}>{t('menuBuilder.extras.extraServicesLabel')}</h4>
          <FlowOption
            active={cookieBuffet}
            onClick={() => onCookieBuffetToggle(!cookieBuffet)}
            label={t('menuBuilder.extras.cookieBuffetName')}
            price={`+${formatEuro(prices.cookieBuffetFee)}`}
          />
        </section>

        <section>
          <h4 className={flow.heading}>{t('menuBuilder.extras.teaShowLabel')}</h4>
          {teaShowIds(prices).map((id) => {
            const fee = prices.teaShows[id];
            return (
              <FlowOption
                key={id}
                single
                active={teaShow === id}
                onClick={() => onTeaShowChange(id)}
                label={t(`menuBuilder.extras.teaShows.${id}`)}
                price={fee === 0 ? undefined : `+${formatEuro(fee)}`}
                unit={fee === 0 ? t('menuBuilder.extras.includedTag') : undefined}
              />
            );
          })}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      <StepHeader title={t('menuBuilder.extras.title')} subtitle={t('menuBuilder.extras.subtitle')} />

      {/* Standard included on every table */}
      <div className="max-w-3xl mx-auto">
        <div className="relative overflow-hidden rounded-[3px] border border-[#dfd2ba] bg-gradient-to-br from-[#fdfbf7] to-[#f5efe3] p-4 sm:p-8 shadow-[0_18px_46px_-26px_rgba(80,60,30,0.4)]">
          <StarSeal className="pointer-events-none absolute -top-6 -right-6 w-28 h-28 text-[#C19A5B]/[0.06]" />
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <span className="text-[10px] uppercase tracking-[0.32em] text-[#1f1f1f] font-medium">
              {t('menuBuilder.extras.includedTitle')}
            </span>
            <span className="text-[10px] sm:text-[9px] uppercase tracking-[0.14em] sm:tracking-[0.28em] text-[#a8824a] border border-[#C19A5B]/40 px-2 py-0.5">
              {t('menuBuilder.extras.includedTag')}
            </span>
          </div>
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-3">
            {includedKeys.map((k) => (
              <li key={k} className="flex items-start gap-2.5 text-sm text-[#3a352c] font-light">
                <Check className="mt-0.5 w-3.5 h-3.5 shrink-0 text-[#C19A5B]" strokeWidth={2.5} />
                <span>{t(`menuBuilder.extras.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Optional luxe upgrades */}
      <div className="max-w-3xl mx-auto">
        <p className="text-[11px] tracking-[0.28em] text-[#a8824a] mb-6 text-center uppercase">
          {t('menuBuilder.extras.upgradeLabel')}
        </p>
        <div className="grid sm:grid-cols-2 gap-6 sm:gap-8">
          {upgrades.map(({ key, icon: Icon, name, luxe, toggle, standardDesc, luxeDesc, price }) => (
            <div
              key={key}
              className="relative overflow-hidden rounded-[3px] border border-[#e7ddcb] bg-gradient-to-br from-[#fdfbf7] to-[#f6f1e8] p-6 sm:p-7 shadow-[0_12px_34px_-22px_rgba(80,60,30,0.35)]"
            >
              <div className="flex items-center gap-3 mb-5">
                <span className="flex items-center justify-center w-10 h-10 rounded-full border border-[#e0d5c2] text-[#b39256]">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <h4 className="text-lg font-serif font-light tracking-[0.05em] text-[#1f1f1f]">{name}</h4>
              </div>

              <div className="space-y-3">
                {/* Standard option */}
                <button
                  onClick={() => toggle(false)}
                  className={`group relative w-full text-left rounded-[2px] border px-4 py-3.5 transition-[border-color,transform] duration-300 active:scale-[0.99] ${
                    !luxe ? 'border-transparent' : 'border-[#e3d7c1] bg-white/40 hover:border-[#d6c39d]'
                  }`}
                >
                  {!luxe && <ServiceHighlight id={key} />}
                  <div className="relative flex items-center justify-between gap-3">
                    <div>
                      <p className={`text-sm tracking-[0.04em] ${!luxe ? 'text-[#1f1f1f] font-medium' : 'text-[#3a352c]'}`}>
                        {t('menuBuilder.extras.standardName')}
                      </p>
                      <p className="text-[11px] text-[#6c655b] mt-0.5 font-light">{standardDesc}</p>
                    </div>
                    <span className="shrink-0 text-[10px] uppercase tracking-[0.2em] text-[#a8824a]">
                      {t('menuBuilder.extras.includedTag')}
                    </span>
                  </div>
                </button>

                {/* Luxe option */}
                <button
                  onClick={() => toggle(true)}
                  className={`group relative w-full text-left rounded-[2px] border px-4 py-3.5 transition-[border-color,transform] duration-300 active:scale-[0.99] ${
                    luxe ? 'border-transparent' : 'border-[#e3d7c1] bg-white/40 hover:border-[#d6c39d]'
                  }`}
                >
                  {luxe && <ServiceHighlight id={key} />}
                  <div className="relative flex items-center justify-between gap-3">
                    <div>
                      <p className={`text-sm tracking-[0.04em] ${luxe ? 'text-[#1f1f1f] font-medium' : 'text-[#3a352c]'}`}>
                        {t('menuBuilder.extras.luxeName')}
                      </p>
                      <p className="text-[11px] text-[#6c655b] mt-0.5 font-light">{luxeDesc}</p>
                    </div>
                    <span className="shrink-0 text-[10px] uppercase tracking-[0.2em] text-[#a8824a]">
                      +{formatEuro(price)} {t('menuBuilder.extras.perGuest')}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Optional table extras (per person) */}
      <div className="max-w-3xl mx-auto">
        <SectionHeading label={t('menuBuilder.extras.tableExtrasLabel')} />
        <div className="border-[1.5px] border-[#e0d3b8] divide-y divide-[#ece2cf] bg-white/40">
          {tableExtraIds(prices).map((id) => {
            const active = tableExtras.includes(id);
            return (
              <ToggleRow
                key={id}
                active={active}
                onClick={() => onToggleTableExtra(id)}
                label={t(`menuBuilder.extras.items.${id}`)}
                right={
                  <>
                    +{formatEuro(prices.tableExtras[id])}{' '}
                    <span className="text-[#bcae96]">{t('menuBuilder.extras.perGuest')}</span>
                  </>
                }
              />
            );
          })}
        </div>
      </div>

      {/* Extra services */}
      <div className="max-w-3xl mx-auto">
        <SectionHeading label={t('menuBuilder.extras.extraServicesLabel')} />
        <div className="border-[1.5px] border-[#e0d3b8] bg-white/40">
          <ToggleRow
            active={cookieBuffet}
            onClick={() => onCookieBuffetToggle(!cookieBuffet)}
            label={t('menuBuilder.extras.cookieBuffetName')}
            right={<>+{formatEuro(prices.cookieBuffetFee)}</>}
          />
        </div>
      </div>

      {/* Tea show — pick one */}
      <div className="max-w-3xl mx-auto">
        <SectionHeading label={t('menuBuilder.extras.teaShowLabel')} />
        <div className="border-[1.5px] border-[#e0d3b8] divide-y divide-[#ece2cf] bg-white/40">
          {teaShowIds(prices).map((id) => {
            const active = teaShow === id;
            const fee = prices.teaShows[id];
            return (
              <ToggleRow
                key={id}
                radio
                active={active}
                onClick={() => onTeaShowChange(id)}
                label={t(`menuBuilder.extras.teaShows.${id}`)}
                right={
                  fee === 0 ? (
                    <span className="text-[#9a8d77]">{t('menuBuilder.extras.includedTag')}</span>
                  ) : (
                    <>+{formatEuro(fee)}</>
                  )
                }
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Mobile: one option as a hairline row; round mark = pick one, box = tick any. */
function FlowOption({
  active,
  onClick,
  label,
  price,
  unit,
  single = false,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  price?: string;
  unit?: string;
  single?: boolean;
}) {
  return (
    <div className={flow.row}>
      <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className={`flex min-h-[60px] w-full items-center gap-3.5 rounded-[3px] py-3 text-left transition-opacity active:opacity-70 ${flow.focus}`}
      >
        <span className="min-w-0 flex-1 break-words font-serif text-[17px] leading-snug text-[#1f1f1f]">{label}</span>
        <span className="shrink-0 text-right">
          {price && <span className={`block tabular-nums ${flow.price}`}>{price}</span>}
          {unit && <span className={`block ${flow.meta}`}>{unit}</span>}
        </span>
        {/* same width for both marks, so prices line up between sections */}
        <span className="flex w-[26px] shrink-0 justify-center">{single ? <FlowMark on={active} /> : <FlowBox on={active} />}</span>
      </button>
    </div>
  );
}

/** The chosen Standard/Luxe option's frame — it glides between the two. */
function ServiceHighlight({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={`service-choice-${id}`}
      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
      className="pointer-events-none absolute -inset-px rounded-[2px] border border-[#C19A5B] bg-[#C19A5B]/[0.08]"
    >
      <span className="absolute inset-[5px] rounded-[1px] border border-[#C19A5B]/45" />
    </motion.span>
  );
}

/** Centered section label with hairline rules on each side. */
function SectionHeading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-4 mb-5">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#dccba8]" />
      <span className="text-[11px] tracking-[0.3em] text-[#a8824a] uppercase whitespace-nowrap">{label}</span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#dccba8]" />
    </div>
  );
}

/** A clean, icon-free selectable row (checkbox or radio indicator). */
function ToggleRow({
  active,
  onClick,
  label,
  right,
  radio = false,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  right: ReactNode;
  radio?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-200 active:bg-[#efe3cc]/70 ${
        active ? 'bg-[#C19A5B]/[0.08]' : 'hover:bg-[#f3ead9]/60'
      }`}
    >
      <span className="flex min-w-0 items-center gap-3.5">
        <span
          className={`grid place-items-center w-[18px] h-[18px] shrink-0 border-[1.5px] transition-[border-color,background-color,transform] duration-200 group-active:scale-90 ${
            radio ? 'rounded-full' : 'rounded-[2px]'
          } ${
            active
              ? radio
                ? 'border-[#9E7F57] bg-transparent'
                : 'border-[#9E7F57] bg-[#9E7F57] text-white'
              : 'border-[#c9b487] group-hover:border-[#C19A5B]'
          }`}
        >
          <AnimatePresence initial={false}>
            {active && (
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', stiffness: 600, damping: 24 }}
                className="col-start-1 row-start-1 flex"
              >
                {radio ? <span className="w-2 h-2 rounded-full bg-[#9E7F57]" /> : <Check className="w-3 h-3" strokeWidth={3} />}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className={`truncate text-[13.5px] sm:text-sm tracking-[0.01em] ${active ? 'text-[#1f1f1f] font-medium' : 'text-[#4a443b]'}`}>
          {label}
        </span>
      </span>
      <span className="shrink-0 text-[11px] tracking-[0.12em] text-[#a8824a] tabular-nums">{right}</span>
    </button>
  );
}

export default memo(ServiceSelector);
