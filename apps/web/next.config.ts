import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@khodal/db', '@khodal/ui'],
  serverExternalPackages: ['pdfkit', 'exceljs'],
  experimental: {
    serverActions: { bodySizeLimit: '10mb' },
  },
}

export default nextConfig
