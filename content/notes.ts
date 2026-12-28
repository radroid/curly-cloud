import type { SourceInput } from '@/lib/rag/types'
import { WORK_NOTES_ORIGIN } from './work-notes'
import published from './notes.json'

/**
 * Raj's published notes: project stories, how he works, and tips. They're drafted in a private repo;
 * merging a draft there runs scripts/publish-notes.ts, which rewrites notes.json. Don't edit it by hand.
 */

export const NOTE_KINDS = {
  story: { label: 'Story', topic: 'stories' },
  'working-style': { label: 'How I work', topic: 'work-style' },
  tip: { label: 'Tip', topic: 'work-style' },
} as const

export type NoteKind = keyof typeof NOTE_KINDS

export interface Note {
  /** The file name of the draft, and the page's address: /notes/<slug>. */
  slug: string
  title: string
  kind: NoteKind
  /** YYYY-MM-DD */
  date: string
  summary: string
  /** Markdown, the subset lib/notes/markdown.ts reads. */
  body: string
}

/** Newest first. */
export const NOTES = published as Note[]

/** Notes as knowledge the clone can quote. They share the work notes' origin, so a seed replaces both. */
export function noteSources(notes: Note[] = NOTES): SourceInput[] {
  return notes.map((n) => ({
    id: `note:post:${n.slug}`,
    kind: 'note',
    visibility: 'public',
    title: n.title,
    topic: NOTE_KINDS[n.kind].topic,
    body: `${n.summary}\n\n${n.body}`,
    meta: { origin: WORK_NOTES_ORIGIN, date: n.date },
  }))
}
