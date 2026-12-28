import { NOTE_KINDS, type Note, type NoteKind } from '@/content/notes'
import { RESUME } from '@/content/resume'
import { parseBlocks, parseInline } from './markdown'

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
  [/^[ \t>]*(?::?-+:?[ \t]*)?\|/m, "tables aren't supported"],
  [/^(?:-{3,}|\*{3,})$/m, "divider lines aren't supported"],
  [/<\/?[a-z][^>]*>/i, "HTML isn't supported; put it in `code` if it's an example"],
  [/`/, 'code has to close: ` on the same line, or ``` on its own line, with only a language after the first'],
]

// GitHub leaves these out of the rendered draft, so Raj would approve words he never saw.
const HIDDEN: [RegExp, string][] = [
  [/<[!?]/, "GitHub hides comments; delete it, or put it in `code` if it's an example"],
  [/\[[^\]]+\]:/, 'GitHub hides lines like [name]: (link definitions, footnotes); write it in the text or delete it'],
]

// Marks still showing once the page has drawn everything it can.
const LEFT_OVER: [RegExp, string][] = [
  [/\]\(/, "links must start with https:// or /, have no brackets or spaces in the address, and can't sit inside bold or italics"],
  [/`/, "code can't sit inside bold, italics or a link"],
  [/\*\S|\S\*/, "a * would show; bold and italics can't be combined, and a real * goes in `code`"],
  [/(?<!\w)_(?=\S).*\S_(?!\w)/, 'use *asterisks* for italics and bold, not underscores'],
  [/~~/, "~~ isn't supported; use ``` for code blocks"],
  [/\\/, 'a backslash would show; put it in `code`'],
]

// Only blocks GitHub ends at the same line: a stricter opening and closing line than markdown.ts needs.
const CODE_BLOCK = /^```[\w+-]*\n(?:(?! {0,3}```).*\n)*```$/gm

/** The words a reader sees outside code blocks, one line per block, with inline code masked. */
function drawnText(body: string): string {
  return parseBlocks(body)
    .flatMap((b) => (b.type === 'code' ? [] : b.type === 'list' ? b.items : [b.text]))
    .map((text) => parseInline(text).map((p) => (p.type === 'code' ? 'code' : p.text)).join(''))
    .join('\n')
}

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
    else {
      if (/^[^"'].*\s#/.test(pair[2])) errors.push(`${file}: GitHub hides what follows " #" in "${pair[1]}"; put the value in quotes`)
      fields[pair[1]] = pair[2].trim().replace(/^(["'])(.*)\1$/, '$2')
    }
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
  const prose = body.replace(CODE_BLOCK, '').replace(/`[^`\n]+`/g, 'code')
  for (const [pattern, why] of [...UNSUPPORTED, ...HIDDEN]) if (pattern.test(prose)) errors.push(`${file}: ${why}`)
  const drawn = drawnText(body)
  for (const [pattern, why] of LEFT_OVER) if (pattern.test(drawn)) errors.push(`${file}: ${why}`)

  if (errors.length) return { ok: false, errors }
  return { ok: true, note: { slug, title: fields.title, kind: fields.kind as NoteKind, date: fields.date, summary: fields.summary, body } }
}

/** Newest first; notes from the same day go by name so the order never flips between runs. */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}
