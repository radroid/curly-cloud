import type { MetadataRoute } from 'next'
import { NOTES } from '@/content/notes'

const BASE = 'https://curlycloud.dev'

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date().toISOString().split('T')[0]
  return [
    { url: BASE, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/resume`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/terminal`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/notes`, lastModified: NOTES[0]?.date ?? lastModified, changeFrequency: 'weekly', priority: 0.8 },
    ...NOTES.map((n) => ({ url: `${BASE}/notes/${n.slug}`, lastModified: n.date, changeFrequency: 'yearly' as const, priority: 0.7 })),
    { url: `${BASE}/prompt-course`, lastModified, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/mac`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/llms.txt`, lastModified, changeFrequency: 'weekly', priority: 0.5 },
  ]
}
