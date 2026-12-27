import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine, H, W, rng } from './engine'
import { SIZE, dress } from './pigeon-kinds'
import { KING_STREET } from './street'
import { LOOKS, weather } from './weather'
import type { Look } from '@/lib/street'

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
function watch({ minutes, every, dark, look }: { minutes: number; every: number; dark: boolean; look: Look }) {
  const E: any = new Engine(canvas())
  E.models = models
  E.dark = dark
  E.look = look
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
    { minutes: 10, every: 8, dark: false, look: 'clear' as const },
    { minutes: 10, every: 26, dark: true, look: 'clear' as const },
    { minutes: 5, every: 12, dark: false, look: 'fall' as const },
    { minutes: 5, every: 12, dark: true, look: 'rain' as const },
    { minutes: 5, every: 12, dark: false, look: 'snow' as const },
  ])('nothing runs into the raccoon, and the streetcar never waits for good ($look, $every s between taps, dark: $dark)', (visit) => {
    const seen = watch(visit)
    expect(seen.touching).toBe(0)
    expect(seen.pigeonsOnRaccoon).toBe(0)
    expect(seen.longestStop).toBeLessThan(40)
    expect(seen.passes).toBeGreaterThan(visit.minutes)
    expect(seen.eaten).toBeGreaterThan(visit.minutes)
  })
})

describe('pigeons', () => {
  const { pigeon } = models
  const kinds = Object.keys(SIZE)

  it('come in at least four kinds, the common ones more than once', () => {
    const E: any = new Engine(canvas())
    E.models = models
    E.setScene(KING_STREET)
    const flock: string[] = E.sc.flock.b.map((b: any) => b.kind)
    expect(new Set(flock).size).toBeGreaterThanOrEqual(4)
    expect(flock.filter((k) => k === 'bar' || k === 'check').length).toBeGreaterThan(flock.length / 2)
  })

  it('each have a whole coat, and no two look alike', () => {
    // Every kind but the first, which is the mesh as baked: a colour and a move for every point.
    expect(Object.keys(pigeon.coats).sort()).toEqual(kinds.filter((k) => k !== 'bar').sort())
    for (const coat of Object.values<string>(pigeon.coats)) expect(atob(coat).length).toBe(pigeon.nv * 6)

    const coats = dress({ model: (_: unknown, bytes: Uint8Array) => ({ bytes }) }, pigeon)
    const colour = (kind: string) =>
      [12, 13, 14].map((at) => {
        let sum = 0
        for (let i = 0; i < pigeon.nv; i++) sum += coats[kind].M.bytes[i * 28 + at]
        return sum / pigeon.nv
      })
    for (const a of kinds)
      for (const b of kinds) if (a < b) expect(Math.hypot(...colour(a).map((v, i) => v - colour(b)[i])), `${a} and ${b}`).toBeGreaterThan(20)
  })
})

describe('fall leaves', () => {
  // A leaf in the air is drawn over the streetcar, so one that is lower than the roof would show through it.
  const ROOF = 88
  const inside = (x: number) => x > 160 && x < 320

  it('land around a waiting streetcar, not through it', () => {
    const E: any = new Engine(canvas())
    const light = { amb: [1, 1, 1], sun: [1, 1, 1] }
    E.spr = []
    const { leaves, step } = weather(E, LOOKS.fall, {
      D: light,
      up: (x, y) => [x, y, 1],
      roof: inside,
      top: ROOF,
      lamp: () => 1,
      beam: () => 0,
      streaks: () => {},
      raccoon: () => ({ x: -500, y: 0, v: 0 }),
      wind: () => null,
    })
    for (const f of leaves) f.z = 100 + 5 * Math.random() * 40
    let through = 0
    for (let i = 0; i < 60 * 30; i++) {
      E.t += 1 / 60
      step(1 / 60)
      through += leaves.filter((f) => inside(f.x) && f.z > 12 && f.z < ROOF).length
    }
    expect(through).toBe(0)
    expect(leaves.filter((f) => f.z === 0).length).toBeGreaterThan(5)
  })
})
