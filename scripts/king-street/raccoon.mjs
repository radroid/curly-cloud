// The raccoon. One unit is about 0.85 cm: 40 at the nose, -58 at the tip of the tail, 31 at the top of the rump.
import { model, noise, fbm, ss, mix, clamp } from './sdf.mjs'
const C = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
const GREY = [0.165, 0.148, 0.126],
  DARK = [0.026, 0.0225, 0.021],
  PALE = [0.47, 0.425, 0.355],
  WHITE = [0.72, 0.68, 0.6],
  BLACK = [0.012, 0.0105, 0.0105],
  TAN = [0.4, 0.31, 0.21],
  SKIN = [0.03, 0.026, 0.026]
const dn = (v) => {
  const l = Math.hypot(...v) || 1
  return v.map((q) => q / l)
}
const inEll = (p, c, r) => Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2])
function headPaint(p, n, tag) {
  const [x, y, z] = p,
    a = Math.abs(y),
    nz = noise(x * 1.1, y * 1.1, z * 1.1),
    nz2 = noise(x * 0.5 + 9, y * 0.5, z * 0.5)
  if (tag === 'eye') return { c: [0.007, 0.0045, 0.0035], gloss: 0.5 }
  if (tag === 'nose') return { c: [0.009, 0.008, 0.008], gloss: 0.42 }
  if (tag === 'mouth') return { c: [0.25, 0.06, 0.06], gloss: 0.5 }
  const dir = dn([-1, y * 0.09, (z - 20) * 0.05 - 0.05])
  if (tag === 'ear') {
    // pale rim, grey-brown back, dark hollow
    const o = Math.hypot((a - 6.6) / 2.6, (z - 28.2) / 3.4),
      rim = ss(0.62, 0.95, o),
      front = n[0] > 0.1
    return {
      c: C(front ? [0.13, 0.1, 0.085] : [0.06, 0.05, 0.043], [0.62, 0.56, 0.47], rim * (front ? 1 : 0.75)),
      fur: 0.2 + 0.08 * nz,
      dir: [-0.3, y * 0.1, 0.8],
    }
  }
  // the crown is grizzled grey, darker to the middle and back
  let c = C(C(GREY, PALE, 0.15 + 0.4 * nz2), DARK, ss(5, 0.4, a) * 0.5 + 0.2 * ss(27, 20, x) + 0.4 * nz * nz)
  let fur = mix(0.34, 0.16, ss(27, 34, x))
  // cheeks and throat: pale, long ruff
  const cheek = ss(4.2, 6.6, a) * ss(24.5, 20.5, z)
  c = C(c, C(PALE, GREY, 0.3 * nz), cheek * 0.85)
  fur += cheek * 0.42 * ss(33, 27, x)
  c = C(c, C(PALE, GREY, 0.25 + 0.3 * nz), ss(18.2, 16.6, z) * ss(35, 31, x))
  // white brow bar: from beside the nose bridge, over the eye, out and down behind the mask
  const by = 24.3 - ss(2.5, 7.4, a) * 3.0,
    brow = ss(1.15, 1.6, a) * ss(1.7, 0.75, Math.abs(z - by - 0.4)) * ss(24.6, 27, x + (a > 5 ? 2.5 : 0))
  c = C(c, WHITE, brow * 0.95)
  // the mask: a black patch round the eye sweeping back and down over the cheek
  const m1 = inEll(p, [33, y < 0 ? -3.6 : 3.6, 22], [3.9, 2.9, 2.35]),
    m2 = inEll(p, [28.4, y < 0 ? -6.8 : 6.8, 20.2], [4.5, 3.4, 2.05])
  const mask = ss(1.1, 0.88, Math.min(m1, m2 * 1.02))
  c = C(c, BLACK, mask)
  fur = mix(fur, 0.15, mask * 0.7)
  // muzzle: white sides, a dark stripe along the top that runs up the forehead
  const mz = ss(32.8, 34.4, x) * ss(0.9, 1.5, a + (20.6 - z) * 0.9)
  c = C(c, C(WHITE, PALE, 0.35 * nz), mz * (1 - mask * 0.6))
  if (x > 33) fur = mix(fur, 0.05, ss(33, 36, x))
  const top = ss(1.35, 0.7, a) * ss(19.6, 20.4, z + (x > 36 ? 1 : 0)) * ss(23, 26, x)
  c = C(c, C(BLACK, DARK, 0.4), top * 0.92)
  if (x > 37.2) c = C(c, [0.08, 0.06, 0.055], ss(37.2, 38.4, x) * 0.7)
  return { c, fur, dir: cheek > 0.3 ? dn([-0.9, Math.sign(y) * 0.45, -0.35]) : dir, gloss: 0.22 }
}
const m = model({
  fur: 4.4,
  soft: 2.6,
  ao: 1.7,
  paint(p, n, tag, group) {
    const [x, y, z] = p,
      a = Math.abs(y),
      nz = noise(x * 0.75, y * 0.75, z * 0.75),
      big = fbm(x * 0.16, y * 0.16, z * 0.16)
    if (tag.startsWith('hd') || ['eye', 'nose', 'mouth', 'ear'].includes(tag)) return headPaint(p, n, tag)
    if (tag === 'claw') return { c: [0.02, 0.017, 0.015], gloss: 0.55 }
    if (tag === 'skin') return { c: C(SKIN, [0.075, 0.062, 0.06], nz * 0.7 + (n[2] < -0.4 ? 0.25 : 0)), gloss: 0.3 }
    if (tag === 'tail') {
      // five dark rings and a dark tip on tan
      const s = (-27 - x) / 30.5 + 0.012 * (big - 0.5) * 4,
        q = (s * 5.4 + 0.4) % 1,
        ring = Math.max(ss(0.38, 0.48, q) * ss(1.02, 0.93, q), ss(0.9, 0.95, s)) * ss(-0.02, 0.04, s)
      const c = C(C(TAN, GREY, 0.3 + 0.35 * nz), C(DARK, BLACK, 0.4), ring * 0.97)
      return { c: C(c, GREY, ss(0.08, -0.05, s) * 0.8), fur: mix(0.8, 0.95, ss(0.1, 0.7, s)), dir: [-1, 0, -0.2 + 0.25 * n[2]], gloss: 0.2 }
    }
    if (tag === 'limb') {
      const low = ss(8.5, 3.5, z)
      const c = C(C(GREY, PALE, 0.1 + 0.3 * nz * nz), DARK, 0.28 + 0.2 * nz + low * (x < -8 ? 0.3 : 0.5))
      return { c, fur: mix(0.8, 0.1, ss(12, 3.6, z)), dir: [-0.35, Math.sign(y) * 0.1, -1], gloss: 0.18 }
    }
    // trunk: salt and pepper, a darker saddle along the back, tan underfur at the shoulder, pale brown belly
    const back = ss(23, 30, z) * ss(8, 1, a),
      low = ss(17, 11.5, z)
    let c = C(GREY, PALE, 0.1 + 0.4 * nz * nz + 0.16 * big)
    c = C(c, DARK, 0.24 + back * 0.42 + 0.34 * ss(0.4, 0.75, noise(x * 0.95 + 40, y * 1.05, z * 1.05)))
    c = C(c, [0.3, 0.2, 0.11], ss(0.52, 0.75, big) * 0.35 * (1 - back))
    c = C(c, C(PALE, [0.36, 0.27, 0.17], 0.5), low * 0.7)
    if (x > 14) c = C(c, PALE, ss(14, 20, x) * ss(22, 17, z) * 0.6)
    return { c, fur: mix(1, 0.6, ss(10, 20, x)) * (0.86 + 0.28 * nz), dir: dn([-1, y * 0.035, -0.25 - 0.8 * low]), gloss: 0.2 }
  },
})
m.bone('hip', null, [-15, 0, 19])
  .bone('spine', 'hip', [-5, 0, 21])
  .bone('chest', 'spine', [6, 0, 19.5])
  .bone('neck', 'chest', [16, 0, 20.5])
  .bone('head', 'neck', [23, 0, 21.5])
  .bone('jaw', 'head', [28, 0, 18.4])
for (const [s, k] of [
  ['L', -1],
  ['R', 1],
])
  m.bone('cheek' + s, 'head', [28.6, 4.4 * k, 18.6])
    .bone('ear' + s, 'head', [25.6, 5.6 * k, 25.4])
    .bone('eye' + s, 'head', [33, 2.9 * k, 22.6])
m.bone('tail1', 'hip', [-26, 0, 18.5])
  .bone('tail2', 'tail1', [-33, 0, 17])
  .bone('tail3', 'tail2', [-39.5, 0, 15.6])
  .bone('tail4', 'tail3', [-46, 0, 14.2])
  .bone('tail5', 'tail4', [-52, 0, 13])
for (const [s, k] of [
  ['L', -1],
  ['R', 1],
]) {
  m.bone('arm' + s, 'chest', [12, 5 * k, 18.5])
    .bone('fore' + s, 'arm' + s, [6.6, 6.4 * k, 10.8])
    .bone('hand' + s, 'fore' + s, [10.4, 6.6 * k, 2.3])
    .bone('fa1' + s, 'hand' + s, [13.7, 5.9 * k, 1.35])
    .bone('fa2' + s, 'fa1' + s, [15.9, 5.7 * k, 1.1])
    .bone('fb1' + s, 'hand' + s, [13.4, 7.7 * k, 1.35])
    .bone('fb2' + s, 'fb1' + s, [15.4, 8.3 * k, 1.1])
    .bone('th' + s, 'hand' + s, [11.5, 5.2 * k, 1.5])
    .bone('leg' + s, 'hip', [-15.5, 6 * k, 16.5])
    .bone('shin' + s, 'leg' + s, [-9.6, 8 * k, 9.8])
    .bone('foot' + s, 'shin' + s, [-19, 8.2 * k, 3.4])
    .bone('toe' + s, 'foot' + s, [-11.4, 8.7 * k, 1.2])
}
// trunk
m.part({ h: 1.66, k: 6 }, (s) => {
  s.ell('hip', [-16.5, 0, 19.6], [11.5, 9, 10.4], { tag: 'body' })
    .ell('spine', [-5, 0, 19], [13, 9.3, 9.4], { tag: 'body' })
    .ell('chest', [7.5, 0, 18], [11, 7.6, 8.2], { tag: 'body' })
    .cone('neck', [14, 0, 20], [23, 0, 21], 6.8, 5.6, { tag: 'body', k: 5 })
  s.both((q, k) =>
    s
      .ell('leg' + q, [-14, 6.4 * k, 14], [7.4, 4, 7.4], { tag: 'body', yaw: 0.12 * k, k: 5 })
      .ell('arm' + q, [10.6, 5 * k, 16], [4.4, 3, 5.4], { tag: 'body', k: 4 }),
  )
})
m.part({ h: 1.45, k: 3 }, (s) => {
  s.cone('hip', [-22, 0, 19.4], [-26, 0, 18.5], 4.6, 3.4, { tag: 'tail' })
    .cone('tail1', [-26, 0, 18.5], [-33, 0, 17], 3.3, 3.5, { tag: 'tail' })
    .cone('tail2', [-33, 0, 17], [-39.5, 0, 15.6], 3.5, 3.6, { tag: 'tail' })
    .cone('tail3', [-39.5, 0, 15.6], [-46, 0, 14.2], 3.6, 3.4, { tag: 'tail' })
    .cone('tail4', [-46, 0, 14.2], [-52, 0, 13], 3.4, 2.9, { tag: 'tail' })
    .cone('tail5', [-52, 0, 13], [-55.6, 0, 12.4], 2.9, 1.5, { tag: 'tail' })
})
// limbs down to the wrists and ankles
for (const [q, k] of [
  ['L', -1],
  ['R', 1],
]) {
  m.part({ h: 1, k: 2 }, (s) =>
    s
      .cone('arm' + q, [11, 5.3 * k, 17], [6.6, 6.4 * k, 10.8], 3.3, 2.3, { tag: 'limb' })
      .cone('fore' + q, [6.6, 6.4 * k, 10.8], [10.2, 6.6 * k, 2.8], 2.3, 1.2, { tag: 'limb' }),
  )
  m.part({ h: 1.05, k: 2 }, (s) =>
    s
      .cone('leg' + q, [-14.5, 6.8 * k, 14], [-9.8, 7.8 * k, 10.2], 3.9, 2.9, { tag: 'limb' })
      .cone('shin' + q, [-9.8, 8 * k, 10], [-18.6, 8.2 * k, 3.8], 3.1, 1.55, { tag: 'limb' }),
  )
  // hand: a slim palm, four long fingers spread like a child's, and a thumb
  m.part({ h: 0.4, k: 0.7 }, (s) => {
    s.cone('hand' + q, [10.2, 6.6 * k, 2.7], [11.6, 6.6 * k, 1.7], 1.15, 1.05, { tag: 'skin', k: 1.2 }).ell(
      'hand' + q,
      [12.3, 6.65 * k, 1.35],
      [1.9, 1.65, 0.75],
      { tag: 'skin', k: 1 },
    )
    const F = [
      ['fa', 5.7, 5.0, 4.5, 17.5],
      ['fa', 6.3, 6.2, 6.1, 18.5],
      ['fb', 7.0, 7.5, 7.8, 18.3],
      ['fb', 7.6, 8.7, 9.4, 17],
    ]
    for (const [b, y0, y1, y2, x2] of F) {
      const x1 = mix(13.5, x2, 0.45)
      s.cone(b + '1' + q, [13.3, y0 * k, 1.35], [x1, y1 * k, 1.25], 0.6, 0.5, { tag: 'skin', k: 0.5 })
        .cone(b + '2' + q, [x1, y1 * k, 1.25], [x2 - 0.6, y2 * k, 0.75], 0.5, 0.42, { tag: 'skin', k: 0.3 })
        .cone(b + '2' + q, [x2 - 0.6, y2 * k, 0.8], [x2 + 0.35, y2 * k, 0.45], 0.34, 0.14, { tag: 'claw', k: 0.15 })
    }
    s.cone('th' + q, [11.5, 5.4 * k, 1.35], [13.4, 3.9 * k, 0.95], 0.6, 0.42, { tag: 'skin', k: 0.5 }).cone(
      'th' + q,
      [13.4, 3.9 * k, 0.95],
      [14.1, 3.5 * k, 0.6],
      0.32,
      0.15,
      { tag: 'claw', k: 0.15 },
    )
  })
  // hind foot: long and flat, heel to toe on the ground
  m.part({ h: 0.52, k: 1.2 }, (s) => {
    s.cone('foot' + q, [-19, 8.2 * k, 3.4], [-19.6, 8.2 * k, 1.7], 1.5, 1.35, { tag: 'skin' })
      .cone('foot' + q, [-19.4, 8.2 * k, 1.5], [-11.8, 8.7 * k, 1.3], 1.4, 1.6, { tag: 'skin' })
      .fn('foot' + q, [-15, 8.4 * k, -1.6], 6, (x, y, z) => z - 0.12, { sub: false, k: 0, s: 99 })
    s.prims.pop()
    for (const [y0, y1, x2] of [
      [7.2, 6.3, -7.7],
      [8, 7.6, -6.8],
      [8.8, 9, -6.7],
      [9.6, 10.4, -7.4],
      [10, 11.5, -8.9],
    ])
      s.cone('toe' + q, [-11.6, y0 * k, 1.2], [x2 - 0.6, y1 * k, 0.75], 0.72, 0.5, { tag: 'skin', k: 0.5 }).cone(
        'toe' + q,
        [x2 - 0.6, y1 * k, 0.8],
        [x2 + 0.5, y1 * k, 0.4],
        0.36,
        0.14,
        { tag: 'claw', k: 0.15 },
      )
  })
}
// head
m.part({ h: 0.76, k: 2.6 }, (s) => {
  s.ell('head', [26, 0, 22.2], [6.6, 5.9, 5.5], { tag: 'hd' })
    .cone('head', [21, 0, 21], [25, 0, 21.4], 5.2, 5.4, { tag: 'hd', k: 3 })
    .ell('head', [30, 0, 21.8], [4.6, 4.1, 3.9], { tag: 'hd' })
  s.both((q, k) => s.ell('cheek' + q, [27.6, 4.3 * k, 19], [4.6, 3.3, 3.9], { tag: 'hd', k: 2.6 }))
  s.cone('head', [32, 0, 20.4], [37.5, 0, 19.4], 3, 1.62, { tag: 'hdmz', k: 2 }).both((q, k) =>
    s.ell('head', [35.8, 1.05 * k, 18.6], [2.4, 1.15, 1.2], { tag: 'hdmz', k: 0.9 }),
  )
  s.ell('head', [34, 0, 16.6], [5.4, 3.4, 1.5], { sub: true, k: 0.5 }) // room for the jaw
})
m.part({ h: 0.42, k: 0.4 }, (s) =>
  s.ell('head', [38.15, 0, 20.15], [1.15, 1.3, 0.9], { tag: 'nose' }).ell('head', [38, 0, 19.3], [0.85, 0.5, 0.8], { tag: 'nose' }),
)
for (const [q, k] of [
  ['L', -1],
  ['R', 1],
])
  m.part({ h: 0.42, k: 0.2 }, (s) => s.ell('eye' + q, [33.25, 3.0 * k, 22.7], [1.1, 1.05, 1.05], { tag: 'eye' }))
for (const [q, k] of [
  ['L', -1],
  ['R', 1],
])
  m.part({ h: 0.6, k: 0.8 }, (s) =>
    s
      .ell('ear' + q, [25.4, 6.4 * k, 27.4], [1.2, 2.55, 3.4], { tag: 'ear', roll: -0.42 * k, yaw: 0.35 * k })
      .ell('ear' + q, [27, 6.9 * k, 28], [1.7, 1.75, 2.7], { sub: true, k: 0.5, roll: -0.42 * k, yaw: 0.35 * k }),
  )
m.part({ h: 0.5, k: 1 }, (s) =>
  s.cone('jaw', [28, 0, 17.4], [35.6, 0, 17.55], 2.5, 0.95, { tag: 'hdjaw' }).ell('jaw', [32.8, 0, 18.05], [3.2, 0.85, 0.5], { tag: 'mouth', k: 0.2 }),
)
export default m
