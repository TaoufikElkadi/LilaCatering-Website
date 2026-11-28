'use client';

import { useEffect, useState } from 'react';
import { getLenis } from '@/lib/lenis';

/**
 * First-visit intro screen (modelled on mamounia.com):
 *  1. a cream panel opens from a thin vertical slit in the centre,
 *  2. the logo grows from 60% to full size,
 *  3. a light glint sweeps across the gold of the logo,
 *  4. a Moroccan star draws itself below, looping, until the page is ready,
 *  5. the whole overlay fades out.
 *
 * The markup is server-rendered so it covers the page from the first paint.
 * INTRO_BOOT_SCRIPT (lib/intro.ts) runs before it is painted and marks <html data-intro="skip">
 * once the intro has been seen this browser session, which hides it via CSS
 * without touching React-owned DOM (no hydration mismatch).
 */

const MIN_MS = 3400; // let the full choreography play once
const MAX_MS = 7000; // never hold the visitor longer than this
const FADE_MS = 600;


export default function IntroLoader() {
  const [phase, setPhase] = useState<'playing' | 'leaving' | 'gone'>('playing');

  useEffect(() => {
    const html = document.documentElement;
    if (html.getAttribute('data-intro') !== 'play') {
      setPhase('gone');
      return;
    }

    const start = performance.now();
    const stopScroll = requestAnimationFrame(() => getLenis()?.stop());
    const timers: number[] = [];
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      setPhase('leaving');
      html.setAttribute('data-intro', 'done');
      getLenis()?.start();
      timers.push(window.setTimeout(() => setPhase('gone'), FADE_MS));
    };
    const onReady = () => {
      const wait = Math.max(0, MIN_MS - (performance.now() - start));
      timers.push(window.setTimeout(finish, wait));
    };

    if (document.readyState === 'complete') onReady();
    else window.addEventListener('load', onReady, { once: true });
    timers.push(window.setTimeout(finish, MAX_MS));

    return () => {
      cancelAnimationFrame(stopScroll);
      window.removeEventListener('load', onReady);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      className={`lila-intro${phase === 'leaving' ? ' is-leaving' : ''}`}
      aria-hidden="true"
    >
      <div className="lila-intro-panel">
        <div className="lila-intro-center">
          <div className="lila-intro-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/intro-logo.webp" alt="" width={520} height={564} fetchPriority="high" />
            <span className="lila-intro-glint" />
          </div>
          <svg className="lila-intro-star" viewBox="0 0 60 60" fill="none">
            <path className="lila-intro-starPath" pathLength={1} d="M10 10H50V50H10Z" />
            <path className="lila-intro-starPath" pathLength={1} d="M30 1.7L58.3 30L30 58.3L1.7 30Z" />
            <path className="lila-intro-starPath" pathLength={1} d="M30 22A8 8 0 1 1 30 38A8 8 0 1 1 30 22Z" />
          </svg>
        </div>
      </div>
    </div>
  );
}
