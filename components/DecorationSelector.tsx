'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { memo, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Check, ArrowRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { StepHeader, StarSeal } from './MenuDecor';
import { decorationImages, type DecorationId, type DecorationPrice } from '@/lib/decoration';
import DecorationGallery from './DecorationGallery';
import type { PublicPrices } from '@/lib/price-config';
import { formatPriceText, type Lang } from '@/utils/translations';
import { usePrices } from './PricesProvider';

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

  return (
    <div className="space-y-8">
      <StepHeader title={t('menuBuilder.decoration.title')} subtitle={t('menuBuilder.decoration.subtitle')} />
      {header}

      {/* Category pills */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 max-w-5xl mx-auto">
        {DECORATION_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          const hasSelection = selection ? CATEGORY_OF[selection] === cat.id : false;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`relative px-5 sm:px-7 py-2.5 text-[11px] sm:text-xs uppercase tracking-[0.2em] transition-[color,border-color,transform] duration-300 border active:scale-[0.97] ${
                isActive
                  ? 'border-[#9E7F57] text-white'
                  : 'bg-transparent border-[#d8c9a6] text-[#6c655b] hover:border-[#C19A5B] hover:text-[#a8824a]'
              }`}
            >
              {/* the gold fill slides between categories */}
              {isActive && (
                <motion.span
                  layoutId="decor-category-fill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute -inset-px bg-[#9E7F57]"
                />
              )}
              <span className="relative">{t(`menuBuilder.decoration.categories.${cat.id}`)}</span>
              <AnimatePresence initial={false}>
                {hasSelection && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ type: 'spring', stiffness: 600, damping: 22 }}
                    className={`relative ml-2 inline-block w-1.5 h-1.5 rounded-full align-middle ${isActive ? 'bg-white' : 'bg-[#C19A5B]'}`}
                  />
                )}
              </AnimatePresence>
            </button>
          );
        })}
      </div>

      {/* Collections in the active category */}
      <div className="max-w-5xl mx-auto space-y-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeCategory}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
            className="space-y-6"
          >
            {category.collections.map((id, index) => {
              const isActive = selection === id;
              return (
                <motion.div
                  key={id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className="relative"
                >
                  <motion.div
                    onClick={() => onSelect(id)}
                    whileTap={{ scale: 0.99 }}
                    className={`group block w-full cursor-pointer text-left transition-[padding,background-color] duration-300 ${
                      isActive ? 'p-1.5 bg-[#9E7F57]' : 'p-0'
                    }`}
                  >
                    <div
                      className={`grid grid-cols-1 lg:grid-cols-[52%_1fr] bg-[#faf6ee] transition-shadow duration-500 ${
                        isActive
                          ? 'shadow-[0_24px_60px_-26px_rgba(120,90,40,0.55)]'
                          : 'border border-[#e2d8c5] shadow-[0_12px_32px_-22px_rgba(60,45,25,0.3)] group-hover:border-[#d0bd94] group-hover:shadow-[0_22px_54px_-26px_rgba(80,60,30,0.4)]'
                      }`}
                    >
                      {/* Collection photo */}
                      <button
                        type="button"
                        aria-pressed={isActive}
                        aria-label={`${t('menuBuilder.decoration.galleryChoose')}: ${t(`menuBuilder.decoration.collections.${id}.name`)}`}
                        className="relative block w-full h-56 sm:h-72 lg:h-auto lg:min-h-[320px] overflow-hidden bg-[#d8d2c6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]"
                      >
                        <Image
                          src={`/images/decorations/${id}.jpg`}
                          alt={t(`menuBuilder.decoration.collections.${id}.name`)}
                          fill
                          className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                          sizes="(max-width: 1024px) 100vw, 52vw"
                        />
                        {isActive && (
                          <motion.span
                            initial={{ opacity: 0, y: -8, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                            className="absolute top-4 left-4 inline-flex items-center gap-2 bg-[#9E7F57] text-white text-[11px] font-medium uppercase tracking-[0.22em] px-4 py-2"
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            {t('menuBuilder.decoration.chosen')}
                          </motion.span>
                        )}
                        {/* Price per table */}
                        <span className="absolute bottom-0 right-0 bg-[#1f1f1f]/85 text-white text-[11px] sm:text-xs font-light tracking-[0.06em] px-3.5 py-2">
                          {decorationPriceLabel(id, t, prices, lang)}
                        </span>
                      </button>

                      {/* Detail panel */}
                      <div className="flex flex-col justify-center px-6 sm:px-9 py-7 sm:py-8">
                        {otherHint && otherSelection === id && (
                          <span className="mb-2 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#8a8275]">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: otherHint.color }} aria-hidden="true" />
                            {otherHint.label}
                          </span>
                        )}
                        <h4 className="text-xl sm:text-2xl font-serif font-light tracking-[0.12em] text-[#1f1f1f] uppercase">
                          {t(`menuBuilder.decoration.collections.${id}.name`)}
                        </h4>

                        <div className="flex items-center gap-3 mt-3 mb-4">
                          <span className="h-px w-8 bg-gradient-to-r from-[#C19A5B]/70 to-transparent" />
                          <StarSeal className="w-2.5 h-2.5 text-[#C19A5B]" />
                          <span className="h-px w-8 bg-gradient-to-l from-[#C19A5B]/70 to-transparent" />
                        </div>

                        <p className="text-[13px] sm:text-sm text-[#5f584d] leading-relaxed font-light">
                          {t(`menuBuilder.decoration.collections.${id}.description`)}
                        </p>

                        <button
                          type="button"
                          aria-haspopup="dialog"
                          onClick={(e) => {
                            e.stopPropagation(); // view photos; don't also select
                            setGalleryId(id);
                          }}
                          className={`mt-7 inline-flex items-center justify-center gap-2 w-full border py-3 text-[11px] uppercase tracking-[0.24em] transition-colors duration-300 hover:border-[#C19A5B] hover:bg-[#C19A5B]/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B] ${
                            isActive
                              ? 'border-[#C19A5B] bg-[#C19A5B]/10 text-[#a8824a]'
                              : 'border-[#d8c9a6] text-[#a8824a] group-hover:border-[#C19A5B] group-hover:bg-[#C19A5B]/[0.06]'
                          }`}
                        >
                          {t('menuBuilder.decoration.viewCollection')}
                          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>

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

      {/* Setup info + required hint */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="text-center pt-6 border-t border-[#e7ddcb] space-y-1 max-w-5xl mx-auto"
      >
        <p className="text-[11px] text-[#8a8275] tracking-[0.22em] font-light uppercase">
          {t('menuBuilder.decoration.setupInfo')}
        </p>
        {!complete && (
          <p className="text-[11px] text-[#a8824a] tracking-[0.16em] font-light">
            {t('menuBuilder.decoration.chooseAllHint')}
          </p>
        )}
      </motion.div>
    </div>
  );
}

export default memo(DecorationSelector);
