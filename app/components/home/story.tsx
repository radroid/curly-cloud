'use client'

import { useEffect, useRef, useState } from 'react'
import { STRONG } from './styles'

/** How long the little pictures play, in ms: the longest of the animations below. */
const PLAY = 2600

/** A few words with a small picture that acts them out. The picture stays on the line of the last word. */
function Acted({ words, last, children }: { words: string; last: string; children: React.ReactNode }): React.ReactNode {
  return (
    <span className={STRONG}>
      {words}{' '}
      <span className="whitespace-nowrap">
        {last}{' '}
        <svg aria-hidden viewBox="0 0 20 14" className="inline-block h-[14px] w-5 overflow-hidden align-[-2px]">
          {children}
        </svg>
      </span>
    </span>
  )
}

/** Who Raj is, and how work gets done. The pictures play once when it comes into view, and again under the mouse or a tap. */
export function Story(): React.ReactNode {
  const ref = useRef<HTMLParagraphElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setPlaying(false), PLAY)
    return () => clearTimeout(t)
  }, [playing])

  useEffect(() => {
    if (!ref.current) return
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        seen.disconnect()
        setPlaying(true)
      },
      { threshold: 0.9 },
    )
    seen.observe(ref.current)
    return () => seen.disconnect()
  }, [])

  return (
    <p ref={ref} data-play={playing} onPointerEnter={() => setPlaying(true)} onPointerDown={() => setPlaying(true)} className="group">
      I started out in nuclear engineering and moved into software in 2020. The habit that got me across is still how I work: take one problem, go{' '}
      <Acted words="to the bottom of" last="it">
        <path d="M2 3.5h16M2 7h16M2 10.5h16" className="fill-none stroke-current opacity-35 [stroke-linecap:round] [stroke-width:1.4]" />
        <circle cx="10" cy="10.5" r="2.4" className="fill-coral group-data-[play=true]:animate-sink" />
      </Acted>
      ,{' '}
      <Acted words="ship" last="it">
        <path d="M0 12.4h20" className="stroke-current opacity-35 [stroke-width:1.2]" />
        <g className="group-data-[play=true]:animate-depart">
          <rect x="3" y="3.6" width="14" height="7.4" rx="2" className="fill-coral" />
          <path d="M5 5.6h2.4v2.2H5zM8.8 5.6h2.4v2.2H8.8zM12.6 5.6H15v2.2h-2.4z" className="fill-home" />
        </g>
      </Acted>
      , and carry what I learned{' '}
      <Acted words="into the next" last="one">
        <rect x="1" y="7" width="6" height="6" rx="1.4" className="fill-none stroke-current opacity-35 [stroke-width:1.2]" />
        <rect x="13" y="7" width="6" height="6" rx="1.4" className="fill-none stroke-current opacity-35 [stroke-width:1.2]" />
        <circle cx="16" cy="10" r="1.9" className="fill-coral group-data-[play=true]:animate-hop" />
      </Acted>
      . AI agents type most of my code now. I choose what’s worth building, test it by hand, and change my mind when the evidence says so. Reliability comes
      first, because people make real decisions with what I build. Away from my desk, I help host small community events in Toronto.
    </p>
  )
}
