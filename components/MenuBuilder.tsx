'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import type { PublicPrices } from '@/lib/price-config';
import { readDraft, readPayment } from '@/lib/builder-draft';
import { useLanguage } from './LanguageProvider';

type FlowComponent = typeof import('./MenuBuilderFlow').default;

// How far before the section the flow's code starts downloading: far enough
// that it is ready before the visitor can press the button.
const LOAD_AHEAD = '1500px 0px';

// Silk braid that unrolls once when it comes into view. It is simply there
// without JavaScript, with reduced motion, or when the page opens on or below it.
function Braid({ side }: { side: 'start' | 'end' }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset.braid = 'rolled';
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.braid = 'unrolling';
        observer.disconnect();
      },
      { rootMargin: window.matchMedia('(min-width: 768px)').matches ? '0px 0px -45% 0px' : '0px 0px -22% 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`kaftan-braid kaftan-${side}`}>
      <div className="kaftan-cord" />
      <div className="kaftan-roll">
        <div className="kaftan-coil" />
      </div>
    </div>
  );
}

export default function MenuBuilder({ prices }: { prices: PublicPrices }) {
  const { t } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [Flow, setFlow] = useState<FlowComponent | null>(null);

  // A visitor with a saved menu or a reservation goes on where they were.
  const [startKey, setStartKey] = useState<'start' | 'resume' | 'reservation'>('start');
  useEffect(() => {
    if (!flowOpen) setStartKey(readPayment()?.paid ? 'reservation' : readDraft()?.eventType ? 'resume' : 'start');
  }, [flowOpen]);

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
    <section ref={sectionRef} id="menu-builder" className="kaftan relative isolate overflow-x-clip text-[#2a1f19]">
      {/* Caftan cloth: embroidered zellige closed off by silk braid, at the sides
          (phones: top and bottom). Pictures made by scripts/build-menu-kaftan.py. */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="kaftan-weave" />
        <div className="kaftan-zellige kaftan-start" />
        <div className="kaftan-zellige kaftan-end" />
        <Braid side="start" />
        <Braid side="end" />
      </div>

      <div className="kaftan-middle relative flex flex-col items-center pt-[142px] text-center md:pt-[72px]">
        <Image src="/logo-mark.png" alt="" width={460} height={828} sizes="64px" className="h-[78px] w-auto md:h-[112px]" />
        <h2 className="mt-3.5 max-w-[340px] text-balance px-2 font-display text-[clamp(34px,9.75vw,42px)] font-normal leading-[1.17] tracking-[-0.018em] md:mt-5 md:max-w-none md:text-[clamp(44px,4.75vw,68px)] md:leading-[1.12]">
          {t('menuBuilder.title')}
        </h2>
        <p className="mt-3 max-w-[290px] text-pretty font-display text-[17px] leading-7 text-[#5b4d43] md:mt-4 md:max-w-[480px] md:text-[19px] md:leading-8">
          {t('menuBuilder.description')}
        </p>
        <button
          aria-haspopup="dialog"
          onPointerEnter={loadFlow}
          onFocus={loadFlow}
          onClick={openFlow}
          className="group mt-5 inline-flex min-h-14 w-[calc(100%-48px)] max-w-[290px] items-center justify-center gap-3.5 bg-[#33241c] px-5 py-3 text-[13px] uppercase leading-[18px] tracking-[0.18em] text-[#fbf3e6] transition-colors hover:bg-[#4a352b] focus-visible:outline-offset-4 md:mt-7 md:w-auto md:max-w-none md:px-[38px]"
        >
          {t(`menuBuilder.buttons.${startKey}`)}
          <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>

        <Image
          src="/images/menu-builder/kaftan-sweets.webp"
          alt=""
          width={1920}
          height={972}
          sizes="(min-width: 1440px) 926px, (min-width: 768px) 75vw, 112vw"
          className="kaftan-sweets pointer-events-none mb-[112px] mt-12 aspect-[16/9] w-full object-cover object-right md:mb-10 md:mt-9 md:aspect-[1920/972]"
        />

        {Flow && <Flow prices={prices} flowOpen={flowOpen} setFlowOpen={setFlowOpen} />}
      </div>
    </section>
  );
}
