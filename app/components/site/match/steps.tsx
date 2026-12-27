'use client'

import { useState } from 'react'
import { MATCH_ROLES, SCORED_AXES } from '@/content/match'
import { guessTitle, looksLikePosting, MAX_POSTING, postingProblem } from '@/lib/match/posting'
import { MIN_AXES, type Step as WayStep, type Ways } from '@/lib/match/score'
import { RESUME } from '@/content/resume'
import { at, type Subject } from './subject'
import { Card, choice, Field, field, Note, primary, stageLink, textLink } from './ui'

export interface Pasted {
  name: 'pasted'
  text: string
  title: string
  company: string
  error?: string
}
export interface Typing {
  name: 'type'
  text: string
  note?: string
}

/** Where a piece of pasted text goes next: on to the preview, or back to the box with the reason. */
export function readPosting(text: string): Pasted | Typing {
  const problem = postingProblem(text)
  if (problem) return { name: 'type', text: text.length > 200 ? text : '', note: problem }
  return { name: 'pasted', text: text.trim(), title: guessTitle(text), company: '' }
}

export function Heading({ children, hidden }: { children: React.ReactNode; hidden?: boolean }) {
  return (
    <h1
      id="match-title"
      tabIndex={-1}
      className={`outline-none ${hidden ? 'sr-only' : 'type-display mb-5 text-balance text-[clamp(38px,8cqi,72px)] leading-none'}`}
    >
      {children}
    </h1>
  )
}

/** The sentence the page is about, with the number still blank. */
export function Headline({ value }: { value: string }) {
  return (
    <p aria-hidden className="type-display whitespace-nowrap text-[15.6cqi] leading-[0.95]">
      We match <span className="inline-block border-b-[0.055em] border-dashed border-sun leading-[0.98] text-sun">{value}</span>
    </p>
  )
}

export function Crumb({ children, action }: { children: React.ReactNode; action: React.ReactNode }) {
  return (
    <p className="flex min-h-11 flex-wrap items-center gap-x-3.5 text-[15px] text-term-dim">
      {children}
      <span className="text-term-text">{action}</span>
    </p>
  )
}

export function Start({ onPaste, onType, onRole }: { onPaste: () => void; onType: () => void; onRole: (id: string) => void }) {
  return (
    <>
      <Heading hidden>How well do we match?</Heading>
      <Headline value="??%" />
      <p className="mt-4 max-w-[56ch] text-pretty text-[clamp(16px,1.7cqi,19px)] leading-normal">
        Paste a job description, or pick a role and your company. You get a percentage, the evidence behind it, and what’s missing.
      </p>
      <div className="mt-[clamp(20px,3cqi,36px)] grid gap-3.5 @min-[720px]:grid-cols-2">
        <Card className="@min-[720px]:grid-rows-[auto_auto_1fr]">
          <div>
            <h2 className="text-[19px] font-semibold leading-tight">I have a job description</h2>
            <p className="mt-1 text-muted">Copy the posting, then tap once.</p>
          </div>
          <button type="button" onClick={onPaste} className={primary}>
            Paste job description
          </button>
          <button
            type="button"
            onClick={onType}
            className="grid min-h-11 content-center text-[15px] font-medium text-forest underline decoration-current/40 underline-offset-[3px] text-left @min-[720px]:justify-items-center @min-[720px]:gap-1 @min-[720px]:text-center @min-[720px]:rounded-xl @min-[720px]:border-[1.5px] @min-[720px]:border-dashed @min-[720px]:border-muted/50 @min-[720px]:p-4 @min-[720px]:no-underline @min-[720px]:hover:border-forest @min-[720px]:hover:bg-forest/5"
          >
            Type or paste it by hand
            <span className="hidden font-normal text-muted @min-[720px]:block pointer-coarse:hidden">⌘V or Ctrl+V works anywhere on this page</span>
          </button>
        </Card>
        <Card>
          <h2 className="text-[19px] font-semibold leading-tight">I’m hiring for a role</h2>
          <ul className="grid gap-2">
            {MATCH_ROLES.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onRole(r.id)} className={choice}>
                  <span className="font-semibold leading-snug">{r.title}</span>
                  <span className="text-sm leading-snug text-muted">{r.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}

export function TypeIt({ step, onText, onRestart }: { step: Typing; onText: (text: string) => void; onRestart: () => void }) {
  const [text, setText] = useState(step.text)
  const [note, setNote] = useState(step.note)
  return (
    <>
      <Heading>Paste the job description</Heading>
      <Card className="max-w-[760px]">
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            const problem = postingProblem(text)
            if (problem) setNote(problem)
            else onText(text)
          }}
        >
          <Note>{note}</Note>
          <Field label="Job description" hint={text.length > MAX_POSTING - 2000 ? `${text.length.toLocaleString('en')} of ${MAX_POSTING.toLocaleString('en')}` : undefined}>
            <textarea
              rows={10}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste the full posting: what they’ll do, what they need, nice-to-haves."
              className={`${field} resize-y py-3 leading-normal`}
            />
          </Field>
          <button type="submit" className={`${primary} justify-self-start max-sm:w-full`}>
            Use this text
          </button>
        </form>
      </Card>
      <button type="button" onClick={onRestart} className={`${stageLink} mt-2`}>
        Start over
      </button>
    </>
  )
}

export function Preview({
  step,
  onRemove,
  onEdit,
  onCheck,
}: {
  step: Pasted
  onRemove: () => void
  onEdit: () => void
  onCheck: (title: string, company: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(step.title)
  const [company, setCompany] = useState(step.company)
  return (
    <>
      <Heading>Here’s what you pasted</Heading>
      <Card className="max-w-[760px]">
        <form
          className="grid min-w-0 gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            onCheck(title.trim(), company.trim())
          }}
        >
          <Note>
            {step.error && (
              <>
                {step.error}{' '}
                <a href={`mailto:${RESUME.email}`} className="font-medium underline underline-offset-2">
                  {RESUME.email}
                </a>
              </>
            )}
          </Note>
          <div className="min-w-0 overflow-hidden rounded-xl border border-rule bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-rule py-2 pl-3.5 pr-1.5">
              <p className="min-w-0">
                <span className="block font-mono text-sm font-medium">pasted.txt</span>
                <span className="block font-mono text-xs text-muted">
                  {step.text.split('\n').length} lines · {step.text.length.toLocaleString('en')} characters
                </span>
              </p>
              <button type="button" aria-label="Remove pasted.txt" onClick={onRemove} className="min-h-11 px-2.5 text-sm font-medium text-coral-ink">
                Remove
              </button>
            </div>
            <pre
              tabIndex={0}
              aria-label="Preview of the pasted text"
              className={`mx-3.5 my-3 whitespace-pre-wrap font-mono text-[13px] leading-[1.6] wrap-anywhere ${open ? 'max-h-80 overflow-auto' : 'line-clamp-6'}`}
            >
              {open ? step.text : step.text.replace(/\n\s*\n/g, '\n')}
            </pre>
            <div className="flex gap-5 border-t border-rule px-3.5">
              <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={textLink}>
                {open ? 'Show less' : 'Read all of it'}
              </button>
              <button type="button" onClick={onEdit} className={textLink}>
                Edit
              </button>
            </div>
          </div>
          {!looksLikePosting(step.text) && <p className="text-[15px] text-coral-ink">I can’t see any requirements in this. Is it the full posting?</p>}
          <div className="grid gap-3.5 @min-[560px]:grid-cols-2">
            <Field label="Role">
              <input required maxLength={200} autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Forward deployed engineer" className={`${field} h-[50px]`} />
            </Field>
            <Field label="Company" hint="optional">
              <input maxLength={200} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={`${field} h-[50px]`} />
            </Field>
          </div>
          <button type="submit" className={`${primary} justify-self-start max-sm:w-full`}>
            Check the match
          </button>
        </form>
      </Card>
    </>
  )
}

export function Company({ role, company, onNext, onRestart }: { role: string; company: string; onNext: (company: string) => void; onRestart: () => void }) {
  const [name, setName] = useState(company)
  return (
    <>
      <Crumb
        action={
          <button type="button" onClick={onRestart} className={stageLink}>
            Change
          </button>
        }
      >
        {MATCH_ROLES.find((r) => r.id === role)?.title}
      </Crumb>
      <Heading>Where do you work?</Heading>
      <Card className="max-w-[760px]">
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            onNext(name.trim())
          }}
        >
          <Field label="Company">
            <input required maxLength={200} autoComplete="organization" value={name} onChange={(e) => setName(e.target.value)} className={`${field} h-[50px]`} />
          </Field>
          <button type="submit" className={`${primary} justify-self-start max-sm:w-full`}>
            Next
          </button>
        </form>
      </Card>
    </>
  )
}

export function Team({ subject, team, onDone, onBack }: { subject: Subject; team: Ways; onDone: (team: Ways) => void; onBack: () => void }) {
  const [ways, setWays] = useState<Ways>(team)
  const n = Object.keys(ways).length
  return (
    <>
      <Crumb
        action={
          <button type="button" onClick={onBack} className={stageLink}>
            Back
          </button>
        }
      >
        {at(subject)}
      </Crumb>
      <Heading>How does your team work?</Heading>
      <Card className="max-w-[760px]">
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            onDone(ways)
          }}
        >
          <p className="text-muted">You know it better than I could guess. Neither end is better, and your answers stay on this page.</p>
          {SCORED_AXES.map((a) => (
            <fieldset key={a.id} className="min-w-0 border-t border-rule pt-3">
              <legend className="float-left font-semibold">{a.label}</legend>
              <div className="relative clear-both grid grid-cols-5 before:absolute before:inset-x-[10%] before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-rule">
                {([1, 2, 3, 4, 5] as WayStep[]).map((v) => (
                  <label key={v} className="group relative grid h-12 cursor-pointer place-items-center">
                    <input
                      type="radio"
                      name={a.id}
                      value={v}
                      checked={ways[a.id] === v}
                      onChange={() => setWays((w) => ({ ...w, [a.id]: v }))}
                      aria-label={`${v} of 5${v === 1 ? `, ${a.low}` : v === 5 ? `, ${a.high}` : ''}`}
                      className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                    <span
                      aria-hidden
                      className="size-5 rounded-full border-2 border-muted/70 bg-white transition-transform group-hover:border-forest peer-checked:scale-125 peer-checked:border-coral-ink peer-checked:bg-coral peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-coral"
                    />
                  </label>
                ))}
              </div>
              <Poles low={a.low} high={a.high} />
            </fieldset>
          ))}
          <p role="status" className="text-sm text-muted">
            {n === 0 ? 'Skip this and you’ll see the work side only.' : n < MIN_AXES ? `${MIN_AXES - n} more for a culture score.` : 'That’s enough for a culture score.'}
          </p>
          <button type="submit" className={`${primary} justify-self-start max-sm:w-full`}>
            {n ? 'Check the match' : 'Skip and check the work'}
          </button>
        </form>
      </Card>
    </>
  )
}

export function Poles({ low, high }: { low: string; high: string }) {
  return (
    <p className="flex justify-between gap-2.5 text-[13px] leading-tight text-muted">
      <span>{low}</span>
      <span>{high}</span>
    </p>
  )
}
