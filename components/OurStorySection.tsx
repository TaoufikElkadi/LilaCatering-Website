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
    <section id="about" className="scroll-mt-24 bg-[#f6f2ec] text-[#1f1f1f] py-16 sm:py-24 md:py-32">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 sm:px-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16 lg:gap-24">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto aspect-[4/5] w-full max-w-[420px] overflow-hidden md:aspect-[386/609] md:max-w-none"
        >
          <Image
            src="/our-story-chef.jpg"
            alt={t('ourStorySection.imageAlt') as string}
            fill
            sizes="(min-width: 768px) 40vw, 90vw"
            className="object-cover object-[50%_70%]"
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.8, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-6 flex items-center gap-4 text-[#C19A5B]" aria-hidden="true">
            <span className="h-px w-14 bg-[#C19A5B]/60" />
            <ZelligeStar className="h-11 w-11 sm:h-12 sm:w-12" />
            <span className="h-px w-14 bg-[#C19A5B]/60" />
          </div>

          <h2 className="mb-7 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">
            {t('ourStorySection.title')}
          </h2>

          <div className="space-y-5 font-serif text-base leading-relaxed text-[#2b2925] sm:text-lg">
            {paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>

          <Link
            href={`/${lang}/about`}
            className="group mt-9 inline-flex items-center gap-3 border border-[#C19A5B] px-8 py-4 text-xs font-medium uppercase tracking-[0.28em] text-[#7a5a2b] transition-colors duration-300 hover:bg-[#C19A5B] hover:text-white"
          >
            {t('ourStorySection.cta')}
            <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
