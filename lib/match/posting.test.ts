import { describe, expect, it } from 'vitest'
import { guessTitle, looksLikePosting, MAX_POSTING, postingProblem, requirementLines } from './posting'

const POSTING = `Senior AI Engineer
About us: we build developer tools.
We offer great benefits, equity and unlimited PTO.

Requirements:
- 4+ years of experience building production LLM features (RAG, evals, agents)
- Strong TypeScript and Python
- Experience with MCP servers and tool-calling agents
- Nice to have: Kubernetes operators written in Go`

describe('requirementLines', () => {
  it('keeps the lines that ask for something and skips perks', () => {
    const lines = requirementLines(POSTING)
    expect(lines).toContain('4+ years of experience building production LLM features (RAG, evals, agents)')
    expect(lines).toContain('Experience with MCP servers and tool-calling agents')
    expect(lines.some((l) => /benefits/i.test(l))).toBe(false)
    expect(lines.length).toBeLessThanOrEqual(6)
  })

  it('drops filler first when there are too many lines', () => {
    const filler = Array.from({ length: 8 }, (_, i) => `The office is on floor number ${i} of the tower`)
    expect(requirementLines([...filler, 'Strong TypeScript and Python'].join('\n'), 2)).toEqual([filler[0], 'Strong TypeScript and Python'])
  })
})

describe('looksLikePosting', () => {
  it('tells a posting from other text', () => {
    expect(looksLikePosting(POSTING)).toBe(true)
    expect(looksLikePosting('Remember the milk.\nCall the dentist on Tuesday about it.')).toBe(false)
  })
})

describe('postingProblem', () => {
  it.each([
    ['', /no text/],
    ['https://jobs.example.com/123', /That’s a link/],
    ['AI engineer wanted', /too short/],
    ['x'.repeat(MAX_POSTING + 1), /12,001 characters/],
  ])('explains why %#. cannot be checked', (text, why) => {
    expect(postingProblem(text)).toMatch(why)
  })

  it('accepts a posting', () => {
    expect(postingProblem(POSTING)).toBeNull()
  })
})

describe('guessTitle', () => {
  it('reads a title from the first line, with or without a label', () => {
    expect(guessTitle(POSTING)).toBe('Senior AI Engineer')
    expect(guessTitle('# Job title: Product Engineer\nmore')).toBe('Product Engineer')
  })

  it('leaves it empty when the first line is a sentence', () => {
    expect(guessTitle('We are looking for someone who ships.\nmore')).toBe('')
  })
})
