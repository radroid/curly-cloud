import { COMMON, POOL, VS_FULL, clamp, mix } from './engine'
import { CAR } from './road'

// Real 3D bodies inside the flat scenes: skinned meshes with fur, one sun with real shadows, and rigid-body physics.
// World axes: x right, y down the screen, z up toward the viewer, in the scene's 480 x 320 units.
// ---- small maths. Matrices are 9 numbers, row by row. Turns are defined plane by plane, so there is no handedness to remember:
// yaw turns x toward y (the same angle the 2D code uses), pitch lifts x toward z (nose up), roll lifts y toward z (right side up).
export const M3 = {
  id: () => [1, 0, 0, 0, 1, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(9)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]
    return o
  },
  v: (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]],
  t: (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]],
  euler(yaw = 0, pitch = 0, roll = 0) {
    const a = Math.cos(yaw),
      b = Math.sin(yaw),
      c = Math.cos(pitch),
      d = Math.sin(pitch),
      e = Math.cos(roll),
      f = Math.sin(roll)
    return [a * c, -b * e - a * d * f, b * f - a * d * e, b * c, a * e - b * d * f, -a * f - b * d * e, d, c * f, c * e]
  },
  axis(u, t) {
    const c = Math.cos(t),
      s = Math.sin(t),
      k = 1 - c,
      [x, y, z] = u
    return [
      c + x * x * k,
      x * y * k - z * s,
      x * z * k + y * s,
      y * x * k + z * s,
      c + y * y * k,
      y * z * k - x * s,
      z * x * k - y * s,
      z * y * k + x * s,
      c + z * z * k,
    ]
  },
  /** The rotation that takes direction u0 (with side s0) to u1 (with side s1). */
  frame(u0, s0, u1, s1) {
    const f = (u, s) => {
      u = V3.norm(u)
      s = V3.norm(V3.sub(s, V3.mul(u, V3.dot(s, u))))
      const w = V3.cross(u, s)
      return [u[0], s[0], w[0], u[1], s[1], w[1], u[2], s[2], w[2]]
    }
    return M3.mul(f(u1, s1), M3.t(f(u0, s0)))
  },
  lerp(a, b, t) {
    const m = a.map((v, i) => mix(v, b[i], t))
    let x = V3.norm([m[0], m[3], m[6]]),
      y = [m[1], m[4], m[7]]
    y = V3.norm(V3.sub(y, V3.mul(x, V3.dot(x, y))))
    const z = V3.cross(x, y)
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
  },
}
export const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  },
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
}

/** A posed skeleton. Bones start in the bind pose; set() turns one relative to its parent, solve() places them all. */
export class Rig {
  constructor(data) {
    this.b = data.bones.map(([name, p, x, y, z], i) => ({ name, p, h: [x, y, z], i, L: M3.id(), R: M3.id(), at: [0, 0, 0], off: null, s: 1 }))
    this.ix = {}
    this.b.forEach((q) => {
      this.ix[q.name] = q
      q.kids = []
    })
    this.b.forEach((q) => {
      if (q.p >= 0) this.b[q.p].kids.push(q)
    })
    this.root = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, k: 1 }
    this.m = new Float32Array(this.b.length * 12)
  }
  /** Local turn of a bone about its own head: yaw, pitch, roll (see M3). */
  set(name, yaw = 0, pitch = 0, roll = 0) {
    const q = this.ix[name]
    q.L = M3.euler(yaw, pitch, roll)
    return this
  }
  /** Extra local shift of a bone's head, in model units, and a scale for everything on it. */
  shift(name, off, s = 1) {
    const q = this.ix[name]
    q.off = off
    q.s = s
    return this
  }
  reset() {
    for (const q of this.b) {
      q.L = M3.id()
      q.off = null
      q.s = 1
    }
    return this
  }
  solve() {
    for (const q of this.b) this.place(q)
    return this
  }
  place(q) {
    const k = this.root.k
    if (q.p < 0) {
      const r = this.root
      q.R = M3.mul(M3.euler(r.yaw, r.pitch, r.roll), q.L)
      q.at = [r.x, r.y, r.z]
      if (q.off) q.at = V3.add(q.at, V3.mul(M3.v(q.R, q.off), k))
      return
    }
    const p = this.b[q.p]
    let d = V3.sub(q.h, p.h)
    if (q.off) d = V3.add(d, q.off)
    q.at = V3.add(p.at, V3.mul(M3.v(p.R, d), k * p.s))
    q.R = M3.mul(p.R, q.L)
  }
  down(q) {
    for (const c of q.kids) {
      this.place(c)
      this.down(c)
    }
  }
  /** World position of a point given in bind-pose coordinates, carried by a bone. */
  pt(name, p) {
    const q = this.ix[name]
    return V3.add(q.at, V3.mul(M3.v(q.R, V3.sub(p, q.h)), this.root.k * q.s))
  }
  head(name) {
    return this.ix[name].at
  }
  /** World direction of a bind-pose direction carried by a bone. */
  dir(name, d) {
    return M3.v(this.ix[name].R, d)
  }
  /** Set a bone's world rotation outright; its children follow. */
  world(name, R) {
    const q = this.ix[name]
    q.R = R
    this.down(q)
    return this
  }
  /**
   * Two-bone reach: turn `up` and `lo` so that the head of `end` lands on `target`, the joint between them bending toward
   * the world direction `pole`. Call after solve(). Returns how far short it fell (0 if it reached).
   */
  reach(up, lo, end, target, pole) {
    const a = this.ix[up],
      b = this.ix[lo],
      c = this.ix[end],
      k = this.root.k,
      l1 = V3.len(V3.sub(b.h, a.h)) * k * a.s,
      l2 = V3.len(V3.sub(c.h, b.h)) * k * b.s
    let t = V3.sub(target, a.at),
      D = V3.len(t)
    const full = (l1 + l2) * 0.999,
      short = Math.max(0, D - full)
    D = clamp(D, Math.abs(l1 - l2) * 1.02 + 1e-4, full)
    t = V3.norm(t)
    let n = V3.norm(V3.sub(pole, V3.mul(t, V3.dot(pole, t))))
    const x = (l1 * l1 + D * D - l2 * l2) / (2 * D),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      joint = V3.add(a.at, V3.add(V3.mul(t, x), V3.mul(n, h))),
      tip = V3.add(a.at, V3.mul(t, D)),
      hinge = V3.cross(t, n)
    const u0 = V3.sub(b.h, a.h),
      w0 = V3.sub(c.h, b.h)
    let s0 = V3.cross(V3.add(u0, w0), V3.sub(u0, V3.mul(V3.add(u0, w0), 0.5)))
    if (V3.len(s0) < 0.02 * V3.len(u0) * V3.len(w0)) s0 = [0, -1, 0]
    a.R = M3.frame(u0, s0, V3.sub(joint, a.at), hinge)
    this.down(a)
    b.R = M3.frame(w0, s0, V3.sub(tip, joint), hinge)
    this.down(b)
    return short
  }
  mats() {
    const k = this.root.k
    this.b.forEach((q, i) => {
      const R = q.R,
        s = k * q.s,
        h = q.h,
        o = i * 12
      for (let r = 0; r < 3; r++) {
        const x = R[r * 3] * s,
          y = R[r * 3 + 1] * s,
          z = R[r * 3 + 2] * s
        this.m[o + r * 4] = x
        this.m[o + r * 4 + 1] = y
        this.m[o + r * 4 + 2] = z
        this.m[o + r * 4 + 3] = q.at[r] - x * h[0] - y * h[1] - z * h[2]
      }
    })
    return this.m
  }
}
/** Bone matrices for something with no skeleton: rotation R (9 numbers), position, scale. */
export const rigid = (R, p, k = 1) =>
  new Float32Array([R[0] * k, R[1] * k, R[2] * k, p[0], R[3] * k, R[4] * k, R[5] * k, p[1], R[6] * k, R[7] * k, R[8] * k, p[2]])

/**
 * A rigid body falling on the plane z = 0. `pts` are hull points in local units, `half` the half sizes used for its inertia.
 * Contacts are solved point by point, so it tips, rocks, rolls and settles on a real face.
 */
export class Body3 {
  constructor(o) {
    this.pts = o.pts
    this.k = o.k || 1
    this.p = o.p.slice()
    this.v = (o.v || [0, 0, 0]).slice()
    this.R = o.R || M3.id()
    this.w = (o.w || [0, 0, 0]).slice()
    this.g = o.g
    this.e = o.e ?? 0.25
    this.mu = o.mu ?? 0.6
    const [a, b, c] = o.half.map((q) => q * this.k)
    this.I = [3 / (b * b + c * c), 3 / (a * a + c * c), 3 / (a * a + b * b)]
    this.size = Math.max(a, b, c)
    this.hit = 0
    this.hits = 0
    this.still = 0
    this.sleep = false
  }
  invI(v) {
    const l = M3.v(M3.t(this.R), v)
    return M3.v(this.R, [l[0] * this.I[0], l[1] * this.I[1], l[2] * this.I[2]])
  }
  push(r, j) {
    this.v = V3.add(this.v, j)
    this.w = V3.add(this.w, this.invI(V3.cross(r, j)))
  }
  /** Advance; this.hit is the speed of the hardest new impact in this step. */
  step(dt) {
    this.hit = 0
    if (this.sleep) return
    const n = Math.max(1, Math.ceil(dt / 0.004)),
      h = dt / n
    for (let s = 0; s < n; s++) {
      this.v[2] -= this.g * h
      this.p = V3.add(this.p, V3.mul(this.v, h))
      const wl = V3.len(this.w)
      if (wl > 1e-5) this.R = M3.lerp(M3.mul(M3.axis(V3.mul(this.w, 1 / wl), wl * h), this.R), this.R, 0)
      const low = []
      for (const q of this.pts) {
        const r = V3.mul(M3.v(this.R, q), this.k)
        if (this.p[2] + r[2] < 0.02) low.push(r)
      }
      if (!low.length) continue
      let deep = 0
      for (const r of low) deep = Math.min(deep, this.p[2] + r[2])
      const bounce = this.v[2] < -0.12 * Math.sqrt(this.g * this.size)
      for (let it = 0; it < 4; it++)
        for (const r of low) {
          const u = V3.add(this.v, V3.cross(this.w, r))
          if (u[2] >= 0) continue
          if (it === 0 && -u[2] > this.hit) this.hit = -u[2]
          const rn = V3.cross(r, [0, 0, 1]),
            kn = 1 + V3.dot(V3.cross(this.invI(rn), r), [0, 0, 1]),
            jn = (-(1 + (bounce && it === 0 ? this.e : 0)) * u[2]) / kn
          this.push(r, [0, 0, jn])
          const u2 = V3.add(this.v, V3.cross(this.w, r)),
            tl = Math.hypot(u2[0], u2[1])
          if (tl > 1e-4) {
            const t = [u2[0] / tl, u2[1] / tl, 0],
              rt = V3.cross(r, t),
              kt = 1 + V3.dot(V3.cross(this.invI(rt), r), t),
              jt = Math.min(this.mu * jn, tl / kt)
            this.push(r, [-t[0] * jt, -t[1] * jt, 0])
          }
        }
      if (bounce) this.hits++
      this.p[2] -= deep * 0.6
      const damp = Math.exp(-h * 2.2)
      this.w = V3.mul(this.w, damp)
      this.v[0] *= Math.exp(-h * 0.6)
      this.v[1] *= Math.exp(-h * 0.6)
    }
    const slow = V3.len(this.v) < 0.05 * Math.sqrt(this.g * this.size) && V3.len(this.w) * this.size < 0.07 * Math.sqrt(this.g * this.size)
    this.still = slow && this.p[2] < this.size * 1.2 ? this.still + dt : 0
    if (this.still > 0.12) {
      this.sleep = true
      this.v = [0, 0, 0]
      this.w = [0, 0, 0]
    }
  }
  mats() {
    return rigid(this.R, this.p, this.k)
  }
}

const VS_3D = `#version 300 es
precision highp float;precision highp int;
layout(location=0) in vec4 a_pos;layout(location=1) in vec4 a_nrm;layout(location=2) in vec4 a_col;layout(location=3) in vec4 a_bone;layout(location=4) in vec4 a_wt;layout(location=5) in vec4 a_dir;
uniform vec4 u_b[144];uniform mat4 u_vp;uniform float u_q,u_len,u_nsh,u_ext;uniform vec3 u_wind;uniform vec2 u_lie;
out vec3 v_p,v_n,v_d,v_b;out vec4 v_c;out vec3 v_x;out float v_len;
void main(){vec4 p=vec4(a_pos.xyz*32767.*u_q,1.);vec4 r0=vec4(0.),r1=r0,r2=r0;for(int i=0;i<4;i++){float w=a_wt[i];if(w<=0.)continue;int k=int(a_bone[i]+.5)*3;r0+=w*u_b[k];r1+=w*u_b[k+1];r2+=w*u_b[k+2];}
 vec3 q=vec3(dot(r0,p),dot(r1,p),dot(r2,p)),n=normalize(vec3(dot(r0.xyz,a_nrm.xyz),dot(r1.xyz,a_nrm.xyz),dot(r2.xyz,a_nrm.xyz))),d=vec3(dot(r0.xyz,a_dir.xyz),dot(r1.xyz,a_dir.xyz),dot(r2.xyz,a_dir.xyz));float dl=length(d);d=dl>1e-4?d/dl:vec3(0.);
 float t=u_nsh>1.?float(gl_InstanceID)/(u_nsh-1.):0.,L=a_col.a*u_len;q+=(n*(t*(1.-.42*t)*u_lie.x+u_ext)+(d*.95*u_lie.y+u_wind)*t*t)*L;
 v_p=q;v_n=n;v_d=d;v_b=p.xyz;v_c=vec4(a_col.rgb*a_col.rgb,a_col.a);v_x=vec3(t,a_nrm.w,a_dir.w);v_len=L;gl_Position=u_vp*vec4(q,1.);}`
/** How much of the sun the bodies in a shadow map keep off w, softer the further the shadow falls. */
const KEPT = `
uniform sampler2D u_sm2;uniform mat4 u_lm2;uniform vec4 u_lb2;uniform float u_soft2; // the other shadow map, if it matters here
float kept(sampler2D sm,mat4 lm,vec4 lb,float soft,vec3 w){float s=0.;if(lb.w>0.){vec3 q=(lm*vec4(w,1.)).xyz*.5+.5;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.&&q.z<1.){float a=h1(gl_FragCoord.xy)*6.283,bd=0.,bn=0.;float R=lb.w;
  for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),f=float(i)*2.39996+a;vec2 e=vec2(cos(f),sin(f))*r*soft*26./R*.5;float z=texture(sm,q.xy+e).r;if(z<q.z-.002){bd+=q.z-z;bn+=1.;}}
  if(bn>0.){float pen=clamp(bd/bn*R*2.*soft*.55,.35,soft*26.)/R*.5;for(int i=0;i<20;i++){float r=sqrt((float(i)+.5)/20.),f=float(i)*2.39996+a;s+=step(texture(sm,q.xy+vec2(cos(f),sin(f))*r*pen).r,q.z-.002);}s/=20.;}}}
 return s;}
float other(vec3 w){return u_lb2.w>0.?kept(u_sm2,u_lm2,u_lb2,u_soft2,w):0.;}`
const FS_3D =
  COMMON +
  KEPT +
  `
in vec3 v_p,v_n,v_d,v_b;in vec4 v_c;in vec3 v_x;in float v_len;out vec4 o;
uniform sampler2D u_sm,u_sim;uniform mat4 u_lm;uniform vec4 u_lb;uniform vec3 u_L,u_amb,u_sunc,u_eye,u_deep,u_tint,u_gnd;uniform float u_dens,u_lit,u_nsh,u_wz,u_abs,u_wet,u_frost,u_t,u_spec,u_ca,u_fur;uniform int u_wm;uniform vec4 u_dust;uniform vec3 u_dustc,u_scale;uniform sampler2D u_br,u_tx,u_th;uniform vec3 u_brk;uniform vec4 u_str;uniform float u_txk;
uniform float u_ss;uniform vec4 u_hb;uniform vec2 u_hd;uniform vec3 u_hc;
/** The headlights: a pair of beams from u_hb.xyz along u_hd. */
float beam(vec2 p){vec2 r=p-u_hb.xy;float f=dot(r,u_hd),s=dot(r,vec2(-u_hd.y,u_hd.x));if(f<=0.)return 0.;float a=(s-30.)/(f*.25+8.),b=(s+30.)/(f*.25+8.);return u_hb.w*(exp(-a*a)+exp(-b*b))*smoothstep(-4.,24.,f)/(1.+f*f/36000.);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float sun(vec3 p,vec3 n){if(u_lb.w<=0.)return 1.;vec3 q=(u_lm*vec4(p+n*u_lb.x,1.)).xyz*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;float s=0.,px=u_lb.z;if(u_ss>0.){float a=h1(gl_FragCoord.xy)*6.283;for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.)*u_ss,f=float(i)*2.39996+a;s+=step(q.z-u_lb.y-r*.7,texture(u_sm,q.xy+vec2(cos(f),sin(f))*r).r);}return s/12.;}for(int i=0;i<5;i++){vec2 e=i==0?vec2(0.):i==1?vec2(1.3,.5):i==2?vec2(-.5,1.3):i==3?vec2(-1.3,-.5):vec2(.5,-1.3);s+=step(q.z-u_lb.y,texture(u_sm,q.xy+e*px).r);}return s*.2;}
void main(){float t=v_x.x,al=1.;vec3 c=v_c.rgb,N=normalize(v_n);bool fur=v_c.a>.02;
 float wh=u_wm>0?texture(u_sim,uvOf(v_p.xy)).r*u_wz:0.,up=v_p.z-wh;if((u_wm==1||u_wm==3)&&up<0.)discard;if(u_wm==2&&up>.4)discard;
 float st=.5,sg=1.;if(fur&&u_str.x>0.){ // long wet strands lying along the body, drawn together into points
  vec3 p=v_b;p.yz+=.6*sin(vec2(v_b.x*.31+v_b.z*.23,v_b.x*.27+v_b.y*.19+2.));p.x*=u_str.x;float k=u_str.y*smoothstep(.1,.42,v_c.a),a=n3(p*vec3(.45,1.,1.)*u_dens),b=n3(p*u_dens*.36+7.),e=smoothstep(.2,.8,b);st=n3(p*vec3(.5,1.,1.)*u_dens*.75+40.);
  float hr=a*(.8-.28*k)+mix(b*.35,e*.6,k);if(t>0.){float w=fwidth(hr)*.9+.02;al=smoothstep(t*.86-w,t*.86+w,hr-.1);if(al<.04)discard;}
  float s2=smoothstep(.25,.75,st);c*=mix(u_str.z,1.25,t)*mix(.6,1.38,s2)*mix(1.,mix(.8,1.1,e),k);sg=mix(.2,1.7,s2*s2);vec3 B=cross(normalize(v_n),v_d);N=normalize(N+v_d*.3+B*((st-.5)*1.5+(b-.5)*1.7*k+(a-.5)*.7));}
 else if(fur){float a=n3(v_b*u_dens),b=n3(v_b*u_dens*.31+7.);float hr=a*.8+b*.35;st=n3(v_b*u_dens*.9+40.);if(t>0.){float w=fwidth(hr)*.9+.02;al=smoothstep(t*.86-w,t*.86+w,hr-.1);if(al<.04)discard;}
  c*=mix(.52,1.16,t)*(.7+.6*st);N=normalize(N+v_d*.3+(vec3(a,b,st)-.5)*.7*(.4+t));}
 else if(t>0.)discard;
 if(u_scale.z>0.&&v_b.x<u_scale.y){vec2 p=v_b.xy/u_scale.x,r=vec2(1.,1.732),a=mod(p,r)-r*.5,b=mod(p-r*.5,r)-r*.5,g=dot(a,a)<dot(b,b)?a:b;float d=max(dot(abs(g),vec2(.5,.866)),abs(g.x)),k=u_scale.z*(1.-smoothstep(.25,.8,fwidth(p.x)))*smoothstep(0.,.06,1.-v_c.a);c*=mix(1.,mix(1.35,.4,smoothstep(.34,.5,d)),k);N=normalize(N+vec3(g,0.)*.9*k);}
 if(u_dust.w>0.){float k=smoothstep(1.,.45,length(v_b-u_dust.xyz)/u_dust.w+(n3(v_b*1.1)-.5)*.9);c=mix(c,u_dustc,k*step(.3,n3(v_b*2.6)+k*.35));}
 if(u_wm==3)c=mix(c,u_dustc,smoothstep(1.9,.1,up+(n3(v_b*1.3)-.5)*2.));
 float wetk=u_wet;if(u_wm==1)wetk=max(wetk,smoothstep(3.,.2,up)*.55);if(u_wm==2)wetk=1.;c*=mix(1.,.55,wetk);c*=u_tint;if(u_frost>0.&&fur)c=mix(c,vec3(.75,.79,.86),smoothstep(.66,.8,n3(v_b*1.7+3.))*smoothstep(.45,.95,normalize(v_n).z)*t*.55*u_frost);
 vec3 L=normalize(u_L),V=normalize(u_eye-v_p),Hv=normalize(L+V);float ao=v_x.y,gl=v_x.z;ao*=fur?mix(.62,1.,t):1.;
 float nl=dot(N,L),df=fur?clamp((nl+.25)/1.25,0.,1.):max(nl,0.),sh=sun(v_p,normalize(v_n))*(1.-.8*other(v_p))*u_lit;if(u_brk.x>0.)sh*=1.-u_brk.x*texture(u_br,(v_p.xy-u_L.xy/u_L.z*v_p.z)/W+u_brk.yz,2.1).a;
 float skyv=.5+.5*N.z;vec3 li=u_amb*mix(vec3(.42),vec3(1.),skyv)*ao+u_gnd*(1.-skyv)*ao*.8;float ca=u_wm==2?.45+u_ca*caustic(v_p.xy,u_t):1.;
 vec3 x=c*(li+u_sunc*df*sh*ca*mix(1.,ao,.35));
 if(fur){vec3 T=normalize(mix(normalize(v_n),v_d,.72));float th=dot(T,Hv),sp=pow(sqrt(max(0.,1.-th*th)),mix(26.,60.,wetk));x+=u_sunc*sh*sp*(.05+gl*.25+wetk*.32)*u_spec*(.35+.65*st)*mix(1.,sg,u_str.w)*mix(vec3(1.),c*3.,.5);float rim=pow(1.-max(dot(normalize(v_n),V),0.),3.);x+=c*(u_sunc*sh*.5+u_amb)*rim*t*.6;}
 else{float p=mix(12.,260.,gl*gl);x+=u_sunc*sh*pow(max(dot(N,Hv),0.),p)*gl*mix(.25,3.4,gl*gl)*u_spec;vec3 R=reflect(-V,N);x+=u_amb*gl*gl*.55*smoothstep(-.1,.7,R.z)*u_spec;}
 if(u_hb.w>0.){float b=beam(v_p.xy);if(b>.001){vec3 H=normalize(u_hb.xyz-v_p);float d=dot(N,H),w=fur?clamp((d+.3)/1.3,0.,1.):max(d,0.);x+=c*u_hc*b*w*mix(.55,1.,ao);if(fur){vec3 T=normalize(mix(normalize(v_n),v_d,.72));float th=dot(T,normalize(H+V));x+=u_hc*b*w*pow(sqrt(max(0.,1.-th*th)),30.)*.1*(.4+.6*st)*t;x+=c*u_hc*b*pow(1.-max(dot(normalize(v_n),V),0.),3.)*smoothstep(-.2,.5,d)*t*1.2;}else x+=u_hc*b*pow(max(dot(N,normalize(H+V)),0.),mix(12.,200.,gl*gl))*gl*.6;}}
 if(u_txk>0.){vec2 q=sqrt(v_c.rg);vec3 p1=dFdx(v_p),p2=dFdy(v_p);vec2 q1=dFdx(q),q2=dFdy(q);vec4 tx=texture(u_tx,q);if(tx.a<.6)tx=textureLod(u_tx,.5+(q-.5)*.93,0.);vec3 A=tx.a<.1?vec3(.12,.17,.06):tx.rgb/tx.a;A*=A;float top=step(.5,v_c.b);
  vec2 h=1./vec2(textureSize(u_th,0)),g=vec2(texture(u_th,q+vec2(h.x,0)).r-texture(u_th,q-vec2(h.x,0)).r,texture(u_th,q+vec2(0,h.y)).r-texture(u_th,q-vec2(0,h.y)).r)/(2.*h);float dt=q1.x*q2.y-q1.y*q2.x,sg2=dt<0.?-1.:1.;vec3 T=(p1*q2.y-p2*q1.y)*sg2,Q=(p2*q1.x-p1*q2.x)*sg2;T/=max(length(T),1e-5);Q/=max(length(Q),1e-5);
  vec3 n=normalize(normalize(v_n)-(T*g.x+Q*g.y)*.75*mix(-.6,1.,top));A=mix(mix(vec3(.15,.185,.08),A*1.25,.45),A,top)*u_tint;float d2=max(dot(n,L),0.),s3=mix(.25,1.,sh);
  x=A*(u_amb*(.65+.5*n.z)+u_sunc*(.22+.78*d2)*1.25*s3)+A*vec3(.9,1.15,.45)*u_sunc*.5*max(-dot(normalize(v_n),L),0.)*sh;x+=u_sunc*.42*pow(max(dot(n,normalize(L+vec3(0,0,1.))),0.),26.)*(.25+A*2.)*s3;}
 if(u_wm==2)x=mix(x,u_deep,1.-exp(min(up,0.)*u_abs));
 if(u_wm==1){float k=exp(-up*up*7.)*(1.-smoothstep(.35,.85,abs(normalize(v_n).z)));x+=(u_amb*.5+u_sunc*.18)*k*.3*smoothstep(.25,.7,vn(v_p.xy*.35+u_t*.3));}
 o=vec4(max(x,0.),al);}`
const FS_DEPTH = `#version 300 es
precision highp float;in vec4 v_c;in vec3 v_x;in vec3 v_p;uniform float u_cut;void main(){if(v_p.z<u_cut)discard;}`
/** The shadow a body throws on a level surface at height u_pz, where nothing else has shaded it already, plus contact darkening. */
const FS_CATCH =
  COMMON +
  CAR +
  KEPT +
  `
in vec2 v_uv;out vec4 o;uniform sampler2D u_sm;uniform mat4 u_lm;uniform vec4 u_lb;uniform vec3 u_ratio,u_L;uniform float u_soft,u_lit,u_pz,u_aok;uniform vec4 u_sph[16];uniform int u_ns;uniform vec2 u_shift;
void main(){vec2 p=wp(v_uv);vec3 w=vec3(p+u_shift,u_pz);float s=kept(u_sm,u_lm,u_lb,u_soft,w);if(s>0.)s*=1.-other(w);if(s>0.)for(int i=0;i<5;i++){if(i>=u_nc)break;s*=past(w.xy-u_car[i].xy,cos(u_car[i].z),sin(u_car[i].z),vec2(u_car[i].w,u_ce.y),-u_L.xy/u_L.z);}
 float ao=1.;for(int i=0;i<16;i++){if(i>=u_ns)break;vec3 d=u_sph[i].xyz-w;float r=u_sph[i].w,l=length(d);d.z=max(d.z,0.);ao*=1.-u_aok*clamp(d.z/l*r*r/max(l*l,r*r*.8),0.,.8);}
 o=vec4(mix(vec3(1.),u_ratio,s*u_lit)*ao,1);}`
/** The same on something with a shape, such as the streetcar's roof: its corners as they are drawn, with their heights. */
const VS_ONTO = `#version 300 es
in vec3 a_h;out vec2 v_q;out vec3 v_w;uniform vec3 u_view,u_eye;void main(){v_q=a_h.xy;v_w=vec3(mix(a_h.xy,u_eye.xy,a_h.z/u_eye.z),a_h.z);gl_Position=vec4((a_h.x-u_view.x)*u_view.z/240.,(u_view.y-a_h.y)*u_view.z/160.,0,1);}`
/** Thin rods throw shadows here too. They are given as the sun sees them: both ends, then half their width, how soft, and how dark. */
const FS_ONTO =
  COMMON +
  POOL +
  KEPT +
  `
in vec2 v_q;in vec3 v_w;out vec4 o;uniform sampler2D u_sm;uniform mat4 u_lm;uniform vec4 u_lb;uniform float u_soft;uniform vec3 u_amb,u_sunc,u_ax,u_ay;uniform vec4 u_rod[16],u_thick[16];uniform int u_nr;
void main(){float sun=1.-kept(u_sm,u_lm,u_lb,u_soft,v_w);vec2 q=vec2(dot(v_w,u_ax),dot(v_w,u_ay));
 for(int i=0;i<16;i++){if(i>=u_nr)break;vec2 a=q-u_rod[i].xy,b=u_rod[i].zw-u_rod[i].xy;vec4 t=u_thick[i];sun*=1.-t.z*(1.-smoothstep(t.x-t.y,t.x+t.y,length(a-b*clamp(dot(a,b)/dot(b,b),0.,1.))));}
 vec3 a=u_amb*1.15;o=vec4(mix(a/(a+u_sunc*pool(v_q)),vec3(1.),sun),1);}`
const FS_COPY = `#version 300 es
precision highp float;in vec2 v_uv;out vec4 o;uniform sampler2D u_s;void main(){o=vec4(texture(u_s,v_uv).rgb,1);}`

/** Base64 to bytes. */
export function unpack(b64) {
  const s = atob(b64),
    a = new Uint8Array(s.length)
  for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i)
  return a
}

export class Stage3 {
  /** size: shadow-map resolution. */
  constructor(E, { size = 1024 } = {}) {
    this.E = E
    const gl = (this.gl = E.gl)
    this.models = {}
    this.list = []
    this.size = size
    Object.assign(this, this.shadowMap())
    this.aside = this.shadowMap()
    this.eye = [240, 160 + 0.45 * 1200, 1200]
    this.none = null
  }
  /** An empty shadow map: its texture and frame, the way into it, and its measures. */
  shadowMap() {
    const gl = this.gl,
      size = this.size,
      t = gl.createTexture(),
      f = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { smt: t, smf: f, lm: new Float32Array(16), lb: [0, 0, 0, 0] }
  }
  /** Lay this shadow map aside and take up the other. What it holds can still be looked at: see other(). */
  swap() {
    const { smt, smf, lm, lb } = this
    Object.assign(this, this.aside)
    this.aside = { smt, smf, lm, lb }
  }
  /** No other map. It still needs a texture to look at. */
  nothing() {
    return { u_sm2: this.aside.smt, u_lb2: [0, 0, 0, 0] }
  }
  /** For draw() and shadow(): what is in the map laid aside throws shadows here too, `soft` ones. */
  other(soft) {
    const { smt, lm, lb } = this.aside
    return { u_sm2: smt, u_lm2: lm, u_lb2: lb, u_soft2: soft }
  }
  /** Upload a baked model from public/models/king-street.json, or anything with the same shape. `a` is its data, unpacked. */
  model(d, a = unpack(d.b64)) {
    const gl = this.gl,
      v = gl.createVertexArray(),
      vb = gl.createBuffer(),
      ib = gl.createBuffer()
    gl.bindVertexArray(v)
    gl.bindBuffer(gl.ARRAY_BUFFER, vb)
    gl.bufferData(gl.ARRAY_BUFFER, a.subarray(0, d.nv * 28), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a.subarray(d.nv * 28), gl.STATIC_DRAW)
    this.attrs()
    gl.bindVertexArray(null)
    const m = { v, vb, ib, q: d.q, fur: d.fur, groups: d.groups, nb: d.bones.length }
    ;(this.kept ||= []).push(m)
    return m
  }
  attrs() {
    const gl = this.gl
    ;[
      [4, gl.SHORT, true, 0],
      [4, gl.BYTE, true, 8],
      [4, gl.UNSIGNED_BYTE, true, 12],
      [4, gl.UNSIGNED_BYTE, false, 16],
      [4, gl.UNSIGNED_BYTE, true, 20],
      [4, gl.BYTE, true, 24],
    ].forEach(([n, t, norm, off], i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, t, norm, 28, off)
    })
  }
  /** A mesh rebuilt every frame (a bending leaf, say): sheet.set(verts, tris), verts = [{ p, n, c, ao, gloss }] in world units. */
  sheet(maxV, maxT) {
    const gl = this.gl,
      v = gl.createVertexArray(),
      vb = gl.createBuffer(),
      ib = gl.createBuffer(),
      Q = 1 / 40,
      B = new ArrayBuffer(maxV * 28),
      dv = new DataView(B)
    gl.bindVertexArray(v)
    gl.bindBuffer(gl.ARRAY_BUFFER, vb)
    gl.bufferData(gl.ARRAY_BUFFER, maxV * 28, gl.DYNAMIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, maxT * 6, gl.DYNAMIC_DRAW)
    this.attrs()
    gl.bindVertexArray(null)
    const m = {
      v,
      vb,
      ib,
      q: Q,
      fur: 0,
      groups: { body: [0, 0] },
      nb: 1,
      two: true,
      mats: rigid(M3.id(), [0, 0, 0]),
      set(vs, tris) {
        vs.forEach((q, i) => {
          let o = i * 28
          for (let j = 0; j < 3; j++) {
            dv.setInt16(o, clamp(Math.round(q.p[j] / Q), -32767, 32767), true)
            o += 2
          }
          o += 2
          for (let j = 0; j < 3; j++) dv.setInt8(o++, clamp(q.n[j], -1, 1) * 127)
          dv.setInt8(o++, (q.ao ?? 1) * 127)
          for (let j = 0; j < 3; j++) dv.setUint8(o++, Math.sqrt(clamp(q.c[j], 0, 1)) * 255)
          dv.setUint8(o++, 0)
          dv.setUint32(o, 0)
          o += 4
          dv.setUint8(o, 255)
          dv.setUint8(o + 1, 0)
          dv.setUint16(o + 2, 0)
          o += 4
          dv.setUint8(o, 0)
          dv.setUint8(o + 1, 0)
          dv.setUint8(o + 2, 0)
          dv.setInt8(o + 3, (q.gloss || 0) * 127)
        })
        gl.bindVertexArray(null)
        gl.bindBuffer(gl.ARRAY_BUFFER, vb)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(B, 0, vs.length * 28))
        if (tris) {
          const t = tris instanceof Uint16Array ? tris : new Uint16Array(tris.flat())
          gl.bindVertexArray(v)
          gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, t)
          gl.bindVertexArray(null)
          this.groups.body[1] = t.length / 3
        }
      },
    }
    ;(this.kept ||= []).push(m)
    return m
  }
  /** Camera matrix. By default the scene's own view: a point at height z slides away from u_eye's foot point. */
  camera(orbit) {
    if (orbit) {
      this.vp = orbit.vp
      this.eyeNow = orbit.eye
      return
    }
    const [ex, ey, D] = this.eye,
      [vx, vy, k] = this.E.view
    this.eyeNow = this.eye
    // x' = (x - ex z/D) / (1 - z/D), then the view window; depth falls as z rises
    const a = k / 240,
      b = -k / 160
    this.vp = new Float32Array([a, 0, 0, 0, 0, b, 0, 0, ((-ex + vx) / D) * a, ((-ey + vy) / D) * b, -1 / 420, -1 / D, -vx * a, -vy * b, 0, 1])
  }
  /** The two directions across the sunlight, and the one to the sun. */
  across() {
    const L = V3.norm(this.E.def.L),
      U = V3.norm(V3.cross(L, Math.abs(L[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]))
    return [U, V3.cross(L, U), L]
  }
  /** Begin a frame: what casts shadows, and the ball (centre, radius) that holds it all. Items: { m, mats, group, len, ... }. */
  begin(items, c, r, { cut = -1e4 } = {}) {
    const gl = this.gl,
      [U, W2, L] = this.across(),
      m = this.lm,
      row = (a, i, s) => {
        m[i] = a[0] * s
        m[4 + i] = a[1] * s
        m[8 + i] = a[2] * s
        m[12 + i] = -V3.dot(a, c) * s
      }
    row(U, 0, 1 / r)
    row(W2, 1, 1 / r)
    row(L, 2, -1 / r)
    m[3] = m[7] = m[11] = 0
    m[15] = 1
    this.lb = [0.012 * r, 0.004, 1.2 / this.size, r]
    this.camera(this.orbit)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.smf)
    gl.viewport(0, 0, this.size, this.size)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.clearDepth(1)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    const pr = this.E.prog('depth3', VS_3D, FS_DEPTH)
    for (const q of items) if (!q.noshade) this.draw1(pr, q, { u_vp: m, u_nsh: 1, u_ext: 0.4, u_cut: q.cut ?? cut }, 1)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
  }
  draw1(pr, q, vals, n) {
    const gl = this.gl,
      m = q.m,
      k = Math.hypot(q.mats[0], q.mats[4], q.mats[8])
    this.E.use(pr, { u_q: m.q, u_len: (q.len ?? 1) * m.fur * k, u_wind: q.wind || [0, 0, 0], ...vals })
    gl.uniform4fv(pr.u.u_b.l, q.mats)
    gl.bindVertexArray(m.v)
    const [s, c] = m.groups[q.group || 'body']
    gl.drawElementsInstanced(gl.TRIANGLES, c * 3, gl.UNSIGNED_SHORT, s * 6, n)
  }
  /** Shadow and contact darkening on a level surface, blended on to fb. ratio: the shade colour over the sunlit colour. but: what shades it already, the streetcar or other(). */
  shadow(fb, { ratio, z = 0, soft = 0.1, lit = 1, glow = 0, balls = [], ao = 0.75, shift = [0, 0], but } = {}) {
    const E = this.E,
      gl = this.gl,
      d = E.def,
      s = V3.norm(d.L)[2]
    /* by lamplight: what is left of the light once the lamp is blocked */ if (!ratio && d.night) {
      ratio = d.amb.map((a, i) => {
        const b = a + (glow ? glow[i] : 0)
        return b / (b + d.sun[i] * s * lit)
      })
      lit = 1
    }
    ratio ||= d.amb.map((a, i) => a / (a + d.sun[i] * s))
    const sp = new Float32Array(64)
    balls.slice(0, 16).forEach((b, i) => sp.set(b, i * 4))
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.f)
    gl.viewport(0, 0, fb.w, fb.h)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE)
    const pr = E.prog('catch3', VS_FULL, FS_CATCH)
    E.use(pr, {
      u_sm: this.smt,
      u_lm: this.lm,
      u_lb: this.lb,
      u_ratio: ratio,
      u_lit: lit,
      u_pz: z,
      u_soft: soft,
      u_aok: ao,
      u_sph: sp,
      u_ns: Math.min(16, balls.length),
      u_shift: shift,
      u_L: d.L,
      u_nc: 0,
      ...this.nothing(),
      ...but,
    })
    E.quadDraw(pr)
    gl.disable(gl.BLEND)
    E.into(fb)
  }
  /**
   * The shadow on something with a shape that is already drawn: `skin` is its triangles, three numbers a corner, the place in the picture
   * and the height. rods: thin things above it that aren't in the shadow map, [from, to, width, softness, darkness].
   */
  onto(fb, skin, { soft = 0.1, rods = [] } = {}) {
    const E = this.E,
      gl = this.gl,
      d = E.def,
      [ax, ay] = this.across(),
      ends = new Float32Array(64),
      thick = new Float32Array(64)
    rods.slice(0, 16).forEach(([a, b, w, s, k], i) => {
      ends.set([V3.dot(a, ax), V3.dot(a, ay), V3.dot(b, ax), V3.dot(b, ay)], i * 4)
      thick.set([w / 2, s, k], i * 4)
    })
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.f)
    gl.viewport(0, 0, fb.w, fb.h)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE)
    const pr = E.prog('onto3', VS_ONTO, FS_ONTO)
    E.use(pr, {
      u_sm: this.smt,
      u_lm: this.lm,
      u_lb: this.lb,
      u_soft: soft,
      u_eye: this.eye,
      u_amb: d.amb,
      u_sunc: d.sun,
      u_nt: 0,
      ...d.night,
      u_ax: ax,
      u_ay: ay,
      u_rod: ends,
      u_thick: thick,
      u_nr: Math.min(16, rods.length),
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, E.vb)
    gl.bufferData(gl.ARRAY_BUFFER, skin, gl.STREAM_DRAW)
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
    const a = gl.getAttribLocation(pr.p, 'a_h')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 12, 0)
    gl.drawArrays(gl.TRIANGLES, 0, skin.length / 3)
    E.into(fb)
  }
  /** A new picture. Its first draw() empties the depth buffer; the ones after it can still be hidden by what is already there. */
  fresh() {
    this.deep = false
  }
  /** Draw items over fb with depth and antialiasing. Each item may set tint, lit, wm (1 above water, 2 below), wet, shells, dust... */
  draw(fb, items, common = {}) {
    const E = this.E,
      gl = this.gl,
      d = E.def
    this.target(fb)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f)
    gl.viewport(0, 0, fb.w, fb.h)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    const cp = E.prog('copy3', VS_FULL, FS_COPY)
    E.use(cp, { u_s: fb.t })
    E.quadDraw(cp)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    if (!this.deep) {
      // all of it, even when only a part is being drawn
      const cut = gl.isEnabled(gl.SCISSOR_TEST)
      gl.disable(gl.SCISSOR_TEST)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      if (cut) gl.enable(gl.SCISSOR_TEST)
      this.deep = true
    }
    if (this.ms.n) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.frontFace(this.orbit ? gl.CW : gl.CW)
    const pr = E.prog('body3', VS_3D, FS_3D)
    for (const q of items) {
      const sh = q.m.fur ? Math.max(4, Math.round((q.shells ?? this.shells ?? 14) * (this.E.q ?? 1))) : 1
      if (q.m.two) gl.disable(gl.CULL_FACE)
      else {
        gl.enable(gl.CULL_FACE)
        gl.cullFace(gl.BACK)
      }
      this.draw1(
        pr,
        q,
        {
          u_vp: this.vp,
          u_sm: this.smt,
          u_sim: E.a.t,
          u_lm: this.lm,
          u_lb: this.lb,
          u_L: d.L,
          u_amb:
            ((q.lit ?? 1) < 1 && d.fill) || q.glow
              ? d.amb.map((v, i) => v * (1 + (d.fill || 0) * Math.max(0, 1 - (q.lit ?? 1))) + (q.glow ? q.glow[i] : 0))
              : d.amb,
          u_hb: [0, 0, 0, 0],
          u_hd: [1, 0],
          u_hc: [0, 0, 0],
          ...d.night,
          u_sunc: d.sun,
          u_eye: this.eyeNow,
          u_deep: d.deep || [0, 0, 0],
          u_tint: q.tint || [1, 1, 1],
          u_gnd: d.gnd || d.amb.map((v, i) => (v + d.sun[i] * 0.5) * 0.25),
          u_dens: q.dens ?? 2.6,
          u_lit: q.lit ?? 1,
          u_nsh: sh,
          u_wm: 0,
          u_wz: 0.35,
          u_abs: 0.05,
          u_wet: d.fur || 0,
          u_frost: d.frost || 0,
          u_t: E.t,
          u_spec: 1,
          u_ca: d.ca || 0,
          u_dust: [0, 0, 0, 0],
          u_brk: [0, 0, 0],
          u_ss: 0,
          u_dustc: [0.9, 0.93, 1],
          u_scale: [1, 0, 0],
          u_str: [0, 0, 0, 0],
          u_lie: [1, 1],
          u_txk: 0,
          ...this.nothing(),
          ...common,
          ...q.u,
        },
        sh,
      )
    }
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.f)
    gl.blitFramebuffer(0, 0, fb.w, fb.h, 0, 0, fb.w, fb.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    E.into(fb)
  }
  target(fb) {
    if (this.ms && this.ms.w === fb.w && this.ms.h === fb.h) return
    const gl = this.gl
    this.drop()
    const sa = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES),
      n = sa && sa.length ? Math.min(4, sa[0]) : 0,
      f = gl.createFramebuffer(),
      c = gl.createRenderbuffer(),
      z = gl.createRenderbuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.bindRenderbuffer(gl.RENDERBUFFER, c)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, fb.w, fb.h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c)
    gl.bindRenderbuffer(gl.RENDERBUFFER, z)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, fb.w, fb.h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z)
    this.ms = { f, c, z, n, w: fb.w, h: fb.h }
  }
  drop() {
    if (this.ms) {
      const gl = this.gl
      gl.deleteFramebuffer(this.ms.f)
      gl.deleteRenderbuffer(this.ms.c)
      gl.deleteRenderbuffer(this.ms.z)
      this.ms = null
    }
  }
  dispose() {
    const gl = this.gl
    this.drop()
    for (const m of this.kept || []) {
      gl.deleteVertexArray(m.v)
      gl.deleteBuffer(m.vb)
      gl.deleteBuffer(m.ib)
    }
    for (const m of [this, this.aside]) {
      gl.deleteTexture(m.smt)
      gl.deleteFramebuffer(m.smf)
    }
  }
}
