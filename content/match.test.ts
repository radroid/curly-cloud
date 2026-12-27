import { describe, expect, it } from 'vitest'
import { AXES, LINE_LABELS, MATCH_ROLES, RAJ_WAYS } from './match'
import { resumeSources } from './resume'

const anchors = new Set(resumeSources().map((s) => s.anchor))

describe('match roles', () => {
  const cases = MATCH_ROLES.flatMap((role) => role.requirements.map((r) => [role.id, r.text, r] as const))

  it.each(cases)('%s: "%s" is backed by the resume, or says it is not', (_, __, r) => {
    for (const anchor of r.evidence) {
      expect(anchors).toContain(anchor)
      expect(LINE_LABELS[anchor]).toBeTruthy()
    }
    if (r.status === 'direct' || r.status === 'partial') expect(r.evidence.length).toBeGreaterThan(0)
    if (r.status !== 'direct') expect(r.note).toBeTruthy()
  })

  it('labels only lines that exist', () => {
    for (const anchor of Object.keys(LINE_LABELS)) expect(anchors).toContain(anchor)
  })

  it('places Raj only on axes the page shows', () => {
    const ids: string[] = AXES.map((a) => a.id)
    for (const id of Object.keys(RAJ_WAYS)) expect(ids).toContain(id)
  })
})
