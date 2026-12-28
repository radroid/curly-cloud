/**
 * The match arithmetic shared by the website and MCP `assess_fit`. Pure: the clone judges each
 * requirement, and this decides what that adds up to, so a percentage can always be explained.
 */

export type RequirementStatus = 'direct' | 'partial' | 'unknown' | 'gap'

export interface Judged {
  must: boolean
  status: RequirementStatus
}

/** A place on a way-of-working axis. 1 and 5 are two ways of working; neither is better. */
export type Step = 1 | 2 | 3 | 4 | 5
export type Confidence = 'high' | 'medium' | 'low'
export type Ways = Record<string, Step | undefined>
export type Culture = Record<string, { score: Step; confidence: Confidence } | undefined>

export type Band = 'strong' | 'partial' | 'low'

export interface Match {
  /** 0–100, or null when there's nothing specific to the company to score. */
  overall: number | null
  /** What `overall` becomes if every unknown requirement turns out to be met. */
  could: number | null
  work: number
  culture: number | null
  /** How many axes the culture score compares; 0 when there isn't one. */
  axes: number
  band: Band | null
}

export const STRONG = 70
export const LOW = 50
/** "Strong" needs both sides: good work evidence can't carry a clash in how we work. */
export const STRONG_CULTURE = 60
export const MIN_AXES = 4

const WORTH: Record<RequirementStatus, number> = { direct: 1, partial: 0.5, unknown: 0, gap: 0 }
/** By distance on an axis: one step apart is normal, two is a real difference, three is a clash. */
const CLOSENESS = [1, 0.75, 0.3, 0, 0]
const TRUST: Record<Confidence, number> = { high: 1, medium: 0.7, low: 0.4 }

function workScore(reqs: Judged[]): { now: number; could: number } | null {
  let total = 0
  let now = 0
  let could = 0
  for (const r of reqs) {
    const weight = r.must ? 2 : 1
    total += weight
    now += weight * WORTH[r.status]
    could += weight * (r.status === 'unknown' ? 1 : WORTH[r.status])
  }
  return total ? { now: now / total, could: could / total } : null
}

/** Null when too thin to trust: fewer than four axes compared, or most of them low confidence. */
function cultureScore(raj: Ways, culture: Culture): { score: number; axes: number } | null {
  let total = 0
  let got = 0
  let axes = 0
  let solid = 0
  for (const [id, theirs] of Object.entries(culture)) {
    const mine = raj[id]
    if (!mine || !theirs) continue
    axes++
    if (theirs.confidence !== 'low') solid++
    total += TRUST[theirs.confidence]
    got += TRUST[theirs.confidence] * CLOSENESS[Math.abs(mine - theirs.score)]
  }
  return axes >= MIN_AXES && solid * 2 >= axes ? { score: got / total, axes } : null
}

/**
 * `posting` is true when the requirements come from a real job description, so the work counts most.
 * Without one they describe a typical role, the same for every company: culture then counts as much,
 * and with no culture score there's no overall number to give.
 */
export function scoreMatch(input: { requirements: Judged[]; raj: Ways; culture: Culture; posting: boolean }): Match | null {
  const work = workScore(input.requirements)
  if (!work) return null
  const culture = cultureScore(input.raj, input.culture)
  const share = input.posting ? 0.3 : 0.5
  const mix = (w: number): number | null => {
    if (culture) return Math.round(100 * (w * (1 - share) + culture.score * share))
    return input.posting ? Math.round(100 * w) : null
  }
  const overall = mix(work.now)
  const culturePct = culture ? Math.round(100 * culture.score) : null
  return {
    overall,
    could: mix(work.could),
    work: Math.round(100 * work.now),
    culture: culturePct,
    axes: culture?.axes ?? 0,
    band: overall === null ? null : overall >= STRONG && (culturePct ?? 100) >= STRONG_CULTURE ? 'strong' : overall >= LOW ? 'partial' : 'low',
  }
}

/** Someone describing their own team is first-hand, so their answers count in full. */
export function cultureFromTeam(team: Ways): Culture {
  return Object.fromEntries(Object.entries(team).flatMap(([id, score]) => (score ? [[id, { score, confidence: 'high' as const }]] : [])))
}
