import { H, TAU, W, clamp, rng } from './engine'
import { cvs, flatHeight, rnd } from './paint'

// What falls on King Street, and what it leaves behind. The road itself is in road.js (u_wet, u_snow).

/**
 * The street's looks (lib/street.ts picks one). `wet` and `snow` are for the road, `fur` and `frost` for
 * the raccoon. `sun`, `amb` and `ex` multiply the light of a clear day or night.
 * @type {Record<import('@/lib/street').Look, object>}
 */
export const LOOKS = {
  clear: {},
  fall: { leaves: 118, day: { sun: [1.08, 0.88, 0.6], amb: [0.94, 0.9, 0.9], ex: 1 } },
  rain: {
    wet: 1,
    fur: 0.55,
    drops: 200,
    day: { sun: [0.16, 0.18, 0.22], amb: [1.75, 1.6, 1.4], ex: 0.84 },
    night: { sun: [1, 1, 1], amb: [1.3, 1.3, 1.2], ex: 1.05 },
  },
  snow: {
    snow: 1,
    frost: 1,
    flakes: 230,
    day: { sun: [0.46, 0.52, 0.62], amb: [1.72, 1.54, 1.32], ex: 0.74 },
    night: { sun: [1, 1, 1], amb: [1.5, 1.45, 1.35], ex: 0.88 },
  },
}

/** Maple leaves, as [middle, edge, how many in a hundred]: mostly reds, with some orange and a little gold. */
const LEAVES = [
  ['#cc2418', '#7d0f0e', 28],
  ['#d93c1c', '#8f1a10', 26],
  ['#84191a', '#3b0a0c', 18],
  ['#d2551f', '#84230f', 10],
  ['#d67c26', '#92350f', 11],
  ['#d8a53a', '#9b581a', 7],
]
const aLeaf = () => {
  let n = rnd(0, 100)
  return Math.max(
    0,
    LEAVES.findIndex(([, , share]) => (n -= share) < 0),
  )
}

/** A maple leaf, painted from half an outline. `kind` picks its colour. */
function leaf(kind) {
  const c = cvs(200, 200),
    g = c.getContext('2d'),
    R = rng(40 + kind * 7),
    X = (x) => 100 + x * 118,
    Y = (y) => 128 - y * 112
  // no two trees cut the same leaf: each kind has its lobes a little longer, shorter or wider
  const [side, wide] = [0.9 + 0.2 * R(), 0.92 + 0.16 * R()]
  const half = [
    [0, 1],
    [0.12, 0.77],
    [0.23, 0.83],
    [0.16, 0.47],
    [0.34, 0.65],
    [0.39, 0.55],
    [0.6, 0.6],
    [0.53, 0.42],
    [0.63, 0.35],
    [0.28, 0.09],
    [0.33, -0.04],
    [0.025, 0.02],
  ].map(([x, y], i) => [x * wide * (i > 3 && i < 9 ? side : 1), y])
  const [inner, edge] = LEAVES[kind]
  // up one side and down the other, each point joined to the next by a slight curve
  const curve = (a, b, side, bend) => g.quadraticCurveTo(X(side * ((a[0] + b[0]) / 2 + bend)), Y((a[1] + b[1]) / 2), X(side * b[0]), Y(b[1]))
  g.beginPath()
  g.moveTo(X(0), Y(1))
  for (let i = 1; i < half.length; i++) curve(half[i - 1], half[i], 1, i % 2 ? -0.02 : 0.012)
  const last = half[half.length - 1]
  g.lineTo(X(-last[0]), Y(last[1]))
  for (let i = half.length - 1; i > 0; i--) curve(half[i], half[i - 1], -1, i % 2 ? -0.02 : 0.012)
  g.closePath()
  const fill = g.createRadialGradient(100, 118, 8, 100, 90, 100)
  fill.addColorStop(0, inner)
  fill.addColorStop(1, edge)
  g.fillStyle = fill
  g.fill()
  g.save()
  g.clip()
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${R() < 0.5 ? '40,10,4' : '255,190,90'},${R() * 0.12})`
    g.beginPath()
    g.ellipse(R() * 200, R() * 200, R() * 16, R() * 11, R() * 3, 0, TAU)
    g.fill()
  }
  g.strokeStyle = 'rgba(255,214,150,.5)'
  for (const [x, y, w] of [
    [0, 1, 2.6],
    [0.58, 0.56, 2.1],
    [-0.58, 0.56, 2.1],
    [0.3, 0.02, 1.4],
    [-0.3, 0.02, 1.4],
  ]) {
    g.lineWidth = w
    g.beginPath()
    g.moveTo(100, 128)
    g.lineTo(X(x * 0.96), Y(y * 0.96))
    g.stroke()
  }
  g.restore()
  g.strokeStyle = edge
  g.lineWidth = 3
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(100, 126)
  g.quadraticCurveTo(104, 160, 96, 188)
  g.stroke()
  return { c, ...flatHeight(c, 0.35, 5) }
}

/** A flat picture w by h, turned by a: two triangles, added to `o`. */
function card(o, x, y, a, w, h) {
  const c = Math.cos(a),
    s = Math.sin(a),
    put = (u, v) => o.push(x + (c * (u - 0.5) * w - s * (v - 0.5) * h), y + (s * (u - 0.5) * w + c * (v - 0.5) * h), u, v, -c, -s)
  put(0, 0)
  put(1, 0)
  put(0, 1)
  put(0, 1)
  put(1, 0)
  put(1, 1)
}

/** A straight streak from a to b, added to `o`. */
function streak(o, a, b, w) {
  card(o, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.hypot(b[0] - a[0], b[1] - a[1]) + w, w)
}

/** A paw in the snow: a pad and its toes, in the paw's own direction, as [ahead, aside, size, depth]. */
const PAW = {
  front: [
    [0, 0, 3.1, 1],
    [2.5, -1.7, 1.15, 0.8],
    [3.2, -0.85, 1.15, 0.85],
    [3.4, 0, 1.15, 0.85],
    [3.2, 0.85, 1.15, 0.85],
    [2.5, 1.7, 1.15, 0.8],
  ],
  back: [
    [-1.6, 0, 2.4, 0.8],
    [0, 0, 3.1, 1],
    [2.6, -1.5, 1.15, 0.8],
    [3.2, -0.5, 1.15, 0.85],
    [3.2, 0.5, 1.15, 0.85],
    [2.6, 1.5, 1.15, 0.8],
  ],
}
/** Leaves lower than this are drawn on the road, under the animals and the streetcar. */
const LOW = 12
const PRINTS = 260,
  FILLS_IN = 75

/**
 * Where the snow has been trodden: a picture of the ground, redrawn from the list of prints as new ones
 * land and old ones fill in. The road shader reads it.
 */
class Trodden {
  constructor(E) {
    this.E = E
    this.map = E.target(1200, 800)
    this.map.world = true
    this.list = []
    this.due = 0
  }
  paw(l, k) {
    const c = Math.cos(l.a),
      s = Math.sin(l.a)
    for (const [f, d, size, deep] of l.front ? PAW.front : PAW.back) this.dent(l.x + (c * f - s * d) * k, l.y + (s * f + c * d) * k, size * k, deep)
  }
  dent(x, y, size, deep) {
    this.list.push({ x, y, s: size * 1.25, deep, t: this.E.t })
    if (this.list.length > PRINTS * 6) this.list.splice(0, 6)
    this.due = 0
  }
  step(dt) {
    this.due -= dt
    if (this.due > 0) return
    this.due = 1
    const { E, map } = this,
      gl = E.gl
    this.list = this.list.filter((p) => E.t - p.t < FILLS_IN)
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.f)
    gl.viewport(0, 0, map.w, map.h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    E.points(
      this.list.map((p) => ({ x: p.x, y: p.y, s: p.s, c: [1, 1, 1, p.deep * (1 - ((E.t - p.t) / FILLS_IN) ** 2)] })),
      map,
    )
  }
  dispose() {
    this.E.free(this.map)
  }
}

/**
 * What falls, for one look. The scene tells it about the street:
 * @param {object} o
 * @param {object} o.D the scene's light, which changes with day and night
 * @param {(x: number, y: number, z: number) => [number, number, number]} o.up a point above the road, on screen
 * @param {(x: number, y: number) => boolean} o.roof is the streetcar over this spot?
 * @param {(x: number, y: number) => number} o.sun how much sun the streetcar lets through to the road here
 * @param {number} o.top the height of its roof
 * @param {(x: number, y: number) => number} o.lamp how much lamp light falls here, and `o.beam` how much headlight
 * @param {(m: Float32Array, colour: number[], alpha: number) => void} o.streaks draw plain ribbons
 * @param {() => { x: number, y: number, v: number }} o.raccoon
 * @param {(x: number, d: number) => [number, number]} o.beside the spot d to the side of the track at x
 * @param {(x: number, y: number) => [number, number] | null} o.wind the push a moving streetcar gives the air here
 */
export function weather(E, look, { D, up, roof, sun, top, lamp, beam, streaks, raccoon, wind, beside }) {
  const falling = Array.from({ length: (look.drops || 0) + (look.flakes || 0) }, () => ({
    x: rnd(-30, W + 30),
    y: rnd(-30, H + 60),
    z: rnd(0, 420),
    k: rnd(0, TAU),
    // most flakes are small, a few are big and clumped
    s: look.flakes ? 0.8 + 1.7 * Math.random() ** 3 : rnd(0.6, 1.5),
  }))
  const trodden = look.snow ? new Trodden(E) : null
  /** Rings where drops have just landed: x, y, age, size on screen. */
  let rings = []
  const pictures = look.leaves ? LEAVES.map((_, k) => E.sprite(leaf(k))) : []
  const newLeaf = (z) => ({
    x: rnd(-20, W + 20),
    y: rnd(-20, H + 20),
    z,
    vx: 0,
    vy: 0,
    a: rnd(0, TAU),
    spin: 0,
    // many small ones, a few as broad as a hand
    s: 7 + 18 * Math.random() ** 1.7,
    squash: rnd(0.7, 1),
    k: aLeaf(),
    p: rnd(0, TAU),
  })
  const leaves = Array.from({ length: look.leaves || 0 }, (_, i) => newLeaf(i < 8 ? rnd(20, 260) : 0))
  // the streetcars have swept half of them into drifts, just clear of their sides
  const drifts = Array.from({ length: look.leaves ? 9 : 0 }, () => [rnd(-10, W + 10), Math.random() < 0.5 ? -75 : 72])
  for (const f of leaves.slice(8 + (leaves.length - 8) / 2)) {
    const [x, d] = drifts[Math.floor(rnd(0, drifts.length))]
    ;[f.x, f.y] = beside(x + rnd(-1, 1) * rnd(8, 46), d + rnd(-1, 1) * rnd(2, 13))
  }
  /** The light on something in the open at (x, y). */
  const lit = (x, y) => {
    const s = 0.6 * lamp(x, y),
      b = beam(x, y) * 0.8
    return [0, 1, 2].map((i) => D.amb[i] + D.sun[i] * s + b)
  }

  const stepLeaf = (f, dt) => {
    const gust = f.z < top ? wind(f.x, f.y) : null
    if (gust) {
      f.vx += gust[0] * dt
      f.vy += gust[1] * dt
      f.spin += rnd(-9, 9) * dt * 6
      if (f.z < LOW - 3) f.z += 40 * dt
    }
    if (f.z > 0) {
      // rocking down: sideways on the swing, slower at each end of it
      const rock = Math.sin(E.t * 2.1 + f.p)
      f.z -= (17 + 13 * Math.abs(Math.cos(E.t * 2.1 + f.p))) * dt
      const [x, y] = [f.x, f.y]
      f.x += (9 + 20 * rock + f.vx) * dt
      f.y += (3 + 11 * Math.cos(E.t * 1.7 + f.p) + f.vy) * dt
      f.a += (0.9 * rock + f.spin) * dt
      // It doesn't drift in through the streetcar's side. If the streetcar runs into it, it's swept up over the roof.
      if (f.z > LOW && f.z < top + 14 && roof(f.x, f.y)) {
        if (roof(x, y)) f.z = Math.min(top + 14, f.z + 420 * dt)
        else [f.x, f.y] = [x, y]
      }
      // never onto the raccoon's face
      const c = raccoon(),
        d = Math.hypot(f.x - c.x, f.y - c.y)
      if (f.z < 90 && d < 74) {
        f.x += (((f.x - c.x) / (d || 1)) * (74 - d) * 1.6 + 4) * dt
        f.y += ((f.y - c.y) / (d || 1)) * (74 - d) * 1.6 * dt
      }
      if (f.z <= 0) f.z = 0
    } else {
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.a += f.spin * dt
    }
    const drag = Math.exp(-dt * (f.z > 0 ? 1.1 : 4))
    f.vx *= drag
    f.vy *= drag
    f.spin *= drag
    if (f.x < -24 || f.x > W + 24 || f.y < -24 || f.y > H + 24) Object.assign(f, newLeaf(rnd(200, 300)))
  }

  /** How flat a leaf looks from above, rocking or lying. */
  const turn = (f) => (f.z > 0 ? 0.45 + 0.5 * Math.abs(Math.sin(E.t * 2.1 + f.p)) : f.squash)
  /** The leaves' shadows, on the road (z = 0) or on the streetcar's roof: whichever the sun meets first. */
  const shadeLeaves = (z) => {
    const shade = []
    for (const f of leaves) {
      if (f.z > 150 || f.z < z) continue
      const x = f.x + 0.6 + 0.62 * (f.z - z),
        y = f.y + 0.8 + 0.71 * (f.z - z)
      if (z ? !roof(x, y) : !sun(x, y)) continue
      const [a, b, k] = up(x, y, z)
      card(shade, a, b, f.a, f.s * k, f.s * turn(f) * k)
    }
    // one leaf's shadow is much like another's
    if (shade.length) E.mesh(new Float32Array(shade), pictures[0], { u_mode: 1, u_col: [0.02, 0.022, 0.03], u_alpha: 0.5, u_lod: 1.6 })
  }
  const drawLeaves = (some) => {
    const flat = LEAVES.map(() => [])
    for (const f of some) {
      const [x, y, k] = up(f.x, f.y, f.z)
      card(flat[f.k], x, y, f.a, f.s * k, f.s * turn(f) * k)
    }
    flat.forEach((m, k) => m.length && E.mesh(new Float32Array(m), pictures[k], { u_bump: 0.6, u_spec: 0.12 }))
  }

  return {
    ground: { u_wet: look.wet || 0, u_snow: look.snow || 0, ...(trodden && { u_trod: trodden.map.t }) },
    leaves,
    trodden,
    step(dt) {
      for (const f of falling) {
        const floor = roof(f.x, f.y) ? top : 0
        f.z -= (look.drops ? 900 : 32 + 13 * f.s) * dt
        if (look.flakes) {
          f.x += (8 + 8 * Math.sin(E.t * 0.9 + f.k)) * dt
          f.y += (4 + 4 * Math.cos(E.t * 0.7 + f.k)) * dt
        }
        if (f.z > floor) continue
        if (look.drops) {
          // a third of them ring the puddles; all of them would be a boil
          if (!floor && f.s > 1.2) E.drop(f.x, f.y, 2.4, -1.5)
          const [x, y] = up(f.x, f.y, floor)
          rings.push([x, y, 0, f.s])
        }
        f.z = 420
        f.x = rnd(-30, W + 30)
        f.y = rnd(-30, H + 60)
      }
      for (const r of rings) r[2] += dt
      rings = rings.filter((r) => r[2] < 0.18)
      for (const f of leaves) stepLeaf(f, dt)
      trodden?.step(dt)
    },
    /** On the road, under everything that walks or runs on it. */
    low() {
      shadeLeaves(0)
      drawLeaves(leaves.filter((f) => f.z < LOW))
    },
    /** On the streetcar, once it is drawn. */
    roof() {
      shadeLeaves(top)
    },
    /** In the air, over everything. */
    high() {
      if (rings.length)
        E.points(
          rings.map(([x, y, t, s]) => {
            const l = lit(x, y)
            return { x, y, s: (1.1 + t * 22) * s, c: [l[0] * 0.75, l[1] * 0.78, l[2] * 0.85, 0.5 * (1 - t / 0.18)] }
          }),
        )
      if (look.drops) {
        const o = [[], [], []]
        for (const f of falling) {
          const a = up(f.x, f.y, f.z),
            b = up(f.x, f.y, Math.max(0, f.z - 24)),
            bright = lamp(f.x, f.y) * D.sun[1] * 0.6 + beam(f.x, f.y)
          streak(o[bright > 0.5 ? 2 : bright > 0.18 ? 1 : 0], a, b, 0.45 + f.z * 0.0011)
        }
        o.forEach((m, i) => {
          const k = [0.05, 0.24, 0.6][i]
          if (m.length) streaks(new Float32Array(m), [D.amb[0] * 0.95 + k, D.amb[1] * 0.98 + k, D.amb[2] + k], 0.27)
        })
      }
      if (look.flakes)
        E.points(
          falling.map((f) => {
            const [x, y, k] = up(f.x, f.y, f.z),
              l = lit(f.x, f.y)
            // the nearest to us are large, soft and faint, like anything too close to focus on; the last of the fall fades into the ground
            const near = clamp((f.z - 300) / 120, 0, 1)
            return {
              x,
              y,
              s: 1.9 * f.s * k * (1 + 0.9 * near),
              c: [0.1 + l[0] * 1.15, 0.11 + l[1] * 1.15, 0.12 + l[2] * 1.15, (0.9 - 0.45 * near) * Math.min(1, f.z / 14)],
            }
          }),
        )
      drawLeaves(leaves.filter((f) => f.z >= LOW))
    },
    dispose() {
      trodden?.dispose()
    },
  }
}
