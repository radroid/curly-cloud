import { rnd } from './paint'
import { H, TAU, W, clamp, ease, mix, sstep, wrap } from './engine'
import { M3, Rig, V3 } from './stage3'

// The pigeons on King Street, in three dimensions. On foot the head stays still in the world while the body walks under it, then
// snaps forward; in the air the wings beat, fold back on the upstroke and flare to land. They keep clear of a raccoon at its meal
// and come in for the crumbs afterwards.
const PIG = {
  k: 0.73,
  step: 5,
  tints: [
    [1, 1, 1],
    [0.94, 0.95, 0.98],
    [0.62, 0.62, 0.66],
    [1.06, 1.05, 1.03],
    [0.8, 0.8, 0.84],
    [1.05, 0.93, 0.84],
    [0.72, 0.73, 0.78],
  ],
}
export class Flock3 {
  /**
   * o: homes [[x, y]...], near(x, y, a, b): is a streetcar there, moving(): is it moving, sun(x, y): 0..1, crumbs(): [{ x, y }...] lying
   * about, eat(crumb), free(x, y): may a bird go there, keep(): [{ x, y, r }...] circles in the picture that no bird may cross.
   */
  constructor(E, S, o) {
    this.E = E
    this.S = S
    this.o = o
    const M = (this.M = S.model(E.models.pigeon)),
      g = M.groups
    g.sit = [g.body[0], g.body[1] + g.fold[1]]
    this.W = { ...M, two: true }
    this.tick = 0
    this.b = o.homes.map(([hx, hy], i) => {
      const a = rnd(0, TAU),
        k = PIG.k * rnd(0.95, 1.05),
        b = {
          i,
          k,
          hx,
          hy,
          ox: hx,
          oy: hy,
          x: hx,
          y: hy,
          z: 0,
          a,
          v: 0,
          st: 'walk',
          md: 'stand',
          mt: rnd(0, 1.5),
          t: 0,
          ph: rnd(0, 2),
          look: 0,
          lookT: 0,
          w: 0,
          wing: 0,
          tuck: 0,
          fan: 0,
          pitch: 0.28,
          roll: 0,
          sq: 0,
          lit: 1,
          flap: 0.9,
          tint: PIG.tints[i % 7],
          rig: new Rig(E.models.pigeon),
          H: null,
          rel: [8, 0, 6],
          hp: 0,
          lw: new Float32Array(M.nb * 12),
        }
      b.rig.root.k = k
      b.feet = [-1, 1].map((s) => {
        const n = this.under(b, s)
        return { s, q: s < 0 ? 'L' : 'R', x: n[0], y: n[1], z: 0, a, sx: 0, sy: 0, up: false, th: 0 }
      })
      return b
    })
    for (const b of this.b) {
      this.solve(b, 0)
      if (o.asleep?.()) {
        b.st = 'gone'
        b.wait = 1
      }
    }
  }
  under(b, s) {
    const c = Math.cos(b.a),
      n = Math.sin(b.a),
      w = 2.7 * s * b.k,
      f = 0.4 * b.k
    return [b.x + c * f - n * w, b.y + n * f + c * w]
  }
  /** Where a point shows in the picture. */
  shown(x, y, z) {
    const [ex, ey, D] = this.o.eye,
      q = D / (D - z)
    return [ex + (x - ex) * q, ey + (y - ey) * q]
  }
  /** Turn a heading so that the way ahead goes round the places to keep clear. */
  round(b, h, far = 1e9) {
    const p = this.shown(b.x, b.y, b.z)
    for (const c of this.keep) {
      const dx = c.x - p[0],
        dy = c.y - p[1],
        d = Math.hypot(dx, dy),
        to = Math.atan2(dy, dx),
        r = c.r + 8
      if (d < r) {
        const out = wrap(h - to - Math.PI)
        h = to + Math.PI + clamp(out, -1.1, 1.1)
      } else if (d < far + c.r) {
        const half = Math.asin(r / d) * 1.06,
          off = wrap(h - to)
        if (Math.abs(off) < half) h = to + (off < 0 ? -half : half)
      }
    }
    return h
  }
  clearOf(x, y, m = 0) {
    for (const c of this.keep) if (Math.hypot(x - c.x, y - c.y) < c.r + m) return false
    return true
  }
  /** The nearest place to (x, y) that is clear of the raccoon and in the picture. */
  spot(x, y, m = 14) {
    for (let i = 0; i < 80; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 11,
        p = [x + Math.cos(a) * r, y + Math.sin(a) * r]
      if (
        p[0] > 24 &&
        p[0] < W - 24 &&
        p[1] > 20 &&
        p[1] < H - 20 &&
        this.clearOf(...p, m) &&
        !this.b.some((q) => q.st === 'walk' && Math.hypot(q.x - p[0], q.y - p[1]) < 17 && (q.x !== x || q.y !== y))
      )
        return p
    }
    return null
  }
  scare(x, y, R) {
    for (const b of this.b)
      if (b.st === 'walk' || b.st === 'crouch') {
        const d = Math.hypot(b.x - x, b.y - y)
        if (d < R && !(b.st === 'crouch' && b.next === 'fly')) {
          b.st = 'crouch'
          b.next = 'fly'
          b.t = -d * 0.0035 - rnd(0, 0.05)
          b.fa = Math.atan2(b.y - y, b.x - x) + rnd(-0.5, 0.5)
          b.sp = rnd(125, 165)
          b.feed = null
          b.top = rnd(105, 150)
        }
      }
  }
  /** Room for a bird here? Others count where they are, or where they are about to land. */
  room(b, x, y, d) {
    return !this.b.some(
      (q) =>
        q !== b &&
        q.st !== 'gone' &&
        q.st !== 'fly' &&
        !(q.st === 'crouch' && q.next === 'fly') &&
        (q.st === 'in' || q.st === 'crouch'
          ? Math.hypot(q.gx - x, q.gy - y) < d
          : Math.min(...[6, -6].map((l) => Math.hypot(q.x + Math.cos(q.a) * l - x, q.y + Math.sin(q.a) * l - y))) < d),
    )
  }
  /** Go somewhere: on foot if it is close, else a low flutter across. */
  send(b, x, y, far = 78) {
    const d = Math.hypot(x - b.x, y - b.y)
    if (d < far) {
      b.md = 'go'
      b.tx = x
      b.ty = y
      b.mt = 0
    } else {
      b.st = 'crouch'
      b.next = 'in'
      b.t = 0
      b.gx = x
      b.gy = y
      b.top = clamp(d * 0.3, 16, 46)
      b.fa = Math.atan2(y - b.y, x - b.x)
    }
  }

  step(dt) {
    const { o } = this
    this.keep = o.keep()
    this.tick -= dt
    if (o.asleep?.()) {
      /* dusk: off to roost, in ones and twos */ this.off = (this.off || 0) - dt
      const b = this.off < 0 && this.b.find((b) => b.st === 'walk')
      if (b) {
        this.scare(b.x + rnd(-6, 6), b.y + rnd(-6, 6), Math.random() < 0.4 ? 34 : 12)
        this.off = rnd(0.15, 0.5)
      }
    }
    if (this.tick < 0) {
      // who goes for the crumbs? two or three, the nearest
      this.tick = 0.35
      const all = o.crumbs().filter((c) => o.free(c.x, c.y) && !o.near(c.x, c.y, 60, 14))
      for (const b of this.b) if (b.feed && !all.includes(b.feed)) b.feed = null
      const at = this.b.filter((b) => b.feed).length
      if (all.length) {
        const want = Math.min(3, Math.ceil(all.length / 3)) - at,
          c = all[0],
          idle = this.b.filter((b) => b.st === 'walk' && !b.feed).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))
        for (const b of idle.slice(0, Math.max(0, want))) this.pickCrumb(b, all)
      }
    }
    for (const b of this.b) {
      b.t += dt
      if (b.st === 'gone') {
        this.gone(b)
        continue
      }
      if (b.st === 'walk') this.foot(b, dt)
      else if (b.st === 'crouch') {
        b.v *= 1 - ease(dt, 14)
        if (b.t > 0.12) {
          b.st = b.next
          b.t = 0
          b.vz = 95
          b.v = 30
          b.flap = 1.25
          b.w = 0.2
          b.lift = 0
        }
      } else this.air(b, dt)
      b.lit += (o.sun(b.x + b.z * 0.62, b.y + b.z * 0.71) - b.lit) * ease(dt, 9)
      if (o.glow) b.glow = o.glow(b.x, b.y)
      this.solve(b, dt)
    }
  }
  pickCrumb(b, all) {
    let best = null
    for (const c of all) {
      if (this.b.some((q) => q !== b && q.feed === c)) continue
      const e = Math.hypot(c.x - b.x, c.y - b.y) || 1,
        d = e + (this.room(b, c.x + ((b.x - c.x) / e) * 13, c.y + ((b.y - c.y) / e) * 13, 11) ? 0 : 40) + (this.room(b, c.x, c.y, 6) ? 0 : 25)
      if (!best || d < best[0]) best = [d, c, e]
    }
    b.feed = best ? best[1] : null
    if (b.feed) {
      const c = b.feed,
        a = Math.atan2(b.y - c.y, b.x - c.x)
      if (best[2] > 78) {
        let p = null
        for (let i = 0; i < 24 && !p; i++) {
          const q = a + (i % 2 ? 1 : -1) * Math.ceil((i % 12) / 2) * 0.5,
            l = i < 12 ? 17 : 30,
            g = [c.x + Math.cos(q) * l, c.y + Math.sin(q) * l]
          if (this.room(b, ...g, 25) && this.o.free(...g)) p = g
        }
        if (!p) {
          b.feed = null
          return null
        }
        this.send(b, ...p)
        b.t = -rnd(0, 0.35) - 0.55 * this.b.filter((q) => q !== b && (q.st === 'in' || (q.st === 'crouch' && q.next === 'in'))).length
      } else {
        b.md = 'go'
        b.mt = 0
      }
    }
    return b.feed
  }
  foot(b, dt) {
    const { o } = this
    b.mt -= dt
    b.z = 0
    let v = 0,
      turn = 0
    const pk = (9.1 * PIG.k) / 0.73
    if (o.near(b.x, b.y, 74, 12) && o.moving()) {
      this.scare(b.x + rnd(-9, 9), b.y + (o.side(b.x, b.y) < 0 ? 20 : -20), 40)
      return
    }
    if (!this.clearOf(b.x, b.y, -14)) {
      if (b.md !== 'go' || b.mt < -3 || !this.clearOf(b.tx, b.ty)) {
        const p = this.spot(b.x, b.y, 6)
        b.feed = null
        if (p) {
          b.md = 'go'
          b.tx = p[0]
          b.ty = p[1]
          b.mt = 0
          b.hurry = true
        }
      }
    }
    if (b.md === 'peck') {
      this.pecks(b, dt)
      v = 0
    } else if (b.md === 'go' || b.feed) {
      const c = b.feed,
        tx = c ? c.x : b.tx,
        ty = c ? c.y : b.ty,
        d = Math.hypot(tx - b.x, ty - b.y),
        a = this.past(b, Math.atan2(ty - b.y, tx - b.x), d),
        off = wrap(a - b.a),
        stop = c ? pk : 3
      b.md = 'go'
      if (c && d < 5) {
        v = -9
        turn = off
      } else if (d > stop + 0.8) {
        turn = off
        v = Math.abs(off) > 1 ? 5 : (c || b.hurry ? 27 : 15) * clamp((d - stop) / 8, 0.35, 1)
      } else if (c && Math.abs(off) > 0.2) turn = off
      else if (c) {
        b.md = 'peck'
        b.pt = 0
        b.n = 1
        b.at = [c.x, c.y]
      } else {
        b.md = 'stand'
        b.hurry = false
        b.mt = rnd(0.5, 1.6)
      }
      if (b.mt < -7) {
        b.md = 'stand'
        b.mt = 1
        b.feed = null
        b.hurry = false
      }
    } else if (b.mt < 0) {
      // potter about: look, a few steps, a few pecks at nothing much
      const home = Math.hypot(b.x - b.hx, b.y - b.hy)
      if (!this.clearOf(b.hx, b.hy, 6)) {
        const p = this.spot(b.hx, b.hy)
        if (p) [b.hx, b.hy] = p
      } else if ((b.hx !== b.ox || b.hy !== b.oy) && this.keep.length === 0 && Math.random() < 0.3) {
        b.hx = b.ox
        b.hy = b.oy
      }
      const q = Math.random()
      if (home > 30) {
        if (home > 95 && !o.near(b.hx, b.hy, 140, 20)) this.send(b, b.hx, b.hy)
        else {
          b.md = 'go'
          b.tx = b.hx + rnd(-10, 10)
          b.ty = b.hy + rnd(-10, 10)
          b.mt = 0
        }
      } else if (q < 0.4) {
        b.md = 'peck'
        b.pt = 0
        b.n = Math.floor(rnd(1, 4))
        b.at = this.ahead(b, pk)
      } else if (q < 0.85) {
        const a = b.a + rnd(-1.3, 1.3),
          r = rnd(9, 24)
        b.md = 'go'
        b.tx = b.x + Math.cos(a) * r
        b.ty = b.y + Math.sin(a) * r
        b.mt = 0
        if (
          !this.clearOf(b.tx, b.ty, 4) ||
          this.b.some((n) => n !== b && Math.hypot(n.x - b.tx, n.y - b.ty) < 16) ||
          b.tx < 18 ||
          b.tx > W - 18 ||
          b.ty < 14 ||
          b.ty > H - 14
        ) {
          b.md = 'stand'
          b.mt = rnd(0.3, 0.9)
        }
      } else {
        b.md = 'stand'
        b.mt = rnd(0.6, 2.2)
      }
    }
    for (const n of this.b)
      if (n !== b && n.st === 'walk') {
        if (Math.hypot(b.x - n.x, b.y - n.y) < 26)
          for (const l of [5.5, -5.5])
            for (const m of [5.5, -5.5]) {
              const px = b.x + Math.cos(b.a) * l,
                py = b.y + Math.sin(b.a) * l,
                dx = px - n.x - Math.cos(n.a) * m,
                dy = py - n.y - Math.sin(n.a) * m,
                d = Math.hypot(dx, dy) || 1,
                g = 10.5 - d
              if (g > 0) {
                const u = Math.min(g, 5) * dt * 5
                b.x += (dx / d) * u
                b.y += (dy / d) * u
                b.a += ((Math.cos(b.a) * dy - Math.sin(b.a) * dx) / d) * Math.sign(l) * Math.min(g, 4) * dt * 0.7
                if (l > 0 && v > 0 && dx * Math.cos(b.a) + dy * Math.sin(b.a) < 0) v *= 0.35
              }
            }
      }
    b.v += (v - b.v) * ease(dt, 9)
    b.a += clamp(turn * 6, -4.2, 4.2) * dt
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
    b.spin = Math.abs(turn) > 0.25
  }
  /** Walk round another bird that stands in the way. */
  past(b, a, d) {
    let best = 0,
      by = 0
    for (const n of this.b)
      if (n !== b && n.st === 'walk') {
        const dx = n.x - b.x,
          dy = n.y - b.y,
          q = Math.hypot(dx, dy),
          o = wrap(Math.atan2(dy, dx) - a)
        if (q < d + 8 && q < 34 && Math.abs(o) < 1.05) {
          const w = (1 - q / 44) * (1.25 - Math.abs(o)) * 1.5
          if (w > best) {
            best = w
            by = b.way && b.way.n === n ? b.way.s : o > 0 ? -1 : 1
            b.way = { n, s: by }
          }
        }
      }
    if (!best) b.way = null
    return a + by * best
  }
  ahead(b, r) {
    const a = b.a + rnd(-0.25, 0.25)
    return [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r]
  }
  /** Down, touch, up. A crumb goes at the touch. */
  pecks(b, dt) {
    const was = b.pt
    b.pt += dt
    if (was < 0.15 && b.pt >= 0.15 && b.feed) {
      this.o.eat(b.feed)
      b.feed = null
      b.ate = true
    }
    if (b.pt > 0.4) {
      b.n--
      b.pt = -rnd(0.02, 0.16)
      if (b.n > 0) {
        if (!b.ate) b.at = this.ahead(b, 9.1)
      } else {
        b.pt = 0
        b.md = 'stand'
        b.mt = rnd(0.15, 0.7)
        if (b.ate) {
          b.ate = false
          const all = this.o.crumbs().filter((c) => this.o.free(c.x, c.y))
          if (!all.length || !this.pickCrumb(b, all)) b.mt = rnd(0.8, 2)
        }
      }
    }
  }

  air(b, dt) {
    const { o } = this
    let h = b.fa,
      v = b.sp || 130,
      zt = b.top || 120,
      bank = 5
    if (b.st === 'in') {
      // coming down to (gx, gy)
      if (!this.clearOf(b.gx, b.gy, 4)) {
        const p = this.spot(b.gx, b.gy)
        if (p) {
          ;[b.gx, b.gy] = p
          b.feed = null
        }
      }
      const dx = b.gx - b.x,
        dy = b.gy - b.y,
        d = Math.hypot(dx, dy)
      h = Math.atan2(dy, dx)
      if (d > 16) h = this.round(b, h, d)
      v = clamp(d * 1.7, 20, 128)
      zt = Math.min(b.top, Math.max(0, d - 5) * 0.52)
      bank = d < 40 ? 9 : 4.5
      if (o.near(b.gx, b.gy, 100, 14) && d < 170) {
        b.st = 'fly'
        b.fa = h + 2.6
        b.sp = 135
        b.top = 140
        b.t = 0
        b.feed = null
      }
      b.flare = sstep(52, 14, d)
      if (d < 5 && b.z < 1.5) {
        b.st = 'walk'
        b.md = 'stand'
        b.mt = b.feed ? 0 : rnd(0.4, 1.2)
        b.land = 0.24
        b.z = 0
        b.v = 8
        b.flare = 0
        for (const f of b.feet) {
          const n = this.under(b, f.s)
          f.x = n[0]
          f.y = n[1]
          f.up = false
          f.z = 0
          f.a = b.a
        }
        return
      }
    } else {
      h = this.round(b, h)
      b.flare = 0
      if (b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60 || b.t > 6) {
        b.st = 'gone'
        b.t = 0
        b.wait = rnd(2.5, 6)
        return
      }
    }
    for (const n of this.b)
      if (n !== b && (n.st === 'in' || n.st === 'fly') && Math.abs(n.z - b.z) < 26) {
        const dx = n.x - b.x,
          dy = n.y - b.y,
          d = Math.hypot(dx, dy)
        if (d < 40 && d > 0.1) {
          const s = Math.sign(wrap(Math.atan2(dy, dx) - h)) || 1
          h -= s * 0.7 * (1 - d / 40)
          if (b.i > n.i) v *= 0.75 + d / 160
        }
      }
    const w = wrap(h - b.a),
      r = clamp(w * bank, -4.6, 4.6)
    b.a += r * dt
    b.roll += (clamp(r * 0.24, -0.75, 0.75) * (1 - b.flare) - b.roll) * ease(dt, 7)
    b.v += (v - b.v) * ease(dt, b.st === 'fly' ? 3.2 : 4)
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
    // whatever happens, slide off the raccoon's place in the picture rather than over it
    {
      const p = this.shown(b.x, b.y, b.z)
      for (const c of this.keep) {
        const dx = p[0] - c.x,
          dy = p[1] - c.y,
          d = Math.hypot(dx, dy) || 1,
          g = c.r + 5 - d
        if (g > 0) {
          const u = Math.min(150, g * 9) * dt
          b.x += (dx / d) * u
          b.y += (dy / d) * u
        }
      }
    }
    b.vz += (clamp((zt - b.z) * 3.4, -78, 118) - b.vz) * ease(dt, 8)
    b.z = Math.max(0, b.z + b.vz * dt)
    // a glide on the way in, hard strokes to rise and to brake
    const glide = b.st === 'in' && b.flare < 0.1 && b.vz < 5 && b.t > 0.5 ? 1 : 0,
      want = glide ? 0.12 : b.flare > 0.1 ? 0.95 : b.t < 0.7 ? 1.25 : 0.8
    b.flap += (want - b.flap) * ease(dt, 7)
    b.w += dt * TAU * mix(5.4, 8.2, clamp(b.flap, 0, 1))
  }
  /** Out of the picture: wait until it is quiet, then come back in on a line that keeps clear of the raccoon. */
  gone(b) {
    if (this.o.asleep?.()) {
      b.wait = b.t + 0.6 + b.i * 0.9
      return
    }
    if (b.t < b.wait) return
    if (!this.clearOf(b.ox, b.oy, 10)) {
      const p = this.spot(b.ox, b.oy)
      if (!p) return
      ;[b.hx, b.hy] = p
    } else {
      b.hx = b.ox
      b.hy = b.oy
    }
    if (this.o.near(b.hx, b.hy, 150, 22)) {
      b.t = b.wait - 0.5
      return
    }
    let best = null
    for (let i = 0; i < 12; i++) {
      const q = rnd(0, TAU),
        x = b.hx + Math.cos(q) * 340,
        y = b.hy + Math.sin(q) * 340
      let m = 1e9
      for (const c of this.keep) {
        const t = clamp(((c.x - x) * (b.hx - x) + (c.y - y) * (b.hy - y)) / 340 ** 2, 0, 1)
        m = Math.min(m, Math.hypot(x + (b.hx - x) * t - c.x, y + (b.hy - y) * t - c.y) - c.r)
      }
      if (!best || m > best[0]) best = [m, x, y, q]
      if (m > 20) break
    }
    b.x = best[1]
    b.y = best[2]
    b.a = best[3] + Math.PI
    b.z = 110
    b.vz = 0
    b.v = 120
    b.st = 'in'
    b.gx = b.hx
    b.gy = b.hy
    b.top = 110
    b.t = 1
    b.md = 'stand'
    b.flap = 0.8
    b.flare = 0
    b.H = null
  }

  solve(b, dt) {
    const { rig: R, k } = b,
      gnd = b.st === 'walk' || b.st === 'crouch',
      cr = b.st === 'crouch' && b.t > 0 ? 1 : 0,
      E2 = (r) => (dt ? ease(dt, r) : 1)
    b.land = Math.max(0, (b.land || 0) - dt)
    const pk = b.st === 'walk' && b.md === 'peck' ? sstep(0, 0.13, b.pt) * sstep(0.36, 0.19, b.pt) : 0,
      wk = gnd ? clamp(b.v / 10, 0, 1) : 0
    const pt = gnd ? mix(mix(0.3, 0.2, wk), -0.32, pk) + cr * 0.12 : b.st === 'fly' ? mix(0.62, 0.1, sstep(0, 0.9, b.t)) : mix(0.06, 0.72, b.flare || 0)
    b.pitch += (pt - b.pitch) * E2(pk > 0 || b.pt > 0 ? 24 : 11)
    b.sq += ((cr ? 2.8 : pk * 0.9) - b.sq) * E2(26)
    if (gnd) b.roll *= 1 - E2(10)
    b.fan += ((gnd ? 0 : b.st === 'fly' ? mix(1, 0.25, sstep(0.2, 1, b.t)) : 0.15 + 0.85 * (b.flare || 0)) - b.fan) * E2(12)
    b.tuck += ((gnd ? 0 : b.st === 'fly' ? 1 : 1 - 1.35 * (b.flare || 0)) - b.tuck) * E2(9)
    if (b.st === 'walk') {
      b.ph += ((Math.abs(b.v) + (b.spin ? 8 : 0)) * dt) / PIG.step
    }
    const p = b.ph % 1,
      i = Math.floor(b.ph) % 2,
      bob = wk * 0.35 * Math.cos(p * TAU)
    Object.assign(R.root, {
      x: b.x,
      y: b.y,
      z: b.z + (gnd ? 10.7 - b.sq + bob : 11.5 - 1.6 * (b.tuck > 0 ? b.tuck : 0)) * k,
      yaw: b.a,
      pitch: b.pitch,
      roll: b.roll + wk * 0.05 * (i ? 1 : -1) * Math.sin(p * Math.PI),
    })
    R.reset()
    if (!gnd) R.root.z += Math.cos(b.w) * -0.9 * k * b.flap
    R.set('tail', 0, gnd ? 0.06 - 0.35 * pk : -0.1 - 0.3 * (b.flare || 0), 0)
      .set('tailL', 0.42 * b.fan, 0, 0)
      .set('tailR', -0.42 * b.fan, 0, 0)
    // wings: down with the arm out straight, up with the hand folded back
    const open = !gnd || (cr && b.t > 0.05) || b.land > 0
    b.open = open
    if (open) {
      const s = b.land > 0 ? mix(0.45, 1, b.land / 0.24) : gnd ? 0.55 : Math.min(1, 0.6 + b.t * 5),
        c = Math.cos(b.w),
        up = Math.max(0, Math.sin(b.w)),
        A = b.flap,
        roll = gnd ? 1.15 : 0.14 + 0.2 * (b.flare || 0) + A * (c > 0 ? 1.02 : 0.72) * c
      R.shift('wing', null, s)
        .set('wing', gnd ? 0.7 : 0.12 + 0.3 * up * A - 0.3 * (b.flare || 0), 0.16 * A * Math.sin(b.w), roll)
        .set('hand', 0.18 + 0.85 * up * A, 0, 0.5 * A * Math.cos(b.w - 1.15) - 0.05)
    }
    for (const f of b.feet)
      if (!gnd) {
        const q = b.tuck
        R.set('leg' + f.q, 0, mix(0.35, -0.75, (q + 0.35) / 1.35), 0)
          .set('tars' + f.q, 0, mix(0.1, -1.25, (q + 0.35) / 1.35), 0)
          .set('foot' + f.q, 0, mix(0.25, -1.1, (q + 0.35) / 1.35), 0)
      }
    R.solve()
    this.head(b, dt, gnd, pk, p, wk)
    if (gnd) this.legs(b, dt, p, i)
    if (open) {
      // the left wing: the right one, seen in a mirror down the middle of the back
      const B = R.ix.body,
        m = R.mats(),
        n = [B.R[1], B.R[4], B.R[7]],
        lw = b.lw
      for (const w of ['wing', 'hand', 'body']) {
        const j = R.ix[w].i * 12
        for (let c = 0; c < 4; c++) {
          const v = [m[j + c], m[j + 4 + c], m[j + 8 + c]]
          if (c === 3) for (let r = 0; r < 3; r++) v[r] -= B.at[r]
          const d = 2 * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2])
          for (let r = 0; r < 3; r++) lw[j + r * 4 + c] = v[r] - n[r] * d + (c === 3 ? B.at[r] : 0)
        }
      }
    } else R.mats()
  }
  head(b, dt, gnd, pk, p, wk) {
    const { rig: R, k } = b,
      B = R.ix.body,
      c = Math.cos(b.a),
      s = Math.sin(b.a),
      base = R.pt('neck1', [5.6, 0, 13]),
      put = (f, u, l = 0) => [base[0] + (c * f - s * l) * k, base[1] + (s * f + c * l) * k, base[2] + u * k]
    let T,
      yaw = b.a,
      pit = -0.05
    if (gnd) {
      if (b.st === 'crouch') {
        T = put(4.4, 5.2)
        b.H = b.H ? V3.mix(b.H, T, ease(dt, 20)) : T
      } else {
        const N = put(3.3, 4.9),
          z = N[2]
        if (!b.H) b.H = N.slice()
        const gap = Math.hypot(b.H[0] - N[0], b.H[1] - N[1])
        if (b.v > 4 || b.spin) {
          if (p < 0.34) {
            if (!b.th) {
              b.th = true
              b.H0 = b.H.slice()
            }
            const e = sstep(0, 0.32, p),
              lead = PIG.step * (0.67 - p) * wk
            b.H = [mix(b.H0[0], N[0] + c * lead, e), mix(b.H0[1], N[1] + s * lead, e), 0]
          } else b.th = false
        } else if (gap > 0.9 * k || b.sn) {
          b.sn = gap > 0.15 * k
          const e = ease(dt, 20)
          b.H[0] += (N[0] - b.H[0]) * e
          b.H[1] += (N[1] - b.H[1]) * e
        }
        {
          const dx = b.H[0] - N[0],
            dy = b.H[1] - N[1],
            g = Math.hypot(dx, dy),
            m = 2.9 * k
          if (g > m) {
            b.H[0] = N[0] + (dx / g) * m
            b.H[1] = N[1] + (dy / g) * m
          }
        }
        b.hz = (b.hz ?? z) + (z - (b.hz ?? z)) * E1(dt, 12)
        b.H[2] = b.hz
        // quick looks, then still
        b.lookT -= dt
        if (b.lookT < 0) {
          b.lookT = rnd(0.35, 1.5)
          b.want = wk > 0.3 ? rnd(-0.15, 0.15) : rnd(-1, 1)
          b.tilt = Math.random() < 0.25 ? rnd(-0.35, 0.35) : 0
        }
        b.look += ((b.want || 0) * (1 - pk) - b.look) * ease(dt, 26)
        yaw += b.look
        T = b.H
        if (pk > 0 && b.at) {
          const a = Math.atan2(b.at[1] - base[1], b.at[0] - base[0]),
            G = [b.at[0] - Math.cos(a) * 2.2 * k, b.at[1] - Math.sin(a) * 2.2 * k, 5.1 * k]
          T = V3.mix(T, G, pk)
          yaw = b.a + wrap(a - b.a) * pk
          pit = mix(pit, -1.16, pk)
        } else if (b.md === 'peck') pit = -0.4
      }
      b.hp += (pit - b.hp) * E1(dt, pk > 0 ? 60 : 16)
      b.rel = M3.v(M3.t(B.R), V3.sub(T, B.at))
    } else {
      const to = V3.mul([11.9, 0, 4.9 - 1.5 * (b.flare || 0)], k)
      b.rel = V3.mix(b.rel, to, ease(dt, 12))
      T = V3.add(B.at, M3.v(B.R, b.rel))
      b.H = T.slice()
      b.hp += (-0.08 - b.hp) * E1(dt, 12)
      b.hz = undefined
      b.th = false
    }
    R.reach('neck1', 'neck2', 'head', T, [c, s, -0.35])
    R.world('head', M3.euler(yaw, b.hp, gnd ? (b.tilt || 0) * (1 - pk) : b.roll * 0.3))
  }
  legs(b, dt, p, i) {
    const { rig: R, k } = b,
      mv = Math.abs(b.v) > 2.5 || b.spin,
      c = Math.cos(b.a),
      s = Math.sin(b.a),
      dir = b.v < 0 ? -1 : 1
    b.feet.forEach((f, j) => {
      const n = this.under(b, f.s)
      if (mv && j === i && p < 0.62) {
        if (!f.up) {
          f.up = true
          f.sx = f.x
          f.sy = f.y
          f.sa = f.a
        }
        const e = sstep(0, 0.6, p),
          ah = PIG.step * 0.72 * clamp(Math.abs(b.v) / 12, 0, 1) * dir + (b.v * (0.6 - p) * PIG.step) / Math.max(6, Math.abs(b.v))
        f.x = mix(f.sx, n[0] + c * ah, e)
        f.y = mix(f.sy, n[1] + s * ah, e)
        f.a = f.sa + wrap(b.a - f.sa) * e
        f.z = Math.sin(Math.PI * Math.min(1, p / 0.6)) * 1.9 * k
        f.th = Math.sin(Math.PI * Math.min(1, p / 0.6))
      } else {
        f.up = false
        f.z *= 1 - ease(dt, 30)
        f.th *= 1 - ease(dt, 24)
        const g = Math.hypot(f.x - n[0], f.y - n[1])
        if (g > 5.6 * k || (!mv && g > 1.6 * k)) {
          const e = ease(dt, mv ? 30 : 9)
          f.x += (n[0] - f.x) * e
          f.y += (n[1] - f.y) * e
          f.a += wrap(b.a - f.a) * e
        }
      }
      R.reach('leg' + f.q, 'tars' + f.q, 'foot' + f.q, [f.x, f.y, f.z + 0.85 * k], [-c, -s, 0.1])
      R.world('foot' + f.q, M3.euler(f.a, -0.9 * f.th, 0))
    })
  }

  // ---- drawing
  items(b) {
    const zoom = ((this.E.view[2] * this.E.cv.width) / W) * b.k,
      o = { lit: b.lit, glow: b.glow, tint: b.tint, shells: zoom > 3.4 ? 4 : zoom > 2.4 ? 2 : 1, dens: 2.1, noshade: b.lit < 0.35 },
      m = b.rig.m
    return b.open
      ? [
          { m: this.M, mats: m, group: 'body', ...o },
          { m: this.W, mats: m, group: 'wing', ...o },
          { m: this.W, mats: b.lw, group: 'wing', ...o },
        ]
      : [{ m: this.M, mats: m, group: 'sit', ...o }]
  }
  seen(b, L) {
    if (b.st === 'gone') return false
    const [vx, vy, k] = this.E.view,
      a = W / 2 / k + 26,
      h = H / 2 / k + 26,
      in1 = ([x, y]) => Math.abs(x - vx) < a && Math.abs(y - vy) < h
    return in1(this.shown(b.x, b.y, b.z)) || in1([b.x + 0.62 * b.z, b.y + 0.71 * b.z])
  }
  /** Work only on the part of the picture these points are in (with room for a bird around them). */
  clip(pts, f, m = 28) {
    const { E, S } = this,
      gl = S.gl,
      fb = E.sn,
      [vx, vy, k] = E.view,
      b = [1e9, 1e9, -1e9, -1e9]
    for (const [x, y] of pts) {
      b[0] = Math.min(b[0], x - m)
      b[1] = Math.min(b[1], y - m)
      b[2] = Math.max(b[2], x + m)
      b[3] = Math.max(b[3], y + m)
    }
    const X = (x) => clamp(Math.round((((x - vx) * k) / W + 0.5) * fb.w), 0, fb.w),
      Y = (y) => clamp(Math.round((0.5 - ((y - vy) * k) / H) * fb.h), 0, fb.h),
      x0 = X(b[0]),
      y0 = Y(b[3])
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(x0, y0, X(b[2]) - x0, Y(b[1]) - y0)
    f()
    gl.disable(gl.SCISSOR_TEST)
  }
  /** Shadows of them all on the road, then the ones low enough to be under a streetcar's roof line. */
  low() {
    const { E, S } = this,
      eye = S.eye,
      L = V3.norm(E.def.L),
      on = this.b.filter((b) => this.seen(b))
    this.hi = []
    if (!on.length) return
    const bb = [1e9, 1e9, -1e9, -1e9]
    let top = 12
    for (const b of on) {
      const sx = b.x - (L[0] / L[2]) * b.z,
        sy = b.y - (L[1] / L[2]) * b.z
      bb[0] = Math.min(bb[0], b.x, sx)
      bb[1] = Math.min(bb[1], b.y, sy)
      bb[2] = Math.max(bb[2], b.x, sx)
      bb[3] = Math.max(bb[3], b.y, sy)
      top = Math.max(top, b.z)
    }
    const all = on.map((b) => [b, this.items(b)]),
      c = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2, top / 2],
      r = Math.hypot(bb[2] - bb[0], bb[3] - bb[1], top) / 2 + 30
    S.eye = this.o.eye
    S.begin(
      all.flatMap((q) => q[1]),
      c,
      r,
    )
    this.clip(
      on.flatMap((b) => [
        [b.x, b.y],
        [b.x - (L[0] / L[2]) * b.z, b.y - (L[1] / L[2]) * b.z],
      ]),
      () =>
        S.shadow(E.sn, {
          soft: 0.05,
          balls: on
            .filter((b) => b.z < 20)
            .flatMap((b) => [
              [b.x - Math.cos(b.a) * 1.5, b.y - Math.sin(b.a) * 1.5, b.z + 8 * b.k, 5.2 * b.k],
              [b.feet[0].x, b.feet[0].y, b.z + 0.8, 1.5],
            ]),
          ao: 0.7,
        }),
      48,
    )
    const at = (q) => q.map(([b]) => this.shown(b.x, b.y, b.z)),
      lo = all.filter(([b]) => b.z < 60),
      hi = all.filter(([b]) => b.z >= 60)
    this.hi = hi.flatMap((q) => q[1])
    this.hiAt = at(hi)
    if (lo.length)
      this.clip(at(lo), () =>
        S.draw(
          E.sn,
          lo.flatMap((q) => q[1]),
        ),
      )
    S.eye = eye
  }
  high() {
    if (!this.hi?.length) return
    const { S, E } = this,
      eye = S.eye
    S.eye = this.o.eye
    S.camera()
    S.lb = [0, 0, 0, 0]
    this.clip(this.hiAt, () => S.draw(E.sn, this.hi))
    S.eye = eye
  }
}
const E1 = (dt, r) => (dt ? ease(dt, r) : 1)
