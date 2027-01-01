'use client';

import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';

const photoAlt = {
  nl: 'Marokkaanse zoetigheden in bewerkte goudkleurige schalen op een gedekte tafel.',
  en: 'Moroccan sweets in engraved golden bowls on a laid table.',
  fr: 'Douceurs marocaines dans des coupes dorées ciselées sur une table dressée.',
};

/** A plain ivory sheet with photo and text, on a wall of carved plaster.
    The wall is one repeating tile, made by scripts/build-iftar-pattern.py. */
export default function IftarSection() {
  const { t, lang } = useLanguage();

  return (
    <section
      id="iftar"
      aria-labelledby="iftar-title"
      className="bg-[#e0d5c2] bg-[url('/images/iftar/plaster.svg')] bg-[length:150px_109px] bg-center px-6 py-[88px] text-[#1f1f1f] antialiased md:bg-[length:209px_152px] md:px-12 md:py-[120px] lg:px-20"
    >
      <div className="mx-auto grid max-w-[1120px] bg-[#f6f2ec] md:min-h-[620px] md:grid-cols-[3fr_4fr]">
        <div className="relative aspect-[342/360] md:aspect-auto">
          <Image
            src="/gallery/g-12.jpg"
            alt={photoAlt[lang]}
            fill
            sizes="(min-width: 1280px) 480px, (min-width: 768px) 440px, 100vw"
            className="object-cover object-[60%_62%]"
          />
        </div>
        <div className="flex flex-col items-start justify-center px-6 py-16 md:px-10 md:py-20 lg:px-[88px]">
          <h2 id="iftar-title" className="text-[clamp(38px,10.8vw,48px)] leading-[1.1] tracking-[-0.018em] text-inherit md:text-[clamp(44px,5.28vw,76px)]">
            {t('iftar.title')}
          </h2>
          <p className="mt-5 max-w-[464px] text-base leading-[1.625] text-[#3f3a34] md:mt-[26px] lg:text-xl lg:leading-8">
            {t('iftar.body')}
          </p>
          <a
            href="#menu-builder"
            className="group mt-[30px] inline-flex min-h-14 max-w-full items-center justify-center gap-3.5 bg-[#33231c] px-[30px] py-3 text-[13px] uppercase leading-[18px] tracking-[0.18em] text-[#fff9ee] transition-colors hover:bg-[#4a352b] focus-visible:outline-offset-4 md:mt-10"
          >
            {t('iftar.cta')}
            <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
