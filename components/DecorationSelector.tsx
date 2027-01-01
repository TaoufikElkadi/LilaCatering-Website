'use client';

import { AnimatePresence } from 'framer-motion';
import { memo, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { decorationImages, type DecorationId, type DecorationPrice } from '@/lib/decoration';
import DecorationGallery from './DecorationGallery';
import type { PublicPrices } from '@/lib/price-config';
import { formatPriceText, type Lang } from '@/utils/translate';
import { usePrices } from './PricesProvider';
import { FlowMark, flow } from './flow/FlowKit';

export type { DecorationPrice };

export type DecorationCollectionId = DecorationId;

export type DecorationCategoryId = 'klassiek' | 'royal' | 'kleurrijk';

// One selected collection (or none yet).
export type DecorationSelection = DecorationCollectionId | null;

// Collections grouped into categories so the customer picks a category first.
export const DECORATION_CATEGORIES: {
  id: DecorationCategoryId;
  collections: DecorationCollectionId[];
}[] = [
  { id: 'klassiek', collections: ['classic', 'basic', 'grace', 'flower', 'bohemian', 'hermes'] },
  { id: 'royal', collections: ['royal', 'beldi', 'ballroom', 'gisprkuid', 'mosaic', 'lghrib'] },
  { id: 'kleurrijk', collections: ['red', 'royalblue', 'royalgreen', 'blue', 'pink', 'black'] },
];

const CATEGORY_OF: Record<DecorationCollectionId, DecorationCategoryId> = DECORATION_CATEGORIES.reduce(
  (acc, cat) => {
    cat.collections.forEach((id) => { acc[id] = cat.id; });
    return acc;
  },
  {} as Record<DecorationCollectionId, DecorationCategoryId>
);

export const DECORATION_SIZES = '(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw';

/** Localized price label for a collection, e.g. "€65 per tafel" / "Inbegrepen" (live prices). */
export function decorationPriceLabel(
  id: DecorationCollectionId,
  t: (k: string) => string,
  prices: Pick<PublicPrices, 'decorationPerTable'>,
  lang: Lang
): string {
  const price = prices.decorationPerTable[id] ?? 'onrequest';
  if (price === 'included') return t('menuBuilder.decoration.priceIncluded');
  if (price === 'onrequest') return t('menuBuilder.decoration.priceOnRequest');
  return `${formatPriceText(lang, price)} ${t('menuBuilder.decoration.perTable')}`;
}

/** A collection must be chosen before proceeding. */
export function isDecorationComplete(selection: DecorationSelection): boolean {
  return selection != null;
}

interface DecorationSelectorProps {
  selection: DecorationSelection;
  onSelect: (id: DecorationCollectionId) => void;
  /** Separate women/men decoration: the group switch, shown under the title. */
  header?: ReactNode;
  /** Which group is being edited; switching groups jumps to that group's category. */
  groupKey?: string;
  /** The other group's collection, marked on its card with `otherHint`. */
  otherSelection?: DecorationSelection;
  otherHint?: { label: string; color: string } | null;
}

function DecorationSelector({ selection, onSelect, header, groupKey, otherSelection = null, otherHint = null }: DecorationSelectorProps) {
  const { t, lang } = useLanguage();
  const prices = usePrices();
  const complete = isDecorationComplete(selection);

  // Start on the category of the current selection, else the first category.
  const [activeCategory, setActiveCategory] = useState<DecorationCategoryId>(
    selection ? CATEGORY_OF[selection] : 'klassiek'
  );

  // Switching between the women's and men's decoration: show that group's pick.
  const [seenGroup, setSeenGroup] = useState(groupKey);
  if (seenGroup !== groupKey) {
    setSeenGroup(groupKey);
    if (selection) setActiveCategory(CATEGORY_OF[selection]);
  }

  const category = DECORATION_CATEGORIES.find((c) => c.id === activeCategory)!;

  // Collection whose photo gallery is open (viewing only).
  const [galleryId, setGalleryId] = useState<DecorationCollectionId | null>(null);

  const gallery = (
    <AnimatePresence>
      {galleryId && (
        <DecorationGallery
          key={galleryId}
          title={t(`menuBuilder.decoration.collections.${galleryId}.name`)}
          priceLabel={decorationPriceLabel(galleryId, t, prices, lang)}
          images={decorationImages(galleryId)}
          isChosen={selection === galleryId}
          onChoose={() => {
            onSelect(galleryId);
            setGalleryId(null);
          }}
          onClose={() => setGalleryId(null)}
        />
      )}
    </AnimatePresence>
  );

  return (
      <div>
        {header}

        {/* Category filter */}
        <div className={`grid grid-cols-3 gap-x-3 ${header ? 'mt-5' : ''}`}>
          {DECORATION_CATEGORIES.map((cat) => {
            const isActive = cat.id === activeCategory;
            const hasSelection = selection ? CATEGORY_OF[selection] === cat.id : false;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveCategory(cat.id)}
                className={`relative flex min-h-[52px] items-center justify-center px-1 py-2 text-center text-[15px] leading-tight transition-colors lg:text-[18px] ${flow.focus} ${
                  isActive ? 'border-b-2 border-[#a47c3e] text-[#7d5f31]' : 'border-b border-[#d9c8a5] text-[#1f1f1f]'
                }`}
              >
                {t(`menuBuilder.decoration.categories.${cat.id}`)}
                {/* marks the category that holds the current choice */}
                {hasSelection && (
                  <span aria-hidden="true" className="absolute right-0 top-1 h-1.5 w-1.5 rounded-full bg-[#33231c]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Collections in the active category */}
        <div key={activeCategory} className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 lg:gap-x-7">
          {category.collections.map((id) => {
            const isActive = selection === id;
            const name = t(`menuBuilder.decoration.collections.${id}.name`);
            return (
              <div key={id} onClick={() => onSelect(id)} className={`flex cursor-pointer flex-col pb-3 pt-5 ${flow.row}`}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`${t('menuBuilder.decoration.galleryChoose')}: ${name}`}
                  className={`relative block aspect-[3/2] w-full overflow-hidden rounded-[3px] bg-[#e2d6c0] transition-[transform,opacity] active:scale-[0.99] lg:hover:opacity-90 ${flow.focus}`}
                >
                  <Image
                    src={`/images/decorations/${id}.jpg`}
                    alt={name}
                    fill
                    className="object-cover"
                    sizes={DECORATION_SIZES}
                  />
                </button>

                <div className="mt-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="font-serif text-[20px] leading-snug text-[#1f1f1f]">{name}</h4>
                    {otherHint && otherSelection === id && (
                      <span className={`mt-0.5 flex items-center gap-1.5 ${flow.meta}`}>
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: otherHint.color }} aria-hidden="true" />
                        {otherHint.label}
                      </span>
                    )}
                  </div>
                  <FlowMark on={isActive} />
                </div>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[#6c655b]">
                  {t(`menuBuilder.decoration.collections.${id}.description`)}
                </p>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 pt-1.5">
                  <span className={flow.price}>{decorationPriceLabel(id, t, prices, lang)}</span>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      e.stopPropagation(); // view photos; don't also select
                      setGalleryId(id);
                    }}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] text-left text-[15px] text-[#1f1f1f] underline decoration-[#c9b58f] underline-offset-4 ${flow.focus}`}
                  >
                    {t('menuBuilder.decoration.viewCollection')}
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#7d5f31]" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Setup info + required hint */}
        <div className="space-y-1 pt-5">
          <p className="text-[15px] leading-relaxed text-[#6c655b]">{t('menuBuilder.decoration.setupInfo')}</p>
          {!complete && <p className={flow.price}>{t('menuBuilder.decoration.chooseAllHint')}</p>}
        </div>

        {gallery}
      </div>
    );
}

export default memo(DecorationSelector);
