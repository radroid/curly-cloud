import { lookNow } from '@/lib/toronto-weather'

export const dynamic = 'force-dynamic'

/** The homepage scene's look for Toronto's season and weather. */
export async function GET(): Promise<Response> {
  return Response.json({ look: await lookNow() }, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
