'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicPrices } from '@/lib/price-config';
import { useLanguage } from './LanguageProvider';
import { StarSeal as DecorStar, DiamondDivider } from './MenuDecor';

type FlowComponent = typeof import('./MenuBuilderFlow').default;

// How far before the section the flow's code starts downloading: far enough
// that it is ready before the visitor can press the button.
const LOAD_AHEAD = '1500px 0px';

/*
 * Carved Moorish arch for the section's edges: the arch head (424x696 source,
 * drawn 280px wide) with its straight pillar continued below as a repeating
 * slice. The strip narrows with the viewport and fades on its inner edge; the
 * whole arch fades in at the top and out at the bottom, so it rises out of
 * and settles back into the neighbouring sections.
 */
const ARCH_STRIP_WIDTH = 'w-[clamp(90px,calc((100vw-1248px)/2+30px),280px)]';
const ARCH_FADE_Y = 'linear-gradient(to bottom, transparent, #000 140px, #000 calc(100% - 280px), transparent)';
const ARCH_FADE_X = 'linear-gradient(to right, transparent, #000 48px)';

function CarvedArch({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      className={`absolute top-0 bottom-0 hidden lg:block ${ARCH_STRIP_WIDTH} ${side === 'right' ? 'right-0' : 'left-0 -scale-x-100'}`}
      style={{ maskImage: ARCH_FADE_X, WebkitMaskImage: ARCH_FADE_X }}
    >
      <div className="absolute inset-0" style={{ maskImage: ARCH_FADE_Y, WebkitMaskImage: ARCH_FADE_Y }}>
        <div
          className="absolute inset-x-0 top-[440px] bottom-0"
          style={{
            backgroundImage: "url('/images/menu-builder/arch-carved-pillar.webp')",
            backgroundRepeat: 'repeat-y',
            backgroundPosition: 'right top',
            backgroundSize: '280px 33px',
          }}
        />
        <div
          className="absolute right-0 top-0 h-[460px] w-[280px]"
          style={{
            backgroundImage: "url('/images/menu-builder/arch-carved.webp')",
            backgroundRepeat: 'no-repeat',
            backgroundSize: '280px 460px',
          }}
        />
      </div>
    </div>
  );
}

/**
 * The menu builder section on the page. The full-screen flow behind its button
 * is a separate download (MenuBuilderFlow).
 */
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
    <section ref={sectionRef} id="menu-builder" className="relative isolate overflow-x-clip py-12 lg:py-24 bg-gradient-to-b from-[#f6ece2] via-[#f5ede5] to-[#f2e9e0] text-[#1f1a17]">
      {/* Atmosphere: a carved Moorish arch framing each edge, the left one
          mirrored (its pillar continues down long steps). The arches start
          at the top of the section and fade in, so they belong to the menu
          builder rather than to Testimonials above. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bottom-0 -z-10" aria-hidden="true">
        <CarvedArch side="right" />
        <CarvedArch side="left" />
        {/* hand the colour over to the Galerij section below */}
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent to-[#ebe6dc]" />
      </div>

      {/* On desktop the content narrows to the space between the two arches
          (each arch strip is clamp(90px, …, 280px) wide), with a gutter. */}
      <div className="menu-builder-inner relative mx-auto max-w-xl px-5 sm:px-6 lg:px-4">
        {/* Header */}
        <div className="text-center">
          <p className="font-display font-normal text-[11px] sm:text-[14px] uppercase tracking-[0.36em] text-[#4a4038]">{t('menuBuilder.kicker')}</p>
          <DiamondDivider className="mt-4" />
          <h2 className="mt-3 font-display text-[clamp(30px,8.5vw,36px)] sm:text-[48px] lg:text-[52px] leading-[1.1] font-normal text-[#1f1a17] tracking-[0]">{t('menuBuilder.title')}</h2>
          <p className="mt-4 font-display font-normal tracking-[0] text-[15px] sm:text-[17px] leading-relaxed text-[#2b2622] max-w-[860px] mx-auto px-2">{t('menuBuilder.description')}</p>
        </div>

        {/* Entry card and full-screen flow */}
        <div className="mx-auto mt-7 lg:mt-10 lg:max-w-[560px]">
          <div className="relative overflow-hidden rounded-[4px] border border-[#dfd2ba] bg-gradient-to-br from-[#fdfbf7] to-[#f3ecdf] p-4 sm:p-6 shadow-[0_18px_44px_-26px_rgba(80,60,30,0.4)]">
            <DecorStar className="pointer-events-none absolute -top-6 -right-6 w-28 h-28 text-[#C19A5B]/[0.06]" />
            <p className="text-center text-[11px] uppercase tracking-[0.16em] text-[#815f33] mb-4">{t('menuBuilder.steps.event')} → {t('menuBuilder.steps.review')}</p>
            <button
              aria-haspopup="dialog"
              onPointerEnter={loadFlow}
              onFocus={loadFlow}
              onClick={openFlow}
              className="w-full min-h-[54px] flex items-center justify-center gap-2 text-xs uppercase tracking-[0.14em] px-2 font-medium text-white bg-[#9E7F57] hover:bg-[#8B6E49] active:bg-[#8B6E49] rounded-[2px] shadow-[0_14px_30px_-18px_rgba(90,65,35,0.7)] active:scale-[0.98] transition-transform"
            >
              {t('menuBuilder.buttons.start')}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        {Flow && <Flow prices={prices} flowOpen={flowOpen} setFlowOpen={setFlowOpen} />}
      </div>
    </section>
  );
}
