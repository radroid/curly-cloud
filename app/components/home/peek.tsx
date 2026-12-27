'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PRESS } from './styles'

/** The least room between a card and the side of the screen, in px. */
const EDGE = 16

/**
 * A word that lifts a small card out of the page while the rest goes soft: under the mouse, with a tap, or
 * with Enter. `lean` is the way the card tilts. The mouse can move onto the card, so it may hold a link.
 */
export function Peek({ word, lean = 'left', children }: { word: string; lean?: 'left' | 'right'; children: React.ReactNode }): React.ReactNode {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  /** What the last press was made with. Safari calls a tap's click a mouse click. */
  const pressedBy = useRef('')
  const [open, setOpen] = useState(false)

  /** Holds the card over the middle of the word, but never off the side of the screen. */
  const lift = (): void => {
    if (!root.current || !card.current) return
    const at = root.current.getBoundingClientRect()
    const middle = at.left + at.width / 2
    const width = card.current.offsetWidth
    const left = Math.max(EDGE, Math.min(middle - width / 2, document.documentElement.clientWidth - EDGE - width))
    card.current.style.left = `${left - at.left}px`
    card.current.style.transformOrigin = `${middle - left}px 100%`
    setOpen(true)
  }

  // A tap doesn't focus a button in Safari, so a blur alone wouldn't close it.
  useEffect(() => {
    if (!open) return
    const away = (e: Event): void => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <span
      ref={root}
      data-open={open}
      className="group relative inline-block data-[open=true]:z-10"
      onPointerEnter={(e) => e.pointerType === 'mouse' && lift()}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
    >
      <span
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-home/60 opacity-0 backdrop-blur-[3px] transition-opacity duration-200 group-data-[open=true]:opacity-100"
      />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onPointerDown={(e) => (pressedBy.current = e.pointerType)}
        // The mouse has already opened it on the way in.
        onClick={() => {
          if (pressedBy.current === 'mouse' || !open) lift()
          else setOpen(false)
          pressedBy.current = ''
        }}
        className={`${PRESS} -mx-3.5 px-3.5 font-medium group-data-[open=true]:decoration-home-ink group-data-[open=true]:decoration-solid`}
      >
        {word}
      </button>
      <span
        ref={card}
        id={id}
        className={`invisible absolute bottom-full left-0 mb-1 translate-y-2 scale-90 opacity-0 transition-[opacity,scale,translate,rotate,visibility] duration-300 ease-[cubic-bezier(0.2,1.4,0.4,1)] group-data-[open=true]:visible group-data-[open=true]:translate-y-0 group-data-[open=true]:scale-100 group-data-[open=true]:opacity-100 ${
          lean === 'left' ? '-rotate-6 group-data-[open=true]:-rotate-2' : 'rotate-6 group-data-[open=true]:rotate-2'
        }`}
      >
        {children}
      </span>
    </span>
  )
}
