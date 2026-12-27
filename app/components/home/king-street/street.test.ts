import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine, H, W, rng } from './engine'
import { KING_STREET } from './street'

/** Stands in for WebGL and canvas drawing: every call succeeds and draws nothing. */
function noDrawing(answers: Record<string, unknown> = {}): any {
  return new Proxy(answers, { get: (o, k: string) => (k in o ? o[k] : k === k.toUpperCase() ? k : () => ({ addColorStop() {} })) })
}
const pixels = (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
const canvas = (): any => ({
  width: 480,
  height: 320,
  clientWidth: 480,
  getContext: (kind: string) =>
    kind === 'webgl2'
      ? noDrawing({ getProgramParameter: (_p: unknown, what: string) => (what === 'ACTIVE_UNIFORMS' ? 0 : true), getAttribLocation: () => 0 })
      : noDrawing({ getImageData: pixels, createImageData: (w: number, h: number) => pixels(0, 0, w, h) }),
})

const models = JSON.parse(readFileSync('public/models/king-street.json', 'utf8'))

beforeEach(() => {
  vi.stubGlobal('document', { createElement: canvas })
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  vi.spyOn(Math, 'random').mockImplementation(rng(7))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The street, with a visitor who taps at random every `every` seconds. Returns what the scene did over `minutes`. */
function watch({ minutes, every, dark }: { minutes: number; every: number; dark: boolean }) {
  const E: any = new Engine(canvas())
  E.models = models
  E.dark = dark
  E.setScene(KING_STREET)
  const { car, coon, flock, M } = E.sc
  const seen = { touching: 0, passes: 0, longestStop: 0, eaten: 0, pigeonsOnRaccoon: 0 }
  let stop = 0
  let away = car.off > 0
  const dt = 1 / 60
  for (let i = 0; i < minutes * 3600; i++) {
    E.t += dt
    E.sc.step(dt, E.t)
    E.parts = []
    E.drops = []
    if (i % Math.round(every / dt) === 0) E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
    for (const f of coon.food) if (f.bite > 0 && !f.counted) ((f.counted = true), seen.eaten++)
    // Every point along the raccoon, nose to tail, against every section of the streetcar's body.
    const spine: [number, number][] = coon.sp.p
    if (
      spine.some(([x, y]) => M.some((m: any) => Math.abs((x - m.x) * m.c + (y - m.y) * m.n) < m.hl + 18 && Math.abs(-(x - m.x) * m.n + (y - m.y) * m.c) < 55))
    )
      seen.touching++
    for (const b of flock.b) if (b.st === 'walk' && spine.slice(2, 16).some(([x, y]) => Math.hypot(b.x - x, b.y - y) < 6)) seen.pigeonsOnRaccoon++
    stop = car.v === 0 && car.off <= 0 ? stop + dt : 0
    seen.longestStop = Math.max(seen.longestStop, stop)
    if (!away && car.off > 0) seen.passes++
    away = car.off > 0
  }
  return seen
}

describe('King Street', () => {
  it.each([
    { minutes: 10, every: 8, dark: false },
    { minutes: 10, every: 26, dark: true },
  ])('nothing runs into the raccoon, and the streetcar never waits for good ($every s between taps, dark: $dark)', (visit) => {
    const seen = watch(visit)
    expect(seen.touching).toBe(0)
    expect(seen.pigeonsOnRaccoon).toBe(0)
    expect(seen.longestStop).toBeLessThan(40)
    expect(seen.passes).toBeGreaterThan(10)
    expect(seen.eaten).toBeGreaterThan(10)
  })
})
