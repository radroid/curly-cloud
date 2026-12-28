import { clamp, mix } from './engine'

// Drawing helpers: canvases, and bump-mapped pictures made from a height function.
// Painters: every animal is drawn hair by hair onto a canvas at load, with a matching height field for lighting.
export const cvs = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
/** Height for a flat-ish sprite: distance-like dome from a blurred alpha. */
export function flatHeight(c, k = 0.5, blur = 3, W0 = 128) {
  const w = W0,
    h = Math.max(8, Math.round((W0 * c.height) / c.width)),
    t = cvs(w, h),
    g = t.getContext('2d', { willReadFrequently: true })
  g.filter = `blur(${blur}px)`
  g.drawImage(c, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data,
    o = new Uint8Array(w * h)
  for (let i = 0; i < o.length; i++) o[i] = clamp(d[i * 4 + 3] * k, 0, 255)
  return { h: o, hw: w, hh: h }
}

export const rnd = (a, b) => a + Math.random() * (b - a)

// Props modelled from photographs: every pixel gets a colour, a height and a gloss, so the scene's own light shapes it.
export const N2 = (() => {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  const f = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    let u = x - i,
      v = y - j
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const a = h(i, j),
      b = h(i, j + 1)
    return mix(a + (h(i + 1, j) - a) * u, b + (h(i + 1, j + 1) - b) * u, v)
  }
  f.h = h
  return f
})()
export const FB2 = (x, y, o = 3) => {
  let s = 0,
    a = 0.5,
    n = 0
  for (; o--;) {
    s += a * N2(x, y)
    n += a
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.2
    a *= 0.5
  }
  return s / n
}
/** fn(x, y, o) fills o = [r, g, b (linear), alpha, height in px, gloss], with x and y measured from the centre. */
export function relief(w, h, fn) {
  const n = w * h,
    r = { w, h, c: new Float32Array(n * 3), a: new Float32Array(n), z: new Float32Array(n), g: new Float32Array(n) },
    o = [0, 0, 0, 0, 0, 0]
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i++) {
      o[3] = o[4] = o[5] = 0
      fn(k + 0.5 - w / 2, j + 0.5 - h / 2, o)
      r.c[i * 3] = o[0]
      r.c[i * 3 + 1] = o[1]
      r.c[i * 3 + 2] = o[2]
      r.a[i] = o[3]
      r.z[i] = o[3] > 0 ? o[4] : 0
      r.g[i] = o[5]
    }
  return r
}
const blurZ = (z, w, h, R) => {
  let a = z,
    b = new Float32Array(w * h)
  for (let k = 0; k < 2; k++) {
    const t = new Float32Array(w * h)
    for (let j = 0; j < h; j++) {
      let s = 0
      for (let i = -R; i < w; i++) {
        if (i + R < w) s += a[j * w + i + R]
        if (i - R - 1 >= 0) s -= a[j * w + i - R - 1]
        if (i >= 0) t[j * w + i] = s / (2 * R + 1)
      }
    }
    b = new Float32Array(w * h)
    for (let i = 0; i < w; i++) {
      let s = 0
      for (let j = -R; j < h; j++) {
        if (j + R < h) s += t[(j + R) * w + i]
        if (j - R - 1 >= 0) s -= t[(j - R - 1) * w + i]
        if (j >= 0) b[j * w + i] = s / (2 * R + 1)
      }
    }
    a = b
  }
  return a
}
/** Bake a relief to a sprite: colour darkened in the hollows, plus height and gloss for the shader. */
export function bake(r, { ao = 1, R = Math.max(2, Math.round(r.w * 0.022)), after } = {}) {
  const { w, h } = r,
    c = cvs(w, h),
    g = c.getContext('2d'),
    im = g.createImageData(w, h),
    d = im.data,
    zb = blurZ(r.z, w, h, R)
  for (let i = 0; i < w * h; i++) {
    const k = clamp(1 - ((ao * Math.max(0, zb[i] - r.z[i])) / R) * 0.55, 0.16, 1)
    for (let q = 0; q < 3; q++) d[i * 4 + q] = Math.sqrt(clamp(r.c[i * 3 + q] * k, 0, 1)) * 255
    d[i * 4 + 3] = clamp(r.a[i], 0, 1) * 255
  }
  g.putImageData(im, 0, 0)
  after?.(g, w, h)
  const hw = w >> 1,
    hh = h >> 1,
    H = new Float32Array(hw * hh * 2)
  for (let j = 0; j < hh; j++)
    for (let i = 0; i < hw; i++) {
      const p = j * 2 * w + i * 2,
        a = (v) => (v[p] + v[p + 1] + v[p + w] + v[p + w + 1]) / 4
      H[(j * hw + i) * 2] = a(r.z) / w
      H[(j * hw + i) * 2 + 1] = a(r.g)
    }
  return { c, h: H, hw, hh, rel: true }
}
export const mixc = (o, r, g, b, t = 1) => {
  o[0] += (r - o[0]) * t
  o[1] += (g - o[1]) * t
  o[2] += (b - o[2]) * t
}
export const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
