import type { SourceInput } from '@/lib/rag/types'
import notes from './work-notes.json'

/**
 * Raj's public work notes: how he built things and why, in his own words, cleared by him for
 * publishing. `clone:seed` loads them next to the resume. Private answers never go in this file.
 */

/** Marks sources that come from this file, so a seed can delete the ones that were taken out of it. */
export const WORK_NOTES_ORIGIN = 'content/work-notes'

export function workNoteSources(): SourceInput[] {
  return notes.map((n) => ({ ...n, kind: 'note', visibility: 'public', meta: { origin: WORK_NOTES_ORIGIN } }))
}
