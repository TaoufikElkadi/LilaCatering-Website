'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import ZelligeStar from './ZelligeStar';

// Landing: short "Ons verhaal" block between the hero and the services.
// id="about" is the target of the nav's "Over ons" link.
export default function OurStorySection() {
  const { t, lang } = useLanguage();
  const paragraphs = (t('ourStorySection.paragraphs') as string[]) ?? [];

  return (
    <section id="about" className="lg:scroll-mt-24 bg-[#f6f2ec] text-[#1f1f1f] py-12 sm:py-24 md:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-7 px-5 sm:px-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-14 lg:gap-20">
        <motion.figure
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[520px] md:max-w-none"
        >
          <div className="relative aspect-square sm:aspect-[4/5] w-full overflow-hidden md:aspect-[2/3]">
            <Image
              src="/our-story-yassine.jpg"
              alt={t('ourStorySection.imageAlt') as string}
              fill
              sizes="(min-width: 1280px) 640px, (min-width: 768px) 50vw, 100vw"
              className="object-cover object-[50%_20%] md:object-center"
            />
          </div>
          <figcaption className="mt-4 flex flex-col gap-1 border-b sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 border-[#C19A5B]/40 pb-3">
            <span className="font-serif text-lg text-[#1f1f1f]">{t('ourStorySection.founderName')}</span>
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#7a5a2b]">{t('ourStorySection.founderRole')}</span>
          </figcaption>
        </motion.figure>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.8, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-3 sm:mb-6 flex items-center gap-4 text-[#C19A5B]" aria-hidden="true">
            <span className="h-px w-14 bg-[#C19A5B]/60" />
            <ZelligeStar className="h-11 w-11 sm:h-12 sm:w-12" />
            <span className="h-px w-14 bg-[#C19A5B]/60" />
          </div>

          <h2 className="mb-4 sm:mb-7 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">
            {t('ourStorySection.title')}
          </h2>

          <div className="space-y-5 font-serif text-base leading-relaxed text-[#2b2925] sm:text-lg">
            {paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>

          <Link
            href={`/${lang}/about`}
            className="group mt-6 sm:mt-9 inline-flex w-full justify-center text-center sm:w-auto items-center gap-3 border border-[#C19A5B] px-3 sm:px-8 py-4 text-xs font-medium uppercase tracking-[0.14em] sm:tracking-[0.28em] text-[#7a5a2b] transition-colors duration-300 hover:bg-[#C19A5B] hover:text-white"
          >
            {t('ourStorySection.cta')}
            <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
