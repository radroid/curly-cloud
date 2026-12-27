import { describe, expect, it } from 'vitest'
import { MATCH_ROLES } from '@/content/match'
import type { Ways } from '@/lib/match/score'
import { measure, reportText, roleSubject, summary, threshold, type Subject } from './subject'

const LIKE_RAJ: Ways = { direction: 5, disagreement: 4, communication: 3, customers: 4 }
const UNLIKE_RAJ: Ways = { direction: 1, disagreement: 1, place: 5, 'ai-use': 1 }

const say = (s: Subject, team: Ways): string => {
  const m = measure(s, team)
  if (!m) throw new Error('no match')
  return `${summary(s, m)} | ${threshold(m)} | ${reportText(s, m)}`
}

describe('what the page says about a match', () => {
  it.each(MATCH_ROLES.map((r) => r.id))('%s: gives no overall number until the team side is known', (id) => {
    const s = roleSubject(id, 'Example Labs')
    expect(measure(s, {})?.overall).toBeNull()
    expect(say(s, {})).toMatch(/can’t give an honest match for Example Labs.*No overall score/s)
  })

  it('names the role as it reads mid-sentence', () => {
    expect(say(roleSubject('fde', null), {})).toContain('a typical forward deployed engineer role')
    expect(say(roleSubject('ai-engineer', null), {})).toContain('a typical AI engineer role')
  })

  it('says when how the team works is what lowers the score', () => {
    const s = roleSubject('fde', 'Example Labs')
    expect(say(s, LIKE_RAJ)).toContain('We work in similar ways.')
    expect(say(s, UNLIKE_RAJ)).toMatch(/still think there may be a match.*We work very differently/)
  })

  it('counts must-haves without evidence, and says so on a low match', () => {
    const none = { must: true, status: 'unknown' as const, note: '', backing: [] }
    const s: Subject = { title: 'Firmware engineer', company: null, posting: true, requirements: [{ text: 'RTOS', ...none }, { text: 'ARM', ...none }] }
    expect(say(s, {})).toMatch(/^The score is low.*2 must-haves have no evidence\. A score/)
  })
})
