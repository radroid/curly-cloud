'use client'

import { useEffect, useRef, useState } from 'react'
import { AXES, PLACE, RAJ_WAYS } from '@/content/match'
import { RESUME } from '@/content/resume'
import { motionOff } from '@/app/lib/motion'
import { STRONG, type Match, type RequirementStatus, type Ways } from '@/lib/match/score'
import { useSite } from '../site-context'
import { Crumb, Heading, Poles } from './steps'
import { at, reportText, STATUS, summary, threshold, VERDICT, type Subject } from './subject'
import { ghost, primary, primaryOnStage, stageLink, textLink } from './ui'

const TONE = {
  strong: { number: 'text-sun', bar: 'bg-sun' },
  partial: { number: 'text-term-text', bar: 'bg-term-text' },
  low: { number: 'text-coral-glow', bar: 'bg-coral-glow' },
}

/** Opens the visitor's own mail app with the report filled in, cut short enough for any of them. */
function mailto(s: Subject, m: Match): string {
  const text = reportText(s, m)
  const body = text.length > 1500 ? `${text.slice(0, 1500)}…` : text
  return `mailto:${RESUME.email}?subject=${encodeURIComponent(at(s))}&body=${encodeURIComponent(body)}`
}

const sendLabel = (m: Match): string => (m.band === 'low' ? 'Reach out anyway' : 'Send report to Raj')

export function Verdict({ subject, match: m, onTeam, onRestart }: { subject: Subject; match: Match; onTeam: () => void; onRestart: () => void }) {
  const scored = m.overall !== null && m.band !== null
  const word = m.band ? VERDICT[m.band] : 'Not enough on culture yet'
  return (
    <>
      <Heading hidden>{scored ? `We match ${m.overall}%. ${word}.` : `Work match ${m.work}%. No overall score.`}</Heading>
      <Crumb
        action={
          <button type="button" onClick={onRestart} className={stageLink}>
            Start over
          </button>
        }
      >
        {at(subject)}
      </Crumb>
      <p aria-hidden className="type-display flex flex-wrap items-baseline gap-x-7 leading-[0.95]">
        <span className="text-[clamp(38px,9cqi,92px)]">{scored ? 'We match' : 'On the work'}</span>
        {scored ? (
          <CountUp to={m.overall ?? 0} className={`text-[clamp(136px,40cqi,300px)] ${TONE[m.band ?? 'low'].number}`} />
        ) : (
          <span className="text-[clamp(96px,26cqi,190px)] text-term-dim">{m.work}%</span>
        )}
      </p>
      <div className="mt-1.5 grid max-w-[640px] gap-3">
        <p className="text-[clamp(22px,3cqi,28px)] font-semibold leading-tight">{word}</p>
        <p className="text-pretty text-[17px] leading-normal">{summary(subject, m)}</p>
        {scored && <Scale match={m} />}
        <div className="mt-1 flex flex-wrap items-center gap-x-[18px] gap-y-2">
          {scored ? (
            <>
              <a href={mailto(subject, m)} className={`${primaryOnStage} max-sm:w-full`}>
                {sendLabel(m)}
              </a>
              <a href="#report" className={stageLink}>
                See the reasons
              </a>
            </>
          ) : (
            <>
              <button type="button" onClick={onTeam} className={`${primaryOnStage} max-sm:w-full`}>
                Tell me how your team works
              </button>
              <a href={mailto(subject, m)} className={stageLink}>
                {sendLabel(m)}
              </a>
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** Counts up once when it appears; shows the number straight away with motion off. */
function CountUp({ to, className }: { to: number; className: string }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (motionOff()) return
    let frame = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 900))
      if (el.current) el.current.textContent = `${Math.round(to * (1 - (1 - p) ** 3))}%`
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    tick(start)
    return () => cancelAnimationFrame(frame)
  }, [to])
  return (
    <span ref={el} className={`tabular-nums ${className}`}>
      {to}%
    </span>
  )
}

/** Solid: the score now. Hatched: what it could reach. The notch is where a strong match starts. */
function Scale({ match: m }: { match: Match }) {
  const now = m.overall ?? 0
  const could = m.could ?? now
  return (
    <div>
      <div
        role="img"
        aria-label={`${now}% now, up to ${could}%. A strong match starts at ${STRONG}%.`}
        style={{ '--now': `${now}%`, '--could': `${could}%`, '--strong': `${STRONG}%` } as React.CSSProperties}
        className="relative mb-2 h-4 overflow-hidden rounded-lg bg-term-text/14"
      >
        <span className="absolute inset-y-0 left-0 w-(--could) bg-[repeating-linear-gradient(115deg,color-mix(in_srgb,var(--color-term-text)_50%,transparent)_0_2px,transparent_2px_7px)]" />
        <span className={`absolute inset-y-0 left-0 w-(--now) ${TONE[m.band ?? 'low'].bar}`} />
        <span className="absolute inset-y-0 left-(--strong) w-[3px] bg-night shadow-[-1px_0_var(--color-term-text),1px_0_var(--color-term-text)]" />
      </div>
      <p className="font-mono text-[12.5px] leading-snug text-term-dim">
        {could > now && `Could reach ${could}% if the unknowns check out. `}
        {threshold(m)}
      </p>
    </div>
  )
}

export function Report({
  subject,
  match: m,
  team,
  onTeam,
  onRestart,
}: {
  subject: Subject
  match: Match
  team: Ways
  onTeam: () => void
  onRestart: () => void
}) {
  const answered = Object.keys(team).length > 0
  return (
    <div id="report" className="grid max-w-[1320px] scroll-mt-14 gap-[clamp(40px,6vw,64px)] px-gutter pt-[clamp(36px,6vw,72px)] text-[16px] @container lg:grid-cols-2">
      <section aria-labelledby="report-work" className="grid min-w-0 content-start gap-4">
        <h2 id="report-work" className="type-display text-[clamp(30px,5vw,44px)] leading-none">
          The work <span className="text-forest">{m.work}%</span>
        </h2>
        <p className="max-w-[60ch] text-pretty text-muted">
          {subject.posting ? 'Your posting, line by line, against my resume and my own answers.' : 'A typical role, not your posting. Paste yours for a sharper answer.'}
        </p>
        <Requirements subject={subject} />
      </section>
      <section aria-labelledby="report-culture" className="grid min-w-0 content-start gap-4">
        <h2 id="report-culture" className="type-display text-[clamp(30px,5vw,44px)] leading-none">
          How we work {m.culture !== null && <span className="text-forest">{m.culture}%</span>}
        </h2>
        <p className="max-w-[60ch] text-pretty text-muted">
          {m.culture !== null
            ? `Compared on ${m.axes} of ${AXES.length}. The circles are my ideal: the closer your team is, the more likely I am to say yes.`
            : `The circles are my ideal. I don’t know enough about ${subject.company ?? 'your team'} to score this side yet.`}
        </p>
        <WaysMap team={team} them={subject.company ?? 'Your team'} />
        <p className="max-w-[60ch] text-pretty border-t border-rule pt-3">
          <span className="font-semibold">Place isn’t scored.</span> {PLACE}
        </p>
        <button type="button" onClick={onTeam} className={`${m.culture === null ? ghost : textLink} justify-self-start`}>
          {answered ? 'Change your answers' : 'Tell me how your team works'}
        </button>
      </section>
      <section
        aria-labelledby="report-send"
        className={`flex flex-wrap items-center justify-between gap-x-10 gap-y-4 rounded-2xl p-[22px] lg:col-span-2 ${m.band === 'low' ? 'bg-coral/12' : 'bg-forest/10'}`}
      >
        <div>
          <h2 id="report-send" className="text-[22px] font-semibold leading-tight">
            {m.band === 'low' ? 'Did the score miss something?' : 'Want to talk?'}
          </h2>
          <p className="mt-1">{m.band === 'low' ? 'Send it with a note. I read the low ones too.' : 'Send me this report and I’ll follow up myself.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2">
          <a href={mailto(subject, m)} className={primary}>
            {sendLabel(m)}
          </a>
          <CopyReport text={reportText(subject, m)} />
          <button type="button" onClick={onRestart} className={textLink}>
            Check another role
          </button>
        </div>
      </section>
    </div>
  )
}

const ORDER: RequirementStatus[] = ['direct', 'partial', 'unknown', 'gap']
const TAG: Record<RequirementStatus, string> = {
  direct: 'bg-forest text-paper',
  partial: 'bg-marker text-ink',
  unknown: 'text-muted inset-ring inset-ring-muted/60',
  gap: 'bg-coral-ink text-white',
}

function Requirements({ subject }: { subject: Subject }) {
  const { focusAnchor } = useSite()
  const sorted = [...subject.requirements].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  return (
    <ul>
      {sorted.map((r, i) => (
        <li key={`${i} ${r.text}`} className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-t border-rule py-3">
          <span className={`self-start justify-self-start rounded-md px-2 py-1.5 text-[13px] font-semibold leading-none ${TAG[r.status]}`}>{STATUS[r.status]}</span>
          <div className="wrap-anywhere">
            <p className="leading-snug">
              {r.text}
              {!r.must && <span className="ml-2 whitespace-nowrap text-[13px] text-muted">nice to have</span>}
            </p>
            {r.note && <p className="mt-0.5 text-sm text-muted">{r.note}</p>}
            {r.backing.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-4 text-sm">
                {r.backing.map(({ label, anchor }) =>
                  anchor ? (
                    <button
                      key={label}
                      type="button"
                      onClick={() => focusAnchor(anchor)}
                      className="inline-flex min-h-[30px] items-center text-left text-forest underline decoration-current/40 underline-offset-[3px] hover:decoration-current pointer-coarse:min-h-11"
                    >
                      {label}
                    </button>
                  ) : (
                    <span key={label} className="inline-flex min-h-[30px] items-center text-muted">
                      {label}
                    </span>
                  ),
                )}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

const APART = ['Same place', 'Close', 'Different', 'Far apart', 'Opposite']
const GAP = ['', 'bg-forest/25', 'bg-sun/50', 'bg-coral/45', 'bg-coral/45']

/** Raj is the circle, the team is the diamond, and the bar between them is the distance the score counts. */
function WaysMap({ team, them }: { team: Ways; them: string }) {
  const answered = Object.keys(team).length > 0
  return (
    <div>
      <p className="mb-1.5 flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="size-[13px] rounded-full bg-forest" />
          Raj
        </span>
        {answered && (
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-3 rotate-45 bg-coral" />
            {them}
          </span>
        )}
      </p>
      <ul>
        {AXES.map((a) => {
          const mine = RAJ_WAYS[a.id]
          const theirs = team[a.id]
          const apart = theirs ? Math.abs(mine - theirs) : null
          const place = (n: number): React.CSSProperties => ({ left: `${((n - 1) / 4) * 100}%` })
          return (
            <li key={a.id} className="border-t border-rule pb-2.5 pt-3">
              <p className="flex justify-between gap-2.5">
                <span className="font-semibold">{a.label}</span>
                <span className="text-sm text-muted">
                  {apart !== null ? APART[apart] : answered ? 'You skipped this one' : <span className="sr-only">{`I’m at ${mine} of 5`}</span>}
                </span>
              </p>
              <div aria-hidden className="relative mx-2.5 h-[30px] before:absolute before:-inset-x-2.5 before:top-3.5 before:h-0.5 before:bg-rule">
                {theirs && apart !== null && apart > 0 && (
                  <span
                    className={`absolute top-[11px] h-2 ${GAP[apart]}`}
                    style={{ ...place(Math.min(mine, theirs)), width: `${(apart / 4) * 100}%` }}
                  />
                )}
                {/* On the same spot the circle grows into a ring around the diamond, so both show. */}
                <span className={`absolute top-[15px] -translate-1/2 rounded-full bg-forest ${apart === 0 ? 'size-[26px]' : 'size-4'}`} style={place(mine)} />
                {theirs && <span className={`absolute top-[15px] -translate-1/2 rotate-45 bg-coral ${apart === 0 ? 'size-3' : 'size-3.5 outline-2 outline-paper'}`} style={place(theirs)} />}
              </div>
              <Poles low={a.low} high={a.high} />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function CopyReport({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy report')
  const flash = (word: string) => {
    setLabel(word)
    setTimeout(() => setLabel('Copy report'), 1600)
  }
  return (
    <button type="button" aria-live="polite" onClick={() => navigator.clipboard.writeText(text).then(() => flash('Copied'), () => flash('Couldn’t copy'))} className={ghost}>
      {label}
    </button>
  )
}
