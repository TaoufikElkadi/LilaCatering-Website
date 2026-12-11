'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';

/*
 * "Iftar op locatie". Same typography and style as the "Ons verhaal" section
 * under the hero (serif title and body, outlined gold button). The carved
 * zellige hangs on the right; the background ends on the colour Testimonials
 * starts with.
 */
const ZELLIGE = '/images/iftar/iftar-pattern-corner.4a9938e6.png';
const EASE = [0.22, 1, 0.36, 1] as const;

export default function IftarSection() {
  const { t } = useLanguage();

  return (
    <section id="iftar" className="relative overflow-hidden bg-[#f3ede2] py-16 text-[#1f1f1f] sm:py-24 md:py-32">
      {/* Carved zellige on the right (decoration only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 right-0 hidden aspect-[1024/1536] w-[30vw] max-w-[460px] opacity-70 md:block"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0%, #000 18%, #000 80%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 18%, #000 80%, transparent 100%)',
        }}
      >
        {/* the asset sweeps out of a bottom corner; flipped, it hangs from the top */}
        <Image src={ZELLIGE} alt="" fill sizes="30vw" quality={75} className="-scale-y-100 object-cover" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.8, ease: EASE }}
        className="relative mx-auto max-w-6xl px-6 sm:px-10"
      >
        <div className="max-w-2xl">
          <h2 className="mb-7 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">{t('iftar.title')}</h2>

          <p className="font-serif text-base leading-relaxed text-[#2b2925] sm:text-lg">{t('iftar.body')}</p>

          <a
            href="#menu-builder"
            className="group mt-9 inline-flex items-center gap-3 border border-[#C19A5B] px-8 py-4 text-xs font-medium uppercase tracking-[0.28em] text-[#7a5a2b] transition-colors duration-300 hover:bg-[#C19A5B] hover:text-white"
          >
            {t('iftar.cta')}
            <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </a>
        </div>
      </motion.div>
    </section>
  );
}
