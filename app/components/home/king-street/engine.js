// Shared engine: a top-down scene, 480x320 world units, y down.
export const W = 480,
  H = 320,
  TAU = Math.PI * 2
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const ease = (dt, k) => 1 - Math.exp(-dt * k)
export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const COMMON = `#version 300 es
precision highp float; precision highp int;
const vec2 W=vec2(480.,320.);
uniform vec3 u_view; // centre of the picture in world units, and zoom
vec2 wp(vec2 uv){return (vec2(uv.x,1.-uv.y)-.5)*W/u_view.z+u_view.xy;}
vec2 suv(vec2 p){vec2 q=(p-u_view.xy)*u_view.z/W+.5;return vec2(q.x,1.-q.y);}
vec2 uvOf(vec2 p){return vec2(p.x/W.x,1.-p.y/W.y);}
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+7.13));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
float web(vec2 p,float t){vec2 i=floor(p),f=fract(p);float a=8.,b=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g);o=.5+.4*sin(t+6.283*o);float d=length(g+o-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
float caustic(vec2 p,float t){p/=56.;p+=.5*vec2(vn(p*1.3+t*.16),vn(p*1.3+9.-t*.14))+.2*vec2(vn(p*3.7-t*.2+3.),vn(p*3.7+t*.22));float w=mix(.3,1.45,smoothstep(.2,.8,vn(p*.9+t*.1+20.)));
 float a=web(p,t*.55),b=web(p*1.63+4.3,t*.7+2.);
 return w*(1.9*exp(-a*9.)+.5*exp(-a*3.4))+.75*exp(-b*7.)*(.35+a);}
`
export const VS_FULL = `#version 300 es
in vec2 a;out vec2 v_uv;void main(){v_uv=a*.5+.5;gl_Position=vec4(a,0,1);}`

const FS_WATER_SIM =
  COMMON +
  `
in vec2 v_uv;out vec4 o;uniform sampler2D u_sim;uniform vec4 u_d[24];uniform int u_n;uniform float u_dt,u_clr;
void main(){vec2 px=1./vec2(textureSize(u_sim,0));vec4 s=texture(u_sim,v_uv);
 float l=texture(u_sim,v_uv-vec2(px.x,0)).r,r=texture(u_sim,v_uv+vec2(px.x,0)).r,d=texture(u_sim,v_uv-vec2(0,px.y)).r,u=texture(u_sim,v_uv+vec2(0,px.y)).r;
 float ld=texture(u_sim,v_uv-px).r,ru=texture(u_sim,v_uv+px).r,lu=texture(u_sim,v_uv+vec2(-px.x,px.y)).r,rd=texture(u_sim,v_uv+vec2(px.x,-px.y)).r;
 float lap=(.2*(l+r+u+d)+.05*(ld+ru+lu+rd)-s.r)*5.;
 float v=s.g+u_dt*2100.*lap*.8; vec2 p=wp(v_uv);
 vec2 e=min(p,W-p);float edge=smoothstep(0.,26.,min(e.x,e.y));
 v*=exp(-u_dt*mix(9.,.85,edge)); float h=(s.r+u_dt*v)*exp(-u_dt*.35);
 for(int i=0;i<u_n;i++){vec2 q=(p-u_d[i].xy)/u_d[i].z;float k=dot(q,q);if(k<9.)h+=u_d[i].w*(1.-k)*exp(-k);}
 float cl=s.b*exp(-u_dt/26.);for(int i=0;i<u_n;i++){float R=u_d[i].z,q=length(p-u_d[i].xy);if(R<0.){cl=max(cl,1.-smoothstep(-R-1.,-R+1.4,q));continue;}if(abs(u_d[i].w)<u_clr)continue;cl=max(cl,1.-smoothstep(1.,1.9,q/R));}
 o=vec4(clamp(h,-9.,9.),clamp(v,-300.,300.),cl,1);}`

export const POOL = `
uniform vec4 u_pool[3];uniform float u_nt;
/** How much of the lamp light lands here. By day the sun is the same everywhere. */
float pool(vec2 p){if(u_nt<=0.)return 1.;float s=0.;for(int i=0;i<3;i++){vec2 d=p-u_pool[i].xy;float k=1.+dot(d,d)/(u_pool[i].z*u_pool[i].z);s+=u_pool[i].w/(k*k);}return mix(1.,s,u_nt);}`
const VS_SPR = `#version 300 es
in vec2 a_p,a_uv,a_t;out vec2 v_u,v_t,v_w;uniform vec3 u_view;void main(){v_u=a_uv;v_t=a_t;v_w=a_p;gl_Position=vec4((a_p.x-u_view.x)*u_view.z/240.,(u_view.y-a_p.y)*u_view.z/160.,0,1);}`
const FS_SPR =
  COMMON +
  POOL +
  `
in vec2 v_u,v_t,v_w;out vec4 o;uniform sampler2D u_tex,u_ht,u_sim;uniform int u_mode;uniform float u_alpha,u_imm,u_lod,u_dep,u_t,u_ca,u_bump,u_spec;uniform vec2 u_asp;uniform vec3 u_L,u_amb,u_sunc,u_deep,u_col;uniform float u_colm,u_emi,u_rel,u_snow;uniform vec4 u_lamp[3];uniform vec3 u_lampc;
void main(){vec4 c=texture(u_tex,v_u,u_lod);if(c.a<.004)discard;
 if(u_mode==3){vec3 e=c.rgb/c.a;float a=c.a*u_alpha;o=vec4(e*e*u_emi*a,a);return;}
 if(u_mode==1){vec2 ed=smoothstep(vec2(0.),vec2(.03),min(v_u,1.-v_u));float a=c.a*u_alpha*mix(1.,ed.x*ed.y,step(1.,u_lod));o=vec4(u_col*a,a);return;}
 vec3 al=c.rgb/c.a;al*=al;al=mix(al,u_col,u_colm);vec2 px=1./vec2(textureSize(u_ht,0));float h=texture(u_ht,v_u).r;
 vec2 g=vec2(texture(u_ht,v_u+vec2(px.x,0)).r-texture(u_ht,v_u-vec2(px.x,0)).r,texture(u_ht,v_u+vec2(0,px.y)).r-texture(u_ht,v_u-vec2(0,px.y)).r)/(2.*px*u_asp);
 vec2 T=normalize(v_t),N=vec2(-T.y,T.x);vec2 gw=-T*g.x+N*g.y;float pt=clamp((length(v_t)-1.)*2.,-1.,1.);vec3 n=normalize(vec3(-gw*u_bump,1.)-vec3(T*pt*1.2,0.)),L=normalize(u_L);
 float gs=1.,se=26.;if(u_rel>0.){gs=texture(u_ht,v_u).g;se=mix(14.,70.,clamp(gs,0.,1.));}
 // snow on a roof: it lies on the flat middle, up to the gutters, swept back by the run; it slides off the red curves and melts on the dark vents
 if(u_snow>0.){vec2 q=vec2(v_u.x,v_u.y*u_asp.y)*9.;float k=.62+2.1*(fbm(vec2(q.x*.3,q.y*.7)+3.)-.47)+1.1*(fbm(q*vec2(.9,3.4)+8.)-.47);k*=smoothstep(.15,.21,v_u.y)*smoothstep(.85,.79,v_u.y);
  k=smoothstep(.12,.95,k)*smoothstep(.03,.12,al.g)*(1.-.92*smoothstep(1.8,3.,al.r/(al.g+.01)))*u_snow;al=mix(al,vec3(.7,.73,.79)*(.72+.26*k+.1*vn(q*5.)),k*.92);gs*=1.-k;n=normalize(mix(n,vec3(0.,0.,1.),k*.6));}
 float df=max(dot(n,L),0.);float wrapd=.22+.78*df;
 if(u_mode==2){float ca=.35+u_ca*caustic(v_w,u_t);vec3 x=al*(u_amb+u_sunc*wrapd*ca);x=mix(x,u_deep,u_dep);float a=c.a*u_alpha;o=vec4(x*a,a);return;}
 float pl=pool(v_w);vec3 x=al*(u_amb*(.65+.5*n.z)+u_sunc*pl*wrapd*1.25);
 vec3 hv=normalize(L+vec3(0,0,1.));x+=u_sunc*pl*u_spec*gs*pow(max(dot(n,hv),0.),se)*(.25+al*2.);
 for(int i=0;i<3;i++){if(u_lamp[i].w<=0.)continue;vec3 q=vec3(u_lamp[i].xy-v_w,u_lamp[i].z);float at=u_lamp[i].w*u_lamp[i].z*u_lamp[i].z/dot(q,q);q=normalize(q);x+=u_lampc*at*(al*(.2+.8*max(dot(n,q),0.))+u_spec*gs*pow(max(dot(n,normalize(q+vec3(0,0,1.))),0.),se+4.)*(.2+al));}
 float a=c.a*u_alpha;
 if(u_imm>0.){float rp=texture(u_sim,uvOf(v_w)).r*.055+(vn(v_w*.23+u_t*.7)-.5)*.05;float k=h-u_imm-rp;float ab=smoothstep(-.035,.035,k);
  vec3 sub=mix(al*(u_amb+u_sunc*.4),u_deep,.35+.55*smoothstep(0.,-.32,k));float sa=mix(.0,.94,smoothstep(-u_imm*.98,-.04,k));
  float rw=max(.024,fwidth(k)*1.6);float ring=exp(-pow((k+.02)/rw,2.))*pow(.024/rw,1.5)*smoothstep(.3,.75,vn(v_w*.11+u_t*.25));vec3 wet=x*mix(.62,1.,smoothstep(0.,.18,k));
  x=mix(sub,wet,ab)+(u_amb*.5+u_sunc*.16)*ring*.42;a*=mix(sa,1.,ab);}
 o=vec4(x*a,a);}`

const VS_PT = `#version 300 es
in vec2 a_p;in float a_s;in vec4 a_c;out vec4 v_c;uniform float u_px;uniform vec3 u_view;void main(){v_c=a_c;gl_PointSize=max(1.,a_s*u_px*u_view.z);gl_Position=vec4((a_p.x-u_view.x)*u_view.z/240.,(u_view.y-a_p.y)*u_view.z/160.,0,1);}`
const FS_PT = `#version 300 es
precision highp float;in vec4 v_c;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float a=v_c.a*(1.-smoothstep(.35,1.,d));o=vec4(v_c.rgb*a,a);}`

const FS_POST =
  COMMON +
  `
in vec2 v_uv;out vec4 o;uniform sampler2D u_s;uniform float u_t,u_ex;uniform vec3 u_gr;
void main(){vec2 p=vec2(v_uv.x,1.-v_uv.y)*W;vec3 c=max(texture(u_s,v_uv).rgb*u_ex,0.);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c*=u_gr;
 float g=h1(gl_FragCoord.xy*.71+fract(u_t)*61.)-.5;c+=g*.05;
 vec2 q=abs(p-W*.5)-W*.5+vec2(40.);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-30.;
 d+=(vn(p*.035)-.5)*4.;
 float a=1.-smoothstep(-15.,9.,d);a*=a*(3.-2.*a);o=vec4(clamp(c,0.,1.)*a,a);}`

export class Engine {
  constructor(canvas) {
    this.cv = canvas
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }))
    if (!gl) throw new Error('WebGL2 is not available')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Float render targets are not available')
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    this.quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    this.vb = gl.createBuffer()
    this.progs = {}
    this.drops = []
    this.parts = []
    this.t = 40
    this.acc = 0
    this.view = [W / 2, H / 2, 1]
  }
  prog(name, vs, fs) {
    if (this.progs[name]) return this.progs[name]
    const gl = this.gl,
      p = gl.createProgram(),
      sh = (ty, src) => {
        const s = gl.createShader(ty)
        gl.shaderSource(s, src)
        gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s))
        return s
      }
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p))
    const u = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i)
      u[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(p, a.name), t: a.type }
    }
    return (this.progs[name] = { p, u })
  }
  use(pr, vals) {
    const gl = this.gl
    gl.useProgram(pr.p)
    let unit = 0
    if (pr.u.u_view) gl.uniform3fv(pr.u.u_view.l, vals.u_view || this.view)
    for (const k in vals) {
      const u = pr.u[k]
      if (!u) continue
      const v = vals[k]
      if (u.t === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, v)
        gl.uniform1i(u.l, unit++)
      } else if (u.t === gl.INT) gl.uniform1i(u.l, v)
      else if (u.t === gl.FLOAT) gl.uniform1f(u.l, v)
      else if (u.t === gl.FLOAT_VEC2) gl.uniform2fv(u.l, v)
      else if (u.t === gl.FLOAT_VEC3) gl.uniform3fv(u.l, v)
      else if (u.t === gl.FLOAT_VEC4) gl.uniform4fv(u.l, v)
      else if (u.t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.l, false, v)
    }
  }
  full(pr, vals, fb) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.f : null)
    gl.viewport(0, 0, fb ? fb.w : this.cv.width, fb ? fb.h : this.cv.height)
    gl.disable(gl.BLEND)
    this.use(pr, fb?.world ? { u_view: [W / 2, H / 2, 1], ...vals } : vals)
    this.quadDraw(pr)
  }
  quadDraw(pr) {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
    const a = gl.getAttribLocation(pr.p, 'a')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /** Smaller copies of a texture that is drawn once. */
  mips(t) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, t.t)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    return t
  }
  /** Canvas position (0..1 across and down) to world units. */
  toWorld(fx, fy) {
    const [x, y, k] = this.view
    return [x + ((fx - 0.5) * W) / k, y + ((fy - 0.5) * H) / k]
  }
  target(w, h, half) {
    const gl = this.gl,
      t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { t, f, w, h }
  }
  free(o) {
    if (o) {
      this.gl.deleteTexture(o.t)
      this.gl.deleteFramebuffer(o.f)
    }
  }
  /** Upload a painted sprite: colour canvas plus an optional height field. */
  sprite(s) {
    const gl = this.gl,
      t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.c)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const h = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, h)
    s.rel
      ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, s.hw, s.hh, 0, gl.RG, gl.FLOAT, s.h)
      : gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, s.hw, s.hh, 0, gl.RED, gl.UNSIGNED_BYTE, s.h)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.spr.push(t, h)
    return { t, h, asp: s.c.height / s.c.width, rel: s.rel ? 1 : 0 }
  }
  setScene(def) {
    this.sc?.dispose?.()
    for (const t of this.spr || []) this.gl.deleteTexture(t)
    this.spr = []
    this.def = def
    this.lamps = new Float32Array(12)
    ;(def.lamps || []).forEach((l, i) => this.lamps.set(l, i * 4))
    this.parts = []
    this.drops = []
    this.acc = 0
    for (const k of ['a', 'b']) this.free(this[k])
    this.a = this.target(240, 160, true)
    this.b = this.target(this.a.w, this.a.h, true)
    this.a.world = this.b.world = true
    this.view = [W / 2, H / 2, 1]
    this.sc = def.make(this)
    this.size(true)
  }
  size(force) {
    const r = this.cv.clientWidth || W,
      d = Math.min(window.devicePixelRatio || 1, this.dpr ?? 2),
      w = Math.round(clamp(r * d, 320, 1200)),
      h = Math.round((w * H) / W)
    if (!force && this.cv.width === w && this.cv.height === h) return
    this.cv.width = w
    this.cv.height = h
    this.free(this.sn)
    this.sn = this.target(w, h, true)
  }
  drop(x, y, r, s) {
    if (this.drops.length < 400) this.drops.push([x, y, r, s])
  }
  part(p) {
    if (this.parts.length < 500) this.parts.push(Object.assign({ z: 0, vx: 0, vy: 0, vz: 0, g: 260, s: 2, life: 2, age: 0, c: [1, 1, 1, 0.8] }, p))
  }
  splash(x, y, n, sp, c, s = 1.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = sp * (0.25 + Math.random())
      this.part({
        x: x + Math.cos(a) * 3,
        y: y + Math.sin(a) * 3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 40 + Math.random() * sp * 1.5,
        s: s * (0.5 + Math.random()),
        c,
      })
    }
  }
  step(dt) {
    this.t += dt
    this.sc.step(dt, this.t)
    for (const p of this.parts) {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vz -= p.g * dt
      p.z += p.vz * dt
      if (p.z < 0 && p.rest) {
        p.z = p.vx = p.vy = p.vz = p.g = 0
        p.life = p.age + p.rest
        p.rest = 0
      } else if (p.z < 0) {
        if (p.s > 1.2) this.drop(p.x, p.y, 2.6, 0.22)
        p.age = 99
      }
    }
    this.parts = this.parts.filter((p) => p.age < p.life)
    const pr = this.prog('watersim', VS_FULL, FS_WATER_SIM)
    this.acc += dt
    const h = 1 / 120
    let left = Math.max(1, Math.floor(this.acc / h))
    while (this.acc >= h) {
      this.acc -= h
      const take = this.drops.splice(0, Math.min(24, Math.ceil(this.drops.length / left)))
      left = Math.max(1, left - 1)
      const d = new Float32Array(96)
      take.forEach((q, i) => d.set(q, i * 4))
      this.full(pr, { u_sim: this.a.t, u_d: d, u_n: take.length, u_dt: h, u_clr: 0.02 }, this.b)
      ;[this.a, this.b] = [this.b, this.a]
    }
  }
  into(fb) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.f)
    gl.viewport(0, 0, fb.w, fb.h)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }
  /** Draw a sprite mesh (6 floats a vertex: x, y, u, v, tangent). */
  mesh(m, sp, o) {
    const gl = this.gl,
      d = this.def,
      pr = this.prog('spr', VS_SPR, FS_SPR)
    this.use(pr, {
      u_tex: sp.t,
      u_ht: sp.h,
      u_sim: this.a.t,
      u_mode: 0,
      u_alpha: 1,
      u_imm: 0,
      u_lod: 0,
      u_dep: 0,
      u_t: this.t,
      u_ca: d.ca || 0,
      u_bump: 1.4,
      u_spec: 0.12,
      u_asp: [1, sp.asp],
      u_L: d.L,
      u_amb: d.amb,
      u_sunc: d.sun,
      u_deep: d.deep || [0, 0, 0],
      u_col: [0, 0, 0],
      u_colm: 0,
      u_emi: 1,
      u_rel: sp.rel || 0,
      u_snow: 0,
      u_lamp: this.lamps,
      u_lampc: d.lampc || [0, 0, 0],
      ...d.night,
      ...o,
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb)
    gl.bufferData(gl.ARRAY_BUFFER, m, gl.STREAM_DRAW)
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
    ;[
      ['a_p', 0],
      ['a_uv', 8],
      ['a_t', 16],
    ].forEach(([n, off]) => {
      const l = gl.getAttribLocation(pr.p, n)
      if (l >= 0) {
        gl.enableVertexAttribArray(l)
        gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 24, off)
      }
    })
    gl.drawArrays(gl.TRIANGLES, 0, m.length / 6)
  }
  /** Soft round dots, on the picture or on a map of the ground (`fb`, already bound). */
  points(list, fb) {
    if (!list.length) return
    const gl = this.gl,
      pr = this.prog('pt', VS_PT, FS_PT),
      a = new Float32Array(list.length * 7)
    list.forEach((p, i) => {
      a.set([p.x, p.y, p.s, ...p.c], i * 7)
    })
    this.use(pr, { u_px: (fb ? fb.w : this.cv.width) / W, ...(fb?.world && { u_view: [W / 2, H / 2, 1] }) })
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb)
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW)
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
    ;[
      ['a_p', 2, 0],
      ['a_s', 1, 8],
      ['a_c', 4, 12],
    ].forEach(([n, c, off]) => {
      const l = gl.getAttribLocation(pr.p, n)
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, c, gl.FLOAT, false, 28, off)
    })
    gl.drawArrays(gl.POINTS, 0, list.length)
  }
  render() {
    const d = this.def,
      t = this.t
    this.sc.paint(this.sn)
    this.into(this.sn)
    this.sc.over()
    const sl = d.shadow
    if (sl)
      this.points(
        this.parts.map((p) => ({
          x: p.x + 0.5 + p.z * sl[0],
          y: p.y + 0.6 + p.z * sl[1],
          s: p.s * 2,
          c: [0.02, 0.022, 0.03, 0.55 * p.c[3] * (1 - (p.age / p.life) ** 4)],
        })),
      )
    this.points(
      this.parts.map((p) => ({ x: p.x, y: p.y, s: p.s * (1 + p.z * 0.012) * 1.7, c: [p.c[0], p.c[1], p.c[2], p.c[3] * 0.8 * (1 - (p.age / p.life) ** 2)] })),
    )
    this.sc.top()
    this.full(this.prog('post', VS_FULL, FS_POST), { u_s: this.sn.t, u_t: t, u_ex: d.ex || 1, u_gr: d.gr || [1, 1, 1] }, null)
  }
}

// ---- geometry helpers
export class Spine {
  constructor(n, len, x, y, a, bend) {
    this.n = n
    this.len = len
    this.bend = bend
    this.p = Array.from({ length: n }, (_, i) => [x - (Math.cos(a) * len * i) / (n - 1), y - (Math.sin(a) * len * i) / (n - 1)])
  }
  follow(x, y, a) {
    const p = this.p,
      s = this.len / (this.n - 1)
    p[0][0] = x
    p[0][1] = y
    let prev = a + Math.PI
    for (let i = 1; i < this.n; i++) {
      let q = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0])
      const lim = typeof this.bend === 'function' ? this.bend(i / (this.n - 1)) : this.bend
      q = prev + clamp(wrap(q - prev), -lim, lim)
      p[i][0] = p[i - 1][0] + Math.cos(q) * s
      p[i][1] = p[i - 1][1] + Math.sin(q) * s
      prev = q
    }
  }
  /** Copy of the points with the head turned by `yaw` about the neck, and an optional sideways wave. */
  pose({ yaw = 0, neck = 0.25, wave, scale = 1, stretch = 1 } = {}) {
    const n = this.n,
      k = Math.round(neck * (n - 1)),
      out = this.p.map((q) => [q[0], q[1]]),
      s = this.len / (n - 1)
    if (yaw) {
      for (let i = k - 1; i >= 0; i--) {
        const b = this.p,
          q = Math.atan2(b[i][1] - b[i + 1][1], b[i][0] - b[i + 1][0]) + yaw * sstep(0, 0.7, (k - i) / k)
        out[i][0] = out[i + 1][0] + Math.cos(q) * s
        out[i][1] = out[i + 1][1] + Math.sin(q) * s
      }
    }
    if (wave)
      for (let i = 0; i < n; i++) {
        const [tx, ty] = this.tan(out, i),
          w = wave(i / (n - 1))
        out[i] = [out[i][0] - ty * w, out[i][1] + tx * w]
      }
    if (scale !== 1 || stretch !== 1) {
      const c = out[Math.round(n * 0.35)].slice(),
        f = scale * stretch
      for (const q of out) {
        q[0] = c[0] + (q[0] - c[0]) * f
        q[1] = c[1] + (q[1] - c[1]) * f
      }
    }
    return out
  }
  tan(p, i) {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(p.length - 1, i + 1)],
      x = a[0] - b[0],
      y = a[1] - b[1],
      l = Math.hypot(x, y) || 1
    return [x / l, y / l]
  }
  at(p, u, side = 0) {
    const f = clamp(u, 0, 1) * (p.length - 1),
      i = Math.min(p.length - 2, Math.floor(f)),
      k = f - i,
      [tx, ty] = this.tan(p, i)
    return [mix(p[i][0], p[i + 1][0], k) - ty * side, mix(p[i][1], p[i + 1][1], k) + tx * side, Math.atan2(ty, tx)]
  }
}
/** Skin a sprite along points. u runs nose to tail, v across; `width` may vary with u. */
export function ribbon(p, breadth, width = () => 1) {
  const n = p.length,
    M = 4,
    o = new Float32Array((n - 1) * M * 36)
  let k = 0
  const rows = p.map((q, i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(n - 1, i + 1)],
      x = a[0] - b[0],
      y = a[1] - b[1],
      l = Math.hypot(x, y) || 1
    return [q[0], q[1], x / l, y / l, i / (n - 1), breadth * width(i / (n - 1))]
  })
  const put = (r, v) => {
    o[k++] = r[0] - r[3] * (v - 0.5) * r[5]
    o[k++] = r[1] + r[2] * (v - 0.5) * r[5]
    o[k++] = r[4]
    o[k++] = v
    o[k++] = r[2]
    o[k++] = r[3]
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < M; j++) {
      const a = rows[i],
        b = rows[i + 1],
        v = j / M,
        w = (j + 1) / M
      put(a, v)
      put(b, v)
      put(a, w)
      put(a, w)
      put(b, v)
      put(b, w)
    }
  return o
}
export function steer(g, tx, ty, dt, { v, turn, acc = 2 }) {
  const d = wrap(Math.atan2(ty - g.y, tx - g.x) - g.a)
  g.w += (clamp(d * 2, -turn, turn) - g.w) * ease(dt, 4)
  g.a = wrap(g.a + g.w * dt)
  g.v += (v * (1 - 0.6 * Math.min(Math.abs(d) / 2, 1)) - g.v) * ease(dt, acc)
  g.x += Math.cos(g.a) * g.v * dt
  g.y += Math.sin(g.a) * g.v * dt
  return Math.hypot(tx - g.x, ty - g.y)
}
