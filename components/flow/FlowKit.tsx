'use client';

/*
 * "Fotokop" — the visual language of the full-screen menu flow: a photo that
 * states the current answer, and a plain ivory sheet with hairline rows. On a
 * phone the photo is the header; from 1024px it fills the left side.
 */

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';

export const FLOW_EASE = [0.22, 1, 0.36, 1] as const;

/** Shared class strings, so every step uses the same type sizes and lines. */
export const flow = {
  row: 'border-b border-[#e2d6c0]',
  heading: 'font-serif text-[21px] leading-snug text-[#1f1f1f] lg:text-[23px]',
  name: 'font-serif text-[19px] leading-snug text-[#1f1f1f] lg:text-[22px]',
  body: 'text-[16px] leading-relaxed text-[#1f1f1f]',
  meta: 'text-[14px] leading-snug text-[#6c655b] lg:text-[15px]',
  price: 'text-[15px] text-[#7d5f31] lg:text-[16px]',
  /** Square 48px − / + button. */
  stepper:
    'flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border border-[#c9b58f] text-[#7d5f31] transition-transform active:scale-95 disabled:opacity-35',
  focus: 'outline-none focus-visible:ring-2 focus-visible:ring-[#9E7F57] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f3ec]',
} as const;

const PHOTO_LABELS = {
  nl: { prev: 'Vorige foto', next: 'Volgende foto' },
  en: { prev: 'Previous photo', next: 'Next photo' },
  fr: { prev: 'Photo précédente', next: 'Photo suivante' },
} as const;

const SWIPE_PX = 45;

/**
 * The photo with the current answer. Cross-fades when the photo or the answer
 * changes. Given several photos (a decoration collection), the visitor can
 * browse them with the arrows or a swipe.
 */
export function FlowHero({
  images,
  position = 'center',
  title,
  subtitle,
  big = false,
  tall = false,
  narrow = false,
  lang,
}: {
  images: string[];
  position?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Oversized title, for the guest count. */
  big?: boolean;
  tall?: boolean;
  /** Slimmer photo on desktop, so the dish cards keep their size. */
  narrow?: boolean;
  lang: keyof typeof PHOTO_LABELS;
}) {
  const set = images.join();
  const [view, setView] = useState({ set, index: 0 });
  // Another collection starts at its first photo again.
  const index = view.set === set ? view.index : 0;
  const count = images.length;
  const many = count > 1;
  const go = (step: number) => setView({ set, index: (index + step + count) % count });
  const image = images[index];
  const arrow =
    'flex h-11 w-11 items-center justify-center rounded-[4px] border border-white/50 bg-[#1e120c]/25 text-white outline-none transition-colors hover:bg-[#1e120c]/55 focus-visible:ring-2 focus-visible:ring-[#dcb673] lg:h-[52px] lg:w-[52px]';

  return (
    <motion.header
      onPanEnd={(_, info) => {
        if (many && Math.abs(info.offset.x) > SWIPE_PX && Math.abs(info.offset.x) > Math.abs(info.offset.y)) go(info.offset.x < 0 ? 1 : -1);
      }}
      className={`relative isolate flex flex-col justify-end overflow-hidden bg-[#33231c] px-5 pb-6 pt-24 text-white lg:fixed lg:inset-y-0 lg:left-0 lg:min-h-0 lg:w-[var(--flow-photo)] lg:pb-14 ${
        narrow ? 'lg:px-6 xl:px-8' : 'lg:px-10 xl:px-14'
      } ${many ? 'touch-pan-y' : ''} ${tall ? 'min-h-[min(330px,42svh)]' : 'min-h-[min(250px,33svh)]'}`}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={image}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: FLOW_EASE }}
          className="absolute inset-0 -z-20"
        >
          <Image src={image} alt="" fill priority draggable={false} sizes={FLOW_HERO_SIZES} className="object-cover" style={{ objectPosition: position }} />
        </motion.div>
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(30,18,12,0.62)_0%,rgba(30,18,12,0.14)_38%,rgba(30,18,12,0.84)_100%)]"
      />
      <Image src="/logo-mark.png" alt="" width={39} height={70} className="absolute top-10 hidden h-[70px] w-auto lg:block" />
      <h3
        className={`font-serif font-normal tracking-[0] text-white [text-wrap:balance] ${
          big
            ? 'text-[84px] leading-[0.95] lg:text-[clamp(110px,10.3vw,148px)]'
            : `text-[clamp(30px,9.4vw,38px)] leading-[1.1] ${narrow ? 'lg:text-[clamp(25px,2.4vw,42px)]' : 'lg:text-[clamp(42px,4.1vw,60px)]'}`
        }`}
      >
        {title}
      </h3>
      {subtitle && <p className="mt-1.5 text-[15px] leading-snug text-white/90 lg:mt-3 lg:text-[18px] lg:leading-normal">{subtitle}</p>}
      {many && (
        <div className="mt-4 flex items-center gap-3 lg:mt-6">
          <button type="button" onClick={() => go(-1)} aria-label={PHOTO_LABELS[lang].prev} className={arrow}>
            <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <span aria-live="polite" className="min-w-[52px] text-center text-[16px] tabular-nums">
            {index + 1} / {count}
          </span>
          <button type="button" onClick={() => go(1)} aria-label={PHOTO_LABELS[lang].next} className={arrow}>
            <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </motion.header>
  );
}

/** Round choice mark: gold outline, or filled brown with a check. */
export function FlowMark({ on, className = '' }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
        on ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-transparent'
      } ${className}`}
    >
      <Check className="h-[15px] w-[15px]" strokeWidth={2.4} />
    </span>
  );
}

/** Square tick box, for "I don't have a venue yet"-type options. */
export function FlowBox({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[3px] border transition-colors duration-200 ${
        on ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#b99b67] text-transparent'
      }`}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
    </span>
  );
}

/** Visual switch; put it inside a role="switch" button. */
export function FlowSwitch({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 ${on ? 'bg-[#33231c]' : 'bg-[#d9cfbd]'}`}>
      <span className={`h-[22px] w-[22px] rounded-full bg-white transition-transform duration-200 ${on ? 'translate-x-5' : ''}`} />
    </span>
  );
}

/** Event photos (own gallery work), shared by the type list and the header. */
export const FLOW_HERO_SIZES = '(min-width: 1024px) 40vw, 100vw';
export const FLOW_EVENT_IMAGES: Record<string, string> = {
  wedding: '/gallery/g-47.jpg',
  engagement: '/gallery/g-27.jpg',
  henna: '/gallery/g-38.jpg',
  birth: '/gallery/g-12.jpg',
  other: '/gallery/g-41.jpg',
};
