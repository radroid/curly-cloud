import { describe, expect, it } from 'vitest'
import { noteSources, type Note } from '@/content/notes'
import { validateSourceInput } from '@/lib/rag/ingest'
import { parseNote, sortNotes } from './parse'

const HEADER = `---
title: One lock: every agent waits its turn
kind: story
date: 2026-12-20
summary: "Why my agents queue."
---`
const draft = (header = HEADER, body = 'It ran out of memory.') => `${header}\n\n${body}\n`
const errorsOf = (file: string, text: string): string[] => {
  const r = parseNote(file, text)
  return r.ok ? [] : r.errors
}

describe('parseNote', () => {
  it('reads a draft: colons in the title, quoted values and Windows line endings', () => {
    const note = { slug: 'one-lock', title: 'One lock: every agent waits its turn', kind: 'story', date: '2026-12-20', summary: 'Why my agents queue.', body: 'It ran out of memory.' }
    expect(parseNote('one-lock.md', draft())).toEqual({ ok: true, note })
    expect(parseNote('one-lock.md', draft().replace(/\n/g, '\r\n'))).toEqual({ ok: true, note })
  })

  it.each([
    ['no header', 'one.md', 'Just text', /header between two ---/],
    ['a slug that would break the address', 'One Lock.md', draft(), /lowercase words joined by dashes/],
    ['a missing field', 'one.md', draft(HEADER.replace(/summary:.*\n/, '')), /"summary" is missing/],
    ['a misspelled field', 'one.md', draft(HEADER.replace('kind:', 'type:')), /"type" isn't a header field/],
    ['an unknown kind', 'one.md', draft(HEADER.replace('kind: story', 'kind: toString')), /kind must be one of/],
    ['a day that does not exist', 'one.md', draft(HEADER.replace('2026-12-20', '2026-02-30')), /real day/],
    ['an empty note', 'one.md', draft(HEADER, ' '), /empty/],
    ['an unfinished note', 'one.md', draft(HEADER, 'TODO: numbers'), /TODO/],
    ['a second page title', 'one.md', draft(HEADER, '# Title'), /use ## for headings/],
    ['a nested list', 'one.md', draft(HEADER, '- a\n  - b'), /can't be nested/],
    ['a picture', 'one.md', draft(HEADER, '![x](/x.png)'), /pictures/],
    ['a table', 'one.md', draft(HEADER, '| a | b |'), /tables/],
    ['HTML', 'one.md', draft(HEADER, 'a<br>b'), /HTML/],
    ['a link the page would not open', 'one.md', draft(HEADER, '[x](notes/two)'), /links must start/],
    ['an email address', 'one.md', draft(HEADER, 'Write to someone@example.com'), /email address/],
    ['a phone number', 'one.md', draft(HEADER, 'Call +1 (416) 555-0199'), /phone number/],
  ])('refuses %s', (_, file, text, message) => {
    expect(errorsOf(file, text).join('\n')).toMatch(message)
  })

  it('allows a list after a blank line, shell comments and tags inside code, dates and large numbers', () => {
    expect(errorsOf('one.md', draft(HEADER, '```\n# comment\n  - x\n```\n\nA `<details>` tag.\n\n- one\n- two\n\nOn 2026-11-27 it queued 16 of 2,503 commands.'))).toEqual([])
  })
})

it('puts the newest note first', () => {
  const at = (slug: string, date: string): Note => ({ slug, date, title: slug, kind: 'tip', summary: 's', body: 'b' })
  expect(sortNotes([at('b', '2026-12-01'), at('z', '2026-12-20'), at('a', '2026-12-01')]).map((n) => n.slug)).toEqual(['z', 'a', 'b'])
})

it('gives the clone each note as a public source the knowledge base accepts', () => {
  const parsed = parseNote('one-lock.md', draft())
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'))
  const [source] = noteSources([parsed.note])
  expect(validateSourceInput(source)).toMatchObject({ id: 'note:post:one-lock', kind: 'note', visibility: 'public', topic: 'stories' })
})
