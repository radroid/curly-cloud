import { describe, expect, it } from 'vitest'
import { RESUME } from '@/content/resume'
import { TOPIC_LABELS } from '@/content/topics'
import { workNoteSources } from '@/content/work-notes'
import { validateSourceInput } from '@/lib/rag/ingest'

const notes = workNoteSources()

describe('work notes', () => {
  it('are valid public notes with unique ids and known topics', () => {
    expect(new Set(notes.map((n) => n.id)).size).toBe(notes.length)
    for (const n of notes) {
      expect(validateSourceInput(n), n.id).toMatchObject({ id: n.id, kind: 'note', visibility: 'public' })
      expect(TOPIC_LABELS, n.id).toHaveProperty([n.topic!])
    }
  })

  // The repo is public: contact details other than the resume's don't belong in these notes.
  it('carry no email addresses or phone numbers', () => {
    for (const n of notes) {
      const emails = n.body.match(/[\w.+-]+@[\w-]+\.\w+/g) ?? []
      expect(emails.filter((e) => e !== RESUME.email), n.id).toEqual([])
      expect(n.body, n.id).not.toMatch(/\+?\d[\d\s().-]{8,}\d/)
    }
  })
})
