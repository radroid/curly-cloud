import { still } from '@/lib/street'
import { lookNow } from '@/lib/toronto-weather'

export const dynamic = 'force-dynamic'

/** `day` or `night`: sends the browser to the still picture for Toronto's weather, so the page itself can stay static. */
export async function GET(_req: Request, { params }: { params: Promise<{ time: string }> }): Promise<Response> {
  const { time } = await params
  if (time !== 'day' && time !== 'night') return new Response(null, { status: 404 })
  return new Response(null, { status: 302, headers: { Location: still(await lookNow(), time), 'Cache-Control': 'public, max-age=300' } })
}
