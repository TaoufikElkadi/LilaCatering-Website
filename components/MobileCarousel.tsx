'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

// Equal-width slides with symmetric end padding keep both end cards centred.
// Native snap handles the gesture, including diagonal swipes and momentum.
export default function MobileCarousel({ children, label }: { children: ReactNode[]; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotion();

  function stride(el: HTMLDivElement) {
    return (el.scrollWidth - el.clientWidth) / Math.max(1, children.length - 1);
  }

  return (
    <div role="group" aria-label={label}>
      <div
        ref={track}
        onScroll={({ currentTarget }) => {
          const step = stride(currentTarget);
          if (step > 0) setActive(Math.round(currentTarget.scrollLeft / step));
        }}
        className="scrollbar-hide flex snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-[max(7vw,calc(50%-13rem))] [&>*]:w-full [&>*]:shrink-0 [&>*]:snap-center"
      >
        {children}
      </div>
      <div className="mt-3 flex justify-center">
        {children.map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`${label} ${index + 1} / ${children.length}`}
            aria-current={index === active}
            className="grid h-11 w-11 place-items-center"
            onClick={() => {
              const el = track.current;
              if (el) el.scrollTo({ left: index * stride(el), behavior: reduceMotion ? 'instant' : 'smooth' });
            }}
          >
            <span className={`block h-2 rounded-full transition-all ${index === active ? 'w-6 bg-[#a8824a]' : 'w-2 bg-[#C19A5B]/40'}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
