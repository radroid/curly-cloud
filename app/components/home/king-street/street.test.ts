import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine, H, W, rng } from './engine'
import { fetchGong } from './gong'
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
 * The street, with a visitor who throws food at random every `every` seconds: if a tap gets them the gong or a look instead, they try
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
  it.each([{ dark: false }, { dark: true }])('on the streetcar, or where food would meet it, sounds the gong and throws nothing (dark: $dark)', ({ dark }) => {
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

describe('the headlights', () => {
  it('light the road before the streetcar is in the picture, brighter and brighter, and never all at once', () => {
    const { run, car, M, beam } = street({ dark: true })
    const front = (): number => M[0].x + M[0].c * (M[0].hl + 22)
    let was = 0
    let jump = 0
    let ahead = 0
    run(120, () => {
      const lit = beam(30, 190)
      if (car.lamp === 0 && front() < 0) {
        jump = Math.max(jump, Math.abs(lit - was))
        if (car.off <= 0 && front() < -60) ahead = Math.max(ahead, lit)
      }
      was = lit
    })
    expect(ahead).toBeGreaterThan(0.3)
    expect(jump).toBeLessThan(0.05)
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

describe('the gong', () => {
  it('answers a tap on the streetcar, once in 0.7 s, is not set up before that, and rests only when the last one has rung out', async () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    const played: { onended(): void }[] = []
    let contexts = 0
    let resting = 0
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(8)))
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          contexts++
          vi.advanceTimersByTime(450) // a slow device
        }
        decodeAudioData = async () => ({})
        resume = async () => {}
        suspend = async () => void resting++
        createBufferSource = () => ({
          onended() {},
          connect() {},
          start() {
            played.push(this)
          },
        })
      },
    )
    fetchGong()
    const sc = street()
    const { car, coon, M } = sc
    const heard = async () => {
      await new Promise((r) => setTimeout(r))
      return [contexts, played.length]
    }
    const tapIt = () => sc.E.sc.tap(M[0].x, M[0].y)
    // a streetcar waits for a raccoon that eats on the rails, and then flashes its lamps at it by itself, without a sound
    expect(sc.run(90, () => car.off > 1.8 && !coon.near(330, 150))).toBe(true)
    sc.E.sc.tap(330, 150)
    expect(sc.run(60, () => car.lamp > 0)).toBe(true)
    expect([coon.nf, car.v, coon.hold]).toEqual([1, 0, true])
    expect(await heard()).toEqual([0, 0])
    tapIt()
    expect(await heard()).toEqual([1, 1])
    vi.advanceTimersByTime(200)
    tapIt()
    expect(await heard()).toEqual([1, 1])
    vi.advanceTimersByTime(300)
    tapIt()
    expect(await heard()).toEqual([1, 2])
    played[0].onended()
    expect(resting).toBe(0)
    played[1].onended()
    expect(resting).toBe(1)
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

  it('walk round the raccoon to get to something, not up against it', () => {
    const { flock, run, E } = street()
    const held = new Map<any, number>()
    let longest = 0
    let near = 0
    let i = 0
    run(900, () => {
      if (i++ % 840 === 0) E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
      for (const b of flock.b) {
        const [x, y] = b.was ?? [b.x, b.y]
        b.was = [b.x, b.y]
        if (b.st !== 'walk' || b.md !== 'go' || flock.o.gap(b.x, b.y)[0] > 40) {
          held.delete(b)
          continue
        }
        near++
        // legs going, and no ground covered
        const still = b.v > 8 && Math.hypot(b.x - x, b.y - y) < b.v * dt * 0.35
        held.set(b, still ? (held.get(b) ?? 0) + dt : 0)
        longest = Math.max(longest, held.get(b)!)
      }
    })
    expect(near).toBeGreaterThan(300)
    expect(longest).toBeLessThan(0.5)
  })
})

describe('the pigeons and a piece of food', () => {
  // How far a hot dog reaches from its middle: half its length and half its width, as drawn.
  const [LONG, WIDE] = [10.3, 4.1]
  /** Is (x, y) on this whole hot dog, or within `slack` of it? */
  const on = (f: any, x: number, y: number, slack = 0): boolean => {
    const a = Math.atan2(f.R[3], f.R[0])
    const [dx, dy] = [x - f.p[0], y - f.p[1]]
    return ((dx * Math.cos(a) + dy * Math.sin(a)) / (LONG + slack)) ** 2 + ((dy * Math.cos(a) - dx * Math.sin(a)) / (WIDE + slack)) ** 2 < 1
  }
  /** A hot dog on the road north of the track, and a raccoon that never comes for it. `each` sees every frame after it has landed. */
  const ignored = (seconds: number, each: (f: any, sc: any) => unknown = () => {}, look: Look = 'clear') => {
    const sc = street({ look })
    sc.run(14)
    sc.coon.toss(170, 66)
    const [f] = sc.coon.food
    const over = sc.run(seconds, () => {
      sc.coon.startle()
      return f.down && each(f, sc)
    })
    return { ...sc, f, over }
  }
  const beak = (b: any): number[] => b.rig.pt('head', [14.8, 0, 19.6])

  it('eat it down stage by stage until there are only crumbs, and those go too', () => {
    const stages: number[] = []
    const { coon, flock, over, run } = ignored(150, (f, sc) => {
      if (stages.at(-1) !== f.bite) stages.push(f.bite)
      return !sc.coon.food.includes(f)
    })
    expect(stages).toEqual([0, 1, 2, 3])
    expect(over).toBe(true)
    expect(coon.litter.length).toBeGreaterThan(5)
    expect(run(60, () => coon.litter.length < 3 && !flock.b.some((b: any) => b.bit))).toBe(true)
  })

  it('touch it with the beak, and it shifts and turns', () => {
    let pecks = 0
    let touching = 0
    const start: number[] = []
    let turned = 0
    ignored(30, (f, { flock }) => {
      const yaw = Math.atan2(f.R[3], f.R[0])
      if (!start.length) start.push(f.p[0], f.p[1], yaw)
      turned = Math.max(turned, Math.abs(Math.sin(yaw - start[2])))
      if (f.pecked > pecks) {
        pecks = f.pecked
        // its corners are squarer than an ellipse
        if (flock.b.some((b: any) => b.md === 'peck' && beak(b)[2] < 8 && on(f, beak(b)[0], beak(b)[1], 2))) touching++
      }
      return f.bite > 0
    })
    expect(pecks).toBeGreaterThan(8)
    expect(touching / pecks).toBeGreaterThan(0.9)
    expect(turned).toBeGreaterThan(0.1)
  })

  it('stand round it, never on it', () => {
    let near = 0
    let onIt = 0
    for (const look of ['clear', 'snow'] as const)
      ignored(
        60,
        (f, { flock }) => {
          for (const b of flock.b) {
            if (b.st !== 'walk' || Math.hypot(b.x - f.p[0], b.y - f.p[1]) > 40) continue
            near++
            if ([-5, 0, 3.5].some((l) => on(f, b.x + Math.cos(b.a) * l, b.y + Math.sin(b.a) * l))) onIt++
          }
          return f.bite > 0
        },
        look,
      )
    expect(near).toBeGreaterThan(2000)
    expect(onIt).toBe(0)
  })

  it('run off with a bit in the beak, and another comes after', () => {
    let far = 0
    let from: number[] = []
    let followed = false
    const { over } = ignored(150, (_f, { flock }) => {
      const b = flock.b.find((b: any) => b.bit && !b.bit.down)
      if (!b) return false
      if (!from.length) from = [b.x, b.y]
      expect(Math.hypot(...b.bit.at.map((v: number, i: number) => v - beak(b)[i]))).toBeLessThan(3)
      followed ||= flock.b.some((q: any) => q.chase === b)
      far = Math.max(far, Math.hypot(b.x - from[0], b.y - from[1]))
      return followed && far > 30
    })
    expect(over).toBe(true)
  })

  it('leave most of it to the raccoon, and get back when it comes', () => {
    const sc = street()
    const { flock, coon } = sc
    let stolen = 0
    let meals = 0
    let was = ''
    let crowded = 0
    let i = 0
    const { tear } = flock.o
    flock.o.tear = (c: any) => (stolen++, tear(c))
    sc.run(900, () => {
      if (i++ % 840 === 0) sc.E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
      if (coon.st === 'lick' && was !== 'lick') meals++
      if (coon.st === 'sniff' && was !== 'sniff')
        crowded += flock.b.filter((b: any) => b.st === 'walk' && Math.hypot(b.x - coon.cur.p[0], b.y - coon.cur.p[1]) < 20).length
      was = coon.st
    })
    // a piece comes apart in four
    expect(meals).toBeGreaterThan(25)
    expect(stolen).toBeGreaterThan(0)
    expect(stolen / (stolen + meals * 4)).toBeLessThan(0.25)
    expect(crowded).toBe(0)
  })

  it('are drawn with it, so that whichever is higher is in front', () => {
    const sc = street()
    sc.run(14)
    sc.coon.toss(170, 66)
    sc.run(2)
    const drawn: any[][] = []
    const { S } = sc.flock
    S.begin = S.shadow = () => {}
    S.draw = (_fb: unknown, items: any[]) => (drawn.push(items), undefined)
    sc.coon.cast()
    sc.flock.low()
    sc.coon.draw()
    const food = sc.coon.FM[sc.coon.food[0].i]
    const passes = drawn.filter((items) => items.some((q) => q.m === food))
    expect(passes.length).toBe(1)
    expect(passes[0].filter((q) => q.group === 'sit' || q.group === 'body').length).toBeGreaterThan(3)
  })
})

describe('the pigeons and the streetcar', () => {
  // Its sides are 55 from the track, from 8 to 88 above the road, and the camera is 1000 up over (240, 430).
  const [SIDE, ROOF, EYE] = [55, 88, [240, 430, 1000]]
  const inCar = (M: any[], x: number, y: number, slack = 0): boolean =>
    M.some((m) => m.seen && Math.abs((x - m.x) * m.c + (y - m.y) * m.n) < m.hl + 16 + slack && Math.abs((y - m.y) * m.c - (x - m.x) * m.n) < SIDE + slack)
  /** Does the line from (x, y, z) up to the camera, or from there down to the road, go through the streetcar? */
  const through = (M: any[], x: number, y: number, z: number, way: 'up' | 'down'): boolean => {
    for (let h = way === 'up' ? z : 8; h < (way === 'up' ? ROOF : Math.min(z, ROOF)); h += 4) {
      const k = (h - z) / (EYE[2] - z)
      if (inCar(M, x + (EYE[0] - x) * k, y + (EYE[1] - y) * k)) return true
    }
    return false
  }

  it('are drawn after it just where they would cover it, at any height', () => {
    const { flock, car, M, run } = street()
    const wrong: number[][] = []
    let over = 0
    let under = 0
    // with its front in the picture, and again with its back
    for (const m of [M[0], M[M.length - 1]]) {
      expect(run(90, () => car.off <= 0 && m.seen && m.x > 60 && m.x < W - 160)).toBe(true)
      for (let z = 4; z < 145; z += 10)
        for (let x = 0; x <= W; x += 6)
          for (let y = -60; y < H + 60; y += 3) {
            // not inside it, nor between two of its cars
            if (z < ROOF && (inCar(M, x, y, 2) || M.filter((m) => m.seen && Math.hypot(x - m.x, y - m.y) < m.hl + 50).length > 1)) continue
            const behind = z + 7 < ROOF && through(M, x, y, z + 7, 'up')
            if (!behind && !through(M, x, y, z + 7, 'down')) continue
            if (behind) under++
            else over++
            if (flock.o.before(x, y, z) === behind) wrong.push([x, y, z])
          }
    }
    expect(Math.min(over, under)).toBeGreaterThan(500)
    expect(wrong).toEqual([])
  })

  it.each([
    { look: 'clear' as const, seed: 7, bell: false },
    { look: 'fall' as const, seed: 11, bell: true },
    { look: 'rain' as const, seed: 23, bell: false },
    { look: 'snow' as const, seed: 31, bell: true },
  ])('fly smoothly round it, and are never drawn across it or lost behind it ($look, seed $seed, bell: $bell)', ({ look, seed, bell }) => {
    vi.spyOn(Math, 'random').mockImplementation(rng(seed))
    const sc = street({ look })
    const { flock, car, M } = sc
    const last = new Map<any, any>()
    const seen = { beside: 0, across: 0, cut: 0, hidden: 0, popped: 0, sideways: 0, fastest: 0, lurch: 0 }
    let i = 0
    sc.run(480, () => {
      if (++i % 840 === 0) sc.E.sc.tap(30 + Math.random() * (W - 60), 30 + Math.random() * (H - 60))
      const front = M[0]
      if (bell && i % 1300 === 0 && car.off <= 0 && front.x > 60 && front.x < W) sc.E.sc.tap(front.x, front.y)
      for (const b of flock.b) {
        const [x, y] = flock.shown(b.x, b.y, b.z)
        if (b.st === 'gone' || x < 0 || x > W || y < 0 || y > H) {
          last.delete(b)
          continue
        }
        const air = b.st === 'fly' || b.st === 'in'
        const before = flock.o.before(b.x, b.y, b.z)
        const z = b.z + 7
        const behind = car.off <= 0 && z < ROOF && through(M, b.x, b.y, z, 'up')
        const infront = car.off <= 0 && !behind && through(M, b.x, b.y, z, 'down')
        if (behind) seen.hidden++
        if (behind && before) seen.across++
        if (infront && !before) seen.cut++
        if (air && b.z < ROOF && car.off <= 0 && inCar(M, b.x, b.y, 60)) seen.beside++
        const o = last.get(b)
        if (o) {
          const vx = (b.x - o.x) / dt
          const vy = (b.y - o.y) / dt
          if ((behind || infront) && o.before !== before) seen.popped++
          if (air) {
            seen.sideways = Math.max(seen.sideways, Math.abs(vy * Math.cos(b.a) - vx * Math.sin(b.a)))
            seen.fastest = Math.max(seen.fastest, Math.hypot(vx, vy))
            if (o.air && o.vx !== undefined) seen.lurch = Math.max(seen.lurch, Math.hypot(vx - o.vx, vy - o.vy))
          }
          last.set(b, { x: b.x, y: b.y, before, air, vx, vy })
        } else last.set(b, { x: b.x, y: b.y, before, air })
      }
    })
    expect(seen.beside).toBeGreaterThan(200)
    expect(seen).toMatchObject({ across: 0, cut: 0, hidden: 0, popped: 0 })
    // a flight is about 130 a second, all of it forward, and changes by a little every frame
    expect(seen.sideways).toBeLessThan(30)
    expect(seen.fastest).toBeLessThan(200)
    expect(seen.lurch).toBeLessThan(24)
  })
})

describe('shadows in the sun', () => {
  // What each part of the picture is given to throw shadows with, noted as the frame is drawn.
  function drawing(options = {}) {
    const scene = street(options)
    const { S } = scene.coon
    const told: any = {}
    let casting: any[] = []
    const begin = S.begin.bind(S)
    S.draw1 = () => {}
    S.begin = (items: any[], ...ball: any[]) => {
      casting = items.map((q) => q.mats)
      begin(items, ...ball)
    }
    S.shadow = (_fb: unknown, how: any) => (told.road ??= how.but)
    S.onto = (_fb: unknown, skin: Float32Array, how: any) => (told.roof = { skin, rods: how.rods, casting: S.lb[3] ? casting : [] })
    S.draw = (_fb: unknown, items: any[], others: any) => {
      if (items === scene.coon.parts) Object.assign(told, { coon: others, from: S.eyeNow, wanted: S.eye })
    }
    const draw = () => {
      for (const k in told) delete told[k]
      scene.over()
      return told
    }
    return { ...scene, draw }
  }
  /** Where the sun throws the shadow of a bird, on something `z` above the road. */
  const falls = (b: any, z: number) => [b.x + (0.45 / 0.73) * (b.z - z), b.y + (0.52 / 0.73) * (b.z - z)]

  it('a bird over the streetcar throws its shadow on the roof, and the road under it stays as it is', () => {
    const { run, flock, M, draw } = drawing()
    const ROOF = 88
    const seen = { over: 0, noRoof: 0, through: 0 }
    let i = 0
    run(240, () => {
      if (i++ % 4) return
      const over = flock.b.filter((b: any) => {
        if (b.st === 'gone' || b.z < ROOF + 4) return false
        const [x, y] = falls(b, ROOF)
        return M.some((m: any) => m.seen && Math.abs((x - m.x) * m.c + (y - m.y) * m.n) < m.hl && Math.abs(-(x - m.x) * m.n + (y - m.y) * m.c) < 50)
      })
      if (!over.length) return
      const { roof, road } = draw()
      seen.over++
      if (over.some((b: any) => !roof.casting.includes(b.rig.m))) seen.noRoof++
      // the road is told where every section is, so that nothing is shaded twice
      if (road.u_nc !== M.filter((m: any) => m.seen).length) seen.through++
      return seen.over > 150
    })
    expect(seen.over).toBeGreaterThan(100)
    expect(seen).toMatchObject({ noRoof: 0, through: 0 })
  })

  it('a bird between the raccoon and the sun shades its back, and they never darken the same spot of road twice', () => {
    const { run, flock, coon, draw } = drawing()
    const seen = { over: 0, noShade: 0, twice: 0 }
    run(400, () => {
      const [cx, cy, cz] = coon.rig.ix.spine.at
      const on = flock.b.some((b: any) => b.st !== 'gone' && b.z > cz + 20 && Math.hypot(falls(b, cz)[0] - cx, falls(b, cz)[1] - cy) < 45)
      if (!on) return
      const told = draw()
      seen.over++
      if (!(told.coon?.u_lb2[3] > 0)) seen.noShade++
      if (!(told.road.u_lb2[3] > 0)) seen.twice++
    })
    expect(seen.over).toBeGreaterThan(20)
    expect(seen).toMatchObject({ noShade: 0, twice: 0 })
  })

  it('the birds do not change where the raccoon is seen from, least of all while it eats and the view leans to show its face', () => {
    const { E, run, flock, coon, draw } = drawing()
    const seen = { leaning: 0, wrong: 0 }
    let i = 0
    run(120, () => {
      if (i++ % 600 === 0) E.sc.tap(300, 240)
      if (coon.lean < 0.9 || !flock.b.some((b: any) => b.st !== 'gone')) return
      const { from, wanted } = draw()
      seen.leaning++
      if (from.some((v: number, j: number) => Math.abs(v - wanted[j]) > 0.01)) seen.wrong++
      return seen.leaning > 200
    })
    expect(seen.leaning).toBeGreaterThan(100)
    expect(seen.wrong).toBe(0)
  })

  it('a shadow that crosses the end of the streetcar goes down its windshield, if the sun reaches it', () => {
    const { run, M, draw } = drawing()
    const ends = [M[0], M[M.length - 1]]
    const seen = { sunny: 0, shady: 0 }
    let i = 0
    run(200, () => {
      if (i++ % 15) return
      for (const m of ends) {
        // Well in the picture, with the slope below its roof in view.
        const [x, y] = [m.x + m.c * m.hl, m.y + m.n * m.hl]
        if (!m.seen || x < 60 || x > W - 60) continue
        const { skin } = draw().roof
        let low = 0
        for (let j = 0; j < skin.length; j += 3) {
          const z = skin[j + 2]
          const k = 1 - z / 1000
          const along = (240 + (skin[j] - 240) * k - x) * m.c + (430 + (skin[j + 1] - 430) * k - y) * m.n
          if (z < 60 && along > 10 && along < 40) low++
        }
        const sunny = -0.45 * m.c - 0.52 * m.n > 0
        seen[sunny ? 'sunny' : 'shady']++
        expect(low > 0).toBe(sunny)
      }
    })
    expect(seen.sunny).toBeGreaterThan(5)
    expect(seen.shady).toBeGreaterThan(5)
  })

  it('the arm and its wire shade the roof whether or not there are birds', () => {
    const { run, M, draw } = drawing({ dark: true })
    expect(run(60, () => M[2].seen && M[2].x > 100 && M[2].x < 380)).toBe(true)
    const { skin, rods } = draw().roof
    // the roof and the folds between its sections, as triangles
    expect(skin.length % 9).toBe(0)
    for (let i = 2; i < skin.length; i += 3) if (!(skin[i] > 7 && skin[i] < 89)) throw new Error(`a corner ${skin[i]} above the road`)
    expect(rods.length).toBeLessThanOrEqual(16)
    // four parts of the arm, all between the roof and the wire
    expect(rods.filter(([a, b]: number[][]) => a[2] !== 148 && a[2] > 88 && b[2] > 88)).toHaveLength(4)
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
      sun: () => 1,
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

  it('shade the roof of a streetcar they fall over, or the open road, and nothing in its shade', () => {
    const E: any = new Engine(canvas())
    E.spr = []
    const { leaves, low, roof } = weather(E, LOOKS.fall, {
      D: { amb: [1, 1, 1], sun: [1, 1, 1] },
      up: (x, y, z) => [x, y, 1 + z / 1000],
      roof: inside,
      // it stands in the way of the sun a little further along
      sun: (x: number) => (x > 160 && x < 380 ? 0 : 1),
      top: ROOF,
      lamp: () => 1,
      beam: () => 0,
      streaks: () => {},
      raccoon: () => ({ x: -500, y: 0, v: 0 }),
      wind: () => null,
      beside: (x, d) => [x, 160 + d],
    })
    let shadows = 0
    vi.spyOn(E, 'mesh').mockImplementation((mesh: any, _picture: unknown, how: any) => {
      if (how.u_mode === 1) shadows += mesh.length / 36
    })
    const shaded = (x: number, z: number) => {
      leaves.length = 1
      Object.assign(leaves[0], { x, y: 100, z })
      const count = (part: () => void) => {
        shadows = 0
        part()
        return shadows
      }
      return { road: count(low), roof: count(roof) }
    }
    expect(shaded(240, 120)).toEqual({ road: 0, roof: 1 })
    expect(shaded(60, 60)).toEqual({ road: 1, roof: 0 })
    // lying in the streetcar's shade
    expect(shaded(350, 0)).toEqual({ road: 0, roof: 0 })
  })
})
