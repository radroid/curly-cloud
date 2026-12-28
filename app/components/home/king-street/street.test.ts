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
  vi.useRealTimers()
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

/** How far (x, y) in the picture is from the streetcar as it is drawn, from the foot of its sides to the roof that leans out over them. */
const fromStreetcar = (M: any[], x: number, y: number): number =>
  Math.min(
    ...M.filter((m) => m.seen).flatMap((m) =>
      [8, 74].map((z) => {
        const k = 1000 / (1000 - z)
        const dx = 240 + (x - 240) / k - m.x
        const dy = 430 + (y - 430) / k - m.y
        return Math.max(Math.abs(dx * m.c + dy * m.n) - m.hl - 17, Math.abs(-dx * m.n + dy * m.c) - 55) * k
      }),
    ),
  )

/** Where a thing `z` above the road at (x, y) is in the picture. */
const drawn = ([x, y, z]: number[]): [number, number] => [240 + ((x - 240) * 1000) / (1000 - z), 430 + ((y - 430) * 1000) / (1000 - z)]

/** How far apart the raccoon and the streetcar are in the picture, from its nose to the tip of its tail and the food it holds. */
function gap({ coon, M }: any): number {
  const body = [
    ['head', 36, 18, 6],
    ['chest', 8, 18, 10],
    ['hip', -18, 19, 12],
    ['tail3', -43, 15, 8],
    ['tail5', -58, 12, 6],
  ].map(([bone, x, z, r]: any) => [...coon.proj(coon.rig.pt(bone, [x, 0, z])), r * coon.k])
  if (coon.cur && ['feel', 'lift', 'eat', 'carry'].includes(coon.st)) body.push([...coon.proj(coon.cur.p), 8])
  return Math.min(...body.map(([x, y, r]) => fromStreetcar(M, x, y) - r))
}

/**
 * The street, with a visitor who throws food at random every `every` seconds: if a tap gets them a honk or a look instead, they try
 * somewhere else a second later. Returns what the scene did over `minutes`.
 */
function watch({ minutes, every, dark, look }: { minutes: number; every: number; dark: boolean; look: Look }) {
  const { E, run, car, coon, flock, M } = street({ dark, look })
  const seen = { touching: 0, passes: 0, longestStop: 0, eaten: 0, pigeonsOnRaccoon: 0, closest: Infinity, shoved: 0 }
  let stop = 0
  let due = 0
  let seat: number[] | null = null
  let away = car.off > 0
  let i = 0
  run(minutes * 60, () => {
    if ((due -= dt) <= 0) {
      const thrown = coon.nf
      E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
      due = coon.nf > thrown ? every : 1
    }
    if (car.off <= 0 && i++ % 3 === 0) seen.closest = Math.min(seen.closest, gap({ coon, M }))
    // Sitting down, it stays where it sat.
    const sits = coon.hip && ['lift', 'eat', 'lick'].includes(coon.st) ? coon.hip.slice(0, 2) : null
    if (seat && sits && Math.hypot(sits[0] - seat[0], sits[1] - seat[1]) > 0.5) seen.shoved++
    seat = sits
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
    // as it is drawn: neither under the edge of the roof, nor so near that they seem to touch
    expect(seen.closest).toBeGreaterThan(8)
    expect(seen.shoved).toBe(0)
    expect(seen.pigeonsOnRaccoon).toBe(0)
    expect(seen.longestStop).toBeLessThan(40)
    expect(seen.passes).toBeGreaterThan(visit.minutes)
    expect(seen.eaten).toBeGreaterThan(visit.minutes)
  })
})

describe('a tap', () => {
  it.each([{ dark: false }, { dark: true }])('on the streetcar, or where food would meet it, honks and throws nothing (dark: $dark)', ({ dark }) => {
    const sc = street({ dark })
    const { coon, car, M } = sc
    const seen = { onIt: 0, thrown: 0, fedFromOnIt: 0, unanswered: 0, met: 0 }
    let i = 0
    sc.run(600, () => {
      if (++i % 100 === 0) {
        const [x, y] = [30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60)]
        const onIt = car.off <= 0 && fromStreetcar(M, x, y) < 0
        const thrown = coon.nf
        const near = coon.near(x, y)
        car.lamp = 0
        sc.E.sc.tap(x, y)
        seen.onIt += +onIt
        seen.thrown += coon.nf - thrown
        if (onIt) seen.fedFromOnIt += coon.nf - thrown
        // every tap gets food, a flash of the lamps, or a look from the raccoon
        if (coon.nf === thrown && !car.lamp && !near) seen.unanswered++
      }
      if (car.off <= 0) for (const f of coon.food) if (!f.hit && fromStreetcar(M, ...drawn(f.p)) < 0) seen.met++
    })
    expect(seen.onIt).toBeGreaterThan(40)
    expect(seen.thrown).toBeGreaterThan(200)
    expect(seen).toMatchObject({ fedFromOnIt: 0, unanswered: 0, met: 0 })
  })

  it('on the far side of a passing streetcar brings food from the far kerb', () => {
    const sc = street()
    const { coon, car, M } = sc
    const across = () => car.off <= 0 && car.v > 100 && M[0].x > W && M[3].x < 0 && !coon.near(100, 62)
    expect(sc.run(200, () => sc.E.t > 50 && across())).toBe(true)
    sc.E.sc.tap(100, 62)
    const [food] = coon.food.slice(-1)
    let south = 0
    sc.run(3, () => {
      if (!food.down) south = Math.max(south, drawn(food.p)[1])
    })
    expect(Math.hypot(food.p[0] - 100, food.p[1] - 62)).toBeLessThan(8)
    expect(south).toBeLessThan(80)
  })
})

describe('food on the tracks', () => {
  it('is crushed to crumbs if it lies on a rail, and passes under the streetcar whole if it lies between them', () => {
    const sc = street()
    const { coon, car } = sc
    // the raccoon has eyes for nothing but the road
    const past = (until: () => boolean) =>
      sc.run(90, () => {
        coon.fear = 1
        return until()
      })
    expect(past(() => sc.E.t > 50 && car.off > 2.6 && car.off < 3.4)).toBe(true)
    sc.E.sc.tap(110, 210)
    sc.E.sc.tap(150, 238)
    const [between, onRail] = coon.food
    expect(past(() => between.down && onRail.down)).toBe(true)
    const crumbs = coon.crumbs.length + coon.litter.length
    expect(past(() => !coon.food.includes(onRail))).toBe(true)
    expect(coon.crumbs.length + coon.litter.length).toBeGreaterThan(crumbs + 8)
    expect(past(() => car.off > 0)).toBe(true)
    expect(coon.food).toEqual([between])
  })
})

describe('the raccoon', () => {
  it('left alone, crosses back and forth in the picture, and does not keep the streetcar waiting', () => {
    const sc = street()
    const { coon, car } = sc
    const side = () => (coon.g.y < 90 ? -1 : coon.g.y > 220 ? 1 : 0)
    let last = side()
    let crossed = 0
    let strayed = 0
    let stop = 0
    let longest = 0
    sc.run(900, () => {
      if (side() * last < 0) crossed++
      last = side() || last
      if (coon.g.x < 100 || coon.g.x > W || coon.g.y > H) strayed++
      stop = car.v === 0 && car.off <= 0 ? stop + dt : 0
      longest = Math.max(longest, stop)
    })
    expect(crossed).toBeGreaterThan(15)
    expect(strayed).toBe(0)
    expect(longest).toBeLessThan(20)
  })
})

describe('the horn', () => {
  it('answers a tap on the streetcar, once in 0.7 s, and is not set up before that', async () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    let contexts = 0
    let notes = 0
    const param = { setValueAtTime() {}, linearRampToValueAtTime() {} }
    const node = (extra = {}) => ({ connect: (to: unknown) => to, frequency: {}, Q: {}, gain: param, ...extra })
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 0
        destination = node()
        constructor() {
          contexts++
        }
        resume = async () => {}
        suspend = async () => {}
        createGain = () => node()
        createBiquadFilter = () => node()
        createOscillator = () => node({ start: () => notes++, stop() {} })
      },
    )
    const sc = street()
    const { car, coon, M } = sc
    const honks = async () => {
      await Promise.resolve()
      return notes / 2
    }
    const tapIt = () => sc.E.sc.tap(M[0].x, M[0].y)
    // a streetcar waits for a raccoon that eats on the rails, and then flashes its lamps at it by itself, without a sound
    expect(sc.run(90, () => car.off > 6 && !coon.near(330, 150))).toBe(true)
    sc.E.sc.tap(330, 150)
    expect(sc.run(60, () => car.lamp > 0)).toBe(true)
    expect([coon.nf, car.v, coon.hold]).toEqual([1, 0, true])
    expect([contexts, await honks()]).toEqual([0, 0])
    tapIt()
    expect([contexts, await honks()]).toEqual([1, 1])
    vi.advanceTimersByTime(500)
    tapIt()
    expect(await honks()).toBe(1)
    vi.advanceTimersByTime(300)
    tapIt()
    expect([contexts, await honks()]).toEqual([1, 2])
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
