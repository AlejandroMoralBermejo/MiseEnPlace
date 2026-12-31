import type { NextConfig } from 'next';

const isProduction = process.env.NODE_ENV === 'production';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

// Production only: the dev server needs eval and websockets.
const productionHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      // next/font self-hosts the Google fonts, so no external origin is needed.
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Loaded from node_modules at run time instead of being bundled: plain Node library.
  serverExternalPackages: ['web-push'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: isProduction ? [...securityHeaders, ...productionHeaders] : securityHeaders,
      },
      // A new service worker must reach installed apps at once.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, max-age=0, must-revalidate' }] },
    ];
  },
};

export default nextConfig;
