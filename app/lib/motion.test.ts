import { describe, expect, it } from 'vitest'
import { resumeSources } from '@/content/resume'
import { NAV_SECTIONS } from './nav-sections'
import { BOOT_SCRIPT, TIER_KEY } from './motion'
import { THEME_KEY } from './theme'

interface Env {
  stored?: string | null
  reduced?: boolean
  coarse?: boolean
  saveData?: boolean
  cores?: number
  memory?: number
  path?: string
  hash?: string
  theme?: string
  storageBlocked?: boolean
}

/** Run the <head> script against fake browser globals; returns the attributes it set on <html>, and where it went. */
function run(env: Env = {}): Record<string, string> {
  const attrs: Record<string, string> = {}
  const saved: Record<string, string | null | undefined> = { [TIER_KEY]: env.stored, [THEME_KEY]: env.theme }
  const globals = {
    document: { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } },
    localStorage: {
      getItem: (key: string) => {
        if (env.storageBlocked) throw new Error('SecurityError')
        return saved[key] ?? null
      },
    },
    matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') ? !!env.reduced : q.includes('coarse') ? !!env.coarse : false }),
    navigator: { connection: { saveData: !!env.saveData }, hardwareConcurrency: env.cores ?? 8, deviceMemory: env.memory ?? 8 },
    location: { pathname: env.path ?? '/', hash: env.hash ?? '', replace: (url: string) => (attrs.went = url) },
  }
  new Function(...Object.keys(globals), BOOT_SCRIPT)(...Object.values(globals))
  return attrs
}

describe('BOOT_SCRIPT', () => {
  it('picks High on a capable desktop', () => {
    expect(run()).toEqual({ 'data-tier-auto': '', 'data-motion': 'high' })
  })

  it('picks Medium for touch, few cores or little memory', () => {
    expect(run({ coarse: true })['data-motion']).toBe('medium')
    expect(run({ cores: 4 })['data-motion']).toBe('medium')
    expect(run({ memory: 2 })['data-motion']).toBe('medium')
  })

  it('picks Saver for reduced motion or Save-Data', () => {
    expect(run({ reduced: true })['data-motion']).toBe('saver')
    expect(run({ saveData: true })['data-motion']).toBe('saver')
  })

  it('keeps a saved tier, even over reduced motion', () => {
    const a = run({ stored: 'medium' })
    expect(a['data-motion']).toBe('medium')
    expect(a).not.toHaveProperty('data-tier-auto')
    expect(run({ stored: 'high', reduced: true })['data-motion']).toBe('high')
    expect(run({ stored: 'nonsense' })['data-motion']).toBe('high')
  })

  it('restores a picked Day or Night, and otherwise leaves the device to decide', () => {
    expect(run({ theme: 'dark' })['data-theme']).toBe('dark')
    expect(run({ theme: 'light' })['data-theme']).toBe('light')
    expect(run({ theme: 'nonsense' })).not.toHaveProperty('data-theme')
    expect(run()).not.toHaveProperty('data-theme')
  })

  it('forwards every link to a resume line or section from the old homepage', () => {
    const lines = resumeSources().flatMap((s) => (s.anchor ? [s.anchor] : []))
    expect(lines.length).toBeGreaterThan(30)
    for (const id of [...lines, ...NAV_SECTIONS.map((s) => s.id).filter((id) => id !== 'home'), 'ask', 'privacy']) {
      expect(run({ hash: `#${id}` }).went).toBe(`/resume#${id}`)
    }
    // The fit check is what /resume opens on now.
    expect(run({ hash: '#fit' }).went).toBe('/resume#home')
  })

  it('forwards nothing else', () => {
    for (const env of [{}, { hash: '#main' }, { hash: '#home' }, { hash: '#r-' }, { path: '/resume', hash: '#work' }, { path: '/terminal', hash: '#ask' }]) {
      expect(run(env)).not.toHaveProperty('went')
    }
  })

  it('still forwards when storage is blocked', () => {
    expect(run({ storageBlocked: true, hash: '#r-contact' }).went).toBe('/resume#r-contact')
  })
})
