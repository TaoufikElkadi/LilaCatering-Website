'use client';

import { useRef } from 'react';
import { useInView } from 'framer-motion';
import {
  ZELLIGE_OCTAGON_OUTLINE,
  ZELLIGE_OCTAGON_TILES,
  ZELLIGE_ROSETTE_OUTLINE,
  ZELLIGE_ROSETTE_TILES,
  ZELLIGE_ROUND_OUTLINE,
  ZELLIGE_ROUND_RING,
  ZELLIGE_ROUND_TILES,
  ZELLIGE_STAR_OUTLINE,
  ZELLIGE_TILES,
} from '@/lib/zellige-star';

export type ZelligeVariant = 'star' | 'round' | 'octagon' | 'rosette';

const VARIANTS: Record<ZelligeVariant, { outline: string; ring?: string; tiles: typeof ZELLIGE_TILES; viewBox: string; hollow?: boolean }> = {
  star: { outline: ZELLIGE_STAR_OUTLINE, tiles: ZELLIGE_TILES, viewBox: '-103 -103 206 206' },
  round: { outline: ZELLIGE_ROUND_OUTLINE, ring: ZELLIGE_ROUND_RING, tiles: ZELLIGE_ROUND_TILES, viewBox: '-103 -103 206 206', hollow: true },
  octagon: { outline: ZELLIGE_OCTAGON_OUTLINE, tiles: ZELLIGE_OCTAGON_TILES, viewBox: '-103 -103 206 206', hollow: true },
  rosette: { outline: ZELLIGE_ROSETTE_OUTLINE, tiles: ZELLIGE_ROSETTE_TILES, viewBox: '-73 -73 146 146' },
};

/**
 * The loading screen's zellige star (same tiles, same assemble/hold/rebuild
 * loop, same keyframes in globals.css), for use on the page. The animation
 * starts when the star scrolls into view and pauses while it is off screen
 * (SVG parts animate on the main thread, every frame); `still` shows it finished, without
 * animation. Variants draw the same tiles in other frames (footer).
 */
export default function ZelligeStar({
  className = '',
  variant = 'star',
  still = false,
}: {
  className?: string;
  variant?: ZelligeVariant;
  still?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  const near = useInView(ref, { margin: '120px' });
  const v = VARIANTS[variant];
  // Hollow frames show the background through the outline (no cream fill).
  const fill = v.hollow ? { fill: 'none' } : undefined;
  const paused = near ? '' : ' [&>*]:![animation-play-state:paused]';
  const state = still ? ' is-still' : inView ? ` is-playing${paused}` : '';

  return (
    <svg ref={ref} className={`zellige-star${state} ${className}`} viewBox={v.viewBox} aria-hidden="true">
      <path className="zellige-star-outline" pathLength={1} d={v.outline} style={fill} />
      {v.ring && <path className="zellige-star-outline" pathLength={1} d={v.ring} style={{ ...fill, strokeWidth: 1.6 }} />}
      {v.tiles.map(([ring, angle, fill, d], i) => (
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
