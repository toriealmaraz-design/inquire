/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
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
