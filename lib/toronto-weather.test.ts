import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/street/[time]/route'
import { lookNow } from './toronto-weather'

const NOW = new Date('2026-01-15T17:20:00Z')
/** Shaped like the real feed: warnings first, then the conditions, then the forecast. */
const feed = (condition: string | null, seen = '2026-01-15T17:00:00Z'): string => `<feed><updated>2026-01-15T17:10:00Z</updated>
<entry><title>No watches or warnings in effect, Toronto</title><updated>2026-01-15T09:40:15Z</updated><category term="Warnings and Watches"/></entry>
<entry><title>Current Conditions</title><updated>${seen}</updated><category term="Current Conditions"/>
<summary type="html"><![CDATA[<b>Observed at:</b> Toronto Pearson Int'l Airport<br/> ${condition ? `<b>Condition:</b> ${condition}<br/> ` : ''}<b>Temperature:</b> -3.8&deg;C<br/>]]></summary></entry>
<entry><title>Thursday: Rain.</title><updated>2026-01-15T16:00:00Z</updated><category term="Weather Forecasts"/></entry></feed>`
const page = (condition: string | null, seen?: string): Response => new Response(feed(condition, seen))
const answers = (answer: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(answer))

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('lookNow', () => {
  it('follows the current conditions', async () => {
    answers(async () => page('Light Snow'))
    expect(await lookNow(NOW)).toBe('snow')
    expect(console.warn).not.toHaveBeenCalled()
  })

  it.each([
    ['an old observation', async () => page('Light Snow', '2026-01-15T13:00:00Z')],
    ['no condition', async () => page(null)],
    ['an error page', async () => new Response('busy', { status: 503 })],
    ['a page that is not the feed', async () => new Response('<html>')],
    ['no answer', async () => Promise.reject(new DOMException('too slow', 'TimeoutError'))],
  ])('goes by the season after %s, and says so in the logs', async (_, answer) => {
    answers(answer)
    expect(await lookNow(NOW)).toBe('clear')
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(await lookNow(new Date('2026-10-20T16:00:00Z'))).toBe('fall')
  })

  it('tells Environment Canada nothing about the visitor', async () => {
    answers(async () => page('Sunny'))
    await lookNow(NOW)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('https://weather.gc.ca/rss/weather/43.655_-79.383_e.xml')
    expect(init).not.toHaveProperty('headers')
  })
})

describe('GET /api/street/[time]', () => {
  const get = (time: string): Promise<Response> => GET(new Request('https://curlycloud.dev/'), { params: Promise.resolve({ time }) })

  it('sends the browser to the picture for the weather', async () => {
    answers(async () => page('Rain', new Date().toISOString()))
    const res = await get('night')
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toMatch(/^\/scene\/king-street-rain-night\.webp/)
  })

  it('knows only day and night', async () => {
    answers(async () => page('Rain'))
    expect((await get('dusk')).status).toBe(404)
  })
})
