import type { FitAssessment } from '@/lib/rag/types'

interface FitQuery {
  roleTitle: string
  jobDescription: string
  company: string | null
  cultureNotes?: string | null
}

/** Ask the clone to judge a posting. Never throws: `error` is written for the visitor. */
export async function requestFit(query: FitQuery): Promise<{ fit: FitAssessment } | { error: string }> {
  try {
    const res = await fetch('/api/fit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...query, channel: 'web' }),
    })
    const data = (await res.json().catch(() => null)) as (FitAssessment & { error?: { code: string; message: string } }) | null
    if (res.ok && data && !data.error) return { fit: data }
    const code = data?.error?.code
    if (code === 'rate_limited') return { error: 'You’ve run a few of these today — the limit resets tomorrow. Or email me the role directly.' }
    if (code === 'budget_exceeded') return { error: 'The clone has used up today’s budget. Try again tomorrow, or email me the role.' }
    return { error: data?.error?.message ?? 'The fit check is unavailable right now. Email me the role and I’ll reply myself.' }
  } catch {
    return { error: 'Couldn’t reach the fit check. Email me the role and I’ll reply myself.' }
  }
}
