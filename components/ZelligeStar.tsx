'use client';

import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { ZELLIGE_STAR_OUTLINE, ZELLIGE_TILES } from '@/lib/zellige-star';

/**
 * The loading screen's zellige star (same tiles, same assemble/hold/rebuild
 * loop, same keyframes in globals.css), for use on the page. The animation
 * starts when the star scrolls into view.
 */
export default function ZelligeStar({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <svg
      ref={ref}
      className={`zellige-star${inView ? ' is-playing' : ''} ${className}`}
      viewBox="-103 -103 206 206"
      aria-hidden="true"
    >
      <path className="zellige-star-outline" pathLength={1} d={ZELLIGE_STAR_OUTLINE} />
      {ZELLIGE_TILES.map(([ring, angle, fill, d], i) => (
        <path
          key={i}
          className="zellige-star-tile"
          d={d}
          fill={fill}
          style={{ '--d': `${(ring * 0.14 + (angle / 360) * 0.22).toFixed(3)}s` } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}
