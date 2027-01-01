/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Image optimization
  images: {
    // Photos are made in all sizes beforehand (scripts/build-images.mjs), as
    // WebP only. These widths must match lib/image-widths.json.
    loader: 'custom',
    loaderFile: './lib/image-loader.ts',
    deviceSizes: [640, 828, 1080, 1440, 1920],
    imageSizes: [64, 128, 256, 384],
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

