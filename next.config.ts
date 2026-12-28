import type { NextConfig } from 'next'
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'

const cache = (value: string) => [{ key: 'Cache-Control', value }]

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
  // No includeSubDomains: other curlycloud.dev hosts may not all serve HTTPS.
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  // No script-src: Next's inline bootstrap scripts would need per-request nonces (middleware + dynamic rendering).
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
]

const nextConfig: NextConfig = {
  // `next dev` would otherwise write an AGENTS.md; this repo's rules for agents are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico|woff|woff2|wav|mp3|glb|bin)', headers: cache('public, max-age=3600, must-revalidate') },
      // Hashed build assets are immutable in production only; dev reuses the same URLs across edits.
      ...(process.env.NODE_ENV === 'production'
        ? [{ source: '/_next/static/:path*', headers: cache('public, max-age=31536000, immutable') }]
        : []),
    ]
  },
  // The old CV was a public file; links to it already sent out land on the current resume.
  async redirects() {
    return [{ source: '/cv/:path*', destination: '/resume', permanent: true }]
  },
  // Agents expect the MCP endpoint at /mcp.
  async rewrites() {
    return [{ source: '/mcp', destination: '/api/mcp' }]
  },
}

export default nextConfig

// Gives `next dev` the same bindings as production (D1 locally, Workers AI remotely).
initOpenNextCloudflareForDev()
