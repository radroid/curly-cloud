'use client'

import { useEffect, useRef, useState } from 'react'
import openInvite from '@/content/cards/open-invite.webp'
import t3Code from '@/content/cards/t3-code.webp'
import { SiteLink } from './site-link'
import { STRONG } from './styles'

/** How long the little pictures play, in ms: the longest of the animations below. */
const PLAY = 2400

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
      I moved from nuclear engineering into software in 2020. I take one problem,{' '}
      <Acted words="get to the bottom of" last="it">
        <path d="M2 3.5h16M2 7h16M2 10.5h16" className="fill-none stroke-current opacity-35 [stroke-linecap:round] [stroke-width:1.4]" />
        <circle cx="10" cy="10.5" r="2.4" className="fill-coral group-data-[play=true]:animate-sink" />
      </Acted>
      , and{' '}
      <Acted words="ship" last="it">
        <path d="M0 12.4h20" className="stroke-current opacity-35 [stroke-width:1.2]" />
        <g className="group-data-[play=true]:animate-depart">
          <rect x="3" y="3.6" width="14" height="7.4" rx="2" className="fill-coral" />
          <path d="M5 5.6h2.4v2.2H5zM8.8 5.6h2.4v2.2H8.8zM12.6 5.6H15v2.2h-2.4z" className="fill-home" />
        </g>
      </Acted>
      . AI agents type <SiteLink word="all" href="https://t3.codes" name="T3 Code" picture={t3Code} /> of my code now, and review most of it too. I choose
      what’s worth building and test it by hand. I also help host{' '}
      <SiteLink word="small community events" href="https://openinviteto.ca" name="Open Invite" picture={openInvite} />.
    </p>
  )
}
