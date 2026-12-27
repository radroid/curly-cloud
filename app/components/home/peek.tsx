'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PRESS } from './styles'

/**
 * A word that lifts a small card out of the page while the rest goes soft: under the mouse, with a tap, or
 * with Enter. `side` is the edge of the word the card lines up with, so it stays on a narrow screen.
 */
export function Peek({ word, side = 'left', children }: { word: string; side?: 'left' | 'right'; children: React.ReactNode }): React.ReactNode {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  /** What the last press was made with. Safari calls a tap's click a mouse click. */
  const pressedBy = useRef('')
  const [open, setOpen] = useState(false)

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
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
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
          setOpen(pressedBy.current === 'mouse' || !open)
          pressedBy.current = ''
        }}
        className={`${PRESS} font-medium group-data-[open=true]:decoration-home-ink group-data-[open=true]:decoration-solid`}
      >
        {word}
      </button>
      <span
        id={id}
        className={`pointer-events-none invisible absolute bottom-full mb-1 translate-y-2 scale-90 opacity-0 transition-[opacity,scale,translate,rotate,visibility] duration-300 ease-[cubic-bezier(0.2,1.4,0.4,1)] group-data-[open=true]:visible group-data-[open=true]:translate-y-0 group-data-[open=true]:scale-100 group-data-[open=true]:opacity-100 ${
          side === 'left'
            ? '-left-3 origin-bottom-left -rotate-6 group-data-[open=true]:-rotate-2'
            : '-right-3 origin-bottom-right rotate-6 group-data-[open=true]:rotate-2'
        }`}
      >
        {children}
      </span>
    </span>
  )
}
