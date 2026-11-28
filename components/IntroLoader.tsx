'use client';

import { useEffect, useState } from 'react';
import { getLenis } from '@/lib/lenis';
import { ZELLIGE_STAR_OUTLINE, ZELLIGE_TILES } from '@/lib/zellige-star';

/**
 * First-visit intro screen (modelled on mamounia.com):
 *  1. a cream panel opens from a thin vertical slit in the centre,
 *  2. the logo grows from 60% to full size,
 *  3. a light glint sweeps across the gold of the logo,
 *  4. a zellige star below assembles itself (gold outline draws, tiles set in
 *     ring by ring from the centre), holds, and rebuilds in a loop until ready,
 *  5. the whole overlay fades out.
 *
 * The markup is server-rendered so it covers the page from the first paint.
 * INTRO_BOOT_SCRIPT (lib/intro.ts) runs before it is painted and marks <html data-intro="skip">
 * once the intro has been seen this browser session, which hides it via CSS
 * without touching React-owned DOM (no hydration mismatch).
 */

const MIN_MS = 3700; // let the full choreography play once (zellige fully set ~3.6s)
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
          <svg className="lila-intro-zellige" viewBox="-103 -103 206 206">
            <path className="lila-intro-zelligeOutline" pathLength={1} d={ZELLIGE_STAR_OUTLINE} />
            {ZELLIGE_TILES.map(([ring, angle, fill, d], i) => (
              <path
                key={i}
                className="lila-intro-tile"
                d={d}
                fill={fill}
                style={{ '--d': `${(ring * 0.14 + (angle / 360) * 0.22).toFixed(3)}s` } as React.CSSProperties}
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
