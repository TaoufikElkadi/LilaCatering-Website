/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Image optimization
  images: {
    // AVIF is deliberately omitted: its encoder stalls indefinitely on these
    // large, soft-gradient stills (and on anything with an alpha channel), and
    // what it does return is visibly hazy. WebP encodes fast and looks clean.
    formats: ['image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Buiten Vercel worden alleen de hier genoemde kwaliteiten geaccepteerd.
    qualities: [70, 75, 78, 80, 82, 85],
    minimumCacheTTL: 60 * 60 * 24 * 365, // 1 year
  },

  // Compression
  compress: true,

  // Production optimizations
  poweredByHeader: false,

  async redirects() {
    return [
      { source: "/:path*", has: [{ type: "host", value: "lilacatering.nl" }], destination: "https://www.lilacatering.nl/:path*", permanent: true },
    ];
  },

  // Security headers on every response (static files: public/_headers).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // No framing (clickjacking on checkout/booking/admin), no plugins, no <base> hijack.
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
    ];
  },

  // Experimental features disabled - optimizeCss was causing CSS loading issues
  // experimental: {
  //   optimizeCss: true,
  // },
}

module.exports = nextConfig

