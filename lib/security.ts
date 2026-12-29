// Shared input-hardening helpers for API routes: HTML escaping for emails,
// strict field validation, client IP, and a simple fixed-window rate limiter
// (Upstash Redis REST when configured, else per-instance memory).

/** Escape a value for interpolation into email HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Normalise an untrusted single-line text field: strip control characters
 * (incl. CR/LF, which would allow header/ICS line injection), collapse
 * whitespace, trim, and cap the length.
 */
export function cleanLine(value: unknown, max = 200): string {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Multi-line free text: keeps newlines, strips other control chars, caps length. */
export function cleanText(value: unknown, max = 2000): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

/** One plain email address — no display names, lists, quotes, brackets or whitespace. */
const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/;
export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value);
}

/** Phone: digits, spaces, +, -, (, ) only; 6–20 digits. */
export function isValidPhone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 30) return false;
  if (!/^[0-9+\-() ]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 6 && digits <= 20;
}

/** Strict YYYY-MM-DD that is a real calendar date. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** HH:MM (24h). */
export function isHhMm(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Best-effort client IP (Cloudflare sets cf-connecting-ip; visitors cannot fake it). */
export function clientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf;
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

// ---- Rate limiting --------------------------------------------------------

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const memory = new Map<string, { count: number; resetAt: number }>();

async function redisIncr(key: string, windowSec: number): Promise<number | null> {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  try {
    const r = await fetch(`${REDIS_URL}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, String(windowSec), 'NX'],
      ]),
      cache: 'no-store',
    });
    if (!r.ok) return null;
    const out = (await r.json()) as { result?: unknown }[];
    const n = Number(out?.[0]?.result);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/**
 * Fixed-window limiter. Returns true when the request is ALLOWED.
 * `bucket` names the limit (e.g. "book:ip"), `id` the caller (IP, email...).
 */
export async function rateLimit(bucket: string, id: string, limit: number, windowSec: number): Promise<boolean> {
  const key = `rl:${bucket}:${id}`;
  const n = await redisIncr(key, windowSec);
  if (n !== null) return n <= limit;

  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    if (memory.size > 5000) {
      memory.forEach((v, k) => {
        if (v.resetAt <= now) memory.delete(k);
      });
    }
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

export function tooManyRequests() {
  return new Response(JSON.stringify({ error: 'rate_limited' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': '600' },
  });
}
