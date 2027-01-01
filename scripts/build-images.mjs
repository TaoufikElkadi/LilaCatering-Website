// Makes every photo in public/ ready in all sizes, so the live site serves
// plain files from the CDN instead of resizing on each request.
//   public/_img/<hash>-<width>.webp   the files (git-ignored, rebuilt when missing)
//   lib/image-manifest.json           path → [hash, original width]
// The hash follows the content, so the files can be cached forever and a
// replaced photo shows up at once. Runs before `next dev` and `next build`.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import widths from '../lib/image-widths.json' with { type: 'json' };

const PUBLIC = path.resolve('public');
const OUT = path.join(PUBLIC, '_img');
const MANIFEST = path.resolve('lib/image-manifest.json');
const PHOTO = { quality: 82, effort: 5 };
// Artwork delivered as lossless WebP (iftar): close to the original, no blocks in the flat walls.
const ARTWORK = { quality: 95, effort: 5, smartSubsample: true };
const isLosslessWebp = (b) => b.toString('latin1', 8, 16) === 'WEBPVP8L';
// Git-ignored scratch file; leaving it out keeps the manifest the same everywhere.
const SKIP = new Set(['islamic-new-year-pattern-background.jpg']);

const files = (await readdir(PUBLIC, { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && !SKIP.has(f.name) && /\.(jpe?g|png|webp)$/i.test(f.name))
  .map((f) => path.join(f.parentPath, f.name))
  .filter((f) => !f.startsWith(OUT + path.sep))
  .sort();

await mkdir(OUT, { recursive: true });
const present = new Set(await readdir(OUT));
const wanted = new Set();
const manifest = {};
const jobs = [];

for (const file of files) {
  const input = await readFile(file);
  const { width, orientation } = await sharp(input).metadata();
  if (orientation && orientation > 4) throw new Error(`${file}: rotate this photo first`);
  const webp = isLosslessWebp(input) ? ARTWORK : PHOTO;
  const hash = createHash('sha256').update(`q${webp.quality}`).update(input).digest('hex').slice(0, 10);
  manifest['/' + path.relative(PUBLIC, file).split(path.sep).join('/')] = [hash, width];
  const sizes = widths.filter((w) => w < width);
  if (sizes.length < widths.length) sizes.push(width);
  for (const w of sizes) {
    const name = `${hash}-${w}.webp`;
    if (!wanted.has(name) && !present.has(name)) jobs.push({ input, w, name, webp });
    wanted.add(name);
  }
}

const total = jobs.length;
sharp.concurrency(1);
await Promise.all(
  Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const tmp = path.join(OUT, `.${job.name}.tmp`);
      await sharp(job.input).resize({ width: job.w }).webp(job.webp).toFile(tmp);
      await rename(tmp, path.join(OUT, job.name));
    }
  }),
);
await Promise.all([...present].filter((name) => !wanted.has(name)).map((name) => rm(path.join(OUT, name))));

const json = `{\n${Object.entries(manifest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`;
if ((await readFile(MANIFEST, 'utf8').catch(() => '')) !== json) await writeFile(MANIFEST, json);

// Sizes of the hero films, which worker.mjs needs for partial responses.
const films = (await readdir(PUBLIC)).filter((f) => /^hero-reel-.*\.mp4$/.test(f)).sort();
const sizes = Object.fromEntries(await Promise.all(films.map(async (f) => [`/${f}`, (await stat(path.join(PUBLIC, f))).size])));
const SIZES = path.resolve('lib/video-sizes.json');
const sizesJson = `${JSON.stringify(sizes, null, 2)}\n`;
if ((await readFile(SIZES, 'utf8').catch(() => '')) !== sizesJson) await writeFile(SIZES, sizesJson);
console.log(`images: ${files.length} photos, ${wanted.size} files, ${total} new`);
