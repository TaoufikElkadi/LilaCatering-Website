import manifest from './image-manifest.json';
import widths from './image-widths.json';

const photos = manifest as unknown as Record<string, [hash: string, width: number]>;
const LARGEST = widths[widths.length - 1];

/**
 * next/image loader: points at the ready-made files of scripts/build-images.mjs.
 * A photo is never enlarged, so widths beyond the original get the original
 * width. Anything that is not in the manifest is served as it is.
 */
export default function imageLoader({ src, width }: { src: string; width: number }) {
  const photo = photos[src];
  if (!photo) return src;
  const [hash, original] = photo;
  const size = widths.find((w) => w >= width) ?? LARGEST;
  return `/_img/${hash}-${Math.min(size, original)}.webp`;
}
