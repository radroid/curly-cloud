import { NOTE_KINDS, type Note } from '@/content/notes'

const DAY = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "Tip · December 27, 2026" */
export function NoteMeta({ note }: { note: Note }) {
  return (
    <p className="font-mono text-[13px] text-muted">
      <span className="font-medium text-coral-ink">{NOTE_KINDS[note.kind].label}</span> · <time dateTime={note.date}>{DAY.format(new Date(`${note.date}T00:00:00Z`))}</time>
    </p>
  )
}
