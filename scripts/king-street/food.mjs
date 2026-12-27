// Four things a Toronto raccoon finds on King Street, in scene units (a hot dog is 18 long). Group s0 is whole; s1 to s3 have
// been bitten from the +x end, with the inside showing where the teeth went through.
import { model, noise, fbm, ss, mix, clamp } from './sdf.mjs'
const C = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
const sm = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const ell = (x, y, z, r) => {
  const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]),
    k1 = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2)
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
const cap = (x, y, z, l, r) => Math.hypot(Math.max(Math.abs(x) - l, 0), y, z) - r
/** The bite: a row of tooth marks across the food at x = c. */
const bite = (x, y, z, c, w) => {
  let d = 1e9
  for (let i = -2; i <= 2; i++) {
    const cy = i * w * 0.42,
      cx = c + 2.6 + 0.35 * i * i * (w / 7) * 0.6 + 0.25 * Math.sin(i * 7 + c)
    d = Math.min(d, Math.hypot(x - cx, y - cy) - 2.6 + 0.35 * noise(x * 1.3, y * 1.3, z * 1.3))
  }
  return Math.min(d, c + 2.4 - x)
}
function food(o) {
  const m = model({
    fur: 0,
    soft: 1,
    ao: 0.8,
    paint(p, n, tag, g) {
      const cut = +g[1],
        inside = cut ? o.d(...p) < -0.16 : false
      return o.paint(p, n, inside)
    },
  })
  m.bone('food', null, [0, 0, 0])
  o.cuts.forEach((c, i) =>
    m.part({ h: o.h * (i === 3 ? 0.9 : 1), group: 's' + i, k: 0 }, (s) =>
      s.fn(
        'food',
        [0, 0, 0],
        o.R,
        (x, y, z) => {
          const d = o.d(x, y, z)
          return c == null ? d : Math.max(d, -bite(x, y, z, c, o.w))
        },
        { k: 0 },
      ),
    ),
  )
  return m
}
/** A bead of mustard squeezed in a zigzag along the top: distance to its middle line. */
const mustard = (x, y, z) => {
  let d = 9
  for (let i = -4; i < 4; i++) {
    const w = 1.7,
      s = i & 1 ? 1 : -1,
      ax = i * w,
      ay = 0.95 * s,
      by = -ay,
      t = Math.max(0, Math.min(1, ((x - ax) * w + (y - ay) * (by - ay)) / (w * w + (by - ay) ** 2)))
    d = Math.min(d, Math.hypot(x - ax - t * w, y - ay - t * (by - ay), z - 2.3 + 0.35 * (y * y)))
  }
  return d
}
export default {
  dog: food({
    h: 0.8,
    R: 10,
    w: 6.6,
    cuts: [null, 4.6, 0.6, -3.4],
    d: (x, y, z) => {
      const a = Math.abs(y),
        bend = z + 0.012 * x * x * 0,
        bun = ell(x, a - 1.75, bend + 0.35, [8, 1.95, 2.2]),
        slot = Math.hypot(a, z - 1.5) - 1.35,
        saus = cap(x, y, z - 0.95, 7.9, 1.32)
      return Math.min(Math.max(sm(bun, ell(x, y, z + 1.2, [7.6, 2.6, 1.3]), 0.8), -slot), sm(saus, mustard(x, y, z) - 0.36, 0.2))
    },
    paint(p, n, inside) {
      const [x, y, z] = p,
        nz = fbm(x * 0.8, y * 0.8, z * 0.8),
        saus = Math.hypot(y, z - 0.95) < 1.44,
        mus = !inside && mustard(x, y, z) < 0.46
      if (mus) return { c: [0.95, 0.57, 0.025], gloss: 0.2 }
      if (saus && (Math.abs(x) > 7.5 || z > 0.9 || inside))
        return inside
          ? { c: C([0.62, 0.23, 0.16], [0.5, 0.16, 0.1], nz), gloss: 0.35 }
          : { c: C([0.36, 0.075, 0.03], [0.2, 0.035, 0.014], nz + 0.5 * ss(0.9, 1, Math.abs(Math.sin(x * 1.1 + 0.5)))), gloss: 0.36 }
      const top = ss(-1, 1.6, z)
      return {
        c:
          inside || Math.abs(y) < 1.4
            ? C([0.82, 0.68, 0.44], [0.66, 0.5, 0.28], nz)
            : C(C([0.76, 0.5, 0.22], [0.52, 0.24, 0.065], top * 0.8 + nz * 0.4 - 0.1), [0.8, 0.62, 0.36], ss(0.2, -1.4, z)),
        gloss: 0.22,
      }
    },
  }),
  patty: food({
    h: 0.82,
    R: 9,
    w: 7,
    cuts: [null, 3.6, 0.2, -3],
    d: (x, y, z) => {
      const yy = y + 3.1,
        dome = 1.25 - 0.055 * (x * x * 0.55 + (yy - 3) ** 2) + 0.12 * Math.sin(x * 0.9) * Math.sin(yy),
        half = Math.max(Math.hypot(x / 7.6, yy / 6.6) * 6.9 - 6.9, -yy - 0.1),
        a = Math.atan2(yy, x),
        rim = Math.hypot(x / 7.6, yy / 6.6),
        cr = ss(0.8, 0.9, rim) * (0.55 + 0.25 * Math.sin(a * 26))
      const h = Math.max(0.45, dome * (1 - ss(0.72, 0.88, rim))) + 0.12 * cr
      const q = Math.abs(z) - h
      return Math.max(half, q) * 0.8 + 0.0
    },
    paint(p, n, inside) {
      const [x, y, z] = p,
        nz = fbm(x * 0.7, y * 0.7, z),
        sp = noise(x * 2.6, y * 2.6, z * 2.6),
        yy = y + 3.1,
        rim = Math.hypot(x / 7.6, yy / 6.6),
        a = Math.atan2(yy, x)
      if (inside && Math.abs(z) < 1.1) return { c: C([0.2, 0.06, 0.02], [0.33, 0.13, 0.04], sp), gloss: 0.4 }
      let c = C([0.86, 0.47, 0.055], [0.7, 0.3, 0.03], nz)
      c = C(c, [0.4, 0.13, 0.02], ss(0.62, 0.85, sp) * 0.6 + ss(0.92, 1, rim) * 0.35 + ss(0.8, 0.88, rim) * ss(0.2, 0.8, Math.sin(a * 26)) * 0.45)
      if (inside) c = C(c, [0.9, 0.66, 0.24], 0.7)
      return { c, gloss: 0.2 }
    },
  }),
  peameal: food({
    h: 1.12,
    R: 8.5,
    w: 8,
    cuts: [null, 3.0, 0, -2.8],
    d: (x, y, z) => {
      const r = Math.hypot(x, y),
        a = Math.atan2(y, x),
        top = Math.max(ell(x, y, z - 0.9, [5.8, 5.8, 2.5]), 0.9 - z) + 0.1 * Math.cos(a * 5 + r * 0.5) * ss(0.5, 3, r) * ss(1.4, 2.6, z),
        bot = Math.max(ell(x, y, z + 1.3, [5.9, 5.9, 1.5]), z + 1.2),
        f = 6.5 + 0.6 * Math.sin(a * 3 + 1) + 0.25 * Math.sin(a * 7),
        meat = Math.max(r - f, Math.abs(z + 0.15) - 1.05 + 0.16 * Math.sin(z * 9))
      return Math.min(top, bot, meat)
    },
    paint(p, n, inside) {
      const [x, y, z] = p,
        r = Math.hypot(x, y),
        a = Math.atan2(y, x),
        nz = fbm(x * 0.8, y * 0.8, z * 0.8),
        sp = noise(x * 2.4, y * 2.4, z * 2.4)
      if (z > -1.25 && z < 0.95) {
        const f = 6.5 + 0.6 * Math.sin(a * 3 + 1) + 0.25 * Math.sin(a * 7),
          rind = !inside && r > f - 0.45
        return rind
          ? { c: C([0.9, 0.62, 0.16], [0.72, 0.4, 0.06], sp), gloss: 0.15 }
          : { c: C(C([0.78, 0.3, 0.25], [0.62, 0.2, 0.17], nz), [0.85, 0.62, 0.52], ss(0.66, 0.8, sp) * 0.6), gloss: 0.4 }
      }
      if (inside) return { c: C([0.85, 0.73, 0.52], [0.7, 0.56, 0.36], nz), gloss: 0.05 }
      const swirl = ss(0.35, 0.95, Math.cos(a * 5 + r * 0.55)) * ss(5.6, 2, r)
      return {
        c: C(
          C([0.72, 0.4, 0.13], [0.48, 0.19, 0.045], nz * 0.7 + 0.25 * ss(4.8, 1, r)),
          [0.86, 0.66, 0.38],
          swirl * 0.45 + ss(1.2, 0.8, z) * ss(-2, 0.8, z) * 0.4,
        ),
        gloss: 0.32,
      }
    },
  }),
  tart: food({
    h: 0.8,
    R: 6.5,
    w: 6,
    cuts: [null, 2.2, -0.1, -2],
    d: (x, y, z) => {
      const r = Math.hypot(x, y),
        a = Math.atan2(y, x),
        fl = 0.17 * Math.cos(a * 14),
        side = r - (4.25 + (z + 1.4) * 0.28 + fl * ss(-0.5, 1, z)),
        solid = Math.max(side, Math.abs(z) - 1.4 - 0.08 * fl),
        well = Math.max(r - 3.4, 0.55 - z - 0.1 * Math.sin(x * 1.1) * Math.cos(y * 1.3))
      return Math.max(solid, -well)
    },
    paint(p, n, inside) {
      const [x, y, z] = p,
        r = Math.hypot(x, y),
        nz = fbm(x, y, z),
        sp = noise(x * 1.5 + 3, y * 1.5, z * 1.5),
        fill = r < 3.38 && z > -0.95
      if (fill) {
        const ra = !inside && sp > 0.72
        return {
          c: ra
            ? [0.035, 0.012, 0.008]
            : inside
              ? C([0.42, 0.15, 0.02], [0.55, 0.22, 0.035], nz)
              : C([0.36, 0.115, 0.012], [0.2, 0.05, 0.006], nz + ss(2.2, 3.3, r) * 0.3),
          gloss: ra ? 0.2 : inside ? 0.3 : 0.3,
        }
      }
      return { c: C(C([0.85, 0.58, 0.27], [0.62, 0.32, 0.1], nz * 0.8 + 0.25 * ss(0.6, 1.4, z)), [0.9, 0.72, 0.45], inside ? 0.6 : 0), gloss: 0.12 }
    },
  }),
}
