import { Body3, M3, Rig, Stage3, V3, rigid } from './stage3'
import { H, Spine, TAU, W, clamp, ease, mix, sstep, steer, wrap } from './engine'
import { rnd } from './paint'
import { CRUMB } from './road'

// The raccoon on King Street, in three dimensions: a skinned model on planted feet, food that really falls, and a meal eaten the
// way raccoons eat: felt with both hands, sat up with, rolled between the palms, bitten with the side of the mouth.
const EAT = {
  // per food: hull half sizes, reach of each bite stage along x, tail end, half width at the hands, hold height
  dog: { half: [8.4, 3.2, 2.1], fx: [9.1, 4.7, 0.7, -3.3], back: -9.1, hw: [3.5, 3.5, 3.4, 2.4], top: 2.4, crumb: 0 },
  patty: { half: [6.6, 3.2, 1.1], fx: [7.4, 3.7, 0.3, -2.9], back: -7.4, hw: [3.3, 3.3, 3.2, 2.2], top: 1.3, crumb: 1 },
  peameal: { half: [5.2, 5.2, 2.4], fx: [6.2, 3.1, 0.1, -2.7], back: -6.6, hw: [5.9, 5.9, 5.4, 3.4], top: 3, crumb: 2 },
  tart: { half: [3.9, 3.9, 1.4], fx: [4.7, 2.3, 0, -1.9], back: -4.7, hw: [4.4, 4.3, 3.8, 2.6], top: 1.5, crumb: 3 },
}
export const BIG = 1.3
const FS = 0.86 * BIG
/** The road a piece of food covers as it lies: the middle, which way it points, half its length and width, and its height. */
export const lie = (f) => {
  const { e, R, p } = f,
    k = FS * (f.left ?? 1),
    l = Math.hypot(R[0], R[3]) || 1,
    fx = e.fx[Math.min(3, f.bite)],
    mid = ((fx + e.back) / 2) * k
  return Object.assign((f.bait ??= { food: f }), {
    ca: R[0] / l,
    sa: R[3] / l,
    x: p[0] + R[0] * mid,
    y: p[1] + R[3] * mid,
    z: p[2],
    hx: ((fx - e.back) / 2) * k,
    hy: e.hw[0] * 1.06 * k,
  })
}
const MENU = ['dog', 'patty', 'peameal', 'tart']
const GRAV = 432
/** Hull points: an ellipse at two heights, so it can rock and roll as well as slide. */
const hullOf = ([a, b, c]) => {
  const o = []
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * TAU,
      x = Math.cos(t),
      y = Math.sin(t)
    o.push([a * x, b * y, -c * 0.55], [a * x, b * y, c * 0.45], [a * x * 0.62, b * y * 0.62, -c], [a * x * 0.62, b * y * 0.62, c])
  }
  return o
}
/** One step of a falling body made of bread and pastry: a landing takes most of the speed out of it. */
const plop = (B) => {
  B.step(1 / 120)
  if (B.hit > 26) {
    if (B.v[2] > 0) B.v[2] *= 0.42
    B.v[0] *= 0.74
    B.v[1] *= 0.74
    for (let i = 0; i < 3; i++) B.w[i] *= 0.72
  }
}
/** Turn from A to B by share t of the angle between them. */
const turnTo = (A, B, t) => {
  const D = M3.mul(B, M3.t(A)),
    c = clamp((D[0] + D[4] + D[8] - 1) / 2, -1, 1),
    th = Math.acos(c)
  let u = [D[7] - D[5], D[2] - D[6], D[3] - D[1]]
  if (V3.len(u) < 1e-3) {
    if (th < 0.1) return B
    u = [0, 0, 1]
  }
  return M3.mul(M3.axis(V3.norm(u), th * t), A)
}
const NOSE_X = 40,
  RACK = 98,
  UX = (x) => (NOSE_X - x) / RACK
const POSES = {
  // hip height, trunk pitch, then the bends of spine, chest, neck and head
  stand: { z: 19, p: 0, sp: 0, ch: 0, nk: 0, hd: 0 },
  walk: { z: 18.6, p: -0.03, sp: 0, ch: -0.06, nk: -0.24, hd: -0.12 },
  alert: { z: 19, p: 0.1, sp: 0.06, ch: 0.05, nk: 0.35, hd: -0.38 },
  sniff: { z: 17.8, p: -0.1, sp: -0.02, ch: -0.08, nk: -0.42, hd: -0.42 },
  feel: { z: 13.2, p: 0.1, sp: 0.02, ch: -0.02, nk: -0.3, hd: -0.72 },
  sit: { z: 9.6, p: 0.72, sp: 0.24, ch: -0.3, nk: -0.42, hd: -0.5 },
  tall: { z: 17, p: 1.08, sp: 0.16, ch: -0.04, nk: -0.3, hd: -0.78 },
}
const PK = ['z', 'p', 'sp', 'ch', 'nk', 'hd']
/** Balls that fill it out, fur included: bone, x and z in the bind pose, radius. */
const BODY = [
  ['hip', -18, 19, 14],
  ['spine', -5, 19, 14],
  ['chest', 8, 18, 12],
  ['head', 26, 22, 12],
  ['head', 36, 18, 7],
  ['tail1', -30, 17, 9],
  ['tail2', -37, 16.5, 9],
  ['tail3', -43, 15, 9],
  ['tail4', -50, 13.5, 9],
  ['tail5', -56, 12.5, 9],
]

export class Coon3 {
  constructor(E, o) {
    this.E = E
    this.o = o
    const S = (this.S = new Stage3(E, { size: 2048 }))
    this.home = o.eye.slice()
    S.eye = o.eye.slice()
    this.M = S.model(E.models.raccoon)
    this.FM = MENU.map((n) => S.model(E.models[n]))
    this.wh = S.sheet(160, 260)
    this.nf = 0
    const k = (this.k = o.len / RACK),
      g = (this.g = { x: o.x, y: o.y, a: o.a, v: 0, w: 0 })
    this.K = o.len / 165
    this.sp = new Spine(28, o.len, g.x, g.y, g.a, (u) => (u > 0.62 ? 0.26 : 0.13))
    this.rig = new Rig(E.models.raccoon)
    this.rig.root.k = k
    Object.assign(this, {
      food: [],
      cur: null,
      st: 'roam',
      tm: 0,
      to: [o.x, o.y],
      rest: 1.5,
      yaw: 0,
      wy: 0,
      stare: 0,
      look: null,
      lookT: 0,
      ph: 0,
      run: 0,
      out: false,
      lit: 1,
      t: 0,
      seat: 0,
      lean: 0,
      P: { ...POSES.walk },
      crumbs: [],
      litter: [],
      jaw: 0,
      jawT: 0,
      ck: 0,
      side: 1,
      hy: 0,
      hp: 0,
      hr: 0,
      ear: [0, 0],
      blink: 3,
      lid: 1,
      lam: 0,
      tau: 0,
      wag: 0,
      acc: 0,
      curl: 0,
      idle: '',
      L: (NOSE_X + 15) * k,
    })
    this.legs = [
      ['leg', 'shin', 'foot', -1, 0, 0],
      ['leg', 'shin', 'foot', 1, 0.5, 0.12],
      ['arm', 'fore', 'hand', -1, 0.24, 0.5],
      ['arm', 'fore', 'hand', 1, 0.74, 0.62],
    ].map(([up, lo, end, s, w, r]) => ({
      up,
      lo,
      end,
      s,
      w,
      r,
      front: up === 'arm',
      q: s < 0 ? 'L' : 'R',
      x: g.x,
      y: g.y,
      sx: 0,
      sy: 0,
      z: 0,
      th: 0,
      a: g.a,
      air: false,
      ph: 0,
      t: 1,
      free: 0,
      wp: null,
      wR: null,
      cu: 0,
    }))
    for (const l of this.legs) {
      const n = this.rest3(l)
      l.x = n[0]
      l.y = n[1]
    }
    // where the mouth sits, seen from the chest, when it is sitting up with its head level
    const R = this.rig
    Object.assign(R.root, { x: 0, y: 0, z: 0, yaw: 0 })
    this.bones(POSES.sit)
    R.solve()
    const c = R.ix.chest,
      m = R.pt('head', [37.2, 0, 18])
    this.mouthAt = V3.add(c.h, V3.mul(M3.v(M3.t(c.R), V3.sub(m, c.at)), 1 / k))
    this.solve(0)
  }
  // ---- what it notices and wants
  near(x, y) {
    return Math.min(...this.sp.p.slice(0, 18).map((q) => Math.hypot(q[0] - x, q[1] - y))) < 14 * BIG
  }
  /** Off along `way`, a list of points: with the food if it has hold of it. */
  shoo(way, take = this.hold) {
    this.stare = 0
    this.round = 0
    this.away = way
    if (take && this.cur) this.set('carry')
    else {
      this.cur = null
      this.fear = 2.5
      this.set('flee')
    }
  }
  startle() {
    this.stare = 2.3
  }
  watch(x, y) {
    this.look = [x, y]
    this.lookT = 1.6
  }
  /** Something rang or flashed over there. */
  heed(x, y) {
    this.heard = [x, y]
    this.heardT = 1.6
  }
  set(s) {
    this.st = s
    this.tm = 0
  }
  get hold() {
    return this.st === 'lift' || this.st === 'eat' || this.st === 'carry'
  }
  /** The food in its hands or its mouth. */
  get held() {
    return this.cur && (this.hold || this.st === 'feel') ? this.cur : null
  }
  /** Circles that cover it as it is drawn, tail, feet and held food too: [x, y, r]. */
  shape() {
    const o = [],
      { k, held } = this,
      put = (p, r) => {
        const [x, y] = this.proj(p)
        o.push([x, y, r])
      }
    for (const [b, x, z, r] of BODY) put(this.rig.pt(b, [x, 0, z]), r * k)
    for (const l of this.legs) {
      put(this.rig.pt(l.end + l.q, l.front ? [14, 7 * l.s, 1] : [-14, 9 * l.s, 1]), (l.front ? 6 : 8) * k)
      put(this.rig.ix[l.lo + l.q].at, 5 * k)
    }
    if (held) put(held.p, 10)
    return o
  }
  /**
   * Lob a piece of food so that, after its bounces, it comes to rest at (x, y): from the near kerb, or from the far one if something
   * is in the way. `free(x, y, z, t)` says whether food can be there t seconds from now. False if there is no way to throw it.
   */
  toss(x, y, free = () => true) {
    const i = this.nf % 4,
      e = EAT[MENU[i]],
      z0 = 58,
      pts = hullOf(e.half)
    for (const side of [1, -1]) {
      const D = clamp(side > 0 ? H + 30 - y : y + 30, 60, 320),
        T = 0.5 + D / 520,
        up = (GRAV * T) / 2 - z0 / T
      for (let n = 0; n < 14; n++) {
        // throw it a few different ways and keep one that lands face up and does not balance on its end
        const h = (-Math.PI / 2) * side + rnd(-0.35, 0.35),
          c = (Math.cos(h) * D) / T,
          s = (Math.sin(h) * D) / T,
          a = rnd(0, TAU),
          w = [rnd(-6, 6), rnd(-6, 6), rnd(-4, 4)]
        let ok = true
        // all the way there, and for a moment on the road
        for (let t = 0; ok && t < T + 0.4; t += 0.08) {
          const b = Math.min(0, t - T)
          ok = free(x + c * b, y + s * b, t < T ? z0 + up * t - (GRAV * t * t) / 2 : 0, t)
        }
        if (!ok) continue
        const b = () => new Body3({ pts, half: e.half, p: [0, 0, z0], v: [c, s, up], R: M3.euler(a, 0, 0), w: w.slice(), g: GRAV, e: 0.05, mu: 0.7 }),
          t = b()
        let end = 0,
          hit = 0
        for (let j = 0; j < 600 && !t.sleep; j++) {
          plop(t)
          hit ||= t.hit
          if (hit && Math.abs(t.R[6]) > 0.7) end++
        }
        if ((t.R[8] < 0.8 || end > 12) && n < 13) continue
        const B = b()
        B.p[0] += x - t.p[0]
        B.p[1] += y - t.p[1]
        if (this.food.length > 5)
          this.food.splice(
            this.food.findIndex((f) => f !== this.cur),
            1,
          )
        this.food.push({ i, e, B, p: B.p, R: B.R, bite: 0, hit: false, down: false, sc: 1, lit: 1 })
        this.nf++
        return true
      }
    }
    return false
  }
  /** A wheel has gone over it: nothing left but crumbs. */
  crush(f) {
    this.food.splice(this.food.indexOf(f), 1)
    this.spill([f.p[0], f.p[1], 1], f.i, 16, 30, 0, 0, 10)
    if (f !== this.cur) return
    this.cur = null
    this.to = [this.g.x, this.g.y]
    this.rest = 1.5
    this.set('roam')
  }
  fall(f, dt) {
    f.acc = (f.acc || 0) + dt
    while (f.acc >= 1 / 120) {
      f.acc -= 1 / 120
      const B = f.B
      plop(B)
      if (B.hit > 26) {
        this.o.land?.(B.p[0], B.p[1], f, B.hit)
        f.hit = true
      }
      f.p = B.p
      f.R = B.R
      if (B.sleep) {
        f.down = true
        f.hit = true
        f.acc = 0
        break
      }
    }
  }
  /** Bits that drop from the mouth and hands, and stay where they land. */
  spill(p, i, n, sp = 14, vx = 0, vy = 0, up = 16) {
    for (let j = 0; j < n && this.crumbs.length < 60; j++) {
      const a = rnd(0, TAU),
        v = rnd(0.2, 1) * sp,
        t = rnd(0.7, 1.15)
      this.crumbs.push({
        p: [p[0] + rnd(-1.4, 1.4) * BIG, p[1] + rnd(-1.4, 1.4) * BIG, p[2] + rnd(-0.6, 0.6)],
        v: [vx + Math.cos(a) * v, vy + Math.sin(a) * v, rnd(-0.25, 1) * up],
        s: rnd(0.35, 0.95) * BIG,
        c: CRUMB[i].map((q) => q * t),
      })
    }
  }

  // ---- the frame
  step(dt) {
    const { E, o, g, K, food } = this,
      was = [g.x, g.y]
    this.tm += dt
    this.t += dt
    this.stare = Math.max(0, this.stare - dt)
    this.lookT -= dt
    this.heardT = (this.heardT || 0) - dt
    const calm = this.stare <= 0
    for (const f of food) if (!f.down) this.fall(f, dt)
    for (const c of this.crumbs) {
      c.v[2] -= GRAV * dt
      c.p = V3.add(c.p, V3.mul(c.v, dt))
      if (c.p[2] <= 0.1) {
        c.dead = true
        this.litter.push({ x: c.p[0], y: c.p[1], s: c.s, t: this.t + rnd(70, 95), c: c.c })
        if (this.litter.length > 110) this.litter.shift()
      }
    }
    this.crumbs = this.crumbs.filter((c) => !c.dead)
    this.litter = this.litter.filter((c) => c.t > this.t)
    this.fear = Math.max(0, (this.fear || 0) - dt)
    if (!this.cur && calm && !this.fear && (this.st === 'roam' || this.st === 'lick')) {
      const f = food.find((q) => q.hit)
      if (f && this.st !== 'lick') {
        this.cur = f
        this.idle = ''
        this.set('hear')
      }
    }
    const f = this.cur,
      dx = f ? f.p[0] - g.x : 0,
      dy = f ? f.p[1] - g.y : 0,
      d = Math.hypot(dx, dy),
      aim = Math.atan2(dy, dx),
      stop = () => {
        g.v *= 1 - ease(dt, 8)
        g.w *= 1 - ease(dt, 8)
      },
      go = (x, y, q) => {
        if (o.gate?.(g, x, y)) {
          stop()
          this.wait = true
        } else steer(g, x, y, dt, q)
      }
    this.wait = false
    let pose = 'stand',
      seated = false,
      planted = false
    const st = this.st
    if (!calm && !this.hold) {
      stop()
      pose = 'alert'
    } else if (st === 'roam') {
      this.rest -= dt
      if (this.idle) {
        this.idleT -= dt
        stop()
        if (this.idleT <= 0) this.idle = ''
      } else if (this.rest < 0) {
        if (Math.random() < 0.45 && !this.out && (!o.room || o.room(...this.sp.at(this.sp.p, UX(-15)).slice(0, 2), g.a))) {
          this.idle = Math.random() < 0.6 ? 'tall' : 'scratch'
          this.idleT = rnd(2.2, 3.4)
          this.rest = 0.6
          this.hipSet()
        } else {
          this.rest = rnd(4, 8)
          this.to = o.roam()
          this.wy = rnd(-0.5, 0.5)
        }
      }
      if (this.idle) {
        seated = true
        pose = this.idle === 'tall' ? 'tall' : 'sit'
        if (this.idle === 'tall') this.wy = Math.sin(this.t * 1.7) * 0.75
      } else if (Math.hypot(this.to[0] - g.x, this.to[1] - g.y) > 10) {
        go(...this.to, { v: (o.pace || 25) * K, turn: o.turn || 1.2, acc: 2 })
        pose = 'walk'
      } else {
        stop()
        pose = Math.sin(this.t * 0.6) > 0 ? 'sniff' : 'stand'
      }
    } else if (st === 'flee') {
      this.wy *= 1 - ease(dt, 5)
      pose = 'walk'
      if (this.leave(dt, { v: 150 * K, turn: 3.6, acc: 6 }) || this.tm > 5) {
        this.away = null
        this.to = [g.x, g.y]
        this.rest = 1.5
        this.set('roam')
      }
    } else if (st === 'hear') {
      pose = 'alert'
      this.wy = clamp(wrap(aim - g.a), -1.1, 1.1)
      stop()
      if (this.tm > 0.42) this.set('go')
    } else if (st === 'go') {
      pose = 'walk'
      this.wy = clamp(wrap(aim - g.a), -0.7, 0.7)
      const off = Math.abs(wrap(aim - g.a))
      if (d > 13 * BIG) {
        go(f.p[0], f.p[1], { v: (o.dash || 74) * K * (off > 1.2 && d < 28 * BIG ? 0.45 : d < 34 * BIG ? 0.62 : 1), turn: 2.9, acc: 3.4 })
        if (this.wait) this.tm = 0
      } else {
        stop()
        if (f.down && g.v < 9) {
          this.hipSet()
          this.set('sniff')
        }
      }
      if (this.tm > 9) {
        this.hipSet()
        this.set('sniff')
      }
    } else if (st === 'sniff') {
      // nose over it, and it lines itself up as it sniffs
      planted = true
      pose = 'sniff'
      const Hh = this.hip,
        a = Math.atan2(f.p[1] - Hh[1], f.p[0] - Hh[0]),
        far = Math.hypot(f.p[0] - Hh[0], f.p[1] - Hh[1]) - this.L + 3.4 * BIG,
        w = wrap(a - Hh[2])
      Hh[2] += clamp(w * 6, -3.2, 3.2) * dt
      const m = clamp(far * 5, -26, 26) * dt
      Hh[0] += Math.cos(a) * m
      Hh[1] += Math.sin(a) * m
      if (this.tm > 0.62 && ((Math.abs(w) < 0.12 && Math.abs(far) < 2) || this.tm > 1.8)) this.set('feel')
    } else if (st === 'feel') {
      // both hands out: pat it, roll it toward itself
      planted = true
      pose = 'feel'
      const e = sstep(0.25, 0.95, this.tm),
        Hh = this.hip
      if (!f.from) f.from = [f.p.slice(), f.R]
      const pull = 3.4 * this.k * e
      f.p = [f.from[0][0] - Math.cos(Hh[2]) * pull, f.from[0][1] - Math.sin(Hh[2]) * pull, f.from[0][2] + 0.25 * Math.abs(Math.sin(this.tm * 9)) * e]
      f.R = M3.mul(M3.axis([-Math.sin(Hh[2]), Math.cos(Hh[2]), 0], 0.09 * Math.sin(this.tm * 9)), f.from[1])
      if (this.tm > (food.length > 2 ? 0.8 : 1.15)) this.pick(f)
    } else if (st === 'lift') {
      // up it comes, and round to where there is room (and light) to eat
      seated = true
      pose = 'sit'
      const Hh = this.hip,
        w = wrap(this.face - Hh[2])
      Hh[2] += clamp(w * 5, -2.7, 2.7) * dt * sstep(0.16, 0.5, this.tm)
      f.from[2] = Math.min(1, f.from[2] + dt / 0.55)
      if (this.tm > 0.85 && Math.abs(w) < 0.08) {
        this.set('eat')
        this.phase(f.bite ? 'turn' : 'pat', f)
      }
    } else if (st === 'carry') {
      pose = 'walk'
      this.wy *= 1 - ease(dt, 4)
      if (this.leave(dt, { v: 128 * K, turn: 3.4, acc: 4 }) || this.tm > 9) {
        stop()
        if (g.v < 9) {
          this.hipSet()
          this.pick(f)
        }
      }
    } else if (st === 'eat') {
      seated = true
      pose = 'sit'
      if (calm) this.meal(dt, f)
    } else if (st === 'lick') {
      seated = true
      pose = 'sit'
      if (this.tm > this.dur || (food.some((q) => q.hit) && this.tm > 0.5)) {
        this.idle = ''
        this.set('roam')
        this.rest = 1.2
        this.to = [g.x, g.y]
        this.wy = 0
      }
    }
    if (this.st === 'roam' && this.lookT > 0 && this.look) this.wy = clamp(wrap(Math.atan2(this.look[1] - g.y, this.look[0] - g.x) - g.a), -0.95, 0.95)
    else if (this.wait && o.traffic) {
      const [x, y] = o.traffic()
      this.wy = clamp(wrap(Math.atan2(y - g.y, x - g.x) - g.a), -1.1, 1.1)
    }
    if (this.heardT > 0)
      this.wy = clamp(wrap(Math.atan2(this.heard[1] - g.y, this.heard[0] - g.x) - (this.hip && (seated || planted) ? this.hip[2] : g.a)), -1, 1)
    {
      const q = this.st
      planted = q === 'sniff' || q === 'feel'
      seated = q === 'lift' || q === 'eat' || q === 'lick' || !!this.idle
      if ((planted || seated) && !this.hip) this.hipSet()
    }
    if (planted || seated) this.fromHip(dt)
    else {
      o.keep?.(g, ...was)
      this.hip = null
      this.sp.follow(g.x, g.y, g.a)
      const y = o.aside?.(this.sp.p, g.v * dt) || 0
      g.y += y
      for (const p of this.sp.p) p[1] += y
    }
    this.seat += ((seated ? 1 : 0) - this.seat) * ease(dt, 5.5)
    this.show = (this.st === 'lift' && this.tm > 0.2) || this.st === 'eat' || this.st === 'lick' ? 1 : 0
    this.lean += (this.show - this.lean) * ease(dt, 2.6)
    this.yaw += (this.wy - this.yaw) * ease(dt, 5)
    this.run += ((g.v > 46 * BIG ? 1 : 0) - this.run) * ease(dt, 6)
    this.wag += dt * (1 + g.v * 0.05)
    const T = POSES[pose],
      r = pose === 'sit' || pose === 'tall' ? 5.2 : pose === 'alert' ? 11 : 7
    for (const q of PK) this.P[q] += (T[q] - this.P[q]) * ease(dt, r)
    this.solve(dt)
  }
  /** One step along the way out. True once it is there. */
  leave(dt, pace) {
    const { g, away, o } = this
    if (away.length && Math.hypot(away[0][0] - g.x, away[0][1] - g.y) < 12 * away.length) away.shift()
    if (!away.length) return true
    let [x, y] = away[0]
    if (this.out && Math.abs(wrap(Math.atan2(y - g.y, x - g.x) - g.a)) > 1.6) {
      // turning right round in front of a streetcar: not by way of facing it
      const [cx, cy] = o.traffic()
      this.round ||= wrap(Math.atan2(cy - g.y, cx - g.x) - g.a) > 0 ? -1.5 : 1.5
      x = g.x + Math.cos(g.a + this.round) * 50
      y = g.y + Math.sin(g.a + this.round) * 50
    } else this.round = 0
    steer(g, x, y, dt, pace)
    return false
  }
  hipSet() {
    const [x, y] = this.sp.at(this.sp.p, UX(-15)),
      a = Math.atan2(this.sp.p[4][1] - y, this.sp.p[4][0] - x)
    this.hip = [x, y, a]
  }
  /** Lay the spine out from the planted hips. */
  fromHip(dt) {
    const { g, sp, L } = this,
      [x, y, a] = this.hip,
      c = Math.cos(a),
      s = Math.sin(a),
      n = sp.n - 1,
      h = Math.round(UX(-15) * n),
      e = ease(dt, 14)
    for (let i = 0; i <= h; i++) {
      const q = L * (1 - i / h)
      sp.p[i][0] += (x + c * q - sp.p[i][0]) * e
      sp.p[i][1] += (y + s * q - sp.p[i][1]) * e
    }
    let pr = a + Math.PI
    for (let i = h + 1; i <= n; i++) {
      let q = Math.atan2(sp.p[i][1] - sp.p[i - 1][1], sp.p[i][0] - sp.p[i - 1][0])
      q = pr + clamp(wrap(q - pr), -0.3, 0.3)
      sp.p[i][0] = sp.p[i - 1][0] + (Math.cos(q) * sp.len) / n
      sp.p[i][1] = sp.p[i - 1][1] + (Math.sin(q) * sp.len) / n
      pr = q
    }
    g.x = sp.p[0][0]
    g.y = sp.p[0][1]
    g.a = a
    g.v = 0
    g.w = 0
  }
  /** Take hold of it and choose which way to sit: toward the viewer, if there is room. If there is none at all, take it somewhere else first. */
  pick(f) {
    const [x, y, a] = this.hip,
      U = M3.euler(-a, 0, 0),
      { room } = this.o
    f.from = [M3.v(U, V3.sub(f.p, [x, y, 0])), M3.mul(U, f.R), 0] // as the hips see it, so it comes round with them
    f.B = null
    f.down = true
    this.lam = 0
    this.tau = 0
    let best = null
    for (let i = -8; i <= 8; i++) {
      const by = (i * Math.PI) / 8,
        w = wrap(a + by - 2.2),
        ok = !room || [0.34, 0.67, 1].every((u) => room(x, y, a + by * u, true)),
        c = Math.abs(w) * (w > 0 ? 1.5 : 1) + Math.abs(i) * 0.09 + (ok ? 0 : 50)
      if (!best || c < best[0]) best = [c, a + by]
    }
    this.moved = best[0] > 40 ? (this.moved || 0) + 1 : 0
    if (this.moved % 4) return this.shoo(this.o.haven(), true)
    this.face = best[1]
    this.side = Math.random() < 0.5 ? 1 : -1
    this.set('lift')
  }
  phase(n, f) {
    const q = this.food.length > 2 ? 0.7 : 1,
      D = {
        pat: rnd(1.2, 1.8),
        turn: rnd(0.45, 1.05),
        raise: rnd(0.34, 0.46),
        bite: rnd(0.13, 0.18),
        tear: rnd(0.24, 0.34),
        chew: rnd(1.0, 2.1),
        gulp: 0.42,
        last: rnd(1.1, 1.5),
      }
    this.ps = n
    this.pt = 0
    this.dur = D[n] * (n === 'chew' || n === 'pat' || n === 'turn' ? q : 1)
    if (n === 'pat' || n === 'turn') {
      this.hz = rnd(8, 11)
      this.tau0 = this.tau
    }
    if (n === 'chew') this.up = Math.random() < 0.6 ? [rnd(0.2, 0.45), rnd(-0.75, 0.75)] : null
  }
  /** One helping, phase by phase. lam runs from 0 (held at the chest) to 1 (at the mouth). */
  meal(dt, f) {
    this.pt += dt
    const t = clamp(this.pt / this.dur, 0, 1),
      s = this.side,
      n = this.ps
    let hp = 0,
      hr = 0,
      hy = 0,
      jaw = 0,
      rate = 9
    if (n === 'pat' || n === 'turn') {
      this.lam *= 1 - ease(dt, 9)
      hp = n === 'pat' ? -0.16 - 0.05 * Math.sin(this.pt * 13) : -0.1
      hy = 0.1 * Math.sin(this.pt * 2.3)
      this.roll = Math.sin(this.pt * this.hz) * sstep(0, 0.2, t) * sstep(1, 0.85, t)
      if (t >= 1) {
        this.roll = 0
        this.phase('raise', f)
      }
    } else if (n === 'raise') {
      this.lam = sstep(0, 1, t)
      hp = -0.12
      hr = 0.42 * s
      hy = -0.1 * s
      jaw = 0.5 * sstep(0.35, 0.95, t)
      rate = 13
      if (t >= 1) this.phase(f.bite > 2 ? 'gulp' : 'bite', f)
    } else if (n === 'bite') {
      hp = -0.2
      hr = 0.46 * s
      hy = -0.1 * s
      jaw = 0.5 * (1 - t)
      rate = 16
      if (t >= 1) {
        f.bite++
        f.gone = 1
        this.ck = 1
        const m = this.mouth()
        this.spill(m, f.i, 5, 16)
        this.phase('tear', f)
      }
    } else if (n === 'tear') {
      const j = Math.sin(t * Math.PI)
      hp = 0.16 * j - 0.05
      hy = (-0.1 - 0.42 * j) * s
      hr = 0.3 * s
      jaw = 0.03
      rate = 26
      this.lam = 1 - 0.22 * t
      this.pull = j
      if (t >= 1) {
        this.pull = 0
        if (Math.random() < 0.6) this.spill(f.p, f.i, 2, 8)
        this.phase('chew', f)
      }
    } else if (n === 'chew' || n === 'last') {
      this.lam *= 1 - ease(dt, 6)
      this.jawT += dt * TAU * (3.5 + 0.35 * Math.sin(this.pt * 3))
      const c = Math.sin(this.jawT)
      jaw = 0.2 + 0.17 * c
      hp = -0.02 + 0.03 * c
      hr = 0.1 * s
      this.ck *= 1 - ease(dt, n === 'last' ? 0.9 : 0.6)
      if (this.up) {
        const u = sstep(this.up[0], this.up[0] + 0.12, t) * sstep(0.98, 0.86, t)
        hp += 0.34 * u
        hy = this.up[1] * u
      }
      if (Math.random() < dt * 2.2) this.spill(this.mouth(), f.i, 1, 6)
      if (t >= 1) {
        this.up = null
        if (n === 'last') {
          this.food.splice(this.food.indexOf(f), 1)
          this.cur = null
          this.ck = 0
          this.dur = rnd(1.5, 2.3)
          this.set('lick')
        } else this.phase('turn', f)
      }
    } else if (n === 'gulp') {
      hp = -0.05 + 0.12 * t
      hr = 0.25 * s * (1 - t)
      jaw = 0.42 * (1 - t)
      f.sc = 1 - sstep(0.1, 0.9, t)
      if (t >= 1) {
        f.sc = 0
        this.ck = 1.15
        this.lam = 0.9
        this.up = [0.35, rnd(-0.5, 0.5)]
        this.phase('last', f)
      }
    }
    this.gain = [hy, hp, hr, jaw, rate]
  }
  mouth() {
    return this.rig.pt('head', [36.6, 0, 18])
  }

  // ---- putting the body where all that says it is
  bones(P, a = {}) {
    const R = this.rig
    R.root.pitch = P.p
    R.set('spine', a.sp || 0, P.sp, a.sr || 0)
      .set('chest', a.ch || 0, P.ch, a.cr || 0)
      .set('neck', (a.nk || 0) + (a.hy || 0) * 0.4, P.nk + (a.hp || 0) * 0.35, 0)
      .set('head', (a.hd || 0) + (a.hy || 0) * 0.6, P.hd + (a.hp || 0) * 0.65, a.hr || 0)
  }
  /** Where a foot would rest on the ground, for the body as it is now: the ball of the foot, in the scene. */
  rest3(l) {
    const { sp, k, seat } = this,
      tall = this.idle === 'tall' ? 1 : 0,
      u = l.front ? UX(9.5) : UX(-13),
      [x, y] = sp.at(sp.p, u),
      a = this.hip ? this.hip[2] : sp.at(sp.p, clamp(u - 0.04, 0, 1))[2],
      w = (l.front ? 7 : mix(9.2, 9, seat)) * l.s * k,
      fw = (l.front ? 4 : mix(1.6, mix(7.5, 1.5, tall), seat)) * k,
      c = Math.cos(a),
      s = Math.sin(a)
    return [x + c * fw - s * w, y + s * fw + c * w, a + (l.front ? 0 : l.s * mix(0.08, 0.38, seat))]
  }
  feet(dt) {
    const { g, k, run } = this,
      mv = g.v > 3,
      stride = mix(18.4, 31, run) * BIG
    this.ph += (g.v * dt) / stride
    const cad = g.v / stride
    for (const l of this.legs) {
      const n = this.rest3(l),
        da = wrap(n[2] - l.a),
        duty = mix(0.64, 0.4, run),
        f = (this.ph + mix(l.w, l.r, run)) % 1,
        dir = g.a
      if (l.front && l.free > 0.5) {
        l.x = n[0]
        l.y = n[1]
        l.a = n[2]
        l.air = false
        l.z = 0
        continue
      }
      if (mv) {
        if (f < duty) {
          if (l.air) {
            l.air = false
            l.z = 0
            this.o.foot?.(l)
          }
          const far = Math.hypot(l.x - n[0], l.y - n[1])
          if (far > 15 * k + stride * 0.3) {
            l.x = n[0]
            l.y = n[1]
          }
          const q = f / duty
          l.th = l.front ? 0.2 + 0.55 * sstep(0.6, 1, q) : 0.06 + 0.75 * sstep(0.55, 1, q)
          l.a += da * ease(dt, 3)
        } else {
          if (!l.air) {
            l.air = true
            l.sx = l.x
            l.sy = l.y
            l.sa = l.a
            l.gait = true
          }
          const q = (f - duty) / (1 - duty),
            e = sstep(0, 1, q),
            ah = duty * stride * 0.5,
            tx = n[0] + Math.cos(dir) * ah,
            ty = n[1] + Math.sin(dir) * ah
          l.x = mix(l.sx, tx, e)
          l.y = mix(l.sy, ty, e)
          l.a = l.sa + wrap(n[2] - l.sa) * e
          l.z = Math.sin(Math.PI * Math.min(1, q * 1.08)) * mix(l.front ? 3 : 2.2, 5.5, run) * k
          l.th = l.front ? mix(0.75, -0.1, q) + 0.8 * Math.sin(Math.PI * q) : mix(0.8, -0.12, e)
        }
      } else {
        // standing: shuffle a foot back under itself, one at a time
        const far = Math.hypot(n[0] - l.x, n[1] - l.y)
        if (!l.air && (far > 3 * k || Math.abs(da) > 0.3) && !this.legs.some((q) => q !== l && q.air && q.front === l.front)) {
          l.air = true
          l.gait = false
          l.t = 0
          l.sx = l.x
          l.sy = l.y
          l.sa = l.a
        }
        if (l.air) {
          if (l.gait) {
            l.gait = false
            l.t = 0
            l.sx = l.x
            l.sy = l.y
            l.sa = l.a
          }
          l.t = Math.min(1, l.t + dt * 6.5)
          const e = sstep(0, 1, l.t)
          l.x = mix(l.sx, n[0], e)
          l.y = mix(l.sy, n[1], e)
          l.a = l.sa + wrap(n[2] - l.sa) * e
          l.z = Math.max(l.z * (1 - ease(dt, 20)), Math.sin(Math.PI * l.t) * 1.8 * k)
          if (l.t >= 1) {
            l.air = false
            l.z = 0
          }
        }
        l.th += ((l.front ? 0.14 : 0.02) - l.th) * ease(dt, 12)
      }
    }
  }
  solve(dt) {
    const { g, sp, k, rig: R, P, E } = this,
      st = this.st,
      calm = this.stare <= 0,
      f = this.cur
    this.feet(dt)
    const [gy, gp, gr, gj, rate] = (st === 'eat' && calm && this.gain) || [0, 0, 0, 0, 7]
    let hy = this.yaw,
      hp = gp,
      hr = gr,
      jaw = gj
    if (st === 'eat' || st === 'lift') hy = (calm ? gy : 0) + (this.heardT > 0 ? this.yaw : 0)
    if (st === 'lick') {
      hy = 0.12 * Math.sin(this.tm * 5)
      hp = -0.12 - 0.1 * Math.sin(this.tm * 10)
      jaw = 0.16 + 0.12 * Math.sin(this.tm * 10)
    }
    if (st === 'sniff') {
      hp = 0.07 * Math.sin(this.tm * 21)
      hy = 0.16 * Math.sin(this.tm * 4)
    }
    if (st === 'feel') {
      hp = 0.12
      hy = 0.22 * Math.sin(this.tm * 3.1)
    }
    if (!calm && this.hold) {
      hp = 0.4
      hy = 0
    }
    const e = ease(dt, rate)
    this.hy += (hy - this.hy) * e
    this.hp += (hp - this.hp) * e
    this.hr += (hr - this.hr) * e
    this.jaw += (jaw - this.jaw) * ease(dt, 30)
    // the trunk follows the spine's line across the ground
    const ang = (a, b) => {
        const p = sp.at(sp.p, UX(a)),
          q = sp.at(sp.p, UX(b))
        return Math.atan2(q[1] - p[1], q[0] - p[0])
      },
      mv = clamp(g.v / 20 / BIG, 0, 1),
      sw = this.ph * TAU,
      rn = this.run * mv,
      wk = mv * (1 - this.run),
      h = sp.at(sp.p, UX(-15)),
      A = [ang(-15, -5), ang(-5, 6), ang(6, 16), ang(16, 23), ang(23, 40)],
      d = (i) => wrap(A[i] - A[i - 1]),
      breath = Math.sin(this.t * 2.3) * 0.012
    Object.assign(R.root, {
      x: h[0] - Math.sin(A[0]) * Math.sin(sw) * 0.7 * k * wk,
      y: h[1] + Math.cos(A[0]) * Math.sin(sw) * 0.7 * k * wk,
      z: (P.z + 0.45 * Math.sin(sw * 2 + 0.6) * wk + 2.6 * Math.sin(sw + 0.9) * rn) * k,
      yaw: A[0] + 0.07 * Math.sin(sw) * wk,
      roll: 0.085 * Math.sin(sw + 0.5) * wk,
    })
    this.bones(
      { ...P, p: P.p + 0.17 * Math.sin(sw + 2.6) * rn, sp: P.sp - 0.22 * Math.sin(sw + 1.4) * rn + breath, ch: P.ch - 0.1 * Math.sin(sw + 1.4) * rn },
      {
        sp: d(1) - 0.05 * Math.sin(sw) * wk,
        ch: d(2) - 0.05 * Math.sin(sw) * wk,
        cr: -0.1 * Math.sin(sw + 0.5) * wk,
        nk: d(3),
        hd: d(4),
        hy: this.hy,
        hp: this.hp,
        hr: this.hr,
      },
    )
    // tail: along the spine's line, low when walking, laid round on the ground when it sits
    const TX = [-26, -33, -39.5, -46, -52, -58],
      cs = (this.tailS ||= 1)
    let pa = A[0],
      pp = P.p
    for (let i = 0; i < 5; i++) {
      const a = ang(TX[i + 1], TX[i]),
        sit = this.seat,
        wy = wrap(a - pa) * (1 - sit) + sit * cs * (i ? 0.34 : 0.2) + Math.sin(this.wag * 1.3 - i * 0.6) * 0.05 * (1 + i * 0.4),
        want = mix([0.2, 0.14, 0, -0.1, -0.12][i] * (1 - 0.7 * rn), i ? -0.02 : 0.05, sit),
        wp = want - pp
      R.set('tail' + (i + 1), wy, i ? wp : wp, 0)
      pa = a
      pp = want
    }
    // ears, eyes, jaw, cheeks
    {
      const src = this.heardT > 0 ? this.heard : this.lookT > 0 ? this.look : this.o.traffic?.(),
        a = src ? clamp(wrap(Math.atan2(src[1] - g.y, src[0] - g.x) - g.a - this.hy), -1.3, 1.3) : 0
      ;[-1, 1].forEach((s, i) => {
        const w = clamp(a * 0.5 + (Math.sin(this.t * 0.9 + i * 2) > 0.93 ? 0.35 * s : 0), -0.7, 0.7) + (this.run > 0.5 ? 0.3 * s : 0)
        this.ear[i] += (w - this.ear[i]) * ease(dt, 7)
        R.set(s < 0 ? 'earL' : 'earR', this.ear[i], this.run * 0.35, 0)
      })
    }
    this.blink -= dt
    if (this.blink < 0) this.blink = rnd(1.6, 5)
    const lid = this.blink < 0.13 ? 0.35 : 1
    this.lid += (lid - this.lid) * ease(dt, 40)
    R.shift('eyeL', null, this.lid).shift('eyeR', null, this.lid)
    const chew = Math.cos(this.jawT) * (this.ps === 'chew' || this.ps === 'last' ? 1 : 0) * (st === 'eat' ? 1 : 0)
    R.set('jaw', 0.07 * chew, -this.jaw, 0)
    ;[-1, 1].forEach((s) => {
      const b = clamp(this.ck, 0, 1.2) * (s === this.side ? 1 : 0.45) * (0.85 + 0.15 * chew)
      R.shift(s < 0 ? 'cheekL' : 'cheekR', [0.2 * b, 0.55 * b * s, -0.25 * b], 1 + 0.26 * b)
    })
    for (const l of this.legs) {
      const c = l.cu
      if (l.front) {
        R.set('fa1' + l.q, 0, -c, 0)
          .set('fa2' + l.q, 0, -c * 1.05, 0)
          .set('fb1' + l.q, 0, -c * 1.08, 0)
          .set('fb2' + l.q, 0, -c * 1.15, 0)
          .set('th' + l.q, 0.5 * c * l.s, -c * 0.7, 0)
      } else R.set('toe' + l.q, 0, l.th, 0)
    }
    R.solve()
    if (f) this.carryFood(f, dt)
    this.hands(dt, f)
    // limbs
    for (const l of this.legs) {
      const sd = l.s,
        yaw = l.a,
        Rg = M3.euler(yaw, -l.th, 0),
        ball = l.front ? [13.6, 6.8 * sd, 1.3] : [-11.4, 8.7 * sd, 1.2],
        end = R.ix[l.end + l.q],
        fl = M3.v(Rg, V3.sub(end.h, ball))
      let w = [l.x + fl[0] * k, l.y + fl[1] * k, l.z + (ball[2] + fl[2]) * k],
        Rw = Rg
      if (!l.front && this.idle === 'scratch' && l.s > 0 && this.seat > 0.6) {
        const q = sstep(0.6, 0.9, this.seat),
          nk = R.pt('neck', [20, 7.5, 17 + 1.6 * Math.sin(this.t * 48)]),
          dirn = R.dir('neck', [0.2, 0, 1])
        w = V3.mix(w, V3.sub(nk, V3.mul(dirn, 6 * k)), q)
        Rw = turnTo(Rg, M3.frame([1, 0, 0], [0, 0, -1], dirn, R.dir('neck', [0, -1, 0])), q)
      }
      if (l.front && l.free > 0.001 && l.wp) {
        w = V3.mix(w, l.wp, l.free)
        Rw = l.free > 0.999 ? l.wR : turnTo(Rg, l.wR, l.free)
      }
      const by = R.root.yaw,
        B = M3.euler(by, 0, 0),
        pole = l.front
          ? M3.v(B, V3.mix([-1, 0.25 * sd, 0.1], [-0.45, 0.75 * sd, -0.75], l.free))
          : M3.v(B, V3.mix([1, mix(0.3, 0.02, this.run) * sd, mix(0.25, -0.1, this.run)], [0.75, 0.5 * sd, 0.75], this.seat))
      R.reach(l.up + l.q, l.lo + l.q, l.end + l.q, w, pole)
      R.world(l.end + l.q, Rw)
    }
    // the eye leans toward the viewer's side while it eats, so the face and hands show
    const S = this.S,
      q = sstep(0, 1, this.lean),
      c = R.ix.chest.at
    S.eye = [mix(this.home[0], c[0] + 60, q), mix(this.home[1], c[1] + 860, q), this.home[2]]
  }
  /** The frame a held piece of food sits in. */
  carryFood(f, dt) {
    const { rig: R, k } = this,
      st = this.st,
      e = f.e,
      b = f.bite
    if (st === 'carry') {
      const m = R.pt('head', [36.4, 0, 17.6]),
        a = R.dir('head', [0.1, 1, 0]),
        n = R.dir('head', [0, 0, 1]),
        F = this.basis(a, n),
        c = (e.fx[b] + e.back) / 2
      const T = V3.sub(m, V3.mul(a, c))
      f.q = Math.min(1, (f.q || 0) + dt * 5)
      f.p = V3.mix(f.p, T, f.q)
      f.R = turnTo(f.R, F, f.q)
      this.jaw = 0.3
      return
    }
    f.q = 0
    if (st !== 'lift' && st !== 'eat') return
    const s = this.side,
      yaw = this.hip[2],
      fw = [Math.cos(yaw), Math.sin(yaw), 0],
      rt = [-fw[1], fw[0], 0],
      long = e.half[0] > 6 * BIG ? 1 : 0,
      lam = this.lam,
      side = long ? mix(0.78, 0.5, lam) : 0.2,
      back = long ? mix(0.52, 0.7, lam) : 0.75,
      up = mix(0.36, 0.55, lam),
      X = (this.cross =
        (this.cross || 0) +
        ((long && st === 'eat' && this.ps !== 'raise' && this.ps !== 'bite' && this.ps !== 'tear' && this.ps !== 'gulp' ? 1 : 0) - (this.cross || 0)) *
          ease(dt, this.ps === 'raise' ? 12 : 6)),
      a = V3.norm(
        V3.mix([-fw[0] * back - rt[0] * side * s, -fw[1] * back - rt[1] * side * s, up], [-rt[0] * s - fw[0] * 0.12, -rt[1] * s - fw[1] * 0.12, 0.16], X),
      ),
      F = M3.mul(this.basis(a, [0, 0, 1]), M3.euler(0, 0, this.tau))
    this.roll ||= 0
    this.tau = this.roll * (long ? 0.75 : 0.32)
    const want = e.fx[b]
    f.fx ??= want
    if (this.ps === 'bite' || this.ps === 'raise') f.fx = want
    else if (this.ps !== 'tear') f.fx += (want - f.fx) * ease(dt, 5)
    const gx = (f.fx + e.back) / 2,
      C = R.pt('chest', this.mouthAt),
      low = V3.add(C, V3.add(V3.mul(fw, 1.2 * k), [0, 0, -9.8 * k])),
      m = R.pt('head', [36.4, -0.9 * s, 18]),
      ins = 2 * BIG,
      atMouth = V3.sub(m, V3.mul(a, f.fx - ins - (this.pull || 0) * 2.6 * BIG)),
      atLow = V3.add(V3.sub(low, V3.mul(a, gx + (long ? 1.2 * BIG * (1 - X) : 0))), V3.mul(fw, 1.6 * k * X))
    let p = V3.mix(atLow, atMouth, lam)
    p[2] -= (this.pull || 0) * 1.2 * BIG
    const t = f.from[2] >= 1 ? 1 : sstep(0, 1, f.from[2])
    const Y = M3.euler(yaw, 0, 0)
    f.p = V3.mix(V3.add([this.hip[0], this.hip[1], 0], M3.v(Y, f.from[0])), p, t)
    if (t < 1) f.p[2] += 3 * Math.sin(Math.PI * t) * k
    f.R = t >= 1 ? F : turnTo(M3.mul(Y, f.from[1]), F, t)
    f.gx = gx
  }
  basis(a, n) {
    const x = V3.norm(a),
      y = V3.norm(V3.cross(n, x)),
      z = V3.cross(x, y)
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
  }
  hands(dt, f) {
    const { rig: R, k } = this,
      st = this.st,
      yaw = this.hip ? this.hip[2] : this.g.a,
      fw = [Math.cos(yaw), Math.sin(yaw), 0],
      rt = [-fw[1], fw[0], 0],
      on = st === 'feel' || st === 'lift' || st === 'eat' || st === 'lick' || (this.seat > 0.35 && this.idle)
    for (const l of this.legs) {
      if (!l.front) continue
      const s = l.s,
        want = on ? 1 : 0
      l.free = want ? Math.min(1, l.free + dt * 5.5) : Math.max(0, l.free - dt * 5)
      if (!on) {
        l.cu += (0.05 - l.cu) * ease(dt, 10)
        continue
      }
      const set = (C, d, n, cu, r = 24) => {
        const Rt = M3.frame([1, 0, 0], [0, 0, -1], d, n),
          off = M3.v(Rt, [2.7, 0, -1.7]),
          w = V3.sub(C, V3.mul(off, k))
        if (!l.wp) {
          l.wp = w
          l.wR = Rt
        }
        l.wp = V3.mix(l.wp, w, ease(dt, r))
        l.wR = turnTo(l.wR, Rt, ease(dt, r))
        l.cu += (cu - l.cu) * ease(dt, 14)
      }
      if (st === 'feel' && f) {
        const u = this.tm * 9 + (s > 0 ? 0 : Math.PI),
          lift = Math.max(0, Math.sin(u)) * 2.6 * k,
          w = Math.min(2.6 * BIG, f.e.half[1] * 0.62),
          j = 1.1 * BIG * Math.cos(u) - 0.6 * BIG,
          top = f.p[2] + f.e.top * 0.8
        set(
          [f.p[0] + rt[0] * s * w + fw[0] * j, f.p[1] + rt[1] * s * w + fw[1] * j, top + lift],
          V3.norm([fw[0] - rt[0] * s * 0.12, fw[1] - rt[1] * s * 0.12, -0.25]),
          V3.norm([fw[0] * -0.25, fw[1] * -0.25, -1]),
          0.18 + 0.3 * Math.max(0, -Math.sin(u)),
          26,
        )
        continue
      }
      if ((st === 'lift' || st === 'eat') && f && f.sc > 0.02) {
        const e = f.e,
          b = f.bite,
          a = [f.R[0], f.R[3], f.R[6]],
          z = [f.R[2], f.R[5], f.R[8]],
          hw = mix(e.hw[Math.min(3, b)], BIG, 1 - f.sc),
          y = [f.R[1], f.R[4], f.R[7]],
          sg = V3.dot(y, rt) * s >= 0 ? 1 : -1,
          slide = (this.roll || 0) * 1.5 * s,
          c = V3.add(f.p, V3.mul(a, (f.gx ?? 0) + s * this.side * (e.half[0] > 6 * BIG ? 0.9 * BIG : 0) - (this.lam > 0.5 ? 1.1 * BIG : 0)))
        const flat = this.basis(a, [0, 0, 1]),
          yy = [flat[1], flat[4], flat[7]],
          g2 = V3.dot(yy, rt) * s >= 0 ? 1 : -1,
          out = V3.mul(yy, g2),
          C = V3.add(c, V3.add(V3.mul(out, hw), [0, 0, (slide - 0.2) * BIG]))
        const d = V3.norm(V3.add(V3.mul(a, -0.75), [0, 0, 0.42 + 0.15 * slide])),
          t = st === 'lift' ? sstep(0, 0.2, this.tm) : 1,
          X = e.half[0] > 6 * BIG ? this.cross || 0 : 0
        if (X > 0.02) {
          /* a hand over each end, fingers wrapped across the top */ const sd = V3.dot(a, rt) * s >= 0 ? 1 : -1,
            ln = Math.max(1.3 * BIG, Math.min(3.1 * BIG, (e.fx[Math.min(3, b)] - e.back) * 0.27)),
            n0 = V3.norm([fw[0] * 0.42 - a[0] * sd * 0.3, fw[1] * 0.42 - a[1] * sd * 0.3, -0.85]),
            d0 = V3.norm([fw[0] * 0.92 - a[0] * sd * 0.18, fw[1] * 0.92 - a[1] * sd * 0.18, 0.42]),
            C0 = V3.add(V3.add(f.p, V3.mul(a, (f.gx ?? 0) + sd * ln + slide * 0.3 * BIG)), [-fw[0] * e.half[1] * 0.42, -fw[1] * e.half[1] * 0.42, e.top * 0.82])
          set(V3.mix(C, C0, X), V3.norm(V3.mix(d, d0, X)), V3.norm(V3.mix(V3.mul(out, -1), n0, X)), mix(0.72, 0.62, X), 40)
          continue
        }
        set(C, d, V3.mul(out, -1), mix(0.3, e.half[1] > 4.5 * BIG ? 0.42 : 0.72, t), st === 'lift' ? 22 : 40)
        continue
      }
      if (st === 'lick' || st === 'eat') {
        // rub them together, and lick them clean
        const C = R.pt('chest', this.mouthAt),
          t = st === 'lick' ? this.tm : this.pt,
          up = 0.5 + 0.5 * Math.sin(t * 3.1),
          u = Math.sin(t * 11) * s
        set(
          V3.add(C, [
            fw[0] * (1.6 - up) * k * 1.4 + rt[0] * s * 0.75 * BIG,
            fw[1] * (1.6 - up) * k * 1.4 + rt[1] * s * 0.75 * BIG,
            (-6.2 + up * 4.2 + u * 1.2) * k,
          ]),
          V3.norm([fw[0] * 0.55, fw[1] * 0.55, 0.8]),
          V3.mul(rt, -s),
          0.35,
          26,
        )
        continue
      }
      // hands hanging while it stands tall or scratches
      const C = R.pt('chest', [15, 5 * s, 6])
      set(C, V3.norm([fw[0] * 0.6, fw[1] * 0.6, -0.8]), V3.norm([-fw[0] * 0.8, -fw[1] * 0.8, -0.6]), 0.3, 12)
    }
  }
  proj(p) {
    const [ex, ey, D] = this.S.eye,
      q = D / (D - p[2])
    return [ex + (p[0] - ex) * q, ey + (p[1] - ey) * q, q]
  }
  whiskers() {
    const { rig: R, k } = this,
      vs = [],
      ts = [],
      up = R.dir('head', [0, 0, 1]),
      W0 = 0.07 * BIG
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const a = [35.4 - 0.5 * (i % 3), 1.75 * s, 19 - 0.42 * Math.floor(i / 2)],
          ln = 6.5 + ((i * 7) % 5) * 0.8,
          d = [0.1 - 0.32 * (i % 3), s, 0.24 - 0.13 * i],
          b = vs.length
        for (let j = 0; j <= 3; j++) {
          const t = j / 3,
            p = R.pt('head', [a[0] + d[0] * ln * t, a[1] + d[1] * ln * t, a[2] + d[2] * ln * t - 2 * t * t]),
            w = W0 * (1 - 0.75 * t)
          vs.push(
            { p: V3.add(p, V3.mul(up, w)), n: up, c: [0.8, 0.78, 0.74], gloss: 0.3 },
            { p: V3.add(p, V3.mul(up, -w)), n: up, c: [0.8, 0.78, 0.74], gloss: 0.3 },
          )
          if (j) {
            const q = b + j * 2
            ts.push([q - 2, q - 1, q], [q - 1, q + 1, q])
          }
        }
      }
    this.wh.set(vs, ts)
    return this.wh
  }
  /** Crumbs on the road: under every animal, so drawn first. */
  bits() {
    const { E, lit, glow } = this
    if (this.litter.length) {
      const al = (c) => Math.min(1, (c.t - this.t) / 2)
      E.points(this.litter.map((c) => ({ x: c.x + 0.35, y: c.y + 0.4, s: c.s * 2.1, c: [0.03, 0.03, 0.035, 0.5 * al(c) * lit] })))
      E.points(
        this.litter.map((c) => ({
          x: c.x,
          y: c.y,
          s: c.s * 1.7,
          c: [...(E.def.tone ? E.def.tone(c.c, lit, glow) : V3.mul(c.c, mix(0.5, 1, lit))), 0.95 * al(c)],
        })),
      )
    }
  }
  /** A piece of food, or a bit of one, ready to draw. `left` is how much of its last stage the pigeons have left. */
  item(f) {
    return { m: this.FM[f.i], mats: rigid(f.R, f.p, Math.max(0.01, f.sc * (f.left ?? 1) * FS)), group: 's' + Math.min(3, f.bite), lit: f.lit, glow: f.glow }
  }
  /** A bit pulled off food `i`, small enough for a beak. hold() puts its middle at `at`. */
  bit(i) {
    const e = EAT[MENU[i]],
      sc = 1.9 / e.hw[0]
    return { i, sc, left: 1, bite: 3, mid: ((e.fx[3] + e.back) / 2) * sc * FS, half: e.half[2] * 0.8 * sc * FS, at: [0, 0, 0], p: [0, 0, 0], R: M3.id() }
  }
  /** Where its shadow map looks: the middle of a ball around it, and how big that is. */
  ball() {
    const c = this.rig.ix.spine.at
    return [[c[0], c[1], 12 * BIG], 50 * BIG]
  }
  /** What it is made of this frame, and its shadow map. */
  cast() {
    const { E, S, rig: R, k, lit, glow, held } = this
    const cw = E.cv.clientWidth || W,
      zoom = ((E.view[2] * E.cv.width) / W) * k,
      items = [{ m: this.M, mats: R.mats(), lit, glow, shells: zoom > 2.4 ? 18 : zoom > 1.2 ? 13 : 9 }]
    if (held && held.sc > 0.02) items.push({ ...this.item(held), lit, glow })
    S.begin(items, ...this.ball())
    if (zoom > 1.3) items.push({ m: this.whiskers(), mats: this.wh.mats, lit, glow, noshade: true })
    this.parts = items
  }
  /**
   * After cast(): shadow and contact dark on the road, then the animal and what it holds. Food that lies about is drawn with the pigeons.
   * `shade`: the other shadow map, when something in it is between the animal and the sun.
   */
  draw(shade) {
    const { E, S, rig: R, k, lit, glow } = this,
      fb = E.sn
    const B = (n, p, q) => [...R.pt(n, p), q * k],
      balls = [
        B('hip', [-16, 0, 13], 10),
        B('spine', [-4, 0, 13], 9),
        B('chest', [8, 0, 12], 8),
        B('head', [30, 0, 20], 5),
        B('tail3', [-40, 0, 15], 4),
        ...this.legs.filter((l) => !l.free || l.free < 0.5).map((l) => [l.x, l.y, l.z + 1.2, 2.6 * k]),
      ]
    S.shadow(fb, { soft: 0.1, lit, glow, balls, ao: 0.85 })
    // the pigeons were drawn since cast(), from where they are seen
    S.camera(S.orbit)
    S.draw(fb, this.parts, shade)
    if (this.crumbs.length)
      E.points(
        this.crumbs.map((q) => {
          const [x, y] = this.proj(q.p)
          return { x, y, s: q.s * 1.7, c: [...(E.def.tone ? E.def.tone(q.c, lit, glow) : q.c), 1] }
        }),
      )
  }
  dispose() {
    this.S.dispose()
  }
}
