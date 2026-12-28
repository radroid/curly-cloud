import type { Note } from '@/content/notes'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
const xml = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c])

export function buildFeed(notes: Note[], origin: string): string {
  const items = notes.map((n) => {
    const url = `${origin}/notes/${n.slug}`
    return [
      '    <item>',
      `      <title>${xml(n.title)}</title>`,
      `      <link>${url}</link>`,
      `      <guid isPermaLink="true">${url}</guid>`,
      `      <pubDate>${new Date(`${n.date}T12:00:00Z`).toUTCString()}</pubDate>`,
      `      <description>${xml(n.summary)}</description>`,
      '    </item>',
    ].join('\n')
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Raj Dholakia: notes</title>',
    `    <link>${origin}/notes</link>`,
    `    <atom:link href="${origin}/notes/feed.xml" rel="self" type="application/rss+xml"/>`,
    '    <description>Project stories, how I work, and small tips for building with AI agents.</description>',
    '    <language>en</language>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}
