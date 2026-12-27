import { NOTES } from '@/content/notes'
import { DEFAULT_ORIGIN } from '@/lib/mcp/format'
import { buildFeed } from '@/lib/notes/feed'

export const dynamic = 'force-static'

export function GET(): Response {
  return new Response(buildFeed(NOTES, DEFAULT_ORIGIN), {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  })
}
