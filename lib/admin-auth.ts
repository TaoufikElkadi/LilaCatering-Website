// Admin authentication (server only, node:crypto). Users come from ADMIN_USERS
// (JSON: {"taoufik":"scrypt$<salt>$<hash>", ...}, made with
// scripts/hash-password.mjs); sessions are HMAC-signed cookies keyed by
// ADMIN_SESSION_SECRET. With either missing, nobody can log in.

import { createHmac, createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { getRedis } from '@/lib/admin-redis';
import { ADMIN_COOKIE, ADMIN_SESSION_DAYS, type AdminSessionPayload } from '@/lib/admin-session-edge';

const scrypt = promisify(scryptCb) as (pw: string | Buffer, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

// Keep in sync with scripts/hash-password.mjs.
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

const SESSION_MS = ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const WINDOW_S = 15 * 60;

// ── Configuration ────────────────────────────────────────────────────────

function getUsers(): Map<string, string> | null {
  const raw = process.env.ADMIN_USERS;
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const m = new Map<string, string>();
    for (const [u, h] of Object.entries(obj)) {
      if (typeof h === 'string' && parseHash(h)) m.set(u.trim().toLowerCase(), h);
      // Usually a .env file where "$" was not escaped as "\$" (Next expands $vars there).
      else console.error(`[admin-auth] ADMIN_USERS: invalid password hash for "${u}", user ignored`);
    }
    return m.size ? m : null;
  } catch {
    console.error('[admin-auth] ADMIN_USERS is not valid JSON');
    return null;
  }
}

function getSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

/** False when ADMIN_USERS or ADMIN_SESSION_SECRET is missing/invalid: login is then impossible. */
export function adminConfigured(): boolean {
  return !!getUsers() && !!getSecret();
}

// ── Passwords ────────────────────────────────────────────────────────────

function parseHash(stored: string): { salt: Buffer; hash: Buffer } | null {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return null;
  const salt = Buffer.from(parts[1], 'base64');
  const hash = Buffer.from(parts[2], 'base64');
  if (salt.length < 16 || hash.length !== KEYLEN) return null;
  return { salt, hash };
}

// Used for unknown usernames so they take as long as a real check.
const DUMMY = { salt: randomBytes(16), hash: randomBytes(KEYLEN) };

async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const parsed = (stored && parseHash(stored)) || DUMMY;
  const got = await scrypt(password.normalize('NFKC'), parsed.salt, KEYLEN, SCRYPT_OPTS);
  return timingSafeEqual(got, parsed.hash) && !!stored;
}

function fingerprint(stored: string): string {
  return createHash('sha256').update(stored).digest('base64url').slice(0, 16);
}

// ── Sessions ─────────────────────────────────────────────────────────────

function sign(payloadPart: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payloadPart).digest();
}

function createToken(user: string, stored: string, secret: string): string {
  const payload: AdminSessionPayload = { u: user, exp: Date.now() + SESSION_MS, h: fingerprint(stored) };
  const part = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${part}.${sign(part, secret).toString('base64url')}`;
}

/** Full check: signature, expiry, user still configured, password unchanged. Returns the username. */
export function verifySessionToken(token: string | undefined | null): string | null {
  const secret = getSecret();
  const users = getUsers();
  if (!token || !secret || !users || token.length > 1024) return null;
  const [part, sig, extra] = token.split('.');
  if (!part || !sig || extra !== undefined) return null;
  const expected = sign(part, secret);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (typeof p.u !== 'string' || typeof p.exp !== 'number' || typeof p.h !== 'string') return null;
    if (p.exp <= Date.now()) return null;
    const stored = users.get(p.u);
    if (!stored) return null;
    const fp = Buffer.from(fingerprint(stored));
    const got = Buffer.from(p.h);
    if (fp.length !== got.length || !timingSafeEqual(fp, got)) return null;
    return p.u;
  } catch {
    return null;
  }
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge,
});

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(ADMIN_COOKIE, token, cookieOptions(SESSION_MS / 1000));
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(ADMIN_COOKIE, '', cookieOptions(0));
}

/** Logged-in admin for server components (reads the request cookies). */
export async function getAdminUser(): Promise<string | null> {
  return verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

// ── Rate limiting (failed logins) ─────────────────────────────────────────

const memFailures = new Map<string, { count: number; resetAt: number }>();

function rlKeys(ip: string, user: string) {
  return [`admin:loginfail:ip:${ip}`, `admin:loginfail:user:${user}`];
}

async function failureCounts(keys: string[]): Promise<number[]> {
  const redis = getRedis();
  if (redis) {
    const vals = await redis.mget<(string | null)[]>(...keys);
    return vals.map((v) => Number(v) || 0);
  }
  const now = Date.now();
  return keys.map((k) => {
    const e = memFailures.get(k);
    return e && e.resetAt > now ? e.count : 0;
  });
}

async function recordFailure(keys: string[]) {
  const redis = getRedis();
  if (redis) {
    const tx = redis.multi();
    for (const k of keys) {
      tx.incr(k);
      tx.expire(k, WINDOW_S, 'NX');
    }
    await tx.exec();
    return;
  }
  const now = Date.now();
  for (const k of keys) {
    const e = memFailures.get(k);
    if (e && e.resetAt > now) e.count++;
    else memFailures.set(k, { count: 1, resetAt: now + WINDOW_S * 1000 });
  }
}

async function clearFailures(key: string) {
  const redis = getRedis();
  if (redis) await redis.del(key);
  else memFailures.delete(key);
}

export function clientIp(req: NextRequest): string {
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  return ip.trim().slice(0, 64);
}

export type LoginResult =
  | { ok: true; user: string; token: string }
  | { ok: false; status: 401 | 429 | 503; error: string };

/** Check credentials with rate limiting (5 failures / 15 min per IP and per username). */
export async function attemptLogin(req: NextRequest, usernameRaw: unknown, passwordRaw: unknown): Promise<LoginResult> {
  const users = getUsers();
  const secret = getSecret();
  if (!users || !secret) return { ok: false, status: 503, error: 'De beheeromgeving is nog niet geconfigureerd.' };

  const user = typeof usernameRaw === 'string' ? usernameRaw.trim().toLowerCase().slice(0, 64) : '';
  const password = typeof passwordRaw === 'string' ? passwordRaw.slice(0, 256) : '';
  const keys = rlKeys(clientIp(req), user || '-');

  let counts: number[];
  try {
    counts = await failureCounts(keys);
  } catch (err) {
    console.error('[admin-auth] rate-limit store unavailable:', err);
    return { ok: false, status: 503, error: 'Inloggen is tijdelijk niet mogelijk. Probeer het later opnieuw.' };
  }
  if (counts.some((c) => c >= MAX_FAILURES)) {
    return { ok: false, status: 429, error: 'Te veel mislukte pogingen. Probeer het over 15 minuten opnieuw.' };
  }

  const stored = users.get(user);
  const valid = !!user && !!password && (await verifyPassword(password, stored));
  if (!valid || !stored) {
    try {
      await recordFailure(keys);
    } catch (err) {
      console.error('[admin-auth] recording failed login failed:', err);
    }
    return { ok: false, status: 401, error: 'Onjuiste gebruikersnaam of wachtwoord.' };
  }

  try {
    await clearFailures(keys[1]);
  } catch {
    /* not critical */
  }
  return { ok: true, user, token: createToken(user, stored, secret) };
}

// ── Route handler guards ──────────────────────────────────────────────────

/** CSRF: a mutating request must carry an Origin header matching the host. */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jsonError(status: number, error: string, extra?: object) {
  return NextResponse.json({ error, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Guard for /api/admin routes. Returns the username, or a response to send back. */
export function requireAdmin(req: NextRequest, opts: { mutating?: boolean } = {}): { user: string } | { response: NextResponse } {
  if (opts.mutating && !sameOrigin(req)) return { response: jsonError(403, 'Ongeldige herkomst van het verzoek.') };
  const user = verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!user) return { response: jsonError(401, 'Niet ingelogd.') };
  return { user };
}
