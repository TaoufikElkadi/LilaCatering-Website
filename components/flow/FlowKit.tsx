'use client';

/*
 * "Fotokop" — the visual language of the full-screen mobile menu flow: a photo
 * header that states the current answer, and a plain ivory sheet with hairline
 * rows underneath. Everything here is mobile-only; desktop keeps MenuDecor.
 */

import { createContext, useContext, type ReactNode } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';

const FlowMobileContext = createContext(false);
/** Wraps the full-screen mobile flow; steps read it to pick their mobile view. */
export const FlowMobileProvider = FlowMobileContext.Provider;
export const useFlowMobile = () => useContext(FlowMobileContext);

export const FLOW_EASE = [0.22, 1, 0.36, 1] as const;

/** Shared class strings, so every step uses the same type sizes and lines. */
export const flow = {
  /** Horizontal page padding of the ivory sheet. */
  sheet: 'px-5',
  row: 'border-b border-[#e2d6c0]',
  heading: 'font-serif text-[21px] leading-snug text-[#1f1f1f]',
  name: 'font-serif text-[19px] leading-snug text-[#1f1f1f]',
  body: 'text-[16px] leading-relaxed text-[#1f1f1f]',
  meta: 'text-[14px] leading-snug text-[#6c655b]',
  price: 'text-[15px] text-[#7d5f31]',
  /** Square 48px − / + button. */
  stepper:
    'flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border border-[#c9b58f] text-[#7d5f31] transition-transform active:scale-95 disabled:opacity-35',
  focus: 'outline-none focus-visible:ring-2 focus-visible:ring-[#9E7F57] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f3ec]',
} as const;

/** Photo header. Cross-fades when the photo or the answer changes. */
export function FlowHero({
  image,
  position = 'center',
  title,
  subtitle,
  big = false,
  tall = false,
}: {
  image: string;
  position?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Oversized title, for the guest count. */
  big?: boolean;
  tall?: boolean;
}) {
  return (
    <header
      className={`relative isolate flex flex-col justify-end overflow-hidden bg-[#33231c] px-5 pb-6 pt-24 text-white ${
        tall ? 'min-h-[min(330px,42svh)]' : 'min-h-[min(250px,33svh)]'
      }`}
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
          <Image src={image} alt="" fill priority sizes="100vw" className="object-cover" style={{ objectPosition: position }} />
        </motion.div>
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(30,18,12,0.62)_0%,rgba(30,18,12,0.14)_38%,rgba(30,18,12,0.84)_100%)]"
      />
      <h3
        className={`font-serif font-normal tracking-[0] text-white [text-wrap:balance] ${
          big ? 'text-[84px] leading-[0.95]' : 'text-[clamp(30px,9.4vw,38px)] leading-[1.1]'
        }`}
      >
        {title}
      </h3>
      {subtitle && <p className="mt-1.5 text-[15px] leading-snug text-white/90">{subtitle}</p>}
    </header>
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
export const FLOW_EVENT_IMAGES: Record<string, string> = {
  wedding: '/gallery/g-47.jpg',
  engagement: '/gallery/g-27.jpg',
  henna: '/gallery/g-38.jpg',
  birth: '/gallery/g-12.jpg',
  other: '/gallery/g-41.jpg',
};
