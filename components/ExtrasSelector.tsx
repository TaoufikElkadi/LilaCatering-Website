'use client';

import { memo } from 'react';
import Image from 'next/image';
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
import { flow, FlowBox, FlowMark } from './flow/FlowKit';

/** Thumbnails of the luxe upgrades. */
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

  return (
      <div className="space-y-9 xl:grid xl:grid-cols-2 xl:grid-rows-[auto_auto_auto_1fr] xl:gap-x-11 xl:gap-y-9 xl:space-y-0">
        <section className="xl:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h4 className={flow.heading}>{t('menuBuilder.extras.includedTitle')}</h4>
            <span className={flow.meta}>{t('menuBuilder.extras.includedTag')}</span>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 lg:gap-y-3.5">
            {includedKeys.map((k) => (
              <li key={k} className="flex items-start gap-2.5 text-[15px] leading-snug text-[#1f1f1f] lg:text-[17px]">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#a47c3e]" strokeWidth={2} aria-hidden="true" />
                <span className="min-w-0 break-words">{t(`menuBuilder.extras.${k}`)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="xl:col-span-2">
          <h4 className={flow.heading}>{t('menuBuilder.extras.upgradeLabel')}</h4>
          <div className="xl:grid xl:grid-cols-2 xl:gap-x-11">
          {upgrades.map(({ key, luxe, toggle, luxeDesc, price }) => (
            <div key={key} className={flow.row}>
              <button
                type="button"
                aria-pressed={luxe}
                onClick={() => toggle(!luxe)}
                className={`flex w-full items-center gap-4 rounded-[3px] py-4 text-left transition-opacity active:opacity-70 lg:hover:opacity-75 ${flow.focus}`}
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
          </div>
        </section>

        <section className="xl:row-span-2">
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

/** One option as a hairline row; round mark = pick one, box = tick any. */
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
        className={`flex min-h-[60px] w-full items-center gap-3.5 rounded-[3px] py-3 text-left transition-opacity active:opacity-70 lg:hover:opacity-75 ${flow.focus}`}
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




export default memo(ServiceSelector);
