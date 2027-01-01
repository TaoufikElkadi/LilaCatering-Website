'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { useLanguage } from './LanguageProvider';

// Shared warm beige/cream blur-up placeholder (tiny 10px JPEG) for smooth loading.
const BLUR_DATA_URL =
  'data:image/jpeg;base64,/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAKAAoDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwChARN//9k=';

// All gallery photos live in /public/gallery as g-01.jpg … g-NN.jpg.
const GALLERY_COUNT = 47;

// Build the grid items with a repeating pattern of accent tiles (a large
// feature + occasional tall ones) for a masonry rhythm; the rest are uniform.
const galleryItems = Array.from({ length: GALLERY_COUNT }, (_, idx) => {
  const id = idx + 1;
  const m = idx % 8;
  const desktopSpan =
    m === 0
      ? 'md:col-span-2 md:row-span-2'
      : m === 3 || m === 6
        ? 'md:col-span-1 md:row-span-2'
        : 'md:col-span-1 md:row-span-1';
  // Row heights are fixed (280px), so narrow windows still need a minimum.
  const desktopSizes = m === 0 ? 'max(50vw, 576px)' : m === 3 || m === 6 ? 'max(25vw, 384px)' : 'max(25vw, 280px)';
  const mobileSpan = m === 0 ? 'col-span-2 row-span-2' : 'col-span-1';
  return {
    id,
    image: `/gallery/g-${String(id).padStart(2, '0')}.jpg`,
    alt: 'Lila Catering',
    mobileSpan,
    desktopSpan,
    desktopSizes,
  };
});

const StarIcon = () => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    className="h-4 w-4" 
    viewBox="0 0 24 24" 
    fill="currentColor"
  >
    <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
  </svg>
);

const galleryCopy = {
  nl: { view: 'Bekijk alle foto’s', close: 'Sluiten', prev: 'Vorige foto', next: 'Volgende foto' },
  en: { view: 'View all photos', close: 'Close', prev: 'Previous photo', next: 'Next photo' },
  fr: { view: 'Voir toutes les photos', close: 'Fermer', prev: 'Photo précédente', next: 'Photo suivante' },
};
const categories = ['all', 'dishes', 'events', 'decor'] as const;
const dishes = new Set([1, 7, 9, 10, 11, 12, 13, 14, 15, 16, 21, 23, 24, 26, 28, 29, 32, 33, 34, 40, 42, 45]);
const events = new Set([4, 6, 18, 22, 27, 30, 35, 36, 37, 39, 41, 44, 47]);

export function MobileGallery({ standalone = false }: { standalone?: boolean }) {
  const { lang, t } = useLanguage();
  const copy = galleryCopy[lang];
  const [category, setCategory] = useState<typeof categories[number]>('all');
  const [index, setIndex] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const photos = galleryItems.filter(({ id }) =>
    category === 'all' || category === (dishes.has(id) ? 'dishes' : events.has(id) ? 'events' : 'decor')
  );
  const move = (delta: number) => setIndex(i => i === null ? null : (i + delta + photos.length) % photos.length);
  const open = index !== null;

  useEffect(() => {
    const viewer = dialog.current;
    if (!viewer || !open) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const close = () => viewer.close();
    viewer.showModal();
    desktop.addEventListener('change', close);
    return () => {
      desktop.removeEventListener('change', close);
      viewer.close();
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      {standalone && (
        <div className="mb-5 flex flex-wrap gap-2">
          {categories.map(key => (
            <button key={key} aria-pressed={category === key} onClick={() => setCategory(key)}
              className="min-h-11 border border-[#ab926e] px-4 text-sm aria-pressed:bg-[#816240] aria-pressed:text-white">
              {t(`galleryPage.categories.${key}`)}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {photos.slice(0, standalone ? photos.length : 5).map((photo, i) => (
          <button key={photo.id} type="button" onClick={() => setIndex(i)}
            aria-label={`${t('gallery.title')} ${i + 1} / ${photos.length}`}
            className={`relative overflow-hidden bg-[#dcd3c5] ${i === 0 ? 'col-span-2 aspect-[3/2] sm:row-span-2 sm:aspect-auto' : 'aspect-[5/4]'}`}>
            <Image src={photo.image} alt="" fill sizes={i === 0 ? '(max-width: 639px) calc(100vw - 40px), 50vw' : '(max-width: 639px) 50vw, 25vw'} className="object-cover" placeholder="blur" blurDataURL={BLUR_DATA_URL} />
            {i === 0 && <Maximize2 aria-hidden className="absolute bottom-3 right-3 h-9 w-9 rounded-full bg-black/50 p-2.5 text-white" />}
          </button>
        ))}
      </div>
      {!standalone && (
        <button type="button" onClick={() => setIndex(0)}
          className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 border border-[#9E7F57] px-2 text-[11px] uppercase tracking-[0.14em] text-[#714f29]">
          {copy.view} ({photos.length}) <ChevronRight className="h-4 w-4" />
        </button>
      )}

      <dialog ref={dialog} data-lenis-prevent aria-label={t('gallery.title')}
        onClose={() => setIndex(null)}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft') move(-1);
          if (event.key === 'ArrowRight') move(1);
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col bg-[#191411] text-[#fff9ee] backdrop:bg-black open:flex">
        <div className="flex items-center justify-between px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <span className="text-xs uppercase tracking-[0.25em]">Lila Catering</span>
          <button className="grid h-11 w-11 place-items-center" aria-label={copy.close} onClick={() => dialog.current?.close()}><X /></button>
        </div>
        <div className="relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom"
          onTouchStart={e => {
            const touch = e.touches[0];
            start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
          }}
          onTouchEnd={e => {
            if (!start.current) return;
            const dx = e.changedTouches[0].clientX - start.current.x;
            const dy = e.changedTouches[0].clientY - start.current.y;
            if (Math.abs(dx) > Math.max(40, Math.abs(dy))) move(dx < 0 ? 1 : -1);
            start.current = null;
          }}>
          {index !== null && <Image key={photos[index].id} src={photos[index].image} alt={photos[index].alt} fill sizes="100vw" loading="eager" className="object-contain" />}
        </div>
        <div className="flex items-center justify-center gap-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button className="grid h-12 w-12 place-items-center" aria-label={copy.prev} onClick={() => move(-1)}><ChevronLeft /></button>
          <span className="w-20 text-center tabular-nums" aria-live="polite">{(index ?? 0) + 1} / {photos.length}</span>
          <button className="grid h-12 w-12 place-items-center" aria-label={copy.next} onClick={() => move(1)}><ChevronRight /></button>
        </div>
      </dialog>
    </div>
  );
}

export default function Gallery() {
  const { t } = useLanguage();
  
  return (
    <section id="gallery" className="py-12 sm:py-20 md:py-28 bg-[#ebe6dc]">
      <div className="max-w-[90rem] mx-auto px-5 sm:px-8 lg:px-12 xl:px-16">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mb-6 sm:mb-12"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#6c655b] mb-3 sm:mb-6">
            <StarIcon />
            <span className="uppercase tracking-[0.2em] sm:tracking-[0.25em] font-light">{t('gallery.kicker')}</span>
          </div>

          <h2 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-serif font-light text-[#1f1f1f] tracking-tight leading-[0.9] mb-2 sm:mb-3">
            {t('gallery.title')}
          </h2>
          <p className="text-sm sm:text-base md:text-lg text-[#6c655b] font-light max-w-2xl">
            {t('gallery.description')}
          </p>
        </motion.div>

        <MobileGallery />
        <div className="hidden lg:grid grid-flow-dense grid-cols-2 md:grid-cols-3 lg:grid-cols-4 auto-rows-[140px] sm:auto-rows-[200px] md:auto-rows-[280px] gap-2 sm:gap-4">
          {galleryItems.map((item, index) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.5, delay: index * 0.05 }}
              className={`${item.mobileSpan} ${item.desktopSpan} group overflow-hidden cursor-pointer bg-[#dcd3c5]`}
            >
              <motion.div
                className="relative w-full h-full"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 1.02 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <Image
                  src={item.image}
                  alt={item.alt}
                  fill
                  className="object-cover"
                  sizes={item.desktopSizes}
                  quality={75}
                  loading="lazy"
                  placeholder="blur"
                  blurDataURL={BLUR_DATA_URL}
                />

                {/* Subtle overlay on hover/tap */}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 group-active:bg-black/10 transition-all duration-500" />
              </motion.div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

