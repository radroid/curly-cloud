// Offline sculpting tool. An animal is a smooth union of simple shapes, each tied to a bone; this turns it into a
// skinned mesh. Axes: +x is forward (nose), +y the animal's RIGHT, +z up. Run: node scripts/king-street/models.mjs
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t,
  ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
const hash = (x, y, z) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
/** Smooth 3D noise, 0..1. */
export const noise = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  let u = x - i,
    v = y - j,
    w = z - k
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const L = (a, b, t) => a + (b - a) * t,
    h = (a, b, c) => hash(i + a, j + b, k + c)
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w)
}
export const fbm = (x, y, z, o = 3) => {
  let s = 0,
    a = 0.5,
    n = 0
  while (o--) {
    s += a * noise(x, y, z)
    n += a
    x = x * 2.03 + 17
    y = y * 2.03 + 9
    z = z * 2.03 + 5
    a *= 0.5
  }
  return s / n
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  len = (a) => Math.hypot(a[0], a[1], a[2]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm = (a) => {
    const l = len(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
/** Rotation from yaw (x toward y), pitch (x toward z, nose up) and roll (y toward z), in radians. Columns are the turned axes. */
export function euler(yaw = 0, pitch = 0, roll = 0) {
  const c = Math.cos,
    s = Math.sin,
    Y = [c(yaw), -s(yaw), 0, s(yaw), c(yaw), 0, 0, 0, 1],
    P = [c(pitch), 0, -s(pitch), 0, 1, 0, s(pitch), 0, c(pitch)],
    R = [1, 0, 0, 0, c(roll), -s(roll), 0, s(roll), c(roll)]
  return mm(mm(Y, P), R)
}
const mm = (a, b) => {
  const o = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j])
  return o
}
const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

class Sculpt {
  constructor(o) {
    this.o = o
    this.prims = []
  }
  add(p, o = {}) {
    p.k = o.k ?? this.o.k ?? 3
    p.sub = !!o.sub
    p.tag = o.tag || p.bone
    p.s = o.s
    this.prims.push(p)
    return this
  }
  /** Ellipsoid: centre, radii, and optional { yaw, pitch, roll, k (how softly it blends), sub (carve it out), tag }. */
  ell(bone, c, r, o = {}) {
    const R = euler(o.yaw, o.pitch, o.roll)
    if (typeof r === 'number') r = [r, r, r]
    return this.add(
      {
        bone,
        c,
        R: Math.max(...r),
        d: (x, y, z) => {
          x -= c[0]
          y -= c[1]
          z -= c[2]
          const a = R[0] * x + R[3] * y + R[6] * z,
            b = R[1] * x + R[4] * y + R[7] * z,
            e = R[2] * x + R[5] * y + R[8] * z,
            k0 = Math.hypot(a / r[0], b / r[1], e / r[2]),
            k1 = Math.hypot(a / (r[0] * r[0]), b / (r[1] * r[1]), e / (r[2] * r[2]))
          return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
        },
      },
      o,
    )
  }
  /** Capsule that tapers from radius ra at a to rb at b. */
  cone(bone, a, b, ra, rb, o = {}) {
    const ba = sub(b, a),
      l2 = dot(ba, ba)
    return this.add(
      {
        bone,
        c: a,
        R: len(ba) + Math.max(ra, rb),
        d: (x, y, z) => {
          const px = x - a[0],
            py = y - a[1],
            pz = z - a[2],
            h = clamp((px * ba[0] + py * ba[1] + pz * ba[2]) / l2)
          return Math.hypot(px - ba[0] * h, py - ba[1] * h, pz - ba[2] * h) - mix(ra, rb, h)
        },
      },
      o,
    )
  }
  /** Box with half sizes r and rounded edges e. */
  box(bone, c, r, e = 0.5, o = {}) {
    const R = euler(o.yaw, o.pitch, o.roll)
    return this.add(
      {
        bone,
        c,
        R: len(r),
        d: (x, y, z) => {
          x -= c[0]
          y -= c[1]
          z -= c[2]
          const a = Math.abs(R[0] * x + R[3] * y + R[6] * z) - r[0] + e,
            b = Math.abs(R[1] * x + R[4] * y + R[7] * z) - r[1] + e,
            d = Math.abs(R[2] * x + R[5] * y + R[8] * z) - r[2] + e
          return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - e
        },
      },
      o,
    )
  }
  /** Any distance function d(x, y, z), with a centre and rough radius. */
  fn(bone, c, R, d, o = {}) {
    return this.add({ bone, c, R, d }, o)
  }
  /** Run f twice: f('L', -1) and f('R', 1). */
  both(f) {
    f('L', -1)
    f('R', 1)
    return this
  }
  dist(x, y, z) {
    let d = 1e9
    for (const p of this.prims) {
      const e = p.d(x, y, z)
      d = p.sub ? -smin(-d, e, p.k) : smin(d, e, p.k)
    }
    return this.o.warp ? d + this.o.warp(x, y, z) : d
  }
}

/**
 * model({ fur, paint, soft }): `fur` is the longest hair in model units; `soft` how far a joint's bend spreads (default 3).
 * paint(p, n, tag, group, kind, at) -> { c: [r, g, b] linear, fur: 0..1 of `fur`, dir: [x, y, z] way the hair lies, gloss: 0..1 }
 * `kinds` names the variants, if any. The mesh is the first; each other one is baked as a coat for it: its own colours, and
 * shape(p, tag, kind) -> [x, y, z], how far its points move.
 */
export function model(def) {
  const bones = [],
    parts = [],
    ix = {}
  return {
    def,
    bones,
    parts,
    bone(name, parent, head) {
      ix[name] = bones.length
      bones.push({ name, parent: parent == null ? -1 : ix[parent], head })
      if (parent != null && ix[parent] === undefined) throw new Error('no bone ' + parent)
      return this
    },
    /** A piece meshed at cell size h. Overlap neighbouring pieces a little; the fur hides the join. `group` draws separately. */
    part(o, build) {
      const s = new Sculpt(o)
      build(s)
      for (const p of s.prims) if (ix[p.bone] === undefined) throw new Error('no bone ' + p.bone)
      parts.push(s)
      return this
    },
    /** A piece already meshed: points, normals, triangles, and for each point V[i] = { w: [[bone, weight]...], ao, tag, at }; paint() gets `at`. */
    made(o, mesh) {
      for (const v of mesh.V) v.w = v.w.map(([name, k]) => [ix[name], k])
      parts.push({ o, made: mesh })
      return this
    },
    ix,
  }
}

function mesh(s) {
  // surface nets, then two Newton steps on to the true surface
  const h = s.o.h || 1,
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (const p of s.prims)
    if (!p.sub)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], p.c[i] - p.R - 2 * h)
        hi[i] = Math.max(hi[i], p.c[i] + p.R + 2 * h)
      }
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1),
    [nx, ny, nz] = n,
    V = new Float32Array(nx * ny * nz).fill(1e3),
    id = (i, j, k) => i + nx * (j + ny * k),
    B = 4
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const d = s.dist(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h)
        if (Math.abs(d) > h * B * 1.6 + (s.o.k ?? 3)) {
          if (d < 0)
            for (let c = k; c < Math.min(nz, k + B); c++)
              for (let b = j; b < Math.min(ny, j + B); b++) V.fill(-1e3, id(i, b, c), id(Math.min(nx - 1, i + B - 1), b, c) + 1)
          continue
        }
        for (let c = k; c < Math.min(nz, k + B); c++)
          for (let b = j; b < Math.min(ny, j + B); b++)
            for (let a = i; a < Math.min(nx, i + B); a++) V[id(a, b, c)] = s.dist(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h)
      }
  const at = new Int32Array(nx * ny * nz).fill(-1),
    P = [],
    T = [],
    E = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ]
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const c = []
        for (let q = 0; q < 8; q++) c.push(V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))])
        let m = 0
        for (let q = 0; q < 8; q++) if (c[q] < 0) m++
        if (!m || m === 8) continue
        let x = 0,
          y = 0,
          z = 0,
          t = 0
        for (const [a, b] of E)
          if (c[a] < 0 !== c[b] < 0) {
            const f = c[a] / (c[a] - c[b])
            x += (a & 1) + ((b & 1) - (a & 1)) * f
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * f
            z += (a >> 2) + ((b >> 2) - (a >> 2)) * f
            t++
          }
        at[id(i, j, k)] = P.length
        P.push([lo[0] + (i + x / t) * h, lo[1] + (j + y / t) * h, lo[2] + (k + z / t) * h])
      }
  const e = h * 0.12,
    grad = (p) =>
      norm([
        s.dist(p[0] + e, p[1], p[2]) - s.dist(p[0] - e, p[1], p[2]),
        s.dist(p[0], p[1] + e, p[2]) - s.dist(p[0], p[1] - e, p[2]),
        s.dist(p[0], p[1], p[2] + e) - s.dist(p[0], p[1], p[2] - e),
      ])
  const N = P.map((p) => {
    for (let q = 0; q < 2; q++) {
      const g = grad(p),
        d = clamp(s.dist(...p), -h, h) * 0.8
      for (let i = 0; i < 3; i++) p[i] -= g[i] * d
    }
    return grad(p)
  })
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    for (const t of [
      [a, b, c],
      [a, c, d],
    ]) {
      const u = sub(P[t[1]], P[t[0]]),
        v = sub(P[t[2]], P[t[0]]),
        f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      T.push(dot(f, N[t[0]]) + dot(f, N[t[1]]) + dot(f, N[t[2]]) > 0 ? t : [t[0], t[2], t[1]])
    }
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = V[id(i, j, k)] < 0
        if (a !== V[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)])
        if (a !== V[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i - 1, j, k)])
        if (a !== V[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)])
      }
  return { P, N, T }
}

export function bake(m, name) {
  const t0 = Date.now(),
    { bones, parts, def, ix } = m,
    vs = [],
    tris = [],
    groups = {},
    F = def.fur || 0,
    hop = (a, b) => {
      const up = (i) => {
          const o = []
          while (i >= 0) {
            o.push(i)
            i = bones[i].parent
          }
          return o
        },
        x = up(a),
        y = up(b)
      for (let i = 0; i < x.length; i++) {
        const j = y.indexOf(x[i])
        if (j >= 0) return i + j
      }
      return 99
    }
  const all = {},
    distAll = (g, x, y, z) => {
      let d = 1e9
      for (const p of all[g]) d = Math.min(d, p.dist(x, y, z))
      return d
    }
  for (const p of parts) if (!p.made) (all[p.o.group || 'body'] ||= []).push(p)
  /** A sculpted point's bones, its shade, and the tag of the shape it is on. */
  const skin = (s, g, p, nn) => {
    const by = {}
    let best = null
    for (const q of s.prims) {
      if (q.sub) continue
      const d = q.d(...p) - (q.s || 0)
      if (!best || d < best[0]) best = [d, q]
      const b = ix[q.bone]
      if (by[b] === undefined || d < by[b]) by[b] = d
    }
    const b0 = ix[best[1].bone],
      soft = s.o.soft || def.soft || 3
    const w = Object.entries(by)
      .map(([b, d]) => [+b, hop(+b, b0) <= 2 ? Math.exp((-(d - best[0]) / soft) * 2.2) : 0])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .filter((q) => q[1] > 0.04)
    const sum = w.reduce((a, q) => a + q[1], 0)
    let ao = 1
    const st = def.ao || 2
    for (let k = 1; k <= 4; k++) {
      const r = k * st
      ao -= (Math.max(0, r - distAll(g, p[0] + nn[0] * r, p[1] + nn[1] * r, p[2] + nn[2] * r)) / r) * 0.26
    }
    return { w: w.map(([b, v]) => [b, v / sum]), ao, tag: best[1].tag }
  }
  let max = 0
  for (const s of parts) {
    const g = s.o.group || 'body',
      { P, N, T, V } = s.made || mesh(s)
    if (process.env.PARTS) console.log(g, 'h', s.o.h, P.length)
    const base = vs.length
    if (groups[g] && groups[g].end !== tris.length) throw new Error('keep the parts of group ' + g + ' together')
    groups[g] ||= { start: tris.length }
    P.forEach((p, i) => {
      const nn = N[i],
        { w, ao, tag, at } = V ? V[i] : skin(s, g, p, nn)
      while (w.length < 4) w.push([0, 0])
      const c = def.paint(p, nn, tag, g, def.kinds?.[0], at),
        dir = c.dir
          ? norm(
              sub(
                c.dir,
                nn.map((v) => v * dot(c.dir, nn)),
              ),
            )
          : [0, 0, 0]
      const coats = (def.kinds || []).slice(1).map((kind) => ({ c: def.paint(p, nn, tag, g, kind, at).c, by: def.shape(p, tag, kind) }))
      max = Math.max(max, ...p.map(Math.abs), ...coats.flatMap((q) => q.by.map((v, j) => Math.abs(p[j] + v))))
      vs.push({ p, n: nn, w, ao: clamp(ao, 0.12, 1), c: c.c, fur: c.fur || 0, dir, gloss: c.gloss || 0, coats })
    })
    for (const t of T) tris.push(t.map((i) => i + base))
    groups[g].end = tris.length
  }
  if (vs.length > 65535) throw new Error(vs.length + ' vertices: use larger cells')
  const Q = max / 32000,
    byte = (x) => Math.round(Math.sqrt(clamp(x)) * 255),
    buf = Buffer.alloc(vs.length * 28 + tris.length * 6)
  vs.forEach((v, i) => {
    let o = i * 28
    const i8 = (x) => buf.writeInt8(Math.round(clamp(x, -1, 1) * 127), o++),
      u8 = (x) => buf.writeUInt8(Math.round(clamp(x) * 255), o++)
    for (const q of v.p) {
      buf.writeInt16LE(Math.round(q / Q), o)
      o += 2
    }
    o += 2
    v.n.forEach(i8)
    i8(v.ao)
    v.c.forEach((q) => buf.writeUInt8(byte(q), o++))
    u8(v.fur)
    v.w.forEach((q) => buf.writeUInt8(q[0], o++))
    let left = 255
    v.w.forEach((q, j) => {
      const x = j === 3 ? left : Math.min(left, Math.round(q[1] * 255))
      buf.writeUInt8(j === 3 && !q[1] ? 0 : x, o++)
      left -= x
    })
    if (left > 0 && !v.w[3][1]) buf.writeUInt8(buf.readUInt8(i * 28 + 20) + left, i * 28 + 20)
    v.dir.forEach(i8)
    i8(v.gloss)
  })
  let o = vs.length * 28
  for (const t of tris)
    for (const i of t) {
      buf.writeUInt16LE(i, o)
      o += 2
    }
  // A coat: every point's red, then green, then blue, then its move along x, y and z in steps of 64 Q. Kept apart, they compress well.
  const coats = (def.kinds || []).slice(1).map((kind, k) => {
    const b = Buffer.alloc(vs.length * 6)
    vs.forEach((v, i) => {
      for (let j = 0; j < 3; j++) {
        b.writeUInt8(byte(v.coats[k].c[j]), j * vs.length + i)
        b.writeInt8(Math.round(v.coats[k].by[j] / (64 * Q)), (j + 3) * vs.length + i)
      }
    })
    return [kind, b.toString('base64')]
  })
  const head = {
    bones: bones.map((b) => [b.name, b.parent, ...b.head.map((v) => +v.toFixed(3))]),
    nv: vs.length,
    nt: tris.length,
    q: Q,
    fur: F,
    groups: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, [g.start, g.end - g.start]])),
  }
  console.log(
    name,
    vs.length,
    'vertices',
    tris.length,
    'triangles',
    Math.round(buf.length / 1024) + ' KB',
    Object.entries(head.groups)
      .map(([k, g]) => k + ':' + g[1])
      .join(' '),
    Date.now() - t0 + ' ms',
  )
  return { ...head, b64: buf.toString('base64'), ...(coats.length && { coats: Object.fromEntries(coats) }) }
}
