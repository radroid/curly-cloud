// A city pigeon (blue-bar). One unit is a centimetre: 15.6 at the tip of the bill, -20 at the end of the tail, feet on z = 0.
// Groups: body (with tail, head and legs), fold (both wings folded) and wing (the right wing open; the left is its mirror image).
import { model, noise, fbm, ss, mix, clamp } from './sdf.mjs'
const C = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
const ASH = [0.36, 0.375, 0.42],
  SLATE = [0.145, 0.16, 0.2],
  HEAD = [0.07, 0.085, 0.12],
  GREEN = [0.018, 0.115, 0.075],
  PURPLE = [0.115, 0.03, 0.115],
  BLACK = [0.016, 0.016, 0.022],
  DARK = [0.05, 0.053, 0.065],
  WHITE = [0.68, 0.69, 0.7],
  PINK = [0.5, 0.055, 0.075]
/** Leading and trailing edge of the open wing, x at distance y from the middle of the back. */
const lead = (y) => (y < 14 ? mix(4.6, 8.2, ss(3, 14, y)) : 8.2 - 11 * ((y - 14) / 19) ** 1.9),
  trail = (y) => (y < 15 ? mix(-9.4, -8, ss(4, 15, y)) : mix(-8, -5.2, ((y - 15) / 18) ** 1.2))
const m = model({
  fur: 0.75,
  soft: 1.7,
  ao: 1,
  paint(p, n, tag) {
    const [x, y, z] = p,
      a = Math.abs(y),
      nz = noise(x * 1.1, y * 1.1, z * 1.1),
      big = fbm(x * 0.35, y * 0.35, z * 0.35)
    if (tag === 'eye') return { c: Math.hypot(x - 11.95, z - 20.25) < 0.27 ? [0.004, 0.003, 0.003] : [0.78, 0.17, 0.015], gloss: 0.55 }
    if (tag === 'beak') return { c: C([0.075, 0.07, 0.075], [0.03, 0.028, 0.03], ss(14, 15.4, x)), gloss: 0.4 }
    if (tag === 'cere') return { c: [0.72, 0.68, 0.66], gloss: 0.12 }
    if (tag === 'foot') return { c: C(PINK, [0.3, 0.03, 0.04], nz * 0.7), gloss: 0.3 }
    if (tag === 'claw') return { c: [0.03, 0.025, 0.025], gloss: 0.4 }
    if (tag === 'head') return { c: C(HEAD, [0.11, 0.13, 0.17], nz * 0.6), fur: 0.16, dir: [-1, 0, 0], gloss: 0.25 }
    if (tag === 'tail') {
      const e = -x + 0.12 * a,
        band = ss(16.6, 17.2, e) * ss(19.6, 19.2, e)
      return {
        c: C(C([0.17, 0.185, 0.225], SLATE, nz * 0.6), BLACK, band * 0.95 + 0.25 * (Math.abs(((y * 0.9 + 9) % 1) - 0.5) > 0.4 ? 1 : 0)),
        fur: 0.1,
        dir: [-1, 0, 0],
        gloss: 0.2,
      }
    }
    if (tag === 'fold') {
      // pale coverts, two bars slanting down and back, dark flight feathers crossed over the rump
      const s = x - 0.55 * (z - 13),
        v = -s
      let c = C(ASH, [0.24, 0.255, 0.3], 0.55 * nz + 0.15 * ss(14, 16.5, z))
      const scale = Math.abs(((((x * 0.62 + Math.abs(((z * 0.8) % 1) - 0.5) * 0.9) % 1) + 1) % 1) - 0.5)
      c = C(c, [0.17, 0.18, 0.215], ss(0.38, 0.5, scale) * 0.4 * ss(9, 4, v))
      const b1 = ss(3.5, 3.9, v) * ss(5.3, 4.9, v),
        b2 = ss(6.7, 7.1, v) * ss(8.9, 8.5, v)
      c = C(c, BLACK, Math.max(b1 * ss(15.8, 15, z), b2) * 0.97)
      c = C(c, C(DARK, [0.1, 0.105, 0.125], nz), ss(9.4, 10.6, v))
      return { c, fur: 0.16, dir: [-1, 0, -0.15], gloss: 0.18 }
    }
    if (tag === 'wing') {
      const t = clamp((y - 3) / 30),
        v = clamp((lead(y) - x) / (lead(y) - trail(y))),
        q = y < 14.5 ? (y * 0.72) % 1 : (((Math.atan2(x + 9, y - 6) * 11) % 1) + 1) % 1,
        vane = ss(0.36, 0.5, Math.abs(q - 0.5))
      if (n[2] < -0.2)
        return {
          c: C(C([0.6, 0.61, 0.63], [0.42, 0.43, 0.46], nz * 0.6 + vane * 0.4), DARK, ss(0.72, 1, v) * 0.55 + ss(0.75, 1, t) * 0.5),
          fur: 0.1,
          dir: [-1, 0.2, 0],
          gloss: 0.12,
        }
      let c = C(ASH, [0.25, 0.265, 0.31], 0.6 * nz + 0.2 * vane)
      const b1 = ss(0.4, 0.44, v) * ss(0.54, 0.5, v) * ss(13, 10.5, y),
        b2 = ss(0.66, 0.7, v) * ss(0.83, 0.79, v) * ss(17, 14.5, y)
      c = C(c, BLACK, Math.max(b1, b2) * 0.96)
      c = C(c, C(DARK, [0.095, 0.1, 0.12], 0.6 * nz), Math.max(ss(0.86, 0.97, v) * 0.85, ss(13, 19, y) * ss(0.12, 0.4, v + 0.3 * t)))
      c = C(c, BLACK, vane * 0.4 * ss(0.45, 0.8, v))
      return { c, fur: 0.1, dir: [-1, 0.3, 0], gloss: 0.2 }
    }
    if (tag === 'thigh') return { c: C(SLATE, ASH, 0.3 * nz), fur: 0.5 * ss(5.2, 7, z), dir: [-0.4, 0, -1], gloss: 0.1 }
    // trunk and neck: slate, the neck shot with green above and purple below, a pale rump
    let c = C(SLATE, [0.21, 0.225, 0.27], 0.6 * nz + 0.35 * big)
    const up = (x - 6) * 0.42 + (z - 13) * 0.9 // how far up the neck
    c = C(c, [0.2, 0.215, 0.255], ss(9, 6.5, z) * 0.6)
    const nk = ss(-1.2, 1.2, up) * ss(3, 5, x),
      sheen = clamp(ss(1, 3.6, up) + (nz - 0.5) * 0.9 + (big - 0.5) * 0.8)
    c = C(c, C(PURPLE, GREEN, sheen), nk * 0.92)
    c = C(c, HEAD, ss(4.6, 6.2, up) * nk)
    c = C(c, WHITE, 0.85 * ss(-4.8, -5.8, x) * ss(-11.4, -10.2, x) * ss(12.6, 13.6, z))
    c = C(c, [0.18, 0.195, 0.235], ss(-10.6, -11.6, x))
    return { c, fur: mix(0.55, 0.3, nk), dir: [-1, 0, -0.35], gloss: mix(0.16, 0.85, nk) }
  },
})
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
  m.part({ h: 1.46, k: 1.8, group: 'fold' }, (s) =>
    s
      .ell('body', [-1.6, 3.2 * k, 13], [8.4, 2.1, 4.1], { tag: 'fold', roll: 0.66 * k })
      .cone('body', [-5, 2.0 * k, 14.3], [-13.5, 0.85 * k, 13.9], 2.15, 1.0, { tag: 'fold' })
      .cone('body', [-13, 0.95 * k, 13.9], [-17, 0.7 * k, 13.4], 1, 0.55, { tag: 'fold' }),
  )
m.part({ h: 1.36, k: 1, group: 'wing' }, (s) => {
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
