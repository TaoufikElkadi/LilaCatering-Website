'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { PublicPrices } from '@/lib/price-config';
import { useLanguage } from './LanguageProvider';

type FlowComponent = typeof import('./MenuBuilderFlow').default;

// How far before the section the flow's code starts downloading: far enough
// that it is ready before the visitor can press the button.
const LOAD_AHEAD = '1500px 0px';

export default function MenuBuilder({ prices }: { prices: PublicPrices }) {
  const { t } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [Flow, setFlow] = useState<FlowComponent | null>(null);

  const loadFlow = useCallback(() => {
    import('./MenuBuilderFlow').then(
      (m) => setFlow(() => m.default),
      () => setFlowOpen(false) // offline: the next press tries again
    );
  }, []);
  const openFlow = () => {
    setFlowOpen(true);
    loadFlow();
  };

  useEffect(() => {
    // Back from the payment (?paid=1): the flow restores the offerte and opens itself.
    if (new URLSearchParams(window.location.search).get('paid') === '1') {
      loadFlow();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        loadFlow();
        observer.disconnect();
      },
      { rootMargin: LOAD_AHEAD }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [loadFlow]);

  return (
    <section ref={sectionRef} id="menu-builder" className="relative isolate overflow-x-clip bg-[#f6efe2] text-[#1f1a17]">
      {/* A wall of glazed zellige that gives way to plain ivory behind the text.
          One repeating picture, made by scripts/build-menu-zellige.py. */}
      <div className="menu-zellige pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />

      <div className="relative mx-auto flex max-w-xl flex-col items-center px-6 py-44 text-center lg:min-h-[760px] lg:max-w-[760px] xl:max-w-[1000px] lg:justify-center lg:py-28">
        <h2 className="text-balance font-display text-[clamp(38px,10.8vw,48px)] font-normal leading-[1.1] tracking-[-0.018em] text-[#1f1f1f] lg:text-[76px]">
          {t('menuBuilder.title')}
        </h2>
        <p className="mt-5 max-w-[440px] text-pretty font-display text-base leading-[1.625] text-[#3f3a34] lg:mt-6 lg:text-lg lg:leading-8">
          {t('menuBuilder.description')}
        </p>
        <button
          aria-haspopup="dialog"
          onPointerEnter={loadFlow}
          onFocus={loadFlow}
          onClick={openFlow}
          className="group mt-8 inline-flex min-h-14 w-full max-w-[360px] items-center justify-center gap-3.5 bg-[#33231c] px-[30px] py-3 text-[13px] uppercase leading-[18px] tracking-[0.18em] text-[#fff9ee] transition-colors hover:bg-[#4a352b] focus-visible:outline-offset-4 lg:mt-10 lg:w-auto"
        >
          {t('menuBuilder.buttons.start')}
          <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>

        {Flow && <Flow prices={prices} flowOpen={flowOpen} setFlowOpen={setFlowOpen} />}
      </div>
    </section>
  );
}
