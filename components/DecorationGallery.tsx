'use client';

// Full-screen photo gallery for one decoration collection: arrows, swipe,
// thumbnails and keyboard (←/→/Esc). Viewing only; the optional
// "Kies deze collectie" button calls back into the normal selection.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import Image from 'next/image';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { getLenis } from '@/lib/lenis';
import { useFlowMobile } from './flow/FlowKit';

interface DecorationGalleryProps {
  title: string;
  priceLabel: string;
  images: string[];
  isChosen: boolean;
  onChoose: () => void;
  onClose: () => void;
}

const SWIPE_PX = 60;
const SWIPE_VELOCITY = 400;

export default function DecorationGallery({ title, priceLabel, images, isChosen, onChoose, onClose }: DecorationGalleryProps) {
  const { t } = useLanguage();
  const mobile = useFlowMobile();
  const reduceMotion = useReducedMotion();
  const [[index, dir], setView] = useState<[number, number]>([0, 0]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const count = images.length;
  const many = count > 1;

  const go = useCallback(
    (step: number) => setView(([i]) => [(i + step + count) % count, step]),
    [count]
  );
  const goTo = useCallback((next: number) => setView(([i]) => [next, next >= i ? 1 : -1]), []);

  // Pause smooth scroll (unless the mobile flow already did), remember the
  // opener for focus return, and move focus into the dialog.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const lenis = getLenis();
    const wasStopped = lenis?.isStopped ?? true;
    if (!wasStopped) lenis?.stop();
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      if (!wasStopped) lenis?.start();
      opener?.focus?.();
    };
  }, []);

  // Keyboard: Esc closes, arrows navigate, Tab stays inside the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' && many) {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft' && many) {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, many, onClose]);

  // Keep the active thumbnail in view.
  useEffect(() => {
    const thumb = thumbsRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    thumb?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [index, reduceMotion]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_PX || info.velocity.x < -SWIPE_VELOCITY) go(1);
    else if (info.offset.x > SWIPE_PX || info.velocity.x > SWIPE_VELOCITY) go(-1);
  };

  const slide = reduceMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, x: 48 * dir },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -48 * dir },
        transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
      };

  const counter = t('menuBuilder.decoration.galleryPhotoOf').replace('{n}', String(index + 1)).replace('{total}', String(count));

  return createPortal(
    <motion.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-lenis-prevent
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.25 }}
      className="fixed inset-0 z-[90] flex flex-col bg-[#14110f] text-white"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Top bar: name, counter, close */}
      <div className="flex items-center gap-3 px-4 sm:px-8 pt-3 sm:pt-5 pb-2">
        <div className="min-w-0 flex-1">
          {/* inline colour: the global h1–h6 rule would otherwise paint it dark */}
          <h2 className={
              mobile
                ? 'font-serif text-[21px] leading-snug'
                : 'truncate font-serif font-light uppercase tracking-[0.14em] text-lg sm:text-2xl'
            } style={{ color: '#fff' }}>
            {title}
          </h2>
          <p className={
              mobile
                ? 'mt-0.5 text-[15px] leading-snug text-white/75'
                : 'mt-0.5 text-[11px] uppercase tracking-[0.22em] text-white/60'
            }>
            {priceLabel}
            {many && <span aria-live="polite"> · {counter}</span>}
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t('menuBuilder.decoration.galleryClose')}
          className={
              mobile
                ? 'flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
                : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/90 transition-colors hover:border-[#C19A5B] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
            }
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Photo stage (click on the dark backdrop closes) */}
      <div
        className="relative flex-1 min-h-0 overflow-hidden"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={index}
            {...slide}
            drag={many ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={many ? onDragEnd : undefined}
            className={`absolute inset-3 sm:inset-x-20 sm:inset-y-4 ${many ? 'cursor-grab active:cursor-grabbing touch-pan-y' : ''}`}
          >
            <Image
              src={images[index]}
              alt={many ? `${title} · ${counter}` : title}
              fill
              draggable={false}
              className="object-contain select-none pointer-events-none"
              sizes="100vw"
              quality={85}
              priority
            />
          </motion.div>
        </AnimatePresence>

        {many && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={t('menuBuilder.decoration.galleryPrev')}
              className={
              mobile
                ? 'left-2 absolute top-1/2 -translate-y-1/2 z-10 flex h-12 w-12 items-center justify-center rounded-[4px] bg-[#33231c]/80 text-[#f0d6a6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
                : 'absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-black/45 border border-white/15 text-white transition-colors hover:bg-[#9E7F57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
            }
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={t('menuBuilder.decoration.galleryNext')}
              className={
              mobile
                ? 'right-2 absolute top-1/2 -translate-y-1/2 z-10 flex h-12 w-12 items-center justify-center rounded-[4px] bg-[#33231c]/80 text-[#f0d6a6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
                : 'absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-black/45 border border-white/15 text-white transition-colors hover:bg-[#9E7F57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C19A5B]'
            }
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnails + choose */}
      <div className="px-4 sm:px-8 pt-3 pb-4 sm:pb-6 space-y-3 sm:space-y-4">
        {many && (
          <div ref={thumbsRef} className="flex justify-start sm:justify-center gap-2 overflow-x-auto scrollbar-hide">
            {images.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => goTo(i)}
                aria-label={t('menuBuilder.decoration.galleryPhotoOf').replace('{n}', String(i + 1)).replace('{total}', String(count))}
                aria-current={i === index}
                className={`relative h-14 w-20 sm:h-16 sm:w-24 shrink-0 overflow-hidden transition-[opacity,box-shadow] duration-200 ${
                  i === index ? 'opacity-100 ring-2 ring-[#C19A5B]' : 'opacity-55 hover:opacity-90'
                }${mobile ? ' rounded-[3px] ring-inset focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C19A5B]' : ''}`}
              >
                <Image src={src} alt="" fill className="object-cover" sizes="96px" />
              </button>
            ))}
          </div>
        )}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onChoose}
            className={
              mobile
                ? `relative inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[4px] px-6 py-3 text-[16px] font-medium leading-snug transition-transform active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C19A5B] ${
                    isChosen
                      ? 'border border-[#c9b58f] bg-[#33231c] text-[#f0d6a6]'
                      : 'bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] text-[#1f1f1f]'
                  }`
                : `inline-flex w-full sm:w-auto sm:min-w-[300px] items-center justify-center gap-2 px-8 py-3.5 text-[11px] uppercase tracking-[0.24em] transition-colors ${
                    isChosen
                      ? 'border border-[#C19A5B] bg-[#C19A5B]/15 text-[#E2C28C]'
                      : 'bg-[#9E7F57] text-white hover:bg-[#8B6E49]'
                  }`
            }
          >
            {mobile && !isChosen && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
            )}
            {isChosen && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            {isChosen ? t('menuBuilder.decoration.chosen') : t('menuBuilder.decoration.galleryChoose')}
          </button>
        </div>
      </div>
    </motion.div>,
    document.body
  );
}
