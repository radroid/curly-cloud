import { rnd } from './paint'
import { H, TAU, W, clamp, ease, mix, sstep, wrap } from './engine'
import { FLOCK, SIZE, dress } from './pigeon-kinds'
import { M3, Rig, V3 } from './stage3'

// The pigeons on King Street, in three dimensions. On foot the head stays still in the world while the body walks under it, then
// snaps forward. They graze as a loose flock, get out of the way of the streetcar and the raccoon, and gather for food. A flight
// is a crouch, a steep climb on hard fast strokes, a turn round the junction with the others, a glide, a flare and a short run.
const PIG = { k: 0.73, step: 5 }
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
/** From (x, y) to the edge of a piece of food: how far (negative on the food), and the way out. */
const rim = (c, x, y) => {
  const dx = x - c.x,
    dy = y - c.y,
    u = dx * c.ca + dy * c.sa,
    v = dy * c.ca - dx * c.sa,
    r = Math.min(c.hx, c.hy),
    qu = Math.abs(u) - c.hx + r,
    qv = Math.abs(v) - c.hy + r,
    l = Math.hypot(Math.max(0, qu), Math.max(0, qv))
  let nu = 0,
    nv = 0,
    g
  if (l > 0.01) {
    nu = (Math.max(0, qu) / l) * Math.sign(u)
    nv = (Math.max(0, qv) / l) * Math.sign(v)
    g = l - r
  } else if (qu > qv) {
    nu = Math.sign(u) || 1
    g = qu - r
  } else {
    nv = Math.sign(v) || 1
    g = qv - r
  }
  return [g, nu * c.ca - nv * c.sa, nu * c.sa + nv * c.ca]
}
/** A bird on foot beside food: how far along its back, and how much room that part needs. The tail is held high enough to pass over a crust. */
const BACK = [
  [4.5, 2.6],
  [-6.5, 1.8],
  [-12, -0.5],
]
/** Heading `a`, turned aside from something `g` away that (nx, ny) points off: the nearer it is, the less a bird may head into it. */
const glance = (a, g, nx, ny) => {
  const out = Math.atan2(ny, nx),
    off = wrap(a - out),
    most = Math.PI / 2 + clamp((g - 8) / 14, -0.6, 0.9)
  return Math.abs(off) > most ? out + (off < 0 ? -most : most) : a
}
export class Flock3 {
  /**
   * o: homes [[x, y]...]; sun(x, y, z): 0..1; warm: weather to bask in; crumbs(): [{ x, y, s }...] lying about; eat(crumb), toss(crumb, angle);
   * pieces(): whole food on the road, [{ x, y, z, hx, hy, ca, sa, free, loose }...]: the middle, half sizes and direction of each, whether the
   * raccoon leaves it to the birds, and whether an end is about to come off; shove(piece, dx, dy, turn), peck(piece, x, y); tear(piece): that
   * end, as a bit to carry; crumble(bit, n); loose(): all the food to draw with the birds, and item(food) to draw it;
   * tram(x, y, z): the streetcar as seen from there: how far `ahead` of its front (negative beside or behind it), which `side` of the
   * track and how far, the `berth` a bird needs, its speed `v`, the seconds until it is `due`, the way off the track `n`, its front `at`, and whether it is `past`;
   * before(x, y, z): must a bird there be drawn after the streetcar;
   * raccoon(): { x, y, vx, vy, busy, to, swing, keep: [{ x, y, r }...] circles in the picture that no bird may cross }, `to` the food it is off
   * to, and `swing` the turn { x, y, r, a, to } it is making on its haunches;
   * gap(x, y): [how far from the raccoon's outline, and the way out]; meal(): { x, y, r } food worth watching, and how near is too near.
   */
  constructor(E, S, o) {
    this.E = E
    this.S = S
    this.o = o
    const coats = dress(S, E.models.pigeon)
    this.tick = 0
    this.b = o.homes.map(([hx, hy], i) => {
      const a = rnd(0, TAU),
        kind = FLOCK[i % FLOCK.length],
        k = PIG.k * SIZE[kind] * rnd(0.97, 1.03),
        b = {
          i,
          kind,
          ...coats[kind],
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
          held: 0,
          bold: rnd(0, 1),
          nerve: rnd(0.8, 1.25),
          pitch: 0.28,
          roll: 0,
          sq: 0,
          push: [0, 0],
          sx: 0,
          sy: 0,
          lit: 1,
          rig: new Rig(E.models.pigeon),
          H: null,
          rel: [8, 0, 6],
          hp: 0,
          lw: new Float32Array(E.models.pigeon.bones.length * 12),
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
  /** Is there no food lying within `m` of (x, y)? */
  bare(x, y, m = 12) {
    return !this.food.some((c) => rim(c, x, y)[0] < m)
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
    return x > 24 && x < W - 24 && y > 20 && y < H - 18 && this.clearOf(x, y, m) && this.bare(x, y) && this.quiet(x, y, t) && !this.crossed(x, y)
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
    this.drop(b)
    const [g, nx, ny] = this.o.gap(b.x, b.y)
    if (g < 40) a = glance(a, 0, nx, ny)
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
        if (b.bit?.down) this.drop(b)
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
    this.food = o.pieces()
    for (const c of this.food) this.slide(c, dt)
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
  /** Everything there is to eat, but for what the raccoon has its eye on. */
  fare() {
    return [...this.food.filter((c) => c.free), ...this.o.crumbs()]
  }
  /** On its feet, hungry, and with nothing better to do. */
  idle(b) {
    return b.st === 'walk' && !b.feed && !b.bit && !b.chase && !b.dodge && b.heedT < 0.2 && b.md !== 'peck' && b.md !== 'land' && b.fed < this.E.t
  }
  /** Who goes for what: the hungry birds nearest the crumbs, more of them the more there is. */
  crumbs() {
    const all = this.fare()
    if (this.nip && !this.nip.feed) this.nip = null
    let n = 0
    for (const b of this.b) {
      if (b.feed && b.feed !== b.bit && !all.includes(b.feed)) b.feed = null
      if (b.feed) n++
    }
    if (!all.length) return
    // a whole piece is a meal for three
    const want = Math.min(6, Math.ceil(all.reduce((s, c) => s + (c.food ? 6 : 1), 0) / 2)) - n,
      m = all[Math.floor(all.length / 2)],
      far = (b) => Math.hypot(b.x - m.x, b.y - m.y)
    const idle = this.b.filter((b) => this.idle(b))
    for (const b of idle.sort((p, q) => far(p) - far(q)).slice(0, Math.max(0, want))) this.pick(b)
  }
  /** Choose a crumb, near, not spoken for and ahead rather than behind, and set off for it. */
  pick(b) {
    let best = null
    for (const c of this.fare()) {
      if (this.b.filter((q) => q !== b && q.feed === c).length > (c.food ? 3 : 0)) continue
      const d = Math.hypot(c.x - b.x, c.y - b.y) + 7 * Math.abs(wrap(Math.atan2(c.y - b.y, c.x - b.x) - b.a)) + (c.food || this.room(b, c.x, c.y, 12) ? 0 : 30)
      if ((!best || d < best[0]) && (c.food || this.bare(c.x, c.y, 1)) && this.safe(b, c) && this.through(b, c.x, c.y, 1.6)) best = [d, c]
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
    if (c.food && !this.sit(b, c)) return false
    b.due = Math.floor(rnd(9, 18))
    b.feed = c
    if (this.o.gap(c.x, c.y)[0] <= 38) this.nip = b
    this.act(b, 'go')
    b.pace = 34
    return true
  }
  /** The edge of a piece as seen from its middle at angle `a` (0 is the end that gets bitten): the spot, and the way out. */
  edge(c, a) {
    const co = c.ca * Math.cos(a) - c.sa * Math.sin(a),
      si = c.sa * Math.cos(a) + c.ca * Math.sin(a),
      x = c.x + co * 60,
      y = c.y + si * 60,
      [g, nx, ny] = rim(c, x, y)
    return [x - nx * g, y - ny * g, nx, ny]
  }
  /** Find a place round a piece of food, near, and not in anybody's lap. `end`: where the next bit will come off. */
  sit(b, c, end) {
    let best = null
    for (let i = 0; i < 12; i++) {
      const a = end ? rnd(-0.45, 0.45) : wrap((i * TAU) / 12 + rnd(-0.2, 0.2)),
        [ex, ey, nx, ny] = this.edge(c, a),
        x = ex + nx * 8,
        y = ey + ny * 8,
        d = Math.hypot(x - b.x, y - b.y) + rnd(0, 8)
      if (best && d > best[0]) continue
      if (x < 18 || x > W - 18 || y < 16 || y > H - 14 || this.o.gap(x, y)[0] < 14 || !this.quiet(x, y, 1.6) || !this.room(b, x, y, 13)) continue
      if (this.b.some((q) => q !== b && q.feed === c && Math.hypot(q.x - x, q.y - y) > 13 && this.close(c, q.seat, ex, ey))) continue
      best = [d, a]
    }
    if (best) b.seat = best[1]
    return !!best
  }
  /** Is the seat at angle `a` too near the edge point (x, y) for two? */
  close(c, a, x, y) {
    const [ex, ey] = this.edge(c, a)
    return Math.hypot(ex - x, ey - y) < 9
  }
  /** A piece that was pecked or pulled comes to rest. */
  slide(c, dt) {
    if (!c.free) c.vx = c.vy = c.turn = 0
    if (!c.vx && !c.vy && !c.turn) return
    this.o.shove(c, c.vx * dt, c.vy * dt, c.turn * dt)
    const k = Math.hypot(c.vx, c.vy) + Math.abs(c.turn) < 0.2 ? 0 : 1 - ease(dt, 9)
    c.vx *= k
    c.vy *= k
    c.turn *= k
  }
  /** Beak meets food: it gives way or is plucked at, turns if it was caught off its middle, and crumbs fly. */
  dab(b, c) {
    const [x, y] = b.at,
      f = rnd(8, 16) * (Math.random() < 0.4 ? -1 : 1),
      vx = Math.cos(b.a) * f,
      vy = Math.sin(b.a) * f
    c.vx = (c.vx || 0) + vx
    c.vy = (c.vy || 0) + vy
    c.turn = clamp((c.turn || 0) + ((x - c.x) * vy - (y - c.y) * vx) * 0.022 + rnd(-0.5, 0.5), -3.2, 3.2)
    this.o.peck(c, x, y)
    if (this.nip === b) return this.nipped(b)
    // a few good pecks, then let another have a go
    if (--b.due > 0) return
    b.feed = null
    b.fed = this.E.t + rnd(4, 9)
  }

  // ---- a bit to run off with
  /** It has the end of the piece in its beak, and leans back on it. */
  tug(b, c) {
    const el = b.mt0 - b.mt
    if (!c?.free || !this.food.includes(c)) {
      this.act(b, 'stand', 0.3)
      return 0
    }
    const [ex, ey, nx, ny] = this.edge(c, b.seat)
    b.at = [ex - nx * 1.6, ey - ny * 1.6, c.z * 0.6]
    if (el < 0.2) return 0
    // the food comes along, in jerks
    c.vx = Math.cos(b.a) * b.v
    c.vy = Math.sin(b.a) * b.v
    c.turn = 1.8 * Math.sin(el * 19)
    if (b.mt > 0) return -13 - 11 * Math.sin(el * 19)
    b.bit = Object.assign(this.o.tear(c), { n: Math.floor(rnd(6, 10)), moves: 0 })
    b.jolt = 0.3
    this.bolt(b, c)
    return -16
  }
  /** Off with its prize before the others get it, on foot or with a flutter. The nearest hungry one comes after it. */
  bolt(b, from) {
    const a0 = Math.atan2(b.y - from.y, b.x - from.x),
      fly = Math.random() < 0.5
    b.feed = null
    b.bit.down = false
    b.bit.moves++
    for (let i = 0; i < 14; i++) {
      const a = a0 + (i % 2 ? 1 : -1) * i * 0.22 + rnd(-0.2, 0.2),
        l = fly ? rnd(62, 96) : rnd(40, 64),
        p = [b.x + Math.cos(a) * l, b.y + Math.sin(a) * l]
      if (!this.open(...p, 4, 4) || !this.room(b, ...p, 24) || !this.through(b, ...p, 2.5)) continue
      if (fly) this.hop(b, ...p, 0.12)
      else {
        this.act(b, 'go')
        Object.assign(b, { tx: p[0], ty: p[1], pace: 42 })
      }
      let q = null
      for (const n of this.b)
        if (
          n !== b &&
          n.st === 'walk' &&
          !n.bit &&
          !n.chase &&
          !n.dodge &&
          n.md !== 'tug' &&
          Math.hypot(n.x - b.x, n.y - b.y) < (q ? Math.hypot(q.x - b.x, q.y - b.y) : 75)
        )
          q = n
      if (q) {
        q.feed = null
        this.act(q, 'go')
        Object.assign(q, { chase: b, tx: p[0], ty: p[1], pace: rnd(34, 40) })
      }
      return
    }
    this.act(b, 'stand', 0.3)
  }
  /** Set it down in front, to be pecked to bits. */
  serve(b) {
    this.act(b, 'peck')
    b.pt = 0
    b.n = 9
    b.at = [...this.ahead(b), b.bit.half]
  }
  /** A peck at its own bit. The first one puts it down; after that it gets smaller, and is flung about. */
  nibble(b) {
    const s = b.bit
    if (!s.down) {
      s.down = true
      s.vx = s.vy = s.vz = 0
      s.yaw = b.a
      return
    }
    this.o.crumble(s, 1)
    if (--s.n <= 0) {
      this.o.crumble(s, 2)
      b.bit = null
      b.n = 0
      b.ate = true
      b.fed = this.E.t + rnd(3, 8)
      return
    }
    s.left *= 0.87
    const q = s.moves < 3 && this.b.find((q) => q !== b && q.st === 'walk' && Math.hypot(q.x - b.x, q.y - b.y) < 27)
    if (q && Math.random() < 0.3) return this.bolt(b, q)
    if (Math.random() < 0.55) {
      const a = b.a + rnd(-1, 1),
        v = rnd(8, 26)
      Object.assign(s, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(30, 52) })
      b.shake = 0.3
    }
  }
  /** Where its bit is: in the beak, or on the road. */
  carry(b, dt) {
    const s = b.bit
    if (!s.down) {
      const R = b.rig.ix.head.R,
        at = b.rig.pt('head', [15.4, 0, 19.4])
      Object.assign(s, { at, R })
    } else {
      s.vz -= 432 * dt
      s.at = [s.at[0] + s.vx * dt, s.at[1] + s.vy * dt, s.at[2] + s.vz * dt]
      if (s.at[2] <= s.half) {
        s.at[2] = s.half
        s.vz = 0
        s.vx *= 1 - ease(dt, 14)
        s.vy *= 1 - ease(dt, 14)
      }
      s.R = M3.euler(s.yaw, 0, 0)
      s.x = s.at[0]
      s.y = s.at[1]
    }
    const m = s.mid * s.left
    s.p = [s.at[0] - s.R[0] * m, s.at[1] - s.R[3] * m, s.at[2] - s.R[6] * m]
    s.lit = b.lit
    s.glow = b.glow
  }
  /** Something matters more than food. */
  drop(b) {
    b.chase = null
    if (!b.bit) return
    this.o.crumble(b.bit, 3)
    b.bit = null
  }
  /** Down, touch, up: the crumb goes at the touch. A big one is shaken, and flies. */
  pecks(b, dt) {
    const was = b.pt
    b.pt += dt
    const c = b.feed
    if (c?.food && b.pt < 0.13) {
      // the beak goes to where the edge is now
      const [ex, ey, nx, ny] = this.edge(c, b.seat)
      b.at = [ex - nx * 1.4, ey - ny * 1.4, c.z * 0.6]
    }
    if (was < 0.13 && b.pt >= 0.13 && (c?.food || b.bit)) c?.food ? this.dab(b, c) : this.nibble(b)
    else if (was < 0.13 && b.pt >= 0.13 && c) {
      b.feed = null
      b.ate = true
      if (c.s > 0.95 && Math.random() < 0.6) {
        b.shake = 0.34
        this.o.toss(c, b.a + rnd(-1.2, 1.2))
      } else this.o.eat(c)
      if (this.nip === b) return this.nipped(b)
      this.jostle(b)
    }
    if (b.pt < 0.36) return
    b.pt = -rnd(0.02, 0.12)
    if (b.md !== 'peck') return
    if (--b.n > 0) {
      if (b.bit) {
        // it has rolled off a little way
        b.at = [b.bit.x, b.bit.y, b.bit.half]
        if (Math.abs(Math.hypot(b.bit.x - b.x, b.bit.y - b.y) - 12.5 * b.k) > 2.5) {
          b.feed = b.bit
          this.act(b, 'go')
          b.pace = 16
        }
      } else if (c?.food) {
        // the piece has moved off: after it
        const [ex, ey, nx, ny] = this.edge(c, b.seat)
        if (Math.hypot(ex + nx * 7.4 - b.x, ey + ny * 7.4 - b.y) > 2.2) {
          this.act(b, 'go')
          b.pace = 24
        }
      } else if (!b.ate) b.at = this.ahead(b)
    } else {
      this.act(b, 'stand', rnd(0.15, 0.7))
      if (c?.food && Math.random() < 0.12) this.jostle(b)
      if (b.ate) {
        b.ate = false
        if (!this.pick(b)) b.mt = rnd(0.6, 1.6)
      }
    }
  }
  /** Got something from under the raccoon's nose: out again before it minds. */
  nipped(b) {
    this.nip = b.feed = null
    b.ate = false
    b.dare = this.E.t + rnd(2.5, 6)
    const a = Math.atan2(b.y - this.coon.y, b.x - this.coon.x)
    this.act(b, 'go')
    b.tx = b.x + Math.cos(a) * 40
    b.ty = b.y + Math.sin(a) * 40
    b.pace = 40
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
    if (q.bit) return this.bolt(q, b)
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
      left = c.due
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
      if (this.room(b, x, y, 20) && this.unclaimed(b, x, y, 20) && this.bare(x, y)) break
    }
    b.feed = b.chase = null
    if (b.bit?.down) this.drop(b)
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
    if (c.swing && g < 60) {
      const { x, y, r, a, to } = c.swing,
        way = wrap(to - a),
        at = wrap(Math.atan2(b.y - y, b.x - x) - a) * Math.sign(way)
      if (Math.abs(way) > 0.15 && at > 0 && at < Math.abs(way) + 0.35 && Math.hypot(b.x - x, b.y - y) < r) {
        this.flit(b, Math.atan2(b.y - y, b.x - x), rnd(40, 60))
        return true
      }
    }
    // the faster it comes, the sooner
    if (v > 6 && g < 13 + Math.max(0, c.vx * gx + c.vy * gy) * 0.3) {
      this.flit(b, Math.atan2(gy, gx), rnd(40, 60))
      return true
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
    if (c.to && v > 6) {
      // it is coming for this piece, and has first claim: back, the timid ones first
      const x = b.x - c.to.p[0],
        y = b.y - c.to.p[1]
      if (Math.hypot(x, y) < 36 && Math.hypot(c.to.p[0] - c.x, c.to.p[1] - c.y) < 62 + 80 * (1 - b.bold)) {
        const a = Math.atan2(y, x),
          off = wrap(a - Math.atan2(c.vy, c.vx))
        this.flit(b, a - Math.sign(off) * Math.max(0, Math.abs(off) - 1.9), rnd(36, 54), rnd(0, 0.12))
        return true
      }
    }
    if (g < (c.busy ? 17 : 28) && !b.dodge && !b.feed && b.md !== 'go') this.aside(b, gx, gy, 24, 24)
    return false
  }
  foot(b, dt) {
    b.mt -= dt
    b.heedT -= dt
    b.z = 0
    if (this.danger(b)) return this.on(b, dt)
    let v = 0,
      turn = 0
    const { x, y } = b,
      pk = 12.5 * b.k,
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
      this.follow(b)
      const c = b.feed,
        seat = c?.food && this.edge(c, b.seat),
        tx = seat ? seat[0] + seat[2] * 7.4 : c ? c.x : b.tx,
        ty = seat ? seat[1] + seat[3] * 7.4 : c ? c.y : b.ty,
        d = Math.hypot(tx - b.x, ty - b.y)
      let a = Math.atan2(ty - b.y, tx - b.x)
      a = this.round(b, a, [tx, ty])
      a = this.skirt(b, this.past(b, a, d), d)
      const off = wrap(a - b.a),
        stop = seat ? 1 : c ? pk : 3
      if (c && c !== b.bit && !this.safe(b, c) && b.mt < -0.4) {
        b.feed = null
        this.act(b, 'stand', 0.3)
      } else if (seat && d < 3) {
        // in its place: turn to the food, and eat; or take hold of the end that is coming off
        turn = Math.atan2(seat[1] - b.y, seat[0] - b.x)
        turn = wrap(turn - b.a)
        if (Math.abs(turn) < 0.3) this.tuck(b, c)
      } else if (c && !seat && d < stop - 5) {
        v = -12
        turn = off
      } else if (d > stop + (c ? 2 : 0.8) && (c || d > 24 || this.room(b, tx, ty, 13))) {
        turn = off
        v = (Math.abs(off) > 1 ? 0.3 : 1) * b.pace * clamp((d - stop) / 9, 0.35, 1)
      } else if (c && Math.abs(off) > 0.5) turn = off
      else if (c) {
        b.md = 'peck'
        b.pt = 0
        b.n = c === b.bit ? 9 : 1
        b.at = [c.x, c.y, c.half || 0]
        if (c === b.bit) b.feed = null
      } else if (!b.chase) this.act(b, 'stand', b.bit ? 0.15 : rnd(0.4, 1.5))
      if (b.mt < -8) {
        b.feed = b.chase = null
        this.act(b, 'stand', 0.6)
      }
    } else if (b.md === 'tug') v = this.tug(b, b.feed)
    else {
      if (b.md === 'watch' && Math.abs(face(b.heed)) > 0.5) turn = face(b.heed)
      if (b.mt < 0) this.next(b)
    }
    v = this.beside(b, this.apart(b, v, dt), dt)
    b.v += (v - b.v) * ease(dt, 9)
    b.a += clamp(turn * 6, -5, 5) * dt
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
    b.spin = Math.abs(turn) > 0.25
    this.sidle(b, dt)
    // held up, and getting nowhere: something else, then
    b.held = b.v > 8 && Math.hypot(b.x - x, b.y - y) < b.v * dt * 0.35 ? b.held + dt : 0
    if (b.held < 0.4) return
    b.held = 0
    b.feed = b.chase = null
    b.fed = this.E.t + rnd(1, 3)
    this.act(b, 'stand', rnd(0.4, 1))
  }
  /** In its place at a piece of food: a run of pecks, or hold of the end if that is ready to come off. */
  tuck(b, c) {
    if (c.loose && !this.b.some((q) => q !== b && q.md === 'tug' && q.feed === c)) {
      if (Math.abs(b.seat) < 0.6) return this.act(b, 'tug', rnd(0.8, 1.1))
      if (this.sit(b, c, true)) return
    }
    this.act(b, 'peck')
    b.pt = -rnd(0, 0.15)
    b.n = Math.floor(rnd(2, 6))
  }
  /** After a bird with something in its beak, until it is eaten or got clean away. */
  follow(b) {
    const q = b.chase
    if (!q) return
    if (!q.bit || b.mt < -5 || q.st === 'fly' || Math.hypot(q.x - b.x, q.y - b.y) > 130) {
      b.chase = null
      this.act(b, 'stand', rnd(0.2, 0.7))
      return
    }
    // where it is going to come down, or else at its tail
    const near = q.st === 'walk' ? [q.x, q.y] : [q.gx, q.gy],
      a = Math.atan2(b.y - near[1], b.x - near[0])
    b.tx = near[0] + Math.cos(a) * 21
    b.ty = near[1] + Math.sin(a) * 21
  }
  /** Walk round the raccoon, and round food that lies in the way, never over it. `d` is how far there is to go. */
  skirt(b, a, d) {
    const l = Math.min(d, 24),
      c = Math.cos(a) * l,
      s = Math.sin(a) * l
    for (const f of this.food) {
      const [g, nx, ny] = rim(f, b.x, b.y)
      if (g < 24 && [0.34, 0.67, 1].some((q) => rim(f, b.x + c * q, b.y + s * q)[0] < 6.5)) a = glance(a, g, nx, ny)
    }
    const [g, nx, ny] = this.o.gap(b.x, b.y)
    return g < 22 ? glance(a, g - 3, nx, ny) : a
  }
  /** Food is something to stand beside, not on: a bird that is too near steps off it. Returns the speed it can still walk at. */
  beside(b, v, dt) {
    for (const f of this.food)
      for (const [l, room] of BACK) {
        const c = Math.cos(b.a) * l,
          s = Math.sin(b.a) * l,
          [g, nx, ny] = rim(f, b.x + c, b.y + s),
          in1 = Math.min(3, room - g)
        if (in1 < 0) continue
        b.push[0] += nx * in1 * 9
        b.push[1] += ny * in1 * 9
        b.a += ((c * ny - s * nx) / 25) * in1 * dt * 2.5
        if (l > 0 && v > 0 && nx * c + ny * s < 0) v *= 0.4
      }
    return v
  }
  /** Pushed by its neighbours or crowded by the raccoon, it side-steps: at a walk, and never all at once. */
  sidle(b, dt) {
    const [g, nx, ny] = this.o.gap(b.x, b.y),
      u = Math.max(0, 9 - g) * 8,
      px = b.push[0] + nx * u,
      py = b.push[1] + ny * u,
      hard = Math.max(1, Math.hypot(px, py) / 26)
    b.sx += (px / hard - b.sx) * ease(dt, 14)
    b.sy += (py / hard - b.sy) * ease(dt, 14)
    // never touching the raccoon, whatever else goes on
    const least = Math.max(0, 5 - g)
    b.x += b.sx * dt + nx * least
    b.y += b.sy * dt + ny * least
    b.push[0] = b.push[1] = 0
  }
  /** What to do next: food if there is any, then keep up with the flock, then the long quiet business of being a pigeon. */
  next(b) {
    if (b.bit) return this.serve(b)
    if (b.feed?.food) {
      // back to it, now and then from another side
      if (Math.random() < 0.15 && !this.sit(b, b.feed)) b.feed = null
      else {
        this.act(b, 'go')
        b.pace = 20
        return
      }
    }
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
    const at = this.ahead(b)
    if (!this.bare(...at, 2)) return this.act(b, 'stand', rnd(0.3, 0.9))
    this.act(b, 'peck')
    b.pt = 0
    b.n = n
    b.at = at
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
            const u = Math.min(g * 9, 26)
            b.push[0] += (dx / d) * u
            b.push[1] += (dy / d) * u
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
    const small = b.next === 'in' && b.far < 90,
      off = small ? 34 : 62
    // it faces its way out before it pushes off
    if (b.t > 0.05 && Math.abs(wrap(b.fa - b.a)) > 0.4) b.t = 0.05
    if (b.t <= 0.05) b.v *= 1 - ease(dt, 14)
    else b.v += (off / 0.08) * dt
    this.on(b, dt)
    b.heedT -= dt
    this.sidle(b, dt)
    if (b.t < 0) return
    b.a += clamp(wrap(b.fa - b.a) * 12, -12, 12) * dt
    if (b.t < 0.13) return
    Object.assign(b, { st: b.next, t: 0, vz: small ? 60 : 128, w: 0, beat: 1, hard: 1, r: 0, flare: 0, glide: 0 })
  }
  /** Along the way it faces, and only that way. */
  on(b, dt) {
    b.x += Math.cos(b.a) * b.v * dt
    b.y += Math.sin(b.a) * b.v * dt
  }
  air(b, dt) {
    this.on(b, dt)
    let h = b.fa,
      v = b.sp,
      zt = b.top,
      quick = 3.4
    if (b.st === 'in') {
      if (!this.quiet(b.gx, b.gy, 0.9) || !this.clearOf(b.gx, b.gy, -8) || !this.bare(b.gx, b.gy, 7)) {
        // not there any more: somewhere else near by, or go round again
        const p = b.z < 50 && [0.4, -0.4, 0.9, -0.9].map((q) => [b.x + Math.cos(b.a + q) * 60, b.y + Math.sin(b.a + q) * 60]).find((p) => this.open(...p, 3, 0))
        if (!p) return this.again(b)
        ;[b.gx, b.gy] = p
      }
      // somebody has walked in there: down beside them
      for (const n of this.b) {
        const l = Math.hypot(b.gx - n.x, b.gy - n.y)
        if (n === b || n.st !== 'walk' || l > 24 || l < 0.1) continue
        b.gx += ((b.gx - n.x) / l) * (24 - l) * dt * 5
        b.gy += ((b.gy - n.y) / l) * (24 - l) * dt * 5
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
    if (b.z < 50) {
      const [g, nx, ny] = this.o.gap(b.x, b.y)
      if (g < 34) h = glance(h, g - 12, nx, ny)
    }
    h = this.along(b, h)
    if (b.least && b.st === 'in') return this.again(b)
    zt = Math.max(zt, b.least)
    v = Math.min(v, b.most)
    // it banks into a turn, as steeply as the speed and the turn ask for; slow and close to the road it just swings round
    const most = (330 / Math.max(b.v, 40)) * (b.t < 0.4 ? 1.8 : 1)
    b.r += (clamp(wrap(h - b.a) * mix(3.2, 7, b.flare), -most, most) - b.r) * ease(dt, 8)
    b.a += b.r * dt
    b.roll += (Math.atan((b.r * b.v) / 430) * (1 - b.flare) - b.roll) * ease(dt, 10)
    b.v += (v - b.v) * ease(dt, quick)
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
  /**
   * Too low to clear the roof: fly beside the streetcar, not at it. The nearer it is, the less steeply a bird may head in, so that it
   * can always still turn. One that is caught in its way gets out and up: `b.least` is how high it has to be there. `b.most` is the
   * speed at which it still gets round in time.
   */
  along(b, h) {
    const c = this.o.tram(b.x, b.y, b.z),
      time = c.due - 0.25,
      gap = Math.abs(c.side) - c.berth
    b.least = 0
    b.most = 999
    if (c.past || time > 2.2) return h
    if (b.z > 100) {
      if (gap < 0) b.least = 112
      return h
    }
    const s = Math.sign(c.side) || 1,
      out = Math.atan2(c.n[1] * s, c.n[0] * s),
      now = wrap(b.a - out),
      off = wrap(h - out)
    if (gap < 0) {
      const go = Math.cos(now) * Math.max(b.v, 60)
      if (go < 0 && (c.berth + Math.abs(c.side)) / -go < time - 0.2) return b.a
      if (go <= 0 || -gap / go > time - 0.2) b.least = 130
      if (go < 0 && c.ahead < 0) b.most = 30
      // out by the shorter turn
      return out + clamp(Math.abs(now) > 0.8 ? now : off, -0.8, 0.8)
    }
    if (Math.abs(now) > Math.PI / 2) b.most = Math.max(24, Math.sqrt((200 * Math.max(0, gap - 4)) / (1 - Math.sin(Math.abs(now)) + 0.01)))
    const most = Math.PI / 2 + Math.acos(1 - clamp((gap - 4) / ((b.v * b.v) / 200), 0, 1))
    if (Math.abs(off) <= most) return h
    // along the side it already faces, if there is little in it
    return out + Math.sign(Math.abs(off) > 2.4 ? now || 1 : off) * most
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
    Object.assign(b, { st: 'walk', z: 0, flare: 0, down: 0.62, t: 0 })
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
    const pk = on === 'peck' ? sstep(0, 0.12, b.pt) * sstep(0.33, 0.17, b.pt) : on === 'tug' ? sstep(0, 0.16, b.mt0 - b.mt) : 0,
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
    if (b.bit) this.carry(b, dt)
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
            G = [at[0] - Math.cos(a) * 2.2 * k, at[1] - Math.sin(a) * 2.2 * k, 5.1 * k + (at[2] || 0)]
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
      o = { lit: b.lit, glow: b.glow, shells: zoom > 3.4 ? 4 : zoom > 2.4 ? 2 : 1, dens: 2.1, noshade: this.dim(b.lit) },
      m = b.rig.m,
      bit = b.bit ? [this.o.item(b.bit)] : []
    return b.open
      ? [
          { m: b.M, mats: m, group: b.one ? 'sit' : 'body', ...o },
          { m: b.W, mats: m, group: 'wing', ...o },
          { m: b.W, mats: b.lw, group: 'wing', ...o },
        ]
          .filter((_, i) => !b.one || i === 0 || i === (b.one > 0 ? 1 : 2))
          .concat(bit)
      : [{ m: b.M, mats: m, group: 'sit', ...o }, ...bit]
  }
  /** Is it dark enough where something is for it to have no shadow? By day only the streetcar takes the sun away, and it's known where. */
  dim(lit) {
    return lit < 0.35 && !!this.o.asleep?.()
  }
  seen(b) {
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
  /** The ball around birds, and around where the sun throws their shadows. */
  ball(at, room) {
    const { L } = this.E.def,
      bb = [1e9, 1e9, -1e9, -1e9]
    let top = 12
    for (const [x, y, z] of at)
      for (const k of [0, z]) {
        const [a, b] = [x - (L[0] / L[2]) * k, y - (L[1] / L[2]) * k]
        bb[0] = Math.min(bb[0], a)
        bb[1] = Math.min(bb[1], b)
        bb[2] = Math.max(bb[2], a)
        bb[3] = Math.max(bb[3], b)
        top = Math.max(top, z || 0)
      }
    return [[(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2, top / 2], Math.hypot(bb[2] - bb[0], bb[3] - bb[1], top) / 2 + room]
  }
  /** Does a bird in the air throw its shadow within r of the point c? */
  over(c, r) {
    const [ax, ay, L] = this.S.across()
    return this.b.some((b) => {
      const d = [b.x - c[0], b.y - c[1], b.z - c[2]]
      return b.st !== 'gone' && b.z > 12 && V3.dot(d, L) > 0 && Math.hypot(V3.dot(d, ax), V3.dot(d, ay)) < r + 26 * b.k
    })
  }
  /**
   * Shadows of birds and loose food on the road, then the food and the birds, whatever is higher in front. Not yet those before a streetcar.
   * `coon`: the raccoon's shadow map, laid aside meanwhile.
   */
  low(coon) {
    const { E, S } = this,
      { L } = E.def,
      eye = S.eye,
      on = this.b.filter((b) => this.seen(b)),
      food = this.o.loose()
    this.hi = []
    S.lb = [0, 0, 0, 0]
    if (!on.length && !food.length) return
    const all = on.map((b) => [b, this.items(b)]),
      lying = food.map((f) => ({ ...this.o.item(f), noshade: on.length > 0 && this.dim(f.lit) })),
      at = [...on.map((b) => [b.x, b.y, b.z]), ...food.map((f) => f.p)],
      foot = at.map(([x, y, z]) => [x - (L[0] / L[2]) * z, y - (L[1] / L[2]) * z])
    S.eye = this.o.eye
    S.begin([...lying, ...all.flatMap((q) => q[1])], ...this.ball(at, on.length ? 30 : 13))
    const near = on.filter((b) => b.z < 20)
    this.clip(
      [...at, ...foot],
      () =>
        S.shadow(E.sn, {
          soft: on.length ? 0.05 : 0.035,
          but: { ...this.o.car(), ...coon },
          // by lamplight there are no birds, and the food's own light counts
          ...(!on.length && this.o.asleep?.() && { lit: Math.min(...food.map((f) => f.lit)), glow: food[0].glow }),
          balls: [
            ...food.map((f) => [f.p[0], f.p[1], Math.max(1.4, f.p[2]), f.e.half[1] * 0.95 * (f.left ?? 1)]),
            ...near.map((b) => [b.x - Math.cos(b.a) * 1.5, b.y - Math.sin(b.a) * 1.5, b.z + 8 * b.k, 5.2 * b.k]),
            ...near.map((b) => [b.feet[0].x, b.feet[0].y, b.z + 0.8, 1.5]),
          ],
          ao: on.length ? 0.7 : 0.8,
        }),
      48,
    )
    this.hi = all.filter(([b]) => this.o.before(b.x, b.y, b.z))
    const lo = all.filter((q) => !this.hi.includes(q))
    if (lo.length || food.length)
      this.clip([...lo.map(([b]) => this.shown(b.x, b.y, b.z)), ...food.map((f) => this.shown(...f.p))], () =>
        S.draw(E.sn, [...lying, ...lo.flatMap((q) => q[1])], coon),
      )
    S.eye = eye
  }
  /** Shadows on the streetcar's roof, once it is drawn: `skin` is its shape, and `rods` are the thin things over it. */
  roof(skin, rods) {
    const { S, E } = this,
      eye = S.eye,
      cast = this.b.filter((b) => b.st !== 'gone' && (this.o.above(b.x, b.y, b.z) || this.hi.some((q) => q[0] === b)))
    S.eye = this.o.eye
    if (cast.length)
      S.begin(
        cast.flatMap((b) => this.items(b)),
        ...this.ball(
          cast.map((b) => [b.x, b.y, b.z]),
          30,
        ),
      )
    else S.lb = [0, 0, 0, 0]
    S.onto(E.sn, skin, { soft: 0.05, rods })
    S.eye = eye
  }
  /** The birds in front of a streetcar or over its roof. */
  high() {
    if (!this.hi.length) return
    const { S, E } = this,
      eye = S.eye
    S.eye = this.o.eye
    S.camera()
    this.clip(
      this.hi.map(([b]) => this.shown(b.x, b.y, b.z)),
      () =>
        S.draw(
          E.sn,
          this.hi.flatMap((q) => q[1]),
        ),
    )
    S.eye = eye
  }
}
const E1 = (dt, r) => (dt ? ease(dt, r) : 1)
