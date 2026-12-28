'use client'

import { useEffect, useRef, useState } from 'react'
import type { Ways } from '@/lib/match/score'
import { requestFit } from '@/app/lib/request-fit'
import { Report, Verdict } from './report'
import { Company, Heading, Headline, Preview, readPosting, Start, Team, TypeIt, type Pasted, type Typing } from './steps'
import { fitSubject, measure, roleSubject, type Subject } from './subject'
import { useSteps } from './use-steps'

type Step =
  | { name: 'start' }
  | Typing
  | Pasted
  | { name: 'checking' }
  | { name: 'company'; role: string; company: string }
  | { name: 'team'; subject: Subject; team: Ways }
  | { name: 'result'; subject: Subject; team: Ways }

const START: Step = { name: 'start' }

/**
 * "How well do we match?": paste a posting, or pick a role and describe the team. The clone judges a
 * posting once (/api/fit); everything after that, including the team's answers, is scored here.
 */
export function Match() {
  const { step, index, go, swap } = useSteps<Step>(START)
  const restart = () => go(START)

  // A new step starts at the top with its heading focused, so it's read out. Not on first load.
  const shown = useRef<Step>(step)
  useEffect(() => {
    if (shown.current === step) return
    const same = shown.current.name === step.name && step.name !== 'result'
    shown.current = step
    if (same) return
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.getElementById('match-title')?.focus({ preventScroll: true })
  }, [step])

  // Pasting anywhere on the first step works, except into a text box such as the Ask panel's.
  const onStart = step.name === 'start'
  useEffect(() => {
    if (!onStart) return
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]')) return
      const text = e.clipboardData?.getData('text/plain')
      if (!text) return
      e.preventDefault()
      go(readPosting(text))
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [onStart, go])

  const pasteFromClipboard = async () => {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      go({ name: 'type', text: '', note: 'Your browser didn’t share the clipboard. Paste here instead.' })
      return
    }
    go(readPosting(text))
  }

  const check = async (from: Pasted, title: string, company: string) => {
    const filled: Pasted = { ...from, title, company, error: undefined }
    swap(from, filled)
    const checking: Step = { name: 'checking' }
    go(checking)
    const res = await requestFit({ roleTitle: title, jobDescription: from.text, company: company || null })
    if ('error' in res) return swap(checking, { ...filled, error: res.error })
    const subject = fitSubject(res.fit)
    swap(
      checking,
      subject.requirements.length
        ? { name: 'result', subject, team: {} }
        : { ...filled, error: 'I couldn’t find any requirements in that text. Paste the full posting, or email me the role.' },
    )
  }

  const match = step.name === 'result' ? measure(step.subject, step.team) : null
  const tellTeam = () => step.name === 'result' && go({ name: 'team', subject: step.subject, team: step.team })

  return (
    <>
      <section id="home" aria-labelledby="match-title" className="bg-night px-gutter pb-[clamp(28px,5vw,64px)] pt-[calc(56px+clamp(18px,4vw,48px))] text-term-text print:hidden">
        <div key={index} className="@container min-h-[60svh] max-w-[1320px]">
          {step.name === 'start' && (
            <Start
              onPaste={() => void pasteFromClipboard()}
              onType={() => go({ name: 'type', text: '' })}
              onRole={(role) => go({ name: 'company', role, company: '' })}
            />
          )}
          {step.name === 'type' && <TypeIt step={step} onText={(text) => go(readPosting(text))} onRestart={restart} />}
          {step.name === 'pasted' && (
            <Preview
              step={step}
              onRemove={restart}
              onEdit={() => go({ name: 'type', text: step.text })}
              onCheck={(title, company) => void check(step, title, company)}
            />
          )}
          {step.name === 'checking' && <Checking />}
          {step.name === 'company' && (
            <Company
              role={step.role}
              company={step.company}
              onNext={(company) => {
                swap(step, { ...step, company })
                go({ name: 'team', subject: roleSubject(step.role, company), team: {} })
              }}
              onRestart={restart}
            />
          )}
          {step.name === 'team' && (
            <Team
              subject={step.subject}
              team={step.team}
              onDone={(team) => {
                swap(step, { ...step, team })
                go({ name: 'result', subject: step.subject, team })
              }}
              onBack={() => history.back()}
            />
          )}
          {step.name === 'result' && match && <Verdict subject={step.subject} match={match} onTeam={tellTeam} onRestart={restart} />}
        </div>
      </section>
      {step.name === 'result' && match && <Report subject={step.subject} match={match} team={step.team} onTeam={tellTeam} onRestart={restart} />}
    </>
  )
}

const LOG = ['Reading the posting', 'Finding evidence in my resume and answers', 'Judging each requirement', 'Writing it up']

/** The lines advance on a timer, so none is marked as done. */
function Checking() {
  const [n, setN] = useState(1)
  useEffect(() => {
    const t = setInterval(() => setN((x) => Math.min(x + 1, LOG.length)), 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <>
      <Heading hidden>Checking the match. This can take half a minute.</Heading>
      <Headline value="··%" />
      <ol className="mt-5 min-h-[8em] font-mono text-sm leading-8 text-term-dim">
        {LOG.slice(0, n).map((line, i) => (
          <li key={line} className={i === n - 1 ? 'text-term-text' : ''}>
            {line}
            {i === n - 1 && <span aria-hidden className="ml-1 inline-block h-[1.1em] w-[0.55em] animate-blink bg-sun align-[-0.2em] still:animate-none" />}
          </li>
        ))}
      </ol>
    </>
  )
}
