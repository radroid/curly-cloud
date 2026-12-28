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

// Minutes of street life take seconds to run, and longer on a busy machine.
vi.setConfig({ testTimeout: 60_000 })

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

const dt = 1 / 60
/** The street, and a way to let it run: `each` sees every frame, and ends the run early by returning true. */
function street({ dark = false, look = 'clear' as Look } = {}) {
  const E: any = new Engine(canvas())
  E.models = models
  E.dark = dark
  E.look = look
  E.setScene(KING_STREET)
  const run = (seconds: number, each: () => unknown = () => {}): boolean => {
    for (let t = 0; t < seconds; t += dt) {
      E.t += dt
      E.sc.step(dt, E.t)
      E.parts = []
      E.drops = []
      if (each()) return true
    }
    return false
  }
  return { E, run, ...E.sc } as any
}

/** The street, with a visitor who taps at random every `every` seconds. Returns what the scene did over `minutes`. */
function watch({ minutes, every, dark, look }: { minutes: number; every: number; dark: boolean; look: Look }) {
  const { E, run, car, coon, flock, M } = street({ dark, look })
  const seen = { touching: 0, passes: 0, longestStop: 0, eaten: 0, pigeonsOnRaccoon: 0 }
  let stop = 0
  let away = car.off > 0
  let i = 0
  run(minutes * 60, () => {
    if (i++ % Math.round(every / dt) === 0) E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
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
  })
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

describe('the pigeons', () => {
  const flying = (b: any) => b.st === 'fly' || b.st === 'in'
  const tapAtRandom = (sc: any) => sc.E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))

  it('are out of the way of a moving streetcar before its front gets there, and never inside it', () => {
    const sc = street()
    const { flock, car, M } = sc
    const before = new Map<any, number>()
    let inside = 0
    let met = 0
    let closest = Infinity
    let warned = 0
    let i = 0
    sc.run(900, () => {
      if (++i % 1500 === 0) tapAtRandom(sc)
      for (const b of flock.b) {
        // in the picture, or just off it
        if (b.st === 'gone' || b.x < -40 || b.x > W + 40) continue
        const onLine = M.map((m: any) => [(b.x - m.x) * m.c + (b.y - m.y) * m.n, Math.abs(-(b.x - m.x) * m.n + (b.y - m.y) * m.c), m.hl])
        // the roof is 88 up, and the sides are 55 from the middle
        if (b.z < 88 && onLine.some(([along, off, hl]: number[]) => Math.abs(along) < hl + 14 && off < 55)) inside++
        if (car.off > 0 || flying(b)) {
          before.delete(b)
          continue
        }
        const ahead = onLine[0][0] - M[0].hl - 28
        if ((before.get(b) ?? -1) > 0 && ahead <= 0 && car.v > 20) {
          met++
          closest = Math.min(closest, onLine[0][1] - 55)
        }
        before.set(b, ahead)
        if (ahead > 60 && ahead < 200 && onLine[0][1] < 55 && car.v > 100 && (b.dodge || b.heedT > 0)) warned++
      }
    })
    expect(inside).toBe(0)
    expect(met).toBeGreaterThan(50)
    expect(closest).toBeGreaterThan(8)
    expect(warned).toBeGreaterThan(100)
  })

  it('go up together at the bell, and come back down to the road', () => {
    const sc = street()
    const { flock, car, M } = sc
    const down = () => flock.b.filter((b: any) => b.st === 'walk').length
    expect(sc.run(400, () => sc.E.t > 12 && car.off <= 0 && M[0].x > 60 && M[0].x < 160 && down() > 5)).toBe(true)
    sc.E.sc.tap(M[0].x, M[0].y)
    sc.run(1)
    expect(flock.b.filter(flying).length).toBeGreaterThan(2)
    expect(sc.run(25, () => down() > 5)).toBe(true)
  })

  it('gather while the raccoon eats, and clear the road once it has gone', () => {
    const sc = street()
    const { flock, coon, car } = sc
    let watching = 0
    let eating = 0
    let clearing = 0
    const watches = (b: any): boolean => {
      const x = coon.g.x - b.x
      const y = coon.g.y - b.y
      return b.st === 'walk' && Math.hypot(x, y) < 130 && Math.cos(Math.atan2(y, x) - b.a - b.look) > 0.5
    }
    const spots = [
      [150, 60],
      [260, 250],
      [200, 110],
      [330, 60],
    ]
    for (const spot of [...spots, ...spots]) {
      sc.run(14)
      // a tap on the streetcar rings its bell, and one on the raccoon startles it: wait until it would throw food
      expect(sc.run(60, () => car.off > 0 && !coon.near(...spot))).toBe(true)
      sc.E.sc.tap(...spot)
      const eaten = sc.run(90, () => {
        if (coon.st === 'eat') {
          eating++
          watching += flock.b.filter(watches).length
        }
        return !coon.cur && coon.litter.length > 15
      })
      expect(eaten).toBe(true)
      sc.run(90, () => {
        clearing += dt
        return coon.litter.length < 4
      })
    }
    // left alone, crumbs last 70 seconds and more
    expect(clearing / 8).toBeLessThan(60)
    // hungry birds drift past a meal anyway, looking elsewhere: without gathering this is 0.5 to 0.7
    expect(watching / eating).toBeGreaterThan(0.8)
  })

  it('keep clear of the raccoon', () => {
    const sc = street()
    const { flock, coon } = sc
    let closest = Infinity
    let i = 0
    sc.run(900, () => {
      if (++i % 1200 === 0) tapAtRandom(sc)
      for (const b of flock.b) if (b.st === 'walk') for (const [x, y] of coon.sp.p.slice(0, 18)) closest = Math.min(closest, Math.hypot(b.x - x, b.y - y))
    })
    expect(closest).toBeGreaterThan(12)
  })

  it('spend a visit without taps mostly on foot, with flights long enough to see, and every flight ends', () => {
    const sc = street()
    const { flock } = sc
    const spans: number[] = []
    let still = 0
    sc.run(900, () => {
      if (!flock.b.some(flying)) still += dt
      for (const b of flock.b) {
        if (flying(b)) b.span = (b.span ?? 0) + dt
        else if (b.span) {
          spans.push(b.span)
          b.span = 0
        }
      }
    })
    expect(still / 900).toBeGreaterThan(0.5)
    expect(spans.length).toBeGreaterThan(30)
    expect(spans.filter((s) => s > 1.5).length).toBeGreaterThan(spans.length / 2)
    expect(Math.max(...spans)).toBeLessThan(30)
  })

  it('go to roost at dusk and come back in the morning', () => {
    const sc = street()
    sc.run(10)
    sc.E.dark = true
    expect(sc.run(20, () => sc.flock.b.every((b: any) => b.st === 'gone'))).toBe(true)
    sc.E.dark = false
    expect(sc.run(40, () => sc.flock.b.every((b: any) => b.st === 'walk'))).toBe(true)
  })
})

describe('the kinds of pigeon', () => {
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
      beside: (x, d) => [x, 160 + d],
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
