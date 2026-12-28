import { describe, expect, it } from 'vitest'
import { guessTitle, looksLikePosting, MAX_POSTING, postingProblem, readLines, requirementLines } from './posting'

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

describe('readLines', () => {
  const asks = (text: string, max?: number) => readLines(text, max).asks.map((l) => (l.must ? l.text : `(${l.text})`))

  it('takes each bullet once, without headings, and knows which are optional', () => {
    const text = `Forward Deployed Engineer

You will embed with customers and build what they need.

What you'll do
- Build retrieval pipelines
* Travel to customers

Requirements:
1. Strong Python
2. Go is a plus

Nice to have
• Fluent French
• Kubernetes

Benefits
- Equity and dental`
    expect(asks(text)).toEqual(['Build retrieval pipelines', 'Travel to customers', 'Strong Python', '(Go is a plus)', '(Fluent French)', '(Kubernetes)'])
    expect(readLines(text).asks[0].id).toBe('L4')
    expect(readLines(text).numbered).toMatch(/^L1: Forward Deployed Engineer\nL2: You will embed.*\nL3: What you'll do\nL4: - Build retrieval pipelines\n/)
  })

  it('still finds the headings when copying lost the bullets', () => {
    const text = 'Engineer\nRequirements\nStrong Python\nFluent French\nNice to have\nKubernetes\nWhat we offer\nUnlimited holidays'
    expect(asks(text)).toEqual(['Strong Python', 'Fluent French', '(Kubernetes)'])
  })

  it('does not mistake a labelled line for a heading', () => {
    expect(asks('Engineer\nRequirements\nSkills: Python, SQL\nBonus: Kubernetes\nExperience with Kafka\nPreferred Qualifications\nRust')).toEqual([
      'Skills: Python, SQL',
      '(Kubernetes)',
      'Experience with Kafka',
      '(Rust)',
    ])
  })

  it('takes a paragraph a sentence at a time', () => {
    const text = `Engineer\nYou will own the billing service from design to on-call. You bring five years of backend work in Python or Go. ${'We are a small team that ships every week. '.repeat(2)}`
    expect(asks(text).slice(0, 2)).toEqual(['You will own the billing service from design to on-call.', 'You bring five years of backend work in Python or Go.'])
  })

  it('keeps a first line that already asks for something', () => {
    expect(asks('We need five years of Python.\nSome Go would help.')).toEqual(['We need five years of Python.', 'Some Go would help.'])
    expect(asks('- Python\n- Go')).toEqual(['Python', 'Go'])
  })

  it('keeps must-haves over optional lines when there are too many', () => {
    const text = `Engineer\nBonus\n- Rust\n- Go\nRequirements\n- Python\n- SQL\n- Experience in insurance`
    expect(asks(text, 3)).toEqual(['(Rust)', 'Python', 'SQL'])
    expect(asks(text)).toContain('Experience in insurance')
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
