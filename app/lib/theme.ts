/** Day or night on the homepage. The device decides until the visitor picks. */
export type Theme = 'light' | 'dark'

/** --color-home in app/global.css, for the browser's own bars. */
export const PAGE_COLOR: Record<Theme, string> = { light: '#fafaf8', dark: '#171918' }

/** localStorage: the visitor's pick. Missing while the page follows the device. */
export const THEME_KEY = 'curlycloud-theme'

const deviceDark = (): MediaQueryList => window.matchMedia('(prefers-color-scheme: dark)')

/** The theme on screen: the visitor's pick, or the device's. */
export function currentTheme(): Theme {
  const picked = document.documentElement.dataset.theme
  if (picked === 'light' || picked === 'dark') return picked
  return deviceDark().matches ? 'dark' : 'light'
}

/** Show a theme. Picking the one the device already uses goes back to following the device. */
export function pickTheme(theme: Theme): void {
  const follow = theme === (deviceDark().matches ? 'dark' : 'light')
  if (follow) delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  try {
    if (follow) localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Private mode or storage disabled: the pick lasts for this page only.
  }
}

/** Call back when the visitor picks a theme or the device changes its own. */
export function watchTheme(onChange: () => void): () => void {
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const device = deviceDark()
  device.addEventListener('change', onChange)
  return () => {
    mo.disconnect()
    device.removeEventListener('change', onChange)
  }
}
