'use client';

import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from './LanguageProvider';

const teaAlt = {
  nl: 'Een medewerkster van Lila Catering schenkt Marokkaanse thee uit een gouden theepot.',
  en: 'A member of the Lila Catering team pours Moroccan tea from a golden teapot.',
  fr: 'Une membre de l’équipe Lila Catering sert le thé marocain avec une théière dorée.',
};

export default function IftarSection() {
  const { t, lang } = useLanguage();

  return (
    <section
      id="iftar"
      aria-labelledby="iftar-title"
      className="grid overflow-hidden bg-[#33231c] text-[#fff9ee] antialiased md:min-h-[clamp(470px,46.754vw,960px)] md:grid-cols-[1017fr_739fr]"
    >
      <div className="relative flex items-center justify-center bg-[radial-gradient(ellipse_at_15%_43%,#34251d_0%,#33231c_58%,#30201a_100%)] py-16 pb-24 md:py-14">
        <Image
          src="/images/iftar/mosaic-corner.webp"
          alt=""
          width={496}
          height={821}
          sizes="(min-width: 768px) 29vw, 40vw"
          className="pointer-events-none absolute bottom-0 left-0 h-auto max-h-full w-[40%] md:w-[48.77%] max-lg:[mask-image:linear-gradient(transparent,black_6%)]"
        />

        <div className="relative flex w-[84%] max-w-lg flex-col items-center gap-5 text-center [text-shadow:0_1px_3px_#190e0999] md:bottom-[0.2vw] md:left-[0.15vw] md:w-[72%] md:max-w-[clamp(370px,40.25vw,760px)] md:gap-[clamp(18px,1.8vw,34px)]">
          <p className="text-[clamp(9.4px,0.94vw,16px)] font-normal uppercase leading-tight tracking-[0.35em] text-[#e7c792]">
            Lila Catering
          </p>
          <h2 id="iftar-title" className="text-[clamp(38px,5.31vw,102px)] leading-[1.08] tracking-[-0.018em] text-inherit">
            {t('iftar.title')}
          </h2>
          <p className="text-[clamp(14.85px,1.485vw,27px)] leading-[1.51] tracking-normal [font-variation-settings:'opsz'_20] max-md:text-base">
            {t('iftar.body')}
          </p>
          <a
            href="#menu-builder"
            className="group inline-flex min-h-[clamp(44px,4.27vw,80px)] min-w-[clamp(228px,22.72vw,420px)] max-w-full items-center justify-center gap-3 border border-[#ecd3ab] bg-[#372e25] px-4 py-3 text-[clamp(9.4px,0.94vw,16px)] font-normal uppercase tracking-[0.21em] transition-colors hover:bg-[#ecd3ab] hover:text-[#35261e] hover:[text-shadow:none] focus-visible:outline-offset-4"
          >
            {t('iftar.cta')}
            <ChevronRight className="h-[1em] w-[1em] transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="relative order-first aspect-[5/4] md:order-last md:aspect-auto">
        <Image
          src="/images/iftar/tea-service.webp"
          alt={teaAlt[lang]}
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover object-[50%_35%] md:object-center"
        />
      </div>
    </section>
  );
}
