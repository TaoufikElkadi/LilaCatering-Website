import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, verifySessionEdge } from '@/lib/admin-session-edge';
import { previewCookieValue, isPreviewCookieValid, isReturnValid } from '@/lib/gate';

// Real static files only. (A blanket `includes('.')` used to let any dotted
// path, e.g. /nl. , skip the coming-soon gate and render the full site.)
const STATIC_FILE = /\.(?:svg|png|jpe?g|gif|webp|avif|ico|css|js|mjs|map|mp4|webm|mov|mp3|woff2?|ttf|otf|txt|xml|webmanifest)$/i;

const SUPPORTED_LANGS = ['nl', 'en', 'fr'] as const;
type SupportedLang = (typeof SUPPORTED_LANGS)[number];

function getLangFromPathname(pathname: string): SupportedLang | null {
  const seg = pathname.split('/')[1];
  if (!seg) return null;
  return (SUPPORTED_LANGS as readonly string[]).includes(seg) ? (seg as SupportedLang) : null;
}

// "Under construction" gate. Enabled unless SITE_COMING_SOON is explicitly
// 'false'. The public sees /coming-soon; visiting `?preview=<token>` once
// unlocks the real site via a cookie so the team can keep testing.
const COMING_SOON = process.env.SITE_COMING_SOON !== 'false';
const PREVIEW_TOKEN = process.env.SITE_PREVIEW_TOKEN || '';
const PREVIEW_COOKIE = 'lila-preview';

const isAdminPage = (p: string) => p === '/admin' || p.startsWith('/admin/');
const isAdminApi = (p: string) => p === '/api/admin' || p.startsWith('/api/admin/');

// /admin and /api/admin: outside the coming-soon gate and the locale redirects,
// behind the admin session. Route handlers and pages verify the session again.
async function adminMiddleware(request: NextRequest, pathname: string) {
  const session = await verifySessionEdge(request.cookies.get(ADMIN_COOKIE)?.value);
  const noindex = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };

  if (isAdminApi(pathname)) {
    if (!session && pathname !== '/api/admin/login') {
      return NextResponse.json({ error: 'Niet ingelogd.' }, { status: 401, headers: noindex });
    }
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(noindex)) res.headers.set(k, v);
    return res;
  }

  const isLogin = pathname === '/admin/login';
  if (!session && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = '';
    return NextResponse.redirect(url, { headers: noindex });
  }
  if (session && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin';
    url.search = '';
    return NextResponse.redirect(url, { headers: noindex });
  }

  // Tell app/layout.tsx to render without the site chrome.
  const headers = new Headers(request.headers);
  headers.delete('x-coming-soon');
  headers.set('x-admin', '1');
  headers.set('x-lang', 'nl');
  const res = NextResponse.next({ request: { headers } });
  for (const [k, v] of Object.entries(noindex)) res.headers.set(k, v);
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isAdminPage(pathname) || isAdminApi(pathname)) {
    return adminMiddleware(request, pathname);
  }

  // Skip Next internals, API routes, and static files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/favicon') ||
    STATIC_FILE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // ── Under-construction gate ───────────────────────────────────────────
  if (COMING_SOON) {
    const sp = request.nextUrl.searchParams;
    const unlocked =
      (await isPreviewCookieValid(request.cookies.get(PREVIEW_COOKIE)?.value, PREVIEW_TOKEN)) ||
      // A customer returning from Mollie with a server-signed payment id.
      (await isReturnValid(sp.get('pid'), sp.get('rt'), PREVIEW_TOKEN));

    // Unlock via ?preview=<token>: set cookie, then redirect to a clean URL.
    const previewParam = request.nextUrl.searchParams.get('preview');
    if (PREVIEW_TOKEN && previewParam === PREVIEW_TOKEN) {
      const url = request.nextUrl.clone();
      url.searchParams.delete('preview');
      const res = NextResponse.redirect(url);
      res.cookies.set(PREVIEW_COOKIE, await previewCookieValue(PREVIEW_TOKEN), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
      return res;
    }

    if (!unlocked) {
      // Show the coming-soon page for everything (signal layout to hide chrome).
      const headers = new Headers(request.headers);
      headers.delete('x-admin');
      headers.set('x-coming-soon', '1');
      if (pathname === '/coming-soon') {
        return NextResponse.next({ request: { headers } });
      }
      const url = request.nextUrl.clone();
      url.pathname = '/coming-soon';
      return NextResponse.rewrite(url, { request: { headers } });
    }

    // Unlocked but visiting /coming-soon directly → send to the real home.
    if (pathname === '/coming-soon') {
      const url = request.nextUrl.clone();
      url.pathname = '/nl';
      return NextResponse.redirect(url);
    }
  }

  // Redirect root to default locale
  if (pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = '/nl';
    return NextResponse.redirect(url);
  }

  // Normalize legacy non-localized pages to default locale
  if (pathname === '/about' || pathname === '/gallery') {
    const url = request.nextUrl.clone();
    url.pathname = `/nl${pathname}`;
    return NextResponse.redirect(url);
  }

  const lang = getLangFromPathname(pathname) ?? 'nl';

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-admin');
  requestHeaders.set('x-lang', lang);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (images, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)).*)',
  ],
};


