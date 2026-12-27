'use client'

import { useEffect, useRef, useState } from 'react'
import { motionOff } from '@/app/lib/motion'
import { PAGE_COLOR, currentTheme, pickTheme, type Theme } from '@/app/lib/theme'
import { useTheme } from '@/app/lib/use-theme'
import { isLook, pickLook, still, type Look } from '@/lib/street'
import type { KingStreetStage } from './king-street/mount'

// Bump the version when the file changes: a returning visitor's browser may hold the old one.
const MODELS = '/models/king-street.json?v=1'

const HINT = 'Tap the road to toss some street food. Tap the streetcar to clear the way.'
const NOT_LOADED = 'The scene didn’t load. Reload the page to try again.'
const NOT_DRAWN = 'This browser can’t run the scene, so here’s a picture of it.'

const PICTURE: Record<Look, string> = {
  clear: 'A raccoon on King Street in Toronto, seen from above, with a streetcar passing.',
  fall: 'A raccoon on King Street in Toronto, seen from above, with a streetcar passing and maple leaves on the road.',
  rain: 'A raccoon on King Street in Toronto in the rain, seen from above, with a streetcar passing.',
  snow: 'A raccoon on King Street in Toronto in light snow, seen from above, with a streetcar passing.',
}

// The scene's first moment in today's weather, by day and by night: the server sends the right one, so it's right before any script runs.
const POSTER = 'bg-(image:--street-day) night:bg-(image:--street-night)'
const poster = (day: string, night: string): React.CSSProperties => ({ '--street-day': `url(${day})`, '--street-night': `url(${night})` }) as React.CSSProperties
const TODAY = poster('/api/street/day', '/api/street/night')

// The picked one is styled from the theme in CSS, so it's right before hydration too.
const TIMES: { theme: Theme; label: string; text: string; line: string }[] = [
  { theme: 'light', label: 'Day', text: 'text-home-ink night:text-home-dim', line: 'border-current night:border-transparent' },
  { theme: 'dark', label: 'Night', text: 'text-home-dim night:text-home-ink', line: 'border-transparent night:border-current' },
]

type Mount = (canvas: HTMLCanvasElement, options: { still: boolean; dark: boolean; look: Look }) => KingStreetStage

/** `/?look=rain` shows a look whatever the weather is. */
function askedFor(): Look | null {
  const look = new URLSearchParams(window.location.search).get('look')
  return isLook(look) ? look : null
}

/** Today's look from the server, or by the season alone if it doesn't answer soon. */
async function today(): Promise<Look> {
  try {
    const res = await fetch('/api/street', { signal: AbortSignal.timeout(3000) })
    const { look } = (await res.json()) as { look?: string }
    if (isLook(look)) return look
  } catch {
    // Offline, blocked or slow: the street still has a season.
  }
  return pickLook(null, new Date())
}

/** The engine with its models, or null on the server, whose build drops the import and so keeps the engine out of the Worker. */
async function load(signal: AbortSignal): Promise<Mount | null> {
  if (typeof window === 'undefined') return null
  const [{ mountKingStreet, paintAhead }, models] = await Promise.all([
    import('./king-street/mount'),
    fetch(MODELS, { signal }).then((r) => {
      if (!r.ok) throw new Error(`${MODELS}: ${r.status}`)
      return r.json() as Promise<Record<string, object>>
    }),
  ])
  await paintAhead()
  return (canvas, options) => mountKingStreet(canvas, models, options)
}

/**
 * The homepage's scene: a raccoon on King Street, live in WebGL, with a switch for day and night.
 * It has Toronto's season and weather (lib/street.ts). The server sends a picture of its first moment. The live scene fades in over it, or, with motion
 * off, waits for a tap and then moves only for a while.
 */
export function KingStreet(): React.ReactNode {
  const theme = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<KingStreetStage | null>(null)
  const begin = useRef<() => void>(() => {})
  /** A tap that came before the scene was ready, as fractions of the picture. */
  const early = useRef<[number, number] | null>(null)
  const [state, setState] = useState<'waiting' | 'live' | 'not-loaded' | 'not-drawn'>('waiting')
  const [look, setLook] = useState<Look>('clear')
  const [asked, setAsked] = useState<Look | null>(null)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const gone = new AbortController()
    let begun = false
    const wanted = askedFor()
    setAsked(wanted)
    begin.current = () => {
      if (begun) return
      begun = true
      Promise.all([load(gone.signal), wanted ?? today()]).then(
        ([mount, look]) => {
          if (!mount || gone.signal.aborted) return
          setLook(look)
          try {
            stage.current = mount(el, { still: motionOff(), dark: currentTheme() === 'dark', look })
          } catch (e) {
            console.error(e)
            setState('not-drawn')
            return
          }
          setState('live')
          if (early.current) stage.current.tap(...early.current)
        },
        (e) => {
          if (gone.signal.aborted) return
          console.error(e)
          setState('not-loaded')
        },
      )
    }
    if (!motionOff()) begin.current()
    return () => {
      gone.abort()
      stage.current?.stop()
      stage.current = null
    }
  }, [])

  useEffect(() => {
    if (!theme) return
    stage.current?.night(theme === 'dark')
    // The browser's own bars follow the page, even when a pick differs from the device's setting.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = PAGE_COLOR[theme]
  }, [theme])

  /** The live scene handles its own taps; one that comes first starts it, and is played once it's ready. */
  const tapEarly = (x: number, y: number): void => {
    if (stage.current) return
    early.current = [x, y]
    begin.current()
  }

  const failed = state === 'not-loaded' || state === 'not-drawn'
  return (
    <section aria-label="King Street">
      <div className="relative">
        <div
          aria-hidden
          style={asked ? poster(still(asked, 'day'), still(asked, 'night')) : TODAY}
          className={`absolute inset-0 bg-cover ${POSTER} ${state === 'live' ? 'opacity-0 transition-opacity delay-700 duration-0' : ''}`}
        />
        <canvas
          ref={canvas}
          {...(failed
            ? { role: 'img', 'aria-label': PICTURE[look] }
            : { role: 'button', tabIndex: 0, 'aria-label': `${PICTURE[look]} Press to toss it some street food.` })}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            tapEarly((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
          }}
          onKeyDown={(e) => {
            if (stage.current || (e.key !== 'Enter' && e.key !== ' ')) return
            e.preventDefault()
            tapEarly(0.7, 0.55)
          }}
          className={`relative block aspect-3/2 w-full touch-pan-y rounded-[36px] transition-opacity duration-700 [-webkit-tap-highlight-color:transparent] focus-visible:outline-offset-4 ${failed ? '' : 'cursor-pointer'} ${state === 'live' ? '' : 'opacity-0 focus-visible:opacity-100'}`}
        />
      </div>
      <div role="group" aria-label="Day or night" className="mt-2.5 flex justify-center gap-1">
        {TIMES.map((t) => (
          <button
            key={t.theme}
            type="button"
            aria-pressed={theme === t.theme}
            onClick={() => pickTheme(t.theme)}
            className={`group min-h-11 rounded-xl px-3.5 text-sm focus-visible:-outline-offset-4 ${t.text}`}
          >
            <span className={`border-b pb-[3px] ${t.line}`}>{t.label}</span>
          </button>
        ))}
      </div>
      <p
        aria-live="polite"
        className={`mx-auto mt-1 min-h-[3.1em] max-w-[460px] px-6 text-center text-sm leading-[1.55] text-balance max-[360px]:min-h-[4.65em]`}
      >
        {state === 'not-loaded' ? NOT_LOADED : state === 'not-drawn' ? NOT_DRAWN : HINT}
      </p>
    </section>
  )
}
