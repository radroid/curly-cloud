import { LINE_LABELS, MATCH_ROLES, RAJ_WAYS } from '@/content/match'
import { cultureFromTeam, LOW, scoreMatch, STRONG, STRONG_CULTURE, type Band, type Match, type RequirementStatus, type Ways } from '@/lib/match/score'
import type { FitAssessment } from '@/lib/rag/types'

/** What Raj is being matched with: a pasted posting the clone judged, or a typical role. */
export interface Subject {
  title: string
  company: string | null
  posting: boolean
  requirements: Requirement[]
}

export interface Requirement {
  text: string
  must: boolean
  status: RequirementStatus
  note: string
  backing: Backing[]
}

/** `anchor` is null for Raj's own answers, which stay private. */
export interface Backing {
  label: string
  anchor: string | null
}

export function roleSubject(roleId: string, company: string | null): Subject {
  const role = MATCH_ROLES.find((r) => r.id === roleId) ?? MATCH_ROLES[0]
  return {
    title: role.title,
    company,
    posting: false,
    requirements: role.requirements.map((r) => ({
      text: r.text,
      must: r.must,
      status: r.status,
      note: r.note ?? '',
      backing: r.evidence.map((anchor) => ({ label: LINE_LABELS[anchor], anchor })),
    })),
  }
}

export function fitSubject(fit: FitAssessment): Subject {
  const backing = (n: number): Backing[] => {
    const s = fit.sources.find((x) => x.n === n)
    if (!s) return []
    if (s.visibility !== 'public') return [{ label: 'My own answers', anchor: null }]
    return [{ label: (s.anchor && LINE_LABELS[s.anchor]) || s.title.replace(/^Resume · /, ''), anchor: s.anchor }]
  }
  return {
    title: fit.roleTitle,
    company: fit.company,
    posting: true,
    requirements: fit.requirements.map((r) => {
      const all = r.evidence.flatMap(backing)
      return { text: r.text, must: r.must, status: r.status, note: r.note, backing: all.filter((b, i) => all.findIndex((x) => x.label === b.label) === i) }
    }),
  }
}

/** Null only when there are no requirements, which the flow never lets through. */
export function measure(subject: Subject, team: Ways): Match | null {
  return scoreMatch({ requirements: subject.requirements, raj: RAJ_WAYS, culture: cultureFromTeam(team), posting: subject.posting })
}

export const at = (s: Subject): string => (s.company ? `${s.title} at ${s.company}` : s.title)

export const VERDICT: Record<Band, string> = { strong: 'Strong match', partial: 'Match with gaps', low: 'Low match' }
export const STATUS: Record<RequirementStatus, string> = { direct: 'Yes', partial: 'Partly', unknown: 'Unknown', gap: 'No' }

export function summary(s: Subject, m: Match): string {
  if (m.band === null) {
    // "a typical forward deployed engineer role", but "a typical AI engineer role".
    const role = s.title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
    return `This compares me with a typical ${role} role. I can’t give an honest match for ${s.company ?? 'your company'} until I know more about how the team works.`
  }
  const missing = s.requirements.filter((r) => r.must && (r.status === 'unknown' || r.status === 'gap')).length
  const work =
    missing === 0 ? 'Every must-have has some evidence.' : missing === 1 ? '1 must-have has no evidence.' : `${missing} must-haves have no evidence.`
  const culture =
    m.culture === null
      ? 'Culture isn’t in the score, because I don’t know how the team works yet.'
      : m.culture >= STRONG
        ? 'We work in similar ways.'
        : m.culture >= LOW
          ? 'We work differently in a few places.'
          : 'We work very differently.'
  if (m.band !== 'low') return `${work} ${culture}`
  return `The score is low, but we still think there may be a match. ${work} ${m.culture === null ? '' : `${culture} `}A score can’t see everything, so tell me what it missed.`
}

/** Why the number is or isn't a strong match, for the line under the scale. */
export function threshold(m: Match): string {
  if (m.overall !== null && m.overall >= STRONG && m.band !== 'strong') return `Not a strong match, because how we work is under ${STRONG_CULTURE}%.`
  return `Strong starts at ${STRONG}%.`
}

export function reportText(s: Subject, m: Match): string {
  const culture = m.culture === null ? 'culture not scored' : `culture ${m.culture}%`
  return [
    `Raj Dholakia: ${at(s)}`,
    m.overall === null ? `Work ${m.work}%. No overall score without the culture side.` : `${m.overall}% match (work ${m.work}%, ${culture}).`,
    s.requirements.map((r) => `- ${STATUS[r.status]}: ${r.text}${r.note ? ` (${r.note})` : ''}`).join('\n'),
    'AI-generated at curlycloud.dev. It can be wrong.',
  ].join('\n\n')
}
