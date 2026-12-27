import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: ['/', '/api/profile'], disallow: ['/studio', '/api/'] }],
    sitemap: 'https://curlycloud.dev/sitemap.xml',
  }
}
