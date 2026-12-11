/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Never ship browser source maps: they would expose unminified source,
  // internal route names and comments to anyone with DevTools.
  productionBrowserSourceMaps: false,
  // Strip console output in production builds. Errors are kept but the app
  // only emits generic ones via lib/log.ts (scope + coarse code, no detail).
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? { exclude: ['error'] }
        : false,
  },
  typescript: {
    // Keep builds moving through type drift, but `npm run typecheck` is the gate.
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  devIndicators: false,
  async redirects() {
    return [{ source: '/help', destination: '/dashboard/help', permanent: false }]
  },
  outputFileTracingIncludes: {
    '/api/manual': ['./content/manual/**/*.md'],
    '/api/manual/page': ['./content/manual/**/*.md'],
    '/api/manual/pdf': ['./content/manual/**/*.md'],
    '/dashboard/help': ['./content/manual/**/*.md'],
  },
  // Performance optimizations
  experimental: {
    // Optimize images on the edge
    optimizeCss: true,
    // React server components
    appDir: true,
  },
  // Security headers (from Stage 3)
  async headers() {
    return [
      {
        source: '/:all',
        headers: [
          // Content Security Policy
          {
            key: 'Content-Security-Policy',
            value: `
              default-src 'self';
              script-src 'self' 'unsafe-inline' https://js.stripe.com;
              style-src 'self' 'unsafe-inline';
              img-src 'self' data: https:;
              font-src 'self';
              connect-src 'self' https://*.supabase.co;
              frame-src 'none';
              object-src 'none';
              base-uri 'self';
              form-action 'self';
            `.replace(/\s+/g, ' ').trim(),
          },
          // Referrer Policy
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // X-Content-Type-Options
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // X-Frame-Options
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Strict-Transport-Security
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          // Permissions-Policy
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
        ],
      },
    ];
  },
  // Enable gzip compression
  compress: true,
}

export default nextConfig
