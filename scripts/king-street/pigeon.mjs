// City pigeons, in five kinds on one mesh. One unit is a centimetre: 15.6 at the tip of the bill, -20 at the end of the tail, feet on z = 0.
// Groups: body (with tail, head and legs), fold (both wings folded) and wing (the right wing open; the left is its mirror image).
import { model, noise, fbm, ss, mix, clamp } from './sdf.mjs'
const C = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
const BLACK = [0.014, 0.014, 0.019],
  WHITE = [0.74, 0.74, 0.73],
  PINK = [0.5, 0.055, 0.075]
// Pairs run from the main colour to the one it is flecked with. neck: low on the neck, then high.
const BLUE = {
  wing: [
    [0.44, 0.46, 0.51],
    [0.33, 0.35, 0.4],
  ],
  bar: BLACK,
  flight: [
    [0.07, 0.074, 0.09],
    [0.14, 0.147, 0.172],
  ],
  hand: [0.25, 0.265, 0.305],
  under: [0.58, 0.59, 0.61],
  back: [0.33, 0.35, 0.395],
  body: [0.17, 0.185, 0.225],
  rump: WHITE,
  tail: [0.2, 0.215, 0.255],
  band: BLACK,
  head: [0.075, 0.09, 0.125],
  neck: [
    [0.13, 0.03, 0.125],
    [0.015, 0.135, 0.08],
  ],
  eye: [0.78, 0.17, 0.015],
  beak: [0.055, 0.05, 0.055],
}
const DARK = {
  ...BLUE,
  wing: [
    [0.019, 0.021, 0.031],
    [0.036, 0.039, 0.056],
  ],
  flight: [
    [0.014, 0.015, 0.022],
    [0.031, 0.033, 0.046],
  ],
  hand: [0.026, 0.028, 0.039],
  under: [0.1, 0.1, 0.115],
  back: [0.02, 0.022, 0.032],
  body: [0.024, 0.024, 0.031],
  rump: [0.026, 0.026, 0.033],
  tail: [0.021, 0.023, 0.033],
  head: [0.024, 0.026, 0.034],
  neck: [
    [0.17, 0.022, 0.16],
    [0.01, 0.17, 0.075],
  ],
  eye: [0.8, 0.12, 0.012],
  beak: [0.02, 0.019, 0.021],
}
const KINDS = {
  // blue-bar: pale grey, two black wing bars, white rump, dark band on the tail
  bar: BLUE,
  // checker: the same bird with a dark wing, flecked pale
  check: {
    ...BLUE,
    wing: [
      [0.034, 0.036, 0.047],
      [0.055, 0.059, 0.074],
    ],
    fleck: [0.5, 0.52, 0.56],
    back: [0.07, 0.075, 0.093],
    body: [0.105, 0.114, 0.14],
  },
  // spread: black all over, so the neck shines the more
  spread: DARK,
  // ash-red: brick where a blue-bar is black, and no band on a pale tail
  red: {
    wing: [
      [0.56, 0.47, 0.43],
      [0.5, 0.36, 0.31],
    ],
    bar: [0.2, 0.042, 0.024],
    flight: [
      [0.5, 0.42, 0.38],
      [0.4, 0.27, 0.215],
    ],
    hand: [0.52, 0.42, 0.375],
    under: [0.68, 0.64, 0.61],
    back: [0.42, 0.28, 0.25],
    body: [0.3, 0.16, 0.135],
    rump: [0.68, 0.64, 0.61],
    tail: [0.62, 0.57, 0.54],
    head: [0.17, 0.07, 0.058],
    neck: [
      [0.2, 0.035, 0.07],
      [0.17, 0.055, 0.045],
    ],
    eye: [0.8, 0.25, 0.02],
    beak: [0.3, 0.2, 0.165],
  },
  // pied: white patches over a black bird
  pied: { ...DARK, white: true, eye: [0.035, 0.012, 0.008], beak: [0.52, 0.31, 0.26] },
}
// Where the pied bird is still dark: [x, y, z, radius], on the body and folded wings, then on the open wing.
const PATCHES = [
    [2.6, -4, 15, 3.6],
    [-1.6, -4.8, 14.4, 2.5],
    [-4.8, 3.4, 15, 1.7],
    [7.2, 1.6, 14.6, 3.9],
    [9.4, 0.2, 21.8, 1.9],
  ],
  WING_PATCHES = [
    [4.4, 6, 14.8, 3],
    [2.2, 9.6, 14.8, 2.3],
    [-3.4, 13, 14.8, 1.6],
  ]
/** How white the pied bird is here, 0..1. */
function white([x, y, z], tag) {
  const rag = (fbm(x * 0.5, y * 0.5, z * 0.5) - 0.5) * 4.4
  if (tag === 'tail') return ss(1.5, 1.9, Math.abs(y) + rag * 0.1)
  let w = 1
  for (const [a, b, c, r] of tag === 'wing' ? WING_PATCHES : PATCHES) w = Math.min(w, ss(-0.45, 0.45, Math.hypot(x - a, y - b, z - c) - r + rag))
  return w
}
/** The checker's pale flecks, 0..1, in staggered rows: u runs back along the wing and w across it, both counted in flecks. */
function fleck(u, w) {
  const row = Math.floor(u)
  return ss(0.38, 0.23, Math.hypot(u - row - 0.5, ((w + (row & 1 ? 0.5 : 0)) % 1) - 0.5))
}
/** Leading and trailing edge of the open wing, x at distance y from the middle of the back. */
const lead = (y) => (y < 14 ? mix(4.6, 8.2, ss(3, 14, y)) : 8.2 - 11 * ((y - 14) / 19) ** 1.9),
  trail = (y) => (y < 15 ? mix(-9.4, -8, ss(4, 15, y)) : mix(-8, -5.2, ((y - 15) / 18) ** 1.2))
const m = model({
  fur: 0.75,
  soft: 1.7,
  ao: 1,
  kinds: Object.keys(KINDS),
  paint(p, n, tag, group, kind) {
    const K = KINDS[kind],
      o = coat(p, n, tag, K)
    if (K.white && !['eye', 'beak', 'cere', 'foot'].includes(tag))
      o.c = C(o.c, C(WHITE, [0.6, 0.6, 0.61], 0.5 * noise(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8)), white(p, tag))
    return o
  },
  shape,
})
function coat(p, n, tag, K) {
  const [x, y, z] = p,
    a = Math.abs(y),
    nz = noise(x * 1.1, y * 1.1, z * 1.1),
    big = fbm(x * 0.35, y * 0.35, z * 0.35)
  if (tag === 'eye') return { c: Math.hypot(x - 11.95, z - 20.25) < 0.27 ? [0.004, 0.003, 0.003] : K.eye, gloss: 0.55 }
  if (tag === 'beak') return { c: C(K.beak, [0.03, 0.028, 0.03], 0.7 * ss(14, 15.4, x)), gloss: 0.4 }
  if (tag === 'cere') return { c: [0.72, 0.68, 0.66], gloss: 0.12 }
  if (tag === 'foot') return { c: C(PINK, [0.3, 0.03, 0.04], nz * 0.7), gloss: 0.3 }
  if (tag === 'head') return { c: C(K.head, K.body, nz * 0.3), fur: 0.16, dir: [-1, 0, 0], gloss: 0.25 }
  if (tag === 'tail') {
    const e = -x + 0.12 * a
    let c = C(K.tail, K.body, nz * 0.3)
    if (K.band) c = C(c, K.band, ss(16.2, 16.9, e) * ss(19.7, 19.3, e))
    return { c: C(c, K.body, Math.abs(((y * 0.9 + 9) % 1) - 0.5) > 0.4 ? 0.3 : 0), fur: 0.1, dir: [-1, 0, 0], gloss: 0.2 }
  }
  if (tag === 'fold') {
    // the shield, two bars slanting down and back, then the flight feathers crossed over the rump
    const v = 0.55 * (z - 13) - x
    let c = C(...K.wing, 0.5 * nz + 0.2 * ss(14, 16.5, z))
    if (K.fleck) c = C(c, K.fleck, fleck((v + 20) / 2.5, (a - z) * 0.3 + 12) * ss(9.6, 8.6, v))
    const b1 = ss(3.3, 3.8, v) * ss(5.5, 5, v),
      b2 = ss(6.6, 7.1, v) * ss(9.1, 8.6, v)
    if (!K.fleck) c = C(c, K.bar, Math.max(b1 * ss(16.4, 15.6, z), b2))
    c = C(c, C(...K.flight, nz), ss(9.4, 10.4, v))
    return { c, fur: 0.16, dir: [-1, 0, -0.15], gloss: 0.18 }
  }
  if (tag === 'wing') {
    const v = clamp((lead(y) - x) / (lead(y) - trail(y))),
      q = y < 14.5 ? (y * 0.72) % 1 : (((Math.atan2(x + 9, y - 6) * 11) % 1) + 1) % 1,
      vane = ss(0.36, 0.5, Math.abs(q - 0.5)),
      tip = ss(17, 31, y + 5 * v)
    if (n[2] < -0.2) return { c: C(K.under, K.flight[1], ss(0.78, 1, v) * 0.6 + tip * 0.5), fur: 0.1, dir: [-1, 0.2, 0], gloss: 0.12 }
    let c = C(...K.wing, 0.5 * nz)
    if (K.fleck) c = C(c, K.fleck, fleck((lead(y) - x) / 3, y / 3) * ss(0.72, 0.62, v) * ss(16, 14, y))
    const b1 = ss(0.4, 0.44, v) * ss(0.55, 0.51, v) * ss(13, 11, y),
      b2 = ss(0.66, 0.7, v) * ss(0.85, 0.81, v) * ss(17.5, 15.5, y)
    c = C(c, C(K.hand, K.flight[0], tip), ss(13, 17, y) * ss(0.1, 0.35, v + 0.3 * tip))
    if (!K.fleck) c = C(c, K.bar, Math.max(b1, b2))
    c = C(c, C(...K.flight, nz), ss(0.87, 0.95, v))
    c = C(c, K.flight[0], vane * 0.4 * ss(0.45, 0.8, v))
    return { c, fur: 0.1, dir: [-1, 0.3, 0], gloss: 0.2 }
  }
  if (tag === 'thigh') return { c: C(K.body, K.back, 0.3 * nz), fur: 0.5 * ss(5.2, 7, z), dir: [-0.4, 0, -1], gloss: 0.1 }
  // trunk and neck: the neck shot with green above and purple below, a pale rump
  let c = C(K.body, K.back, ss(11.5, 14, z) * ss(5.5, 3.5, x) + 0.25 * nz + 0.15 * big)
  const up = (x - 6) * 0.42 + (z - 13) * 0.9 // how far up the neck
  const nk = ss(-1.2, 1.2, up) * ss(3, 5, x),
    sheen = clamp(ss(1, 3.6, up) + (nz - 0.5) * 0.5 + (big - 0.5) * 0.6)
  c = C(c, C(...K.neck, sheen), nk * 0.92)
  c = C(c, K.head, ss(4.6, 6.2, up) * nk)
  c = C(c, K.rump, 0.95 * ss(-4.4, -5.4, x) * ss(-11.6, -10.6, x) * ss(12.4, 13.4, z))
  c = C(c, K.tail, ss(-10.6, -11.6, x))
  return { c, fur: mix(0.55, 0.3, nk), dir: [-1, 0, -0.35], gloss: mix(0.16, 0.85, nk) }
}
/** How a kind's build differs from the blue-bar's: how far the point p moves. */
function shape([x, y, z], tag, kind) {
  const trunk = tag === 'body' || tag === 'fold' || tag === 'thigh'
  if (kind === 'check' && tag !== 'wing') {
    // a cock, stout, with his neck puffed out
    const t = clamp((x - 4.4 + (z - 11.8)) / 7.4), // up the middle of the neck, from the chest to the head
      puff = tag === 'body' ? Math.sin(Math.PI * t ** 0.8) * 0.2 : 0
    return [puff * (x - 4.4 - 5 * t), y * (puff + (trunk ? 0.09 : 0)), puff * (z - 11.8 - 6 * t)]
  }
  // young and slim
  if (kind === 'spread' && trunk) return [0, y * -0.12, (z - 12) * -0.06]
  if (kind === 'spread' && tag === 'tail') return [0, y * -0.16, 0]
  // long in the tail, with one outer feather still growing back
  if (kind === 'red' && tag === 'tail') {
    const back = Math.max(0, -11 - x)
    return [y > 1.7 ? back * 0.42 : back * -0.13, 0, 0]
  }
  if (kind === 'red' && tag === 'wing') return [0, 0.045 * Math.max(0, y - 14), 0]
  // some fancy breed in the family: a crest at the back of the head, and a wide tail
  if (kind === 'pied' && tag === 'tail') return [0, y * 0.045 * Math.max(0, -11 - x), 0]
  if (kind === 'pied' && tag === 'head') {
    const up = ss(10.4, 8.9, x) * ss(19.4, 20.6, z)
    return [up * -1.3, y * up * 0.35, up * 1.1]
  }
  return [0, 0, 0]
}
m.bone('body', null, [0, 0, 11.5])
  .bone('neck1', 'body', [5.6, 0, 13])
  .bone('neck2', 'neck1', [8.4, 0, 15.9])
  .bone('head', 'neck2', [10.1, 0, 19.2])
  .bone('tail', 'body', [-9.6, 0, 12.5])
  .bone('tailL', 'tail', [-9.8, -0.6, 12.5])
  .bone('tailR', 'tail', [-9.8, 0.6, 12.5])
  .bone('wing', 'body', [2.6, 3.4, 14.4])
  .bone('hand', 'wing', [5.4, 14, 14.4])
for (const [q, k] of [
  ['L', -1],
  ['R', 1],
])
  m.bone('leg' + q, 'body', [0.2, 2.5 * k, 8.8])
    .bone('tars' + q, 'leg' + q, [-1.7, 2.7 * k, 5])
    .bone('foot' + q, 'tars' + q, [0.3, 2.7 * k, 0.8])
m.part({ h: 1.72, k: 3 }, (s) => {
  s.ell('body', [-0.8, 0, 11.1], [9, 5, 4.7], { tag: 'body' })
    .ell('body', [4.2, 0, 11.4], [5, 4.8, 4.9], { tag: 'body' })
    .cone('body', [-6, 0, 11.8], [-11.4, 0, 12.4], 3.5, 1.6, { tag: 'body' })
  s.cone('neck1', [5.6, 0, 13], [8.4, 0, 15.9], 3.9, 2.9, { tag: 'body', k: 2.5 }).cone('neck2', [8.4, 0, 15.9], [10.1, 0, 18.8], 2.9, 2.15, {
    tag: 'body',
    k: 2,
  })
})
m.part({ h: 0.8, k: 0.9 }, (s) =>
  s
    .ell('head', [11, 0, 19.9], [2.75, 2.1, 2.05], { tag: 'head' })
    .cone('head', [12.8, 0, 19.75], [15.3, 0, 19.05], 0.8, 0.3, { tag: 'beak', k: 0.5 })
    .ell('head', [13.5, 0, 20.12], [0.65, 0.6, 0.42], { tag: 'cere', k: 0.3 }),
)
for (const k of [-1, 1]) m.part({ h: 0.46, k: 0.1 }, (s) => s.ell('head', [11.95, 1.8 * k, 20.25], [0.56, 0.42, 0.56], { tag: 'eye' }))
m.part({ h: 1.2, k: 0.6 }, (s) =>
  s
    .box('tail', [-14.8, 0, 12.5], [5.4, 1.1, 0.68], 0.3, { tag: 'tail' })
    .box('tailL', [-14.7, -1.7, 12.4], [5.2, 1.2, 0.66], 0.3, { tag: 'tail', yaw: 0.05 })
    .box('tailR', [-14.7, 1.7, 12.4], [5.2, 1.2, 0.66], 0.3, { tag: 'tail', yaw: -0.05 }),
)
for (const [q, k] of [
  ['L', -1],
  ['R', 1],
])
  m.part({ h: 0.66, k: 0.5 }, (s) => {
    s.cone('leg' + q, [0.1, 2.5 * k, 8.6], [-1.5, 2.7 * k, 5.2], 1.75, 0.75, { tag: 'thigh' }).cone(
      'tars' + q,
      [-1.7, 2.7 * k, 5],
      [0.3, 2.7 * k, 0.9],
      0.52,
      0.5,
      { tag: 'foot' },
    )
    for (const [x, y] of [
      [3.6, 1.2],
      [4.2, 2.8],
      [3.4, 4.3],
      [-1.8, 2.4],
    ])
      s.cone('foot' + q, [0.3, 2.7 * k, 0.6], [x, y * k, 0.42], 0.5, 0.44, { tag: 'foot', k: 0.4 })
  })
for (const k of [-1, 1])
  m.part({ h: 1.08, k: 1.8, group: 'fold' }, (s) =>
    s
      .ell('body', [-1.6, 3.2 * k, 13], [8.4, 2.1, 4.1], { tag: 'fold', roll: 0.66 * k })
      .cone('body', [-5, 2.0 * k, 14.3], [-13.5, 0.85 * k, 13.9], 2.15, 1.0, { tag: 'fold' })
      .cone('body', [-13, 0.95 * k, 13.9], [-17, 0.7 * k, 13.4], 1, 0.55, { tag: 'fold' }),
  )
// The arm and the hand meet at y = 14: h must put no grid line there, or the join opens into a crack.
m.part({ h: 1.17, k: 1, group: 'wing' }, (s) => {
  const d = (x, y, z) => {
    const tip = y > 15 ? 1.5 * Math.abs(Math.sin((y - 15) * 0.62)) : 0.4 * Math.abs(Math.sin(y * 0.9)),
      v = clamp((lead(y) - x) / (lead(y) - trail(y))),
      zc = 14.4 + 0.9 * Math.sin(Math.PI * Math.min(1, v * 1.2)) - 0.4 * v - 0.018 * Math.max(0, y - 16) ** 1.4
    return Math.max((x - lead(y)) * 0.8, (trail(y) + tip - x) * 0.85, y - 32.6, 2.4 - y, Math.abs(z - zc) - 0.92)
  }
  s.fn('wing', [0, 8.4, 14.4], 16, (x, y, z) => Math.max(d(x, y, z), y - 14), { tag: 'wing' }).fn(
    'hand',
    [0, 22.5, 14.4],
    16,
    (x, y, z) => Math.max(d(x, y, z), 14 - y),
    { tag: 'wing', k: 0 },
  )
})
export default m
