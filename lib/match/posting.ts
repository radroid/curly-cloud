/** Reads a pasted job description with plain rules: cheap checks before the clone is asked to judge it. */

export const MAX_POSTING = 12_000

const REQUIREMENT_HINT =
  /\b(experience|experienced|proficien\w*|familiar\w*|knowledge|skills?|ability|expert\w*|strong|build|built|design\w*|deploy\w*|own|ownership|lead|led|must|required|requirements?|preferred|bonus|nice to have|years?|hands-on|production|shipping)\b/i
const FLUFF = /\b(benefits?|salary|compensation|equal opportunity|we offer|perks?|vacation|insurance|401k|dental|visa|pto|parental leave|stock options|equity|about us)\b/i

/** Every line long enough to say something, once each, without bullets, numbering or perks. */
function contentLines(posting: string): string[] {
  const seen = new Set<string>()
  return posting
    .replace(/\r\n/g, '\n')
    .split(/\n+|(?<=[.;])\s+(?=[A-Z])/)
    .map((l) => l.replace(/^[\s\-*•·▪–—>#]+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim())
    .filter((l) => {
      const key = l.toLowerCase()
      if (l.length < 20 || l.length > 300 || FLUFF.test(l) || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/** The lines that read most like requirements, topped up with the rest, in their original order. */
export function requirementLines(posting: string, max = 6): string[] {
  const lines = contentLines(posting)
  const asks = lines.filter((l) => REQUIREMENT_HINT.test(l))
  const rest = lines.filter((l) => !REQUIREMENT_HINT.test(l))
  const picked = new Set([...asks, ...rest].slice(0, max))
  return lines.filter((l) => picked.has(l))
}

const BULLET = /^([\-*•·▪–—>]+|\d{1,2}[.)])\s+/
const OPTIONAL = /\b(nice[- ]to[- ]haves?|bonus|preferred|optional|desirable|a plus|pluses)\b/i
const OPTIONAL_LABEL = /^(bonus|nice to have|preferred|optional)\s*:\s*|\s*\((bonus|nice to have|preferred|optional)\)$/gi
const PERKS = /^(benefits?|perks?|compensation|salary|pay|what we offer|we offer|about (us|the company)|how to apply|equal opportunity)\b/i
/** Headings a posting often has, for text whose bullets were lost when it was copied. */
const HEADING =
  /^(what (you|we)\b.*|who you\b.*|about (us|you|the|our)\b.*|you (will|have|bring|are)|((minimum|basic|required|preferred|key|core|additional|desired|technical) )?(requirements?|responsibilities|qualifications|skills|experience)|must[- ]haves?|nice[- ]to[- ]haves?|bonus( points)?|pluses|the role|your (role|impact)|benefits?( (and|&) perks)?|perks?( (and|&) benefits)?|compensation|salary|how to apply)$/i

export interface JobLine {
  /** "L4": how a model names the line. */
  id: string
  /** What it says, without its bullet or a "Bonus:" label. */
  text: string
  /** False when the line or its heading calls it optional. */
  must: boolean
}

/**
 * The posting line by line: all of it numbered, for a model to read, and the lines worth judging.
 * Picking those here, not in the model, is what keeps the match about the same from one check to the next.
 */
export function readLines(posting: string, max = 16): { numbered: string; asks: JobLine[] } {
  const lines = posting
    .split('\n')
    // A long line is a paragraph, so take it a sentence at a time.
    .flatMap((l) => (l.length > 160 ? l.split(/(?<=[.;])\s+(?=[A-Z])/) : [l]))
    .map((l) => l.trim())
    .filter(Boolean)
  let optional = false
  let perks = false
  let sections = false
  const found: (JobLine & { rank: number; intro: boolean })[] = []
  lines.forEach((line, i) => {
    const bullet = BULLET.test(line)
    const heading = !bullet && line.length <= 60 && !/[.!?]$/.test(line) && (line.endsWith(':') || HEADING.test(line) || BULLET.test(lines[i + 1] ?? ''))
    if (heading && i > 0) {
      sections = true
      optional = OPTIONAL.test(line)
      perks = PERKS.test(line)
    }
    const text = line.replace(BULLET, '').replace(OPTIONAL_LABEL, '').trim()
    const title = i === 0 && !bullet && guessTitle(line) !== ''
    if (heading || title || perks || !text || (!bullet && text.length < 3)) return
    const must = !optional && !OPTIONAL.test(line)
    const intro = !sections && !bullet
    found.push({ id: `L${i + 1}`, text, must, intro, rank: (FLUFF.test(text) ? 4 : 0) + (REQUIREMENT_HINT.test(text) || bullet ? 0 : 2) + (must ? 0 : 1) })
  })
  // An opening paragraph only repeats what a posting with sections goes on to list.
  const listed = found.filter((l) => !l.intro)
  const pool = listed.length >= 3 ? listed : found
  const keep = new Set([...pool].sort((a, b) => a.rank - b.rank).slice(0, max))
  return {
    numbered: lines.map((l, i) => `L${i + 1}: ${l}`).join('\n'),
    asks: pool.filter((l) => keep.has(l)).map(({ id, text, must }) => ({ id, text, must })),
  }
}

/** Whether any line asks for something. False negatives are likely outside English, so only warn on it. */
export function looksLikePosting(text: string): boolean {
  return contentLines(text).some((l) => REQUIREMENT_HINT.test(l))
}

/** Why this text can't be checked, or null when it can. */
export function postingProblem(text: string): string | null {
  const t = text.trim()
  if (!t) return 'There’s no text here yet. Copy the posting, then paste it.'
  if (/^https?:\/\/\S+$/.test(t)) return 'That’s a link, and this page can’t open links. Copy the posting’s text instead.'
  if (t.length < 40) return 'That’s too short to be a job description. Paste the whole posting.'
  if (t.length > MAX_POSTING) return `That’s ${t.length.toLocaleString('en')} characters. Trim it to ${MAX_POSTING.toLocaleString('en')} or fewer, keeping the requirements.`
  return null
}

/** The role, when the posting opens with it. A first line that reads like a sentence isn't a title. */
export function guessTitle(text: string): string {
  const first = text
    .trim()
    .split('\n')[0]
    .replace(/^#+\s*/, '')
    .replace(/^(job title|title|role|position)\s*:\s*/i, '')
    .trim()
  return first.length <= 80 && !/[.!?:]$/.test(first) ? first : ''
}
