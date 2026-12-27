'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { PRESS } from './styles'

/** The least room between a card and the side of the screen, in px. */
const EDGE = 16

interface PeekProps {
  word: string
  /** Makes the word and its card one link. A first tap lifts the card, and the next one follows the link. */
  href?: string
  /** The way the card tilts. */
  lean?: 'left' | 'right'
  children: React.ReactNode
}

/**
 * A word that lifts a small card out of the page while the rest goes soft: under the mouse, with a tap, or
 * from the keyboard.
 */
export function Peek({ word, href, lean = 'left', children }: PeekProps): React.ReactNode {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  /** What the last press was made with. Safari calls a tap's click a mouse click. */
  const pressedBy = useRef('')
  /** A mouse lifted the card, so it goes back down when the mouse leaves. */
  const hovered = useRef(false)
  const [open, setOpen] = useState(false)

  /** Holds the card over the middle of the word, but never off the side of the screen. */
  const lift = (byMouse = false): void => {
    if (!root.current || !card.current) return
    hovered.current = byMouse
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

  // On move rather than on enter, since scrolling slides words under a resting mouse. Safari also leaves a pretend mouse
  // where a finger last tapped, and a card it lifted would send the next tap straight to the site.
  const hover = (e: React.PointerEvent): void => {
    if (!open && e.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) lift(true)
  }

  const press = (e: React.MouseEvent): void => {
    const by = pressedBy.current
    pressedBy.current = ''
    if (href) {
      // A mouse has already seen the card on the way in, and the keyboard on focus.
      if (open || by === 'mouse' || by === '') return setOpen(false)
      e.preventDefault()
      lift()
    } else if (by === 'mouse' || !open) lift(by === 'mouse')
    else setOpen(false)
  }

  const shared = {
    'aria-expanded': open,
    'aria-controls': id,
    onPointerDown: (e: React.PointerEvent) => {
      pressedBy.current = e.pointerType
    },
    onClick: press,
    className: `${PRESS} font-medium after:absolute after:inset-y-0 after:left-1/2 after:w-11 after:-translate-x-1/2 group-data-[open=true]:decoration-home-ink group-data-[open=true]:decoration-solid`,
  }
  const link = { ...shared, onFocus: (e: React.FocusEvent) => e.target.matches(':focus-visible') && lift() }

  // The short wait keeps the page from flickering as the mouse crosses a list of links.
  const wait = 'group-data-[open=true]:delay-75 still:group-data-[open=true]:delay-0'
  const lifted = (
    <span
      ref={card}
      id={id}
      className={`invisible absolute bottom-full left-0 mb-1 translate-y-2 scale-90 opacity-0 transition-[opacity,scale,translate,rotate,visibility] duration-300 ease-[cubic-bezier(0.2,1.4,0.4,1)] group-data-[open=true]:visible group-data-[open=true]:translate-y-0 group-data-[open=true]:scale-100 group-data-[open=true]:opacity-100 ${wait} ${
        lean === 'left' ? '-rotate-6 group-data-[open=true]:-rotate-2' : 'rotate-6 group-data-[open=true]:rotate-2'
      }`}
    >
      {children}
    </span>
  )

  return (
    <span
      ref={root}
      data-open={open}
      className="group relative inline-block data-[open=true]:z-10"
      onPointerMove={hover}
      onPointerLeave={(e) => e.pointerType === 'mouse' && hovered.current && setOpen(false)}
    >
      <span
        aria-hidden
        className={`pointer-events-none invisible fixed inset-0 -z-10 bg-home/60 opacity-0 backdrop-blur-[3px] transition-[opacity,visibility] duration-200 group-data-[open=true]:visible group-data-[open=true]:opacity-100 ${wait}`}
      />
      {!href ? (
        <>
          <button type="button" {...shared}>
            {word}
          </button>
          {lifted}
        </>
      ) : href.startsWith('/') ? (
        <Link href={href} {...link}>
          {word}
          {lifted}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noopener" {...link}>
          {word}
          {lifted}
        </a>
      )}
    </span>
  )
}
