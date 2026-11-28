// Server-only price store. Live prices are edited on /admin and stored in
// Upstash Redis; the site reads them through getPrices() (cached, tag "prices",
// revalidated on every save). Callers depend on getPrices' signature.
//
// Backends:
//   - Redis when UPSTASH_REDIS_REST_* or KV_REST_API_* is set.
//   - Development without Redis: a JSON file at .data/prices.json.
//   - Production without Redis: read-only defaults; saving returns an error.
//
// Redis keys:
//   prices:current  PriceConfig JSON (the live set)
//   prices:meta     { id, savedAt, savedBy, changes } of the live set
//   prices:history  list (newest first, max 30) of previous versions

import { unstable_cache, revalidateTag } from 'next/cache';
import { DEFAULT_PRICES, type PriceConfig } from '@/lib/price-config';
import { mergeOverDefaults, parsePrices, validatePrices, type PriceErrors } from '@/lib/price-validate';
import { getRedis } from '@/lib/admin-redis';

const KEY_CURRENT = 'prices:current';
const KEY_META = 'prices:meta';
const KEY_HISTORY = 'prices:history';
const HISTORY_MAX = 30;
const CACHE_TAG = 'prices';

export interface VersionMeta {
  id: string;
  /** ISO timestamp. */
  savedAt: string;
  savedBy: string;
  /** Number of fields this version changed compared with the one before it. */
  changes: number;
  /** Set when the version was created by restoring an older one. */
  restoredFrom?: string;
}

export interface HistoryEntry extends VersionMeta {
  config: PriceConfig;
}

export interface CurrentPrices {
  config: PriceConfig;
  /** null while the defaults are live (nothing saved yet). */
  meta: VersionMeta | null;
}

export type SaveResult =
  | { ok: true; current: CurrentPrices }
  | { ok: false; status: number; error: string; errors?: PriceErrors };

type Backend = 'redis' | 'file' | 'none';

function backend(): Backend {
  if (getRedis()) return 'redis';
  return process.env.NODE_ENV === 'production' ? 'none' : 'file';
}

export function storeConfigured(): boolean {
  return backend() !== 'none';
}

// ── Raw storage ──────────────────────────────────────────────────────────

interface FileData {
  current: unknown;
  meta: VersionMeta | null;
  history: HistoryEntry[];
}

async function filePath() {
  const path = await import('node:path');
  return path.join(process.cwd(), '.data', 'prices.json');
}

async function readFile(): Promise<FileData> {
  const fs = await import('node:fs/promises');
  try {
    const parsed = JSON.parse(await fs.readFile(await filePath(), 'utf8'));
    return {
      current: parsed.current ?? null,
      meta: parsed.meta ?? null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { current: null, meta: null, history: [] };
    throw err;
  }
}

async function writeFile(data: FileData) {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const file = await filePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

function parseJson(s: unknown): unknown {
  if (s == null) return null;
  if (typeof s !== 'string') return s;
  return JSON.parse(s);
}

/** Raw stored config + meta. Throws on storage errors. */
async function readRaw(): Promise<{ current: unknown; meta: VersionMeta | null }> {
  const b = backend();
  if (b === 'redis') {
    const redis = getRedis()!;
    const [current, meta] = await redis.mget<(string | null)[]>(KEY_CURRENT, KEY_META);
    return { current: parseJson(current), meta: parseJson(meta) as VersionMeta | null };
  }
  if (b === 'file') {
    const f = await readFile();
    return { current: f.current, meta: f.meta };
  }
  return { current: null, meta: null };
}

/** Stored config merged over the defaults; defaults when absent or invalid. */
function resolve(current: unknown): PriceConfig {
  if (current == null) return DEFAULT_PRICES;
  const parsed = parsePrices(current);
  if (parsed.ok) return parsed.config;
  console.error('[priceStore] stored prices are invalid, falling back to defaults:', parsed.errors);
  return DEFAULT_PRICES;
}

// ── Public reads ─────────────────────────────────────────────────────────

const cachedPrices = unstable_cache(
  async (): Promise<PriceConfig> => {
    // Throwing here (storage error) keeps the failure out of the cache.
    const { current } = await readRaw();
    return resolve(current);
  },
  ['prices:current'],
  { tags: [CACHE_TAG], revalidate: 60 },
);

/** Current live prices (server only). Never throws: falls back to DEFAULT_PRICES. */
export async function getPrices(): Promise<PriceConfig> {
  try {
    // Re-merge so a cache entry written by an older deploy still gets new keys.
    return mergeOverDefaults(await cachedPrices());
  } catch (err) {
    console.error('[priceStore] reading prices failed, using defaults:', err);
    return DEFAULT_PRICES;
  }
}

/** Uncached read for the admin editor. Never throws. */
export async function getCurrentPrices(): Promise<CurrentPrices> {
  try {
    const { current, meta } = await readRaw();
    return { config: resolve(current), meta: current == null ? null : meta };
  } catch (err) {
    console.error('[priceStore] reading prices failed, using defaults:', err);
    return { config: DEFAULT_PRICES, meta: null };
  }
}

/** Previous versions, newest first (max 30). Never throws. */
export async function getHistory(): Promise<HistoryEntry[]> {
  try {
    const b = backend();
    let raw: unknown[] = [];
    if (b === 'redis') raw = (await getRedis()!.lrange<string>(KEY_HISTORY, 0, HISTORY_MAX - 1)).map(parseJson);
    else if (b === 'file') raw = (await readFile()).history;
    return raw
      .filter((h): h is HistoryEntry => !!h && typeof h === 'object' && typeof (h as HistoryEntry).id === 'string')
      .map((h) => ({ ...h, config: mergeOverDefaults(h.config) }));
  } catch (err) {
    console.error('[priceStore] reading history failed:', err);
    return [];
  }
}

// ── Writes ───────────────────────────────────────────────────────────────

/** Count leaf values that differ between two price sets. */
export function countChanges(a: PriceConfig, b: PriceConfig): number {
  const flat = (v: unknown, p: string, out: Map<string, unknown>) => {
    if (v && typeof v === 'object') {
      if (Array.isArray(v) && p === 'discountCodes') {
        for (const d of v as PriceConfig['discountCodes']) out.set(`${p}.${d.code}`, `${d.percent}|${d.active}`);
        return out;
      }
      // A set of ids: one change per dish turned on or off.
      if (Array.isArray(v) && p === 'popularDishIds') {
        for (const id of v as string[]) out.set(`${p}.${id}`, true);
        return out;
      }
      for (const [k, x] of Object.entries(v)) flat(x, p ? `${p}.${k}` : k, out);
    } else out.set(p, v);
    return out;
  };
  const fa = flat(a, '', new Map());
  const fb = flat(b, '', new Map());
  let n = 0;
  for (const k of new Set([...fa.keys(), ...fb.keys()])) if (fa.get(k) !== fb.get(k)) n++;
  return n;
}

function newId(): string {
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const NOT_CONFIGURED = 'Opslag niet geconfigureerd: de prijzen kunnen nu niet worden opgeslagen.';

/**
 * Validate and save a new live price set. The previous version goes to the
 * history. Pass `baseVersion` (the version id the editor started from, or null
 * for the defaults) to refuse the save when someone else saved in between.
 */
export async function savePrices(
  raw: unknown,
  user: string,
  opts: { baseVersion?: string | null; restoredFrom?: string } = {},
): Promise<SaveResult> {
  const b = backend();
  if (b === 'none') return { ok: false, status: 503, error: NOT_CONFIGURED };

  const parsed = parsePrices(raw);
  if (!parsed.ok) return { ok: false, status: 400, error: 'Niet alle velden zijn geldig.', errors: parsed.errors };
  const config = parsed.config;

  try {
    const prev = await readRaw();
    const prevMeta = prev.current == null ? null : prev.meta;
    if (opts.baseVersion !== undefined && (prevMeta?.id ?? null) !== opts.baseVersion) {
      return {
        ok: false,
        status: 409,
        error: 'De prijzen zijn intussen door iemand anders aangepast. Herlaad de pagina en probeer het opnieuw.',
      };
    }
    const prevConfig = resolve(prev.current);
    const previous: HistoryEntry = {
      id: prevMeta?.id ?? 'standaard',
      savedAt: prevMeta?.savedAt ?? new Date(0).toISOString(),
      savedBy: prevMeta?.savedBy ?? 'standaardprijzen',
      changes: prevMeta?.changes ?? 0,
      ...(prevMeta?.restoredFrom ? { restoredFrom: prevMeta.restoredFrom } : {}),
      config: prevConfig,
    };
    const meta: VersionMeta = {
      id: newId(),
      savedAt: new Date().toISOString(),
      savedBy: user,
      changes: countChanges(prevConfig, config),
      ...(opts.restoredFrom ? { restoredFrom: opts.restoredFrom } : {}),
    };

    if (b === 'redis') {
      const tx = getRedis()!.multi();
      tx.lpush(KEY_HISTORY, JSON.stringify(previous));
      tx.ltrim(KEY_HISTORY, 0, HISTORY_MAX - 1);
      tx.set(KEY_CURRENT, JSON.stringify(config));
      tx.set(KEY_META, JSON.stringify(meta));
      await tx.exec();
    } else {
      const f = await readFile();
      await writeFile({ current: config, meta, history: [previous, ...f.history].slice(0, HISTORY_MAX) });
    }

    try {
      revalidateTag(CACHE_TAG);
    } catch (err) {
      console.error('[priceStore] revalidateTag failed:', err);
    }
    return { ok: true, current: { config, meta } };
  } catch (err) {
    console.error('[priceStore] saving prices failed:', err);
    return { ok: false, status: 500, error: 'Opslaan is mislukt door een storing. Probeer het zo nog eens.' };
  }
}

/** Make an older version live again (saved as a new version, so it can be undone). */
export async function restoreVersion(id: string, user: string): Promise<SaveResult> {
  if (backend() === 'none') return { ok: false, status: 503, error: NOT_CONFIGURED };
  const entry = (await getHistory()).find((h) => h.id === id);
  if (!entry) return { ok: false, status: 404, error: 'Deze versie bestaat niet (meer).' };
  if (Object.keys(validatePrices(entry.config)).length) {
    return { ok: false, status: 400, error: 'Deze versie is ongeldig en kan niet worden teruggezet.' };
  }
  return savePrices(entry.config, user, { restoredFrom: id });
}
