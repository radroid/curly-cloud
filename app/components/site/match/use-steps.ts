'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface Steps<S> {
  step: S
  /** Changes with every move; stays put when a step is swapped in place. */
  index: number
  go: (next: S) => void
  /** Replace a step where it is, on screen or not. Does nothing if the visitor has moved past it. */
  swap: (old: S, next: S) => void
}

/**
 * One browser-history entry per step, so the phone's Back button undoes one. History holds only the
 * step's number: a pasted posting stays in memory and goes when the page does.
 */
export function useSteps<S>(first: S): Steps<S> {
  const steps = useRef<S[]>([first])
  const [now, setNow] = useState({ index: 0, step: first })
  const index = useRef(0)
  const router = useRef<object>({})

  const show = useCallback((i: number) => {
    index.current = i
    setNow({ index: i, step: steps.current[i] })
  }, [])

  useEffect(() => {
    // Next keeps its own state in each entry and reloads the page on Back to one without it.
    router.current = { ...history.state }
    history.replaceState({ ...router.current, step: 0 }, '')
    const onPop = (e: PopStateEvent) => {
      const i = (e.state as { step?: unknown } | null)?.step
      if (typeof i === 'number') show(Math.min(i, steps.current.length - 1))
    }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [show])

  const go = useCallback(
    (next: S) => {
      const i = index.current + 1
      steps.current = [...steps.current.slice(0, i), next]
      history.pushState({ ...router.current, step: i }, '')
      show(i)
    },
    [show],
  )

  const swap = useCallback(
    (old: S, next: S) => {
      const i = steps.current.indexOf(old)
      if (i < 0) return
      steps.current[i] = next
      if (i === index.current) show(i)
    },
    [show],
  )

  return { ...now, go, swap }
}
