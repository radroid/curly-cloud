import { NOTE_KINDS, type Note, type NoteKind } from '@/content/notes'
import { RESUME } from '@/content/resume'

const FIELDS = ['title', 'kind', 'date', 'summary'] as const
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_TITLE = 90
const MAX_SUMMARY = 220

// GitHub draws these in the draft and the note page doesn't, so they'd only look broken once published.
const UNSUPPORTED: [RegExp, string][] = [
  [/^# /m, 'use ## for headings; the title comes from the header'],
  [/^#{4,} /m, 'headings go down to ### only'],
  [/^[ \t]+(?:[-*]|\d+[.)])\s/m, "lists can't be nested"],
  [/!\[[^\]]*\]\(/, "pictures aren't supported yet"],
  [/^\|/m, "tables aren't supported"],
  [/^(?:-{3,}|\*{3,})$/m, "divider lines aren't supported"],
  [/<\/?[a-z][^>]*>/i, "HTML isn't supported; put it in `code` if it's an example"],
  [/\]\((?!https:\/\/|\/(?!\/))/, 'links must start with https:// or /'],
]

export type ParsedNote = { ok: true; note: Note } | { ok: false; errors: string[] }

function isDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
}

/** One draft file, `<slug>.md` with a `---` header, as a note, or every reason it can't be published. */
export function parseNote(file: string, text: string): ParsedNote {
  const slug = file.replace(/\.md$/, '')
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'))
  if (!m) return { ok: false, errors: [`${file}: needs a header between two --- lines`] }

  const errors: string[] = []
  const fields: Record<string, string> = {}
  for (const line of m[1].split('\n').filter((l) => l.trim())) {
    const pair = /^(\w+):\s*(.*)$/.exec(line)
    if (!pair) errors.push(`${file}: can't read the header line "${line}"`)
    else if (!(FIELDS as readonly string[]).includes(pair[1])) errors.push(`${file}: "${pair[1]}" isn't a header field (${FIELDS.join(', ')})`)
    else fields[pair[1]] = pair[2].trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  const body = m[2].trim()

  if (!SLUG.test(slug)) errors.push(`${file}: name the file in lowercase words joined by dashes`)
  for (const f of FIELDS) if (!fields[f]) errors.push(`${file}: "${f}" is missing`)
  if (fields.kind && !Object.hasOwn(NOTE_KINDS, fields.kind)) errors.push(`${file}: kind must be one of ${Object.keys(NOTE_KINDS).join(', ')}`)
  if (fields.date && !isDate(fields.date)) errors.push(`${file}: date must be a real day, written like 2026-12-27`)
  if ((fields.title ?? '').length > MAX_TITLE) errors.push(`${file}: title is longer than ${MAX_TITLE} characters`)
  if ((fields.summary ?? '').length > MAX_SUMMARY) errors.push(`${file}: summary is longer than ${MAX_SUMMARY} characters`)
  if (!body) errors.push(`${file}: the note is empty`)
  if (/\bTODO\b/.test(text)) errors.push(`${file}: still has a TODO`)
  // Contact details other than the resume's address don't belong on a public page.
  if ((text.match(/[\w.+-]+@[\w-]+\.\w+/g) ?? []).some((e) => e !== RESUME.email)) errors.push(`${file}: has an email address`)
  if (/\d(?:[\s().-]{0,2}\d){9,}/.test(text)) errors.push(`${file}: has what looks like a phone number`)
  const prose = body.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]+`/g, '')
  for (const [pattern, why] of UNSUPPORTED) if (pattern.test(prose)) errors.push(`${file}: ${why}`)

  if (errors.length) return { ok: false, errors }
  return { ok: true, note: { slug, title: fields.title, kind: fields.kind as NoteKind, date: fields.date, summary: fields.summary, body } }
}

/** Newest first; notes from the same day go by name so the order never flips between runs. */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}
