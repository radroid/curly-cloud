'use client'

import { useSyncExternalStore } from 'react'
import { currentTheme, watchTheme, type Theme } from './theme'

/** The homepage's theme on screen, or null on the server and during hydration, when it isn't known yet. */
export function useTheme(): Theme | null {
  return useSyncExternalStore(watchTheme, currentTheme, () => null)
}
