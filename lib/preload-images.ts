import { getImageProps } from 'next/image';

const warmed = new Set<string>();

/**
 * Fetches photos before they are shown, in the exact size next/image will ask
 * for, so they come from the browser cache. Skipped when the visitor saves data.
 */
export function preloadImages(sources: string[], sizes: string) {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return;
  for (const src of sources) {
    const key = `${src} ${sizes}`;
    if (warmed.has(key)) continue;
    warmed.add(key);
    const { props } = getImageProps({ src, alt: '', fill: true, sizes });
    const img = new window.Image();
    img.fetchPriority = 'low';
    img.sizes = sizes;
    img.srcset = props.srcSet ?? '';
    img.src = props.src;
  }
}
