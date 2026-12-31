'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// Eight-pointed Moroccan star (khatam) — the shared ornamental motif.
export const StarSeal = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 1.6l2.47 4.2 4.73-1.27-1.27 4.73 4.2 2.47-4.2 2.47 1.27 4.73-4.73-1.27L12 22.4l-2.47-4.2-4.73 1.27 1.27-4.73L1.6 12l4.2-2.47L4.53 4.8l4.73 1.27L12 1.6z" />
  </svg>
);

// Two gold hairlines around a small diamond — sits under the builder kicker.
export const DiamondDivider = ({ className = '' }: { className?: string }) => (
  <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
    <span className="h-px w-12 sm:w-[52px] bg-gradient-to-r from-transparent to-[#b98a4f]" />
    <span className="w-2 h-2 rotate-45 bg-[#b98a4f]" />
    <span className="h-px w-12 sm:w-[52px] bg-gradient-to-l from-transparent to-[#b98a4f]" />
  </div>
);

// A number that rolls to its new value: the old figure slides out and the new
// one slides in from the direction of change (up when it grows).
export function RollingNumber({ value, className = '' }: { value: number | string; className?: string }) {
  // Direction derived during render from the previous value (StrictMode-safe).
  const [last, setLast] = useState({ value, dir: 1 });
  if (last.value !== value) setLast({ value, dir: Number(value) >= Number(last.value) ? 1 : -1 });
  const dir = last.value !== value ? (Number(value) >= Number(last.value) ? 1 : -1) : last.dir;
  return (
    <span className={`relative inline-flex overflow-hidden tabular-nums ${className}`}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span
          key={String(value)}
          custom={dir}
          variants={{
            enter: (d: number) => ({ y: `${d * 70}%`, opacity: 0 }),
            center: { y: '0%', opacity: 1 },
            exit: (d: number) => ({ y: `${d * -70}%`, opacity: 0 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
