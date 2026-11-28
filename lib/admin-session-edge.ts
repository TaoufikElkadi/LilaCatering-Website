// Admin session cookie: shared constants + a Web Crypto signature check for
// middleware (Edge runtime, no node:crypto). This is only the first gate; the
// route handlers and pages re-verify with lib/admin-auth.ts (node:crypto),
// which also checks that the user still exists and the password is unchanged.
//
// Token format: base64url(JSON {u, exp, h}) + "." + base64url(HMAC-SHA256(secret, payloadPart))

export const ADMIN_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-lila-admin' : 'lila-admin';
export const ADMIN_SESSION_DAYS = 30;

export interface AdminSessionPayload {
  /** Username. */
  u: string;
  /** Expiry, ms since epoch. */
  exp: number;
  /** Fingerprint of the user's password hash: a password change ends old sessions. */
  h: string;
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Signature + expiry check (Edge-safe). Returns the payload or null. */
export async function verifySessionEdge(token: string | undefined): Promise<AdminSessionPayload | null> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!token || !secret || secret.length < 32 || token.length > 1024) return null;
  const [payloadPart, sigPart, extra] = token.split('.');
  if (!payloadPart || !sigPart || extra !== undefined) return null;
  const sig = b64urlToBytes(sigPart);
  const payloadBytes = b64urlToBytes(payloadPart);
  if (!sig || !payloadBytes) return null;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    // subtle.verify compares in constant time.
    const ok = await crypto.subtle.verify('HMAC', key, sig, enc.encode(payloadPart));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(payloadBytes)) as AdminSessionPayload;
    if (typeof p.u !== 'string' || typeof p.exp !== 'number' || typeof p.h !== 'string') return null;
    if (p.exp <= Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}
