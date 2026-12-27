import { rnd } from './paint'
import { H, TAU, W, clamp, ease, mix, sstep, wrap } from './engine'
import { M3, Rig, V3 } from './stage3'

// The pigeons on King Street, in three dimensions. On foot the head stays still in the world while the body walks under it, then
// snaps forward. They graze as a loose flock, get out of the way of the streetcar and the raccoon, and gather for food. A flight
// is a crouch, a steep climb on hard fast strokes, a turn round the junction with the others, a glide, a flare and a short run.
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
/**
 * One wingbeat, `p` from 0 to 1: a hard open downstroke, then a quicker flick up with the hand folded. Returns how high the arm is
 * (1 top, -1 bottom), how far the hand is shut, and the lag of the feathers behind the arm (bent up going down, trailing going up).
 */
const beat = (p) => {
  if (p < 0.56) {
    const u = (p / 0.56) ** 0.9
    return [Math.cos(Math.PI * u), 0, Math.sin(Math.PI * u)]
  }
  const u = (p - 0.56) / 0.44
  return [-Math.cos(Math.PI * u), Math.sin(Math.PI * u) ** 0.7, -Math.sin(Math.PI * u)]
}
export class Flock3 {
  /**
   * o: homes [[x, y]...]; sun(x, y, z): 0..1; warm: weather to bask in; crumbs(): [{ x, y, s, r? }...] lying about, `r` if it is a whole
   * piece of food; eat(crumb), toss(crumb, angle);
   * tram(x, y): the streetcar as seen from there: how far `ahead` of its front (negative beside or behind it), which `side` of the
   * track and how far, the `berth` a bird needs, its speed `v`, the way off the track `n`, its front `at`, and whether it is `past`;
   * raccoon(): { x, y, vx, vy, busy, keep: [{ x, y, r }...] circles in the picture that no bird may cross };
   * gap(x, y): [how far from the raccoon's outline, and the way out]; meal(): { x, y, r } food worth watching, and how near is too near.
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
          fold: 1,
          neck: 0,
          heedT: 0,
          warm: 0,
          fed: 0,
          flew: 0,
          dare: 0,
          cross: 0,
          bold: rnd(0, 1),
          nerve: rnd(0.8, 1.25),
          pitch: 0.28,
          roll: 0,
          sq: 0,
          lit: 1,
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
      if (o.asleep?.() || b.i < 2) {
        b.st = 'gone'
        b.wait = o.asleep?.() ? 1 : rnd(1, 3)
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

  // ---- where a bird may be
  /** Turn a heading so that the way ahead goes round the raccoon, no wider than the place `goal` it is bound for. */
  round(b, h, goal) {
    const p = this.shown(b.x, b.y, b.z)
    for (const c of this.keep) {
      const dx = c.x - p[0],
        dy = c.y - p[1],
        d = Math.hypot(dx, dy),
        to = Math.atan2(dy, dx),
        r = goal ? Math.min(c.r + 8, Math.hypot(goal[0] - c.x, goal[1] - c.y) - 3) : c.r + 8
      if (r < 5 || (goal && d > Math.hypot(goal[0] - p[0], goal[1] - p[1]) + c.r)) continue
      if (d < r) {
        const out = wrap(h - to - Math.PI)
        h = to + Math.PI + clamp(out, -1.1, 1.1)
      } else {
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
  /** Will a streetcar leave (x, y) alone for the next `t` seconds? */
  quiet(x, y, t) {
    const c = this.o.tram(x, y)
    return c.past || Math.abs(c.side) > c.berth || c.ahead > Math.max(c.v, 60) * t
  }
  /** Is the raccoon about to walk through (x, y)? */
  crossed(x, y) {
    const c = this.coon,
      v = Math.hypot(c.vx, c.vy)
    if (v < 6) return false
    const l = ((x - c.x) * c.vx + (y - c.y) * c.vy) / v
    return l > 0 && l < v * 2.5 && Math.abs((x - c.x) * c.vy - (y - c.y) * c.vx) / v < 44
  }
  /** A good place to stand for a while: in the picture, off the raccoon and its way, and out of the streetcar's. */
  open(x, y, t = 5, m = 12) {
    return x > 24 && x < W - 24 && y > 20 && y < H - 18 && this.clearOf(x, y, m) && this.quiet(x, y, t) && !this.crossed(x, y)
  }
  /** Room for a bird here? Others count where they are, or where they are about to land. */
  room(b, x, y, d) {
    return !this.b.some((q) => {
      if (q === b || q.st === 'gone' || q.st === 'fly' || (q.st === 'crouch' && q.next === 'fly')) return false
      if (q.st !== 'walk') return Math.hypot(q.gx - x, q.gy - y) < d
      return [6, -6].some((l) => Math.hypot(q.x + Math.cos(q.a) * l - x, q.y + Math.sin(q.a) * l - y) < d)
    })
  }
  /** Is nobody else walking to that same place? */
  unclaimed(b, x, y, d) {
    return !this.b.some((q) => q !== b && q.st === 'walk' && q.md === 'go' && !q.feed && Math.hypot(q.tx - x, q.ty - y) < d)
  }
  /** The nearest good place to (x, y), looking outward from it. */
  spot(b, x, y, t = 5) {
    const a0 = rnd(0, TAU)
    for (let i = 0; i < 60; i++) {
      const r = Math.sqrt(i) * 13,
        p = [x + Math.cos(a0 + i * 2.4) * r, y + Math.sin(a0 + i * 2.4) * r]
      if (this.open(...p, t) && this.room(b, ...p, 30)) return p
    }
    return null
  }
  /** Nothing on the straight line to (x, y): no streetcar, now or in the next `t` seconds. */
  through(b, x, y, t = 3) {
    return [0.2, 0.4, 0.6, 0.8, 1].every((q) => this.quiet(mix(b.x, x, q), mix(b.y, y, q), t))
  }
  /** Can a bird come in low over the last stretch before (x, y), heading `a`? */
  runway(x, y, a) {
    const c = Math.cos(a),
      s = Math.sin(a)
    return this.through({ x: x - c * 180, y: y - s * 180 }, x, y) && [30, 70].every((l) => this.clearOf(x - c * l, y - s * l, 4))
  }

  // ---- up and away
  /** Explode off the road toward `a` after `wait` seconds, then wheel round with whoever else went up. */
  burst(b, a, wait = 0) {
    a = this.along(b, a)
    if (this.wheel && this.E.t - this.wheel.t < 1.5) this.wheel.t = this.E.t
    else {
      const x = W / 2 + rnd(-50, 50),
        y = rnd(165, 205)
      this.wheel = { t: this.E.t, x, y, r: rnd(80, 115), s: Math.sign((b.x - x) * Math.sin(a) - (b.y - y) * Math.cos(a)) || 1 }
    }
    Object.assign(b, { st: 'crouch', next: 'fly', t: -wait, fa: a, sp: rnd(128, 152), top: rnd(108, 146), wheel: this.wheel, wide: rnd(-16, 22) })
    Object.assign(b, { stay: rnd(2.2, 5), leave: this.o.asleep?.() || Math.random() < 0.12, feed: null, dodge: false, seek: 0 })
  }
  /** Something bad at (x, y). Those within R go up, the nearest first, and `spread` of the others near them follow. */
  scare(x, y, R, spread = 0) {
    for (const b of this.b) {
      if (b.st !== 'walk' && !(b.st === 'crouch' && b.next === 'in')) continue
      const d = Math.hypot(b.x - x, b.y - y),
        a = Math.atan2(b.y - y, b.x - x) + rnd(-0.45, 0.45)
      if (d < R) this.burst(b, a, d * 0.0028 + rnd(0, 0.08))
      else if (d < R + 90 && Math.random() < spread) this.burst(b, a, 0.12 + d * 0.0028 + rnd(0, 0.16))
      else if (d < R + 130) this.heads(b, x, y, rnd(0.7, 1.8))
    }
  }
  /** Fly to (x, y) and land: a flutter if it is near, a proper flight if it is not. */
  hop(b, x, y, wait = 0) {
    const d = Math.hypot(x - b.x, y - b.y)
    Object.assign(b, { st: 'crouch', next: 'in', t: -wait, gx: x, gy: y, fa: Math.atan2(y - b.y, x - b.x), far: d })
    Object.assign(b, { top: clamp(d * 0.3, 7, 74), sp: 128, dodge: false })
  }
  /** Flutter away from something, a short way. Up with a bang if there is nowhere to go. */
  flit(b, a, d, wait = 0) {
    for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const p = [b.x + Math.cos(a + off) * d, b.y + Math.sin(a + off) * d]
      if (this.open(...p, 2, 4) && this.room(b, ...p, 20) && this.through(b, ...p, 2)) {
        b.feed = null
        return this.hop(b, ...p, wait)
      }
    }
    this.burst(b, a, wait)
  }
  /** Head up, and a look at whatever it was. */
  heads(b, x, y, t) {
    b.heed = [x, y]
    b.heedT = Math.max(b.heedT, t)
    if (b.md !== 'go' && b.md !== 'land') this.act(b, 'stand', t * rnd(0.7, 1.1))
    else if (!b.dodge && !b.feed) this.act(b, 'stand', t * rnd(0.4, 0.8))
  }
  act(b, md, t = 0) {
    b.md = md
    b.mt = b.mt0 = t
    b.dodge = false
  }
  /** Go somewhere: on foot if it is close, else on the wing. */
  send(b, x, y, pace = 15) {
    if (Math.hypot(x - b.x, y - b.y) > 150 && b.flew < this.E.t && this.through(b, x, y)) return this.hop(b, x, y, rnd(0.1, 0.4))
    this.act(b, 'go')
    b.tx = x
    b.ty = y
    b.pace = pace
  }
  /** Food has come down at (x, y): the near ones flutter back, the others start. Then they get curious. */
  thud(x, y) {
    for (const b of this.b) {
      if (b.st !== 'walk') continue
      const d = Math.hypot(b.x - x, b.y - y),
        wait = d * 0.002 + rnd(0, 0.07)
      if (d < 26) this.scare(x, y, 60, 0.6)
      else if (d < 62) this.flit(b, Math.atan2(b.y - y, b.x - x) + rnd(-0.3, 0.3), rnd(34, 56), wait)
      else if (d < 230) {
        this.heads(b, x, y, rnd(1, 2))
        if (d < 120) b.jolt = 0.3
      }
    }
  }

  // ---- the frame
  step(dt) {
    const { o } = this,
      asleep = o.asleep?.()
    this.coon = o.raccoon()
    this.keep = this.coon.keep
    if (asleep) {
      /* dusk: off to roost, in ones and twos */ this.off = (this.off || 0) - dt
      const b = this.off < 0 && this.b.find((b) => b.st === 'walk')
      if (b) {
        this.scare(b.x + rnd(-6, 6), b.y + rnd(-6, 6), Math.random() < 0.4 ? 34 : 12)
        this.off = rnd(0.15, 0.5)
      }
    }
    this.tick -= dt
    if (this.tick < 0) {
      this.tick = 0.25
      this.crumbs()
      this.drift()
    }
    for (const b of this.b) {
      b.t += dt
      if (b.st === 'gone') {
        this.gone(b)
        continue
      }
      if (b.st === 'walk') this.foot(b, dt)
      else if (b.st === 'crouch') this.crouch(b, dt)
      else this.air(b, dt)
      b.lit += (o.sun(b.x, b.y, b.z) - b.lit) * ease(dt, 9)
      if (o.glow) b.glow = o.glow(b.x, b.y)
      this.solve(b, dt)
    }
  }
  /** The flock grazes: every so often it moves on to another patch of road, most of it on foot. */
  drift() {
    const t = this.E.t
    if (this.patch && t < this.patch.t && this.quiet(this.patch.x, this.patch.y, 0)) return
    for (let i = 0; i < 12; i++) {
      const x = rnd(60, W - 90),
        y = rnd(45, H - 45)
      if (!this.open(x, y, 9, 40)) continue
      this.patch = { x, y, t: t + rnd(16, 30) }
      this.b.forEach((b, j) => {
        const a = j * 2.4 + rnd(-0.4, 0.4),
          r = 22 * Math.sqrt(j + 0.6)
        if (Math.random() < 0.8) {
          b.hx = clamp(x + Math.cos(a) * r * 1.3, 30, W - 30)
          b.hy = clamp(y + Math.sin(a) * r, 24, H - 24)
        }
      })
      return
    }
  }

  // ---- food
  /** Can a bird get at this crumb? Near a raccoon at its meal only a bold one tries, one at a time. */
  safe(b, c) {
    const [g] = this.o.gap(c.x, c.y)
    return this.quiet(c.x, c.y, 1.6) && (g > 38 || (this.coon.busy && g > 13 && b.dare < this.E.t && (!this.nip || this.nip === b)))
  }
  /** Who goes for what: the hungry birds nearest the crumbs, more of them the more there is. */
  crumbs() {
    const all = this.o.crumbs()
    if (this.nip && !this.nip.feed) this.nip = null
    let n = 0
    for (const b of this.b) {
      if (b.feed && !all.includes(b.feed)) b.feed = null
      if (b.feed) n++
    }
    if (!all.length) return
    const want = Math.min(6, Math.ceil(all.length / 2)) - n,
      m = all[Math.floor(all.length / 2)],
      far = (b) => Math.hypot(b.x - m.x, b.y - m.y)
    const idle = this.b.filter((b) => b.st === 'walk' && !b.feed && !b.dodge && b.heedT < 0.2 && b.md !== 'peck' && b.md !== 'land' && b.fed < this.E.t)
    for (const b of idle.sort((p, q) => far(p) - far(q)).slice(0, Math.max(0, want))) this.pick(b)
  }
  /** Choose a crumb, near, not spoken for and ahead rather than behind, and set off for it. */
  pick(b) {
    let best = null
    for (const c of this.o.crumbs()) {
      if (this.b.filter((q) => q !== b && q.feed === c).length > (c.r ? 3 : 0)) continue
      const d = Math.hypot(c.x - b.x, c.y - b.y) + 7 * Math.abs(wrap(Math.atan2(c.y - b.y, c.x - b.x) - b.a)) + (this.room(b, c.x, c.y, 12) ? 0 : 30)
      if ((!best || d < best[0]) && this.safe(b, c) && this.through(b, c.x, c.y, 1.6)) best = [d, c]
    }
    if (!best) return false
    const c = best[1],
      d = Math.hypot(c.x - b.x, c.y - b.y)
    if (d > 150 && b.flew < this.E.t && this.b.filter((q) => q.next === 'in' && q.st !== 'walk').length < 2) {
      const a = Math.atan2(b.y - c.y, b.x - c.x)
      for (const off of [0, 0.5, -0.5, 1, -1]) {
        const p = [c.x + Math.cos(a + off) * 34, c.y + Math.sin(a + off) * 34]
        if (this.open(...p, 3, 6) && this.room(b, ...p, 24) && this.through(b, ...p)) {
          this.hop(b, ...p, rnd(0, 0.5))
          return true
        }
      }
    }
    b.feed = c
    if (this.o.gap(c.x, c.y)[0] <= 38) this.nip = b
    this.act(b, 'go')
    b.pace = 34
    return true
  }
  /** Down, touch, up: the crumb goes at the touch. A big one is shaken, and flies. */
  pecks(b, dt) {
    const was = b.pt
    b.pt += dt
    if (was < 0.13 && b.pt >= 0.13 && b.feed) {
      const c = b.feed
      b.feed = null
      b.ate = true
      if (c.s > 0.95 && Math.random() < 0.6) {
        b.shake = 0.34
        this.o.toss(c, b.a + rnd(-1.2, 1.2))
      } else this.o.eat(c)
      if (this.nip === b) {
        // and out again before the raccoon minds
        this.nip = null
        b.ate = false
        b.dare = this.E.t + rnd(2.5, 6)
        const a = Math.atan2(b.y - this.coon.y, b.x - this.coon.x)
        this.act(b, 'go')
        b.tx = b.x + Math.cos(a) * 40
        b.ty = b.y + Math.sin(a) * 40
        b.pace = 40
        return
      }
      this.jostle(b)
    }
    if (b.pt < 0.36) return
    b.pt = -rnd(0.02, 0.12)
    if (--b.n > 0) {
      if (!b.ate) b.at = this.ahead(b)
    } else {
      this.act(b, 'stand', rnd(0.15, 0.7))
      if (b.ate) {
        b.ate = false
        if (!this.pick(b)) b.mt = rnd(0.6, 1.6)
      }
    }
  }
  /** Two birds after the same crumbs: one lunges, the other gives way. */
  jostle(b) {
    if (b.cross > this.E.t) return
    const q = this.b.find((q) => q !== b && q.st === 'walk' && !q.dodge && Math.hypot(q.x - b.x, q.y - b.y) < 24)
    if (!q || Math.random() < 0.55) return
    b.cross = this.E.t + rnd(4, 9)
    q.cross = this.E.t + rnd(2, 5)
    this.act(b, 'lunge', 0.42)
    b.at = [q.x, q.y]
    const a = Math.atan2(q.y - b.y, q.x - b.x) + rnd(-0.5, 0.5)
    q.feed = null
    q.fed = this.E.t + rnd(0.8, 1.6)
    if (Math.random() < 0.25) return this.flit(q, a, rnd(26, 38), 0.1)
    this.act(q, 'go')
    q.tx = q.x + Math.cos(a) * rnd(16, 26)
    q.ty = q.y + Math.sin(a) * rnd(16, 26)
    q.pace = 38
  }
  /** Places round the raccoon's meal, or a piece of food it hasn't got to: near enough to see, far enough to be safe. */
  gather(b) {
    const m = this.o.meal()
    if (!m || Math.hypot(m.x - b.x, m.y - b.y) > 260) return false
    const to = Math.atan2(b.y - m.y, b.x - m.x),
      d = Math.hypot(b.x - m.x, b.y - m.y),
      r = m.r + mix(36, 8, b.bold)
    b.heed = [m.x, m.y]
    if (Math.abs(d - r) < 12 && Math.random() < 0.72) {
      // there already: watch it, and pretend to feed
      if (Math.random() < 0.3) this.peckAbout(b, 1)
      else this.act(b, 'watch', rnd(1.2, 3.6))
      return true
    }
    for (let i = 0; i < 8; i++) {
      const a = to + (i % 2 ? 1 : -1) * (i * 0.28 + rnd(0, 0.25)),
        l = r + rnd(-5, 8),
        p = [m.x + Math.cos(a) * l, m.y + Math.sin(a) * l]
      if (!this.open(...p, 3, 0) || !this.room(b, ...p, 22) || !this.unclaimed(b, ...p, 22) || !this.through(b, ...p)) continue
      this.send(b, ...p, d > r + 40 ? 34 : 17)
      return true
    }
    return false
  }

  // ---- on foot
  /** Get out of the way of the streetcar and the raccoon. True if the bird has left the ground. */
  danger(b) {
    const c = this.o.tram(b.x, b.y),
      need = c.berth - Math.abs(c.side),
      left = c.ahead / Math.max(c.v, 40)
    if (c.past || c.ahead > 700) b.saw = false
    else if (c.v > 4 && need > -60) {
      if (!b.saw && left < 2.3 * b.nerve + 0.5) {
        b.saw = true
        if (!b.dodge) this.heads(b, ...c.at, rnd(0.9, 1.8))
      }
      if (need > 0) {
        const s = Math.abs(c.side) < 12 ? (b.out ??= Math.sign(Math.cos(b.a) * c.n[0] + Math.sin(b.a) * c.n[1]) || 1) : Math.sign(c.side)
        // on the wing it is clear in half the time it takes on foot
        if (left < 0.5 + need / 100 + 0.25 * b.nerve) {
          this.burst(b, Math.atan2(c.n[1] * s, c.n[0] * s) + rnd(-0.4, 0.4), rnd(0, 0.06))
          for (const q of this.b)
            if (q !== b && q.st === 'walk' && !q.dodge && Math.hypot(q.x - b.x, q.y - b.y) < 46) {
              if (Math.random() < 0.3) this.burst(q, b.fa + rnd(-0.4, 0.4), rnd(0.1, 0.3))
              else this.heads(q, ...c.at, rnd(0.6, 1.4))
            }
          return true
        }
        if (!b.dodge && left < 2.5 * b.nerve) this.aside(b, c.n[0] * s, c.n[1] * s, need + rnd(8, 24), left < 2 ? 46 : 38)
      } else b.out = undefined
    } else if (c.v <= 4 && need > 0 && c.ahead < 60 && !b.dodge) {
      const s = Math.sign(c.side) || 1
      this.aside(b, c.n[0] * s, c.n[1] * s, need + rnd(8, 24), 18)
    }
    return this.shy(b)
  }
  aside(b, nx, ny, d, pace) {
    let x, y
    for (let i = 0; i < 6; i++) {
      x = clamp(b.x + nx * d + rnd(-9, 9) * i, 18, W - 18)
      y = clamp(b.y + ny * d + rnd(0, 5) * i * Math.sign(ny), 14, H - 12)
      if (this.room(b, x, y, 20) && this.unclaimed(b, x, y, 20)) break
    }
    b.feed = null
    // and not from a good place into the streetcar
    if (!this.clearOf(x, y) || (this.quiet(b.x, b.y, 1) && !this.through(b, x, y, 1))) return
    this.act(b, 'go')
    Object.assign(b, { tx: x, ty: y, pace, dodge: true })
  }
  /** Mind the raccoon: step aside from one that ambles this way, flutter from one that is nearly here. */
  shy(b) {
    const c = this.coon,
      v = Math.hypot(c.vx, c.vy),
      [g, gx, gy] = this.o.gap(b.x, b.y),
      dx = b.x - c.x,
      dy = b.y - c.y
    if (g > 120) b.seen = false
    else if (!b.seen && v > 6 && g < 80 && !b.dodge && !b.feed) {
      b.seen = true
      this.heads(b, c.x, c.y, rnd(0.6, 1.4))
    }
    if (v > 6 && g < 130) {
      const t = (dx * c.vx + dy * c.vy) / (v * v),
        mx = dx - c.vx * t,
        my = dy - c.vy * t,
        m = Math.hypot(mx, my) || 1,
        need = 48 - m
      if (t > 0 && t < 1.9 * b.nerve && need > 0) {
        const s = m < 4 ? Math.sign(Math.cos(b.a) * -c.vy + Math.sin(b.a) * c.vx) || 1 : 0,
          n = s ? [(-c.vy / v) * s, (c.vx / v) * s] : [mx / m, my / m]
        if (t < 0.22 + need / 60) {
          this.flit(b, Math.atan2(n[1], n[0]) + rnd(-0.3, 0.3), rnd(46, 74))
          return true
        }
        if (!b.dodge) this.aside(b, ...n, need + rnd(8, 20), 30)
        return false
      }
    }
    if (g < 13 && v > 6) {
      this.flit(b, Math.atan2(gy, gx), rnd(40, 60))
      return true
    }
    if (g < (c.busy ? 17 : 28) && !b.dodge && !b.feed && b.md !== 'go') this.aside(b, gx, gy, 24, 24)
    return false
  }
  foot(b, dt) {
    b.mt -= dt
    b.heedT -= dt
    b.z = 0
    if (this.danger(b)) return
    let v = 0,
      turn = 0
    const pk = 12.5 * b.k,
      face = (p) => wrap(Math.atan2(p[1] - b.y, p[0] - b.x) - b.a)
    if (b.md === 'peck') this.pecks(b, dt)
    else if (b.md === 'land') {
      v = 30 * sstep(0, b.mt0, b.mt)
      if (b.mt < 0) this.act(b, 'stand', b.feed ? 0 : rnd(0.3, 1.2))
    } else if (b.md === 'lunge') {
      turn = face(b.at)
      v = 30 * sstep(0.1, 0.3, b.mt)
      if (b.mt < 0) this.act(b, 'stand', rnd(0.1, 0.5))
    } else if (b.md === 'go') {
      const c = b.feed,
        tx = c ? c.x : b.tx,
        ty = c ? c.y : b.ty,
        d = Math.hypot(tx - b.x, ty - b.y)
      let a = Math.atan2(ty - b.y, tx - b.x)
      if (!c) a = this.round(b, a, [tx, ty])
      const off = wrap(this.past(b, a, d) - b.a),
        stop = c ? pk + (c.r || 0) : 3
      if (c && !this.safe(b, c) && b.mt < -0.4) {
        b.feed = null
        this.act(b, 'stand', 0.3)
      } else if (c && d < stop - 5) {
        v = -12
        turn = off
      } else if (d > stop + (c ? 2 : 0.8) && (c || d > 24 || this.room(b, tx, ty, 13))) {
        turn = off
        v = (Math.abs(off) > 1 ? 0.3 : 1) * b.pace * clamp((d - stop) / 9, 0.35, 1)
      } else if (c && Math.abs(off) > 0.5) turn = off
      else if (c) {
        b.md = 'peck'
        b.pt = 0
        b.n = 1
        b.at = c.r ? [b.x + Math.cos(a) * pk, b.y + Math.sin(a) * pk] : [c.x, c.y]
      } else this.act(b, 'stand', rnd(0.4, 1.5))
      if (b.mt < -8) {
        b.feed = null
        this.act(b, 'stand', 0.6)
      }
    } else {
      if (b.md === 'watch' && Math.abs(face(b.heed)) > 0.5) turn = face(b.heed)
      if (b.mt < 0) this.next(b)
    }
    v = this.apart(b, v, dt)
    b.v += (v - b.v) * ease(dt, 9)
    b.a += clamp(turn * 6, -5, 5) * dt
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
    b.spin = Math.abs(turn) > 0.25
    this.nudge(b)
  }
  /** Never touching the raccoon, whatever else goes on. */
  nudge(b) {
    const [g, nx, ny] = this.o.gap(b.x, b.y)
    if (g >= 9) return
    b.x += nx * (9 - g)
    b.y += ny * (9 - g)
  }
  /** What to do next: food if there is any, then keep up with the flock, then the long quiet business of being a pigeon. */
  next(b) {
    if (this.gather(b)) return
    const { hx, hy } = b,
      home = Math.hypot(b.x - hx, b.y - hy),
      q = Math.random()
    if (home > 34 && q < 0.7 && this.open(hx, hy, 6)) {
      // most of the way there in short walks, picking at the road as it goes
      if (home > 170 && Math.random() < 0.4 && this.through(b, hx, hy)) return this.hop(b, hx, hy, rnd(0.2, 0.5))
      const l = Math.min(home, rnd(26, 60)),
        a = Math.atan2(hy - b.y, hx - b.x) + rnd(-0.3, 0.3),
        p = [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l]
      if (this.through(b, ...p, 5)) return this.send(b, ...p, rnd(14, 22))
    }
    if (q < 0.42) this.peckAbout(b, Math.floor(rnd(1, 5)))
    else if (q < 0.7) {
      const a = b.a + rnd(-1.3, 1.3),
        r = rnd(10, 26),
        p = [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r]
      if (this.open(...p, 4, 0) && this.room(b, ...p, 14)) this.send(b, ...p, rnd(12, 18))
      else this.act(b, 'stand', rnd(0.3, 0.9))
    } else if (q < 0.8) this.act(b, 'stand', rnd(0.8, 2.6))
    else if (q < 0.9) {
      this.act(b, 'preen', rnd(2.4, 5.5))
      b.side = Math.random() < 0.5 ? -1 : 1
    } else if (q < 0.95 && this.quiet(b.x, b.y, 6)) {
      this.act(b, 'loaf', rnd(5, 11))
      b.warm = this.o.warm && b.lit > 0.6 ? 1 : 0
      b.side = Math.random() < 0.5 ? -1 : 1
    } else if (q < 0.975) {
      this.act(b, 'stretch', 1.5)
      b.side = Math.random() < 0.5 ? -1 : 1
    } else {
      this.act(b, 'stand', 0.8)
      b.shake = 0.6
    }
  }
  peckAbout(b, n) {
    this.act(b, 'peck')
    b.pt = 0
    b.n = n
    b.at = this.ahead(b)
  }
  ahead(b) {
    const a = b.a + rnd(-0.25, 0.25),
      r = 12.5 * b.k
    return [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r]
  }
  /** Birds on foot give each other room. Returns the speed it can still walk at. */
  apart(b, v, dt) {
    for (const n of this.b) {
      if (n === b || n.st !== 'walk' || Math.hypot(b.x - n.x, b.y - n.y) > 26) continue
      for (const l of [5.5, -5.5])
        for (const m of [5.5, -5.5]) {
          const dx = b.x + Math.cos(b.a) * l - n.x - Math.cos(n.a) * m,
            dy = b.y + Math.sin(b.a) * l - n.y - Math.sin(n.a) * m,
            d = Math.hypot(dx, dy) || 1,
            g = 10.5 - d
          if (g > 0) {
            const u = Math.min(g, 6) * dt * 9
            b.x += (dx / d) * u
            b.y += (dy / d) * u
            b.a += ((Math.cos(b.a) * dy - Math.sin(b.a) * dx) / d) * Math.sign(l) * Math.min(g, 4) * dt * 0.7
            if (l > 0 && v > 0 && dx * Math.cos(b.a) + dy * Math.sin(b.a) < 0) v *= 0.35
          }
        }
    }
    return v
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

  // ---- on the wing
  /** Down on its legs with the wings going up, round to face the way out, and off. */
  crouch(b, dt) {
    b.v *= 1 - ease(dt, 14)
    b.heedT -= dt
    this.nudge(b)
    if (b.t < 0) return
    b.a += clamp(wrap(b.fa - b.a) * 9, -8, 8) * dt
    if (b.t < 0.13) return
    const small = b.next === 'in' && b.far < 90
    Object.assign(b, { st: b.next, t: 0, v: small ? 34 : 62, vz: small ? 60 : 128, w: 0, beat: 1, hard: 1, r: 0, flare: 0, glide: 0 })
  }
  air(b, dt) {
    let h = b.fa,
      v = b.sp,
      zt = b.top,
      quick = 3.4
    if (b.st === 'in') {
      if (!this.quiet(b.gx, b.gy, 0.9) || !this.clearOf(b.gx, b.gy, -8)) {
        // not there any more: somewhere else near by, or go round again
        const p = b.z < 50 && [0.4, -0.4, 0.9, -0.9].map((q) => [b.x + Math.cos(b.a + q) * 60, b.y + Math.sin(b.a + q) * 60]).find((p) => this.open(...p, 3, 0))
        if (!p) return this.again(b)
        ;[b.gx, b.gy] = p
      }
      const d = Math.hypot(b.gx - b.x, b.gy - b.y),
        near = b.far < 90 ? 26 : 62
      h = Math.atan2(b.gy - b.y, b.gx - b.x)
      if (Math.abs(wrap(h - b.a)) > 1.2 && (d < 26 || (b.z < 45 && b.t > 1))) {
        // missed it: down just ahead instead, or up and round
        const l = d < 26 ? 12 : 45,
          p = [b.x + Math.cos(b.a) * l, b.y + Math.sin(b.a) * l]
        if (d > 26 && !this.open(...p, 3, 0)) return this.again(b)
        ;[b.gx, b.gy] = p
      }
      if (d > 20) h = this.round(b, h, [b.gx, b.gy])
      if (b.t > 5 + b.far / 90) return this.again(b)
      v = Math.min(v, Math.sqrt(24 ** 2 + 2 * 95 * Math.max(0, d - 5)))
      zt = Math.min(zt, d < 55 ? 18 * (Math.max(0, d - 10) / 45) ** 1.25 : 18 + (d - 55) * 0.5)
      b.flare = sstep(near, near * 0.35, d) * sstep(0.1, 0.3, b.t)
      quick = 5.5
      if (b.t > 0.2 && b.z < 0.6 && d < 14) return this.touch(b)
    } else {
      b.flare = 0
      const k = b.wheel
      if (!b.leave && b.t > 0.45) {
        // round with the others
        const x = b.x - k.x,
          y = b.y - k.y,
          r = k.r + b.wide
        h = Math.atan2(y, x) + k.s * (Math.PI / 2 + clamp(((Math.hypot(x, y) - r) / r) * 1.3, -0.8, 1))
        b.seek -= dt
        if (b.t > b.stay && b.seek < 0) {
          b.seek = 0.12
          this.landing(b)
          if (b.t > b.stay + 5) b.leave = true
          if (b.leave) b.fa = b.a
        }
      }
      if (b.z < 90 || this.coon.busy) h = this.round(b, h)
      const p = this.shown(b.x, b.y, b.z)
      if (p[0] < -70 || p[0] > W + 70 || p[1] < -70 || p[1] > H + 70) {
        if (b.leave) {
          Object.assign(b, { st: 'gone', t: 0, wait: rnd(2, 7) })
          return
        }
        h = Math.atan2(k.y - b.y, k.x - b.x)
      }
    }
    for (const n of this.b)
      if (n !== b && (n.st === 'in' || n.st === 'fly') && Math.abs(n.z - b.z) < 26) {
        const dx = n.x - b.x,
          dy = n.y - b.y,
          d = Math.hypot(dx, dy)
        if (d < 40 && d > 0.1) {
          const s = Math.sign(wrap(Math.atan2(dy, dx) - h)) || 1
          h -= s * 0.6 * (1 - d / 40)
          if (b.i > n.i) v *= 0.8 + d / 200
        }
      }
    if (b.z < 100) h = this.along(b, h)
    // it banks into a turn, as steeply as the speed and the turn ask for; slow and close to the road it just swings round
    const most = (330 / Math.max(b.v, 40)) * (b.t < 0.4 ? 1.8 : 1)
    b.r += (clamp(wrap(h - b.a) * mix(3.2, 7, b.flare), -most, most) - b.r) * ease(dt, 8)
    b.a += b.r * dt
    b.roll += (Math.atan((b.r * b.v) / 430) * (1 - b.flare) - b.roll) * ease(dt, 10)
    b.v += (v - b.v) * ease(dt, quick)
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
    this.fend(b, dt)
    b.vz += (clamp((zt - b.z) * 3.2, -74, 128) - b.vz) * ease(dt, b.t < 0.35 ? 3 : 7)
    b.z = Math.max(0, b.z + b.vz * dt)
    // hard fast strokes to rise and to brake, easy ones to get along, and a glide when it is coming down anyway
    b.rest = (b.rest ?? 0) - dt
    if (b.rest < -rnd(1.6, 3)) b.rest = rnd(0.5, 1)
    const work = Math.max(b.flare, sstep(1, 0.25, b.t), sstep(30, 90, b.vz), b.far < 90 && b.st === 'in' ? 0.8 : 0),
      glide = work < 0.15 && b.t > 0.9 && (b.vz < -8 || b.rest > 0) ? 1 : 0
    b.hard += (work - b.hard) * ease(dt, 7)
    b.beat += (1 - glide - b.beat) * ease(dt, glide ? 7 : 12)
    b.w += dt * mix(6, 9, b.hard) * mix(0.55, 1, b.beat)
  }
  /** That landing is off: up and round once more. */
  again(b) {
    this.burst(b, b.a)
    Object.assign(b, { st: 'fly', t: 0.45, stay: 1.5, flare: 0 })
  }
  /** Too low to clear the roof: fly beside the streetcar, not at it. */
  along(b, h) {
    const c = this.o.tram(b.x, b.y),
      s = Math.sign(c.side) || 1,
      out = Math.atan2(c.n[1] * s, c.n[0] * s),
      off = wrap(h - out)
    if (c.past || c.ahead > 110 || Math.abs(c.side) > c.wide + 70 || Math.abs(off) < 1.45) return h
    return out + Math.sign(off) * 1.45
  }
  /** Whatever happens, slide off the raccoon in the picture, and off a streetcar that a low bird would fly into. */
  fend(b, dt) {
    const p = this.shown(b.x, b.y, b.z)
    for (const c of this.keep) {
      const dx = p[0] - c.x,
        dy = p[1] - c.y,
        d = Math.hypot(dx, dy) || 1,
        g = c.r + 5 - d
      if (g > 0 && (b.z < 70 || this.coon.busy)) {
        const u = Math.min(150, g * 9) * dt
        b.x += (dx / d) * u
        b.y += (dy / d) * u
      }
    }
    if (b.z > 100) return
    const c = this.o.tram(b.x, b.y),
      // the body swings wider than the track on the curves
      g = c.wide + 24 - Math.abs(c.side)
    if (c.past || c.ahead > 40 || g < 0) return
    const s = Math.sign(c.side) || 1,
      u = Math.min(330, g * 30) * dt
    b.x += c.n[0] * s * u
    b.y += c.n[1] * s * u
  }
  /** Look for somewhere to come down: ahead, not too tight a turn, and near the others. */
  landing(b) {
    let best = null
    for (let i = 0; i < 9; i++) {
      const a = b.a + b.wheel.s * 0.3 + rnd(-0.9, 0.9),
        d = rnd(170, 280),
        x = b.x + Math.cos(a) * d,
        y = b.y + Math.sin(a) * d
      if (!this.open(x, y, 6) || !this.room(b, x, y, 30) || !this.runway(x, y, a)) continue
      const q = Math.hypot(x - b.hx, y - b.hy)
      if (!best || q < best[0]) best = [q, x, y, d]
    }
    if (best) Object.assign(b, { st: 'in', t: 1, gx: best[1], gy: best[2], far: best[3], sp: 132 })
  }
  /** Feet down: a few running steps, then the wings go away. */
  touch(b) {
    b.flew = this.E.t + rnd(8, 16)
    Object.assign(b, { st: 'walk', z: 0, v: 28, flare: 0, down: 0.62, t: 0 })
    this.act(b, 'land', 0.4)
    for (const f of b.feet) {
      const n = this.under(b, f.s)
      Object.assign(f, { x: n[0], y: n[1], up: false, z: 0, a: b.a })
    }
  }
  /** Out of the picture: wait until it is quiet, then come back in on a line that keeps clear of the raccoon. */
  gone(b) {
    if (this.o.asleep?.()) {
      b.wait = b.t + 0.6 + b.i * 0.9
      return
    }
    if (b.t < b.wait) return
    b.t = b.wait - 0.4
    const p = this.spot(b, b.hx, b.hy, 6)
    if (!p) return
    for (let i = 0; i < 6; i++) {
      const a = rnd(0, TAU)
      if (!this.runway(...p, a)) continue
      Object.assign(b, { x: p[0] - Math.cos(a) * 340, y: p[1] - Math.sin(a) * 340, a, z: 118, vz: 0, v: 128, st: 'in', gx: p[0], gy: p[1], far: 340 })
      Object.assign(b, { top: 118, sp: 132, t: 1, md: 'stand', beat: 1, hard: 0, flare: 0, r: 0, H: null, feed: null, dodge: false })
      return
    }
  }

  // ---- the pose
  solve(b, dt) {
    const { rig: R, k } = b,
      gnd = b.st === 'walk' || b.st === 'crouch',
      cr = b.st === 'crouch' && b.t > 0 ? sstep(0, 0.07, b.t) : 0,
      go = b.st === 'crouch' ? sstep(0.07, 0.13, b.t) : 0,
      E2 = (r) => (dt ? ease(dt, r) : 1),
      on = b.st === 'walk' ? b.md : ''
    for (const q of ['down', 'jolt', 'shake']) b[q] = Math.max(0, (b[q] || 0) - dt)
    const pk = on === 'peck' ? sstep(0, 0.12, b.pt) * sstep(0.33, 0.17, b.pt) : 0,
      wk = gnd ? clamp(b.v / 10, 0, 1) : 0,
      run = gnd ? sstep(24, 44, b.v) : 0,
      loaf = on === 'loaf' ? sstep(0, 0.8, b.mt0 - b.mt) * sstep(0, 0.6, b.mt) : 0,
      reach = on === 'stretch' ? sstep(0, 0.35, b.mt0 - b.mt) * sstep(0, 0.4, b.mt) : 0,
      jab = on === 'lunge' ? sstep(0.42, 0.3, b.mt) * sstep(0, 0.2, b.mt) : 0,
      jolt = sstep(0, 0.15, b.jolt) * sstep(0.3, 0.2, b.jolt),
      rise = b.st === 'fly' || b.far < 90 ? sstep(0.9, 0.05, b.t) : 0
    b.neck += ((gnd && b.heedT > 0 ? 1 : 0) - b.neck) * E2(12)
    const pt = gnd
      ? mix(mix(0.3, 0.2, wk) - 0.1 * run + 0.12 * b.neck - 0.22 * loaf - 0.25 * jab, -0.32, pk) - 0.2 * cr + 0.75 * go
      : mix(mix(0.07, 0.72, Math.max(rise, clamp(b.vz / 160, 0, 1))), 1, b.flare)
    b.pitch += (pt - b.pitch) * E2(pk > 0 || b.pt > 0 || cr ? 24 : 11)
    b.sq += (Math.max(cr * (1 - go) * 3.6, pk * 0.9, loaf * 6.4, jolt * 2.4, reach * 0.8) - b.sq) * E2(cr || jolt ? 40 : loaf ? 6 : 26)
    if (gnd) b.roll *= 1 - E2(10)
    b.fan +=
      ((gnd ? Math.max(cr, reach * 0.6, loaf * b.warm * 0.7, sstep(0.1, 0.5, b.down)) : Math.max(rise, b.flare, 0.12 + Math.abs(b.roll) * 0.35)) - b.fan) *
      E2(12)
    b.tuck += ((gnd ? 0 : b.flare > 0.2 ? -0.35 : b.t < 0.22 ? 0.2 : 1) - b.tuck) * E2(9)
    if (b.st === 'walk') b.ph += ((Math.abs(b.v) + (b.spin ? 8 : 0)) * dt) / mix(PIG.step, 8, run)
    const p = b.ph % 1,
      i = Math.floor(b.ph) % 2,
      bob = wk * 0.35 * Math.cos(p * TAU),
      ruffle = b.shake > 0 ? Math.sin(b.shake * 52) * sstep(0, 0.15, b.shake) : 0
    this.wings(b, dt, { gnd, cr, go, jab, jolt, reach, bask: loaf * b.warm })
    Object.assign(R.root, {
      x: b.x,
      y: b.y,
      z: b.z + (gnd ? 10.7 - b.sq + bob + go * 2.6 : 11.5 - 1.6 * Math.max(0, b.tuck) - b.heave) * k,
      yaw: b.a + ruffle * 0.05,
      pitch: b.pitch,
      roll: b.roll + wk * 0.05 * (i ? 1 : -1) * Math.sin(p * Math.PI) + ruffle * 0.16,
    })
    R.solve()
    this.head(b, dt, gnd, pk, p, wk, jab, loaf)
    if (gnd) this.legs(b, dt, p, i)
    if (b.open) {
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
  /** Wings, tail and tucked legs. `fold` is how far the wings are put away: 0 spread, 1 closed on the back. */
  wings(b, dt, { gnd, cr, go, jab, jolt, reach, bask }) {
    const R = b.rig,
      // after landing the wings stay up for a step, close, and are shuffled into place
      late = b.down > 0 ? sstep(0.6, 0.24, b.down) - 0.3 * sstep(0.2, 0.12, b.down) * sstep(0, 0.1, b.down) : 1
    b.one = reach > 0 || bask > 0 ? b.side : 0
    b.fold = gnd ? Math.min(late, 1 - cr, 1 - 0.5 * jab, 1 - 0.4 * jolt, 1 - Math.max(reach, bask * 0.8)) : b.fold + (0 - b.fold) * ease(dt, 20)
    b.open = b.fold < 0.97
    b.heave = 0
    R.reset()
    if (!gnd) {
      const q = (b.tuck + 0.35) / 1.35
      for (const s of ['L', 'R'])
        R.set('leg' + s, 0, mix(0.55, -0.75, q), 0)
          .set('tars' + s, 0, mix(0.1, -1.25, q), 0)
          .set('foot' + s, 0, mix(0.25, -1.1, q), 0)
    }
    R.set('tail', 0, gnd ? 0.06 - 0.1 * b.fan : -0.06 - 0.42 * (b.flare || 0), 0)
      .set('tailL', 0.46 * b.fan, 0, 0)
      .set('tailR', -0.46 * b.fan, 0, 0)
    if (!b.open) return
    let up, sweep, twist, hand, bend
    if (gnd) {
      const held = b.down > 0 ? 0.75 : cr ? mix(0.5, 1.3, Math.max(go, cr * 0.8)) : jab ? 0.7 : jolt ? 0.5 : -0.3
      ;[up, sweep, twist, hand, bend] = [held, b.one ? 0.4 * reach + 0.2 * bask : 0, 0, b.one ? 0.25 : 0.3, b.one ? -0.12 : 0.1]
    } else {
      const [arm, shut, lag] = beat(b.w % 1),
        A = mix(0.6, 1.06, b.hard)
      b.heave = arm * A * b.beat * 0.9
      // the glide: a shallow V, tips swept back a little, with small corrections
      up = mix(0.23 + 0.03 * Math.sin(b.t * 7 + b.i), mix(0.16, 0.3, b.hard) + A * arm, b.beat)
      sweep = mix(0.1, 0.06 + 0.26 * shut - 0.24 * lag * (lag > 0 ? A : 0), b.beat) - 0.2 * b.flare
      twist = -0.18 * lag * b.beat
      hand = mix(0.2, 0.1 + 1.1 * shut, b.beat)
      bend = mix(0.04, 0.42 * lag * A, b.beat)
    }
    const f = b.one ? 0 : b.fold
    R.shift('wing', null, mix(1, 0.72, f) * (b.one ? mix(0.7, 0.96, 1 - b.fold) : 1))
      .set('wing', mix(sweep, 1.25, b.one ? b.fold : f), twist * (1 - f), mix(up, -0.1, f))
      .set('hand', mix(hand, 0.5, b.one ? b.fold : f), 0, mix(bend, 0, f))
  }
  head(b, dt, gnd, pk, p, wk, jab, loaf) {
    const { rig: R, k } = b,
      B = R.ix.body,
      c = Math.cos(b.a),
      s = Math.sin(b.a),
      base = R.pt('neck1', [5.6, 0, 13]),
      put = (f, u, l = 0) => [base[0] + (c * f - s * l) * k, base[1] + (s * f + c * l) * k, base[2] + u * k]
    let T,
      yaw = b.a,
      pit = -0.05,
      tilt = 0
    if (gnd) {
      if (b.st === 'crouch' && b.t > 0) {
        T = put(4.8, 4.8)
        b.H = b.H ? V3.mix(b.H, T, ease(dt, 20)) : T
      } else {
        const N = put(mix(3.3, 2.7, b.neck) - loaf * 1.2, mix(4.9, 6.6, b.neck) - loaf * 1.6),
          z = N[2],
          step = mix(PIG.step, 8, sstep(24, 44, b.v))
        if (!b.H) b.H = N.slice()
        const gap = Math.hypot(b.H[0] - N[0], b.H[1] - N[1])
        if (b.v > 4 || b.spin) {
          if (p < 0.34) {
            if (!b.th) {
              b.th = true
              b.H0 = b.H.slice()
            }
            const e = sstep(0, 0.32, p),
              lead = step * (0.67 - p) * wk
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
        // quick looks, then still. Something worth a look gets one eye, side on, the way a pigeon looks at things
        b.lookT -= dt
        if (b.lookT < 0) {
          b.lookT = rnd(0.35, 1.5)
          b.want = wk > 0.3 ? rnd(-0.15, 0.15) : rnd(-1, 1)
          b.tilt = Math.random() < 0.25 ? rnd(-0.35, 0.35) : 0
          if (b.heed && (b.heedT > 0 || b.md === 'watch')) {
            const a = wrap(Math.atan2(b.heed[1] - b.y, b.heed[0] - b.x) - b.a)
            b.want = clamp(a + (Math.random() < 0.5 ? 0.5 : -0.5), -1.5, 1.5)
            b.lookT = rnd(0.3, 0.9)
          }
        }
        b.look += ((b.want || 0) * (1 - pk) - b.look) * ease(dt, 26)
        yaw += b.look
        tilt = b.tilt || 0
        T = b.H
        const at = b.at
        if (pk > 0 && at) {
          const a = Math.atan2(at[1] - base[1], at[0] - base[0]),
            G = [at[0] - Math.cos(a) * 2.2 * k, at[1] - Math.sin(a) * 2.2 * k, 5.1 * k]
          T = V3.mix(T, G, pk)
          yaw = b.a + wrap(a - b.a) * pk
          pit = mix(pit, -1.16, pk)
        } else if (b.md === 'peck') pit = -0.4
        else if (jab > 0) {
          T = V3.mix(T, put(6.4, 1.6), jab)
          yaw = b.a
          pit = -0.3 * jab
        } else if (b.md === 'preen' && b.st === 'walk') {
          // round to the shoulder, nibbling down a feather, then on to the next
          const u = b.mt0 - b.mt,
            e = sstep(0, 0.35, u) * sstep(0, 0.35, b.mt),
            f = Math.floor(u / 0.9),
            l = [3.4, 4.4, 2.6][f % 3],
            n = sstep(0, 0.2, (u / 0.9) % 1)
          T = V3.mix(T, put(mix(0.4, -0.8, (f % 2) * n), 2.2 + 0.35 * Math.sin(u * 34), l * b.side), e)
          yaw = b.a + mix(b.look, (2.2 + 0.2 * Math.sin(u * 17)) * b.side, e)
          pit = mix(pit, -0.75, e)
          tilt = 0
        }
        if (b.shake > 0) yaw += Math.sin(b.shake * 58) * 0.5 * sstep(0, 0.12, b.shake)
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
    R.world('head', M3.euler(yaw, b.hp, gnd ? tilt * (1 - pk) : b.roll * 0.3))
  }
  legs(b, dt, p, i) {
    const { rig: R, k } = b,
      mv = Math.abs(b.v) > 2.5 || b.spin,
      c = Math.cos(b.a),
      s = Math.sin(b.a),
      dir = b.v < 0 ? -1 : 1,
      step = mix(PIG.step, 8, sstep(24, 44, b.v))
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
          ah = step * 0.72 * clamp(Math.abs(b.v) / 12, 0, 1) * dir + (b.v * (0.6 - p) * step) / Math.max(6, Math.abs(b.v))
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
        if (g > (step + 0.6) * k || (!mv && g > 1.6 * k)) {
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
          { m: this.M, mats: m, group: b.one ? 'sit' : 'body', ...o },
          { m: this.W, mats: m, group: 'wing', ...o },
          { m: this.W, mats: b.lw, group: 'wing', ...o },
        ].filter((_, i) => !b.one || i === 0 || i === (b.one > 0 ? 1 : 2))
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
