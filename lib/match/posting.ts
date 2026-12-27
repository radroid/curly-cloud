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
