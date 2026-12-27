import { describe, expect, it } from 'vitest'
import { cultureFromTeam, scoreMatch, type Confidence, type Culture, type Judged, type Step } from './score'

const raj = { a: 3, b: 3, c: 3, d: 3, e: 3 } as const
const at = (score: Step, confidence: Confidence, axes = 'abcd'): Culture => Object.fromEntries([...axes].map((k) => [k, { score, confidence }]))
const req = (status: Judged['status'], must = true): Judged => ({ status, must })
const score = (requirements: Judged[], culture: Culture = {}, posting = true) => scoreMatch({ requirements, raj, culture, posting })

describe('scoreMatch', () => {
  it('counts a must-have twice, and an unknown only towards what the score could become', () => {
    expect(score([req('direct'), req('unknown', false)])).toMatchObject({ overall: 67, could: 100 })
  })

  it('never lets a known gap raise what the score could become', () => {
    expect(score([req('direct'), req('gap')])).toMatchObject({ overall: 50, could: 50 })
  })

  it('has nothing to say without requirements', () => {
    expect(score([])).toBeNull()
  })

  it('scores a pasted posting on the work alone when there is no culture data', () => {
    expect(score([req('direct')])).toMatchObject({ overall: 100, culture: null, band: 'strong' })
  })

  it('gives a typical role no overall number until culture can be scored', () => {
    expect(score([req('direct')], {}, false)).toMatchObject({ overall: null, could: null, work: 100, band: null })
    expect(score([req('direct')], at(3, 'high'), false)).toMatchObject({ overall: 100, axes: 4 })
  })

  it.each([
    ['three axes', at(3, 'high', 'abc'), null],
    ['four axes, all low confidence', at(3, 'low'), null],
    ['four axes, one solid', { ...at(3, 'low'), a: { score: 3, confidence: 'medium' } } as Culture, null],
    ['four axes, half solid', { ...at(3, 'low'), a: { score: 3, confidence: 'medium' }, b: { score: 3, confidence: 'medium' } } as Culture, 100],
    ['axes Raj has not placed himself on', at(3, 'high', 'abcx'), null],
  ])('scores culture only on enough solid evidence: %s', (_, culture, expected) => {
    expect(score([req('direct')], culture)?.culture).toBe(expected)
  })

  it('does not call a culture clash strong, however good the work evidence', () => {
    expect(score([req('direct')], at(5, 'high'))).toMatchObject({ overall: 79, culture: 30, band: 'partial' })
  })

  it('can come out low', () => {
    expect(score([req('gap'), req('unknown'), req('partial')], at(1, 'high'))).toMatchObject({ overall: 21, band: 'low' })
  })

  it('takes a team’s own answers at full weight and ignores the ones left blank', () => {
    expect(cultureFromTeam({ a: 2, b: undefined })).toEqual({ a: { score: 2, confidence: 'high' } })
  })
})
