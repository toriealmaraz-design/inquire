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
}

export default nextConfig
