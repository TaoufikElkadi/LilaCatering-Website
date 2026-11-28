// Coming-soon gate helpers (Web Crypto, so they run in middleware/Edge and in
// Node route handlers alike).
//
// - The preview cookie stores an HMAC of SITE_PREVIEW_TOKEN, never the token.
// - A Mollie return URL carries `rt` = HMAC(payment id) instead of the preview
//   token, so a paying customer gets back through the gate without the token
//   ever appearing in Mollie, logs or browser history. A forged pid won't verify.

const enc = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Cookie value that proves the preview token was presented (not the token itself). */
export function previewCookieValue(token: string): Promise<string> {
  return hmacHex(token, 'lila-preview-cookie-v1');
}

export async function isPreviewCookieValid(cookie: string | undefined, token: string): Promise<boolean> {
  if (!cookie || !token) return false;
  return timingSafeEqualStr(cookie, await previewCookieValue(token));
}

/** Signature for a Mollie return URL (?pid=...&rt=...). */
export function signReturn(paymentId: string, token: string): Promise<string> {
  return hmacHex(token, `lila-return-v1:${paymentId}`).then((h) => h.slice(0, 32));
}

export async function isReturnValid(paymentId: string | null, rt: string | null, token: string): Promise<boolean> {
  if (!paymentId || !rt || !token || !/^tr_[A-Za-z0-9]{5,40}$/.test(paymentId)) return false;
  return timingSafeEqualStr(rt, await signReturn(paymentId, token));
}
