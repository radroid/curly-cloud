import { pickLook, type Look } from './street'

/**
 * Environment Canada's feed for downtown Toronto: open data, no key, observed at Pearson about once an
 * hour. Nothing about the visitor is sent. The licence asks for the credit on the homepage.
 * Its JSON API (api.weather.gc.ca) has the same reading but takes up to a second to give it.
 */
const FEED = 'https://weather.gc.ca/rss/weather/43.655_-79.383_e.xml'

/** An observation older than this says nothing about now. */
const STALE_MS = 3 * 60 * 60 * 1000

/** The sky over Toronto in Environment Canada's words, or null if the feed has none that is recent. */
export function readFeed(xml: string, now: Date): string | null {
  const entry = xml.split('<entry>').find((e) => e.includes('term="Current Conditions"')) ?? ''
  const seen = Date.parse(/<updated>([^<]+)</.exec(entry)?.[1] ?? '')
  if (!(now.getTime() - seen < STALE_MS)) return null
  return /<b>Condition:<\/b>\s*([^<]+?)\s*</.exec(entry)?.[1] ?? null
}

/** How the street looks right now. Without the weather, the season decides. */
export async function lookNow(now = new Date()): Promise<Look> {
  let condition: string | null = null
  try {
    // Cloudflare keeps the feed for ten minutes. The still picture waits for this, so it can't take long.
    const res = await fetch(FEED, { signal: AbortSignal.timeout(800), cf: { cacheEverything: true, cacheTtl: 600 } } as RequestInit)
    if (!res.ok) throw new Error(`status ${res.status}`)
    condition = readFeed(await res.text(), now)
    if (!condition) console.warn('Environment Canada has no recent conditions for Toronto')
  } catch (e) {
    console.warn('No weather from Environment Canada:', e)
  }
  return pickLook(condition, now)
}
