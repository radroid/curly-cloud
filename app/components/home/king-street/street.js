import { DAY, FS_CONCRETE, FS_DAYLIT, FS_SNOW, NIGHT, RAILS, ground } from './road'
import { FB2, N2, bake, cvs, flatHeight, mixc, relief, rnd, ss } from './paint'
import { H, TAU, W, clamp, ease, mix, ribbon, rng } from './engine'
import { BIG, Coon3, lie } from './raccoon'
import { gong } from './gong'
import { Flock3 } from './pigeons'
import { LOOKS, weather } from './weather'
import { M3 } from './stage3'

/** A plain white picture, tinted when it is drawn: the overhead wires and the pantograph. */
function solid() {
  const c = cvs(8, 8),
    g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 8, 8)
  return { c, ...flatHeight(c, 0.5, 1, 8) }
}

// ---- King Street. 44 units to the metre. The streetcar runs itself; its track is y = fy(x). It crosses the junction at the
// walking pace the TTC sets for switches, and stops at the line whenever a raccoon is on the crosswalk or the rails.
const fy = (x) => 178 - 46 * Math.sin((x - 240) * 0.0066),
  fyd = (x) => -0.3036 * Math.cos((x - 240) * 0.0066)
/** Track coordinates: [x of the nearest point on the track, signed distance from it (positive is south)]. */
const onTrack = (x, y) => {
    let q = x
    for (let i = 0; i < 3; i++) {
      const s = fyd(q)
      q += (x - q + (y - fy(q)) * s) / (1 + s * s)
    }
    const s = fyd(q),
      l = Math.sqrt(1 + s * s)
    return [q, (-(x - q) * s + (y - fy(q))) / l]
  },
  offTrack = (q, d) => {
    const s = fyd(q),
      l = Math.sqrt(1 + s * s)
    return [q - (s / l) * d, fy(q) + d / l]
  }
const RAIL_KING = RAILS(
  '.42',
  `float s=-.3036*cos((p.x-240.)*.0066),y=(p.y-(178.-46.*sin((p.x-240.)*.0066)))/sqrt(1.+s*s);pair(y,33.);pair(y+150.,33.);pair(dot(p-vec2(112.,160.),vec2(-.985,-.17)),33.);pair(length(p-vec2(-222.,-112.))-330.,33.);`,
)
const SURF_KING = `
vec2 tk(vec2 p){float q=p.x,s;for(int i=0;i<3;i++){s=-.3036*cos((q-240.)*.0066);q+=((p.x-q)+(p.y-(178.-46.*sin((q-240.)*.0066)))*s)/(1.+s*s);}s=-.3036*cos((q-240.)*.0066);return vec2(q,(-(p.x-q)*s+(p.y-(178.-46.*sin((q-240.)*.0066))))/sqrt(1.+s*s));}
float bx(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
void surface(vec2 p){vec2 k2=tk(p);float x=k2.x,y=k2.y,l=p.x+.28*p.y,rg=floor((y+76.)/152.),k=abs(mod(l+53.*rg,128.)-64.+5.*(fbm(vec2(y*.03,rg+floor((l+53.*rg)/128.)))-.5)*2.+1.8*(fbm(vec2(y*.5,rg))-.5));
 float ck=1.-smoothstep(.15,.62,k);c*=1.-.72*ck;h-=.05*ck;float jt=max(ln(y-62.,1.),ln(y+88.,1.));c*=1.-.75*jt;h-=.05*jt;
 // paint: a ladder crosswalk (60 cm bars, 60 cm gaps, 2.8 m long), the stop line before it, and a double yellow between the tracks
 float gr=vn(p*1.5),wr=fbm(p*.09+3.),tyre=bx(abs(y-0.)-33.,9.,7.),chip=smoothstep(.2,.34,wr+.16*gr-.05*tyre)*(1.-.8*ck);
 float bar=bx(mod(y+26.,52.)-26.,13.,.55)*bx(x-372.,62.,.55),stop=bx(x-262.,9.,.55)*bx(y-44.,108.,.55);
 vec3 wp1=vec3(.7,.695,.67)*(.86+.18*gr)*(.84+.24*fbm(p*.03+9.));c=mix(c,wp1,max(bar,stop)*chip*.93);h+=.012*max(bar,stop)*chip;
 float yl=max(bx(y+80.2,2.5,.45),bx(y+69.8,2.5,.45))*max(bx(x-206.,44.,.6),step(446.,x)),ch2=smoothstep(.16,.28,wr+.12*gr)*(1.-.6*ck);c=mix(c,vec3(.8,.4,.014)*(.88+.18*gr),yl*ch2*.96);h+=.012*yl*ch2;
 vec3 og=vec3(.86,.2,.03);c=mix(c,og,.8*scuff(p-vec2(196.,112.),vec2(8.,1.8),2.));c=mix(c,og,.8*scuff((p-vec2(168.,268.)).yx,vec2(8.,1.7),6.));
 // manhole
 vec2 m=p-vec2(214.,290.);float r=length(m);if(r<19.){float s=19./17.5;r/=s;float rim=smoothstep(15.2,16.2,r);vec2 q=mat2(.92,.39,-.39,.92)*m/s,f=abs(fract(q/3.3)-.5);float hole=smoothstep(.3,.2,max(f.x,f.y))*(1.-smoothstep(13.2,14.2,r));vec3 ir=vec3(.12,.1,.085)*(.7+.6*vn(p*.7));c=mix(ir,vec3(.012),hole);c=mix(c,vec3(.02),(1.-smoothstep(.0,.8,abs(r-15.2)))+smoothstep(16.6,17.5,r)*.8);h=.5-.05*hole;}}`
const LANE_KING = `
/** How far p is from the middle of the nearer track. */
float lane(vec2 p){float s=-.3036*cos((p.x-240.)*.0066);return (p.y-(178.-46.*sin((p.x-240.)*.0066)))/sqrt(1.+s*s);}
/** How far p is from the nearest wheel path on King Street, and on the tracks that cross it or turn off it. */
vec2 wheels(vec2 p,float y){return vec2(min(abs(abs(y)-33.),abs(abs(y+150.)-33.)),min(abs(abs(dot(p-vec2(112.,160.),vec2(-.985,-.17)))-33.),abs(abs(length(p-vec2(-222.,-112.))-330.)-33.)));}
/** Is p on the crosswalk? */
float walk(vec2 p,float y){float x=p.x+.28*y;x+=26.*(fbm(p*.03+40.)-.47);return smoothstep(288.,318.,x)*(1.-smoothstep(426.,456.,x));}`
const WIRE_KING =
  LANE_KING +
  `
float wl(vec2 p,vec2 n,float o,float w){float d=abs(dot(p,n)-o);return 1.-smoothstep(w*.35,w,d);}
float wire(vec2 p){float s=.4*sin(u_t*.7);vec2 q=p-vec2(78.,90.);float y=q.y-(178.-46.*sin((q.x-240.)*.0066));float w=1.-smoothstep(.6,1.6,abs(y+s));w=max(w,1.-smoothstep(.6,1.6,abs(y+156.+s)));w=max(w,wl(p,vec2(.96,.28),208.+s,1.5)*.8);w=max(w,wl(p,vec2(.985,.17),470.,1.7)*.8);w=max(w,wl(p,vec2(-.5,.866),-70.+s,1.4)*.7);return w*.8;}`

// The Flexity, measured off a side-on photograph: 7.3 m cab section, three of 4.6 m, a 5.9 m tail, 30 m in all.
const FX = {
  HW: 55,
  GAP: 33,
  NOSE: 32,
  Z0: 8,
  Z1: 74,
  Z2: 88,
  U: 3,
  CARS: [
    [160, 0],
    [101, 1],
    [101, 2],
    [101, 1],
    [130, 3],
  ],
}
FX.LEN = FX.NOSE + FX.CARS.reduce((s, [h]) => s + 2 * h, 0) + 4 * FX.GAP
const FLEXI = {
  /** Roof of one section. 0 cab end, 1 plain, 2 with the pantograph, 3 tail end (its nose also points to +x). */
  roof(kind, HL) {
    const U = FX.U,
      w = HL * 2 * U,
      h = FX.HW * 2 * U,
      end = kind === 0 || kind === 3,
      seams = end ? [36, 80, 138, 196, 254].filter((f) => f < 2 * HL - 14).map((f) => HL - f) : [-51, 0, 51],
      cross = end ? [44, 90, kind ? 250 : 158].map((f) => HL - f) : [-70, 28, 74]
    return bake(
      relief(w, h, (x, y, o) => {
        const l = x / U,
          q = y / U,
          v = Math.abs(q),
          st = FB2(l * 0.045 + kind * 20, q * 0.05, 4),
          sp = N2(l * 0.9, q * 0.9)
        o[3] = 1
        let z, g
        const nose = end ? HL - 32 + 10 * (1 - (v / 55) ** 2) : 1e3,
          cove = v > 37 || l > nose
        if (cove) {
          const t = l > nose ? Math.min(1, (l - nose) / 34) * 0.8 : clamp((v - 37) / 18, 0, 1)
          z = 20 * Math.pow(Math.max(0, 1 - t ** 2.6), 0.6) + 14
          mixc(o, 0.4, 0.011, 0.02)
          mixc(o, 0.28, 0.009, 0.014, ss(0.4, 0.8, st) * 0.6)
          mixc(o, 0.2, 0.1, 0.085, ss(0.66, 0.95, N2(l * 0.5, v * 0.06 + (q > 0 ? 7 : 0))) * 0.16 * FB2(l * 0.05, q * 0.1 + 3))
          g = 0.95
          for (const s of seams)
            if (Math.abs(l - s) < 0.55 && l <= nose + 60) {
              mixc(o, 0.05, 0.01, 0.012, 0.8)
              z -= 3
              g = 0.2
            }
        } else {
          z = 17
          g = 0.28
          mixc(o, 0.36, 0.365, 0.36)
          mixc(o, 0.22, 0.215, 0.2, ss(0.4, 0.78, st) * 0.75)
          mixc(o, 0.5, 0.5, 0.49, ss(0.7, 0.95, sp) * 0.3)
          if ((l * 0.42 + 99) % 1 < 0.5 !== (q * 0.42 + 99) % 1 < 0.5) z += 0.35
          const ed = 37 - v
          if (ed < 1.3) {
            mixc(o, 0.03, 0.03, 0.032)
            z -= 3
          } else if (ed > 3 && ed < 5.6) {
            const s = Math.abs(ed - 4.3) / 1.3
            z += 6 * Math.sqrt(1 - s * s)
            mixc(o, 0.055, 0.056, 0.06)
            if ((l + 260) % 26 < 2.4) {
              mixc(o, 0.34, 0.34, 0.33)
              z += 2
            }
          }
          for (const s of cross) {
            const d = Math.abs(l - s)
            if (d < 0.5) {
              mixc(o, 0.1, 0.1, 0.1, 0.8)
              z -= 1.4
            } else if (d < 2 && d > 1.2 && (q + 100) % 5 < 0.9) z += 1.4
          }
          const box = (a, b, r, H, dark) => {
            const e = Math.min(l - a, b - l, r - v)
            if (e < 0) {
              if (e > -1.4) {
                o[0] *= 0.7
                o[1] *= 0.7
                o[2] *= 0.7
              }
              return -1
            }
            z = 17 + H * 4 * ss(0, 1.6, e)
            g = 0.5
            if (dark) mixc(o, 0.1, 0.103, 0.11)
            else mixc(o, 0.5, 0.505, 0.5)
            mixc(o, 0.25, 0.235, 0.21, ss(0.42, 0.8, st) * 0.6)
            return e
          }
          const fan = (cx, cy, R) => {
            const dx = l - cx,
              dy = q - cy,
              d = Math.hypot(dx, dy)
            if (d > R) return
            if (d > R - 1.6) {
              mixc(o, 0.3, 0.3, 0.3)
              z += 4
              g = 0.7
              return
            }
            const bl = Math.sin(Math.atan2(dy, dx) * 7 + d * 0.22),
              ring = (d / 1.75) % 1
            mixc(o, 0.022, 0.023, 0.026)
            mixc(o, 0.075, 0.077, 0.083, ss(0.1, 0.6, bl))
            z -= 9
            if (ring < 0.3 || Math.min(Math.abs(dx), Math.abs(dy)) < 0.55) {
              mixc(o, 0.33, 0.335, 0.34)
              z += 10
              g = 0.8
            }
            if (d < 3) {
              mixc(o, 0.2, 0.2, 0.21)
              z += 9
            }
          }
          const vents = (a, b, r) => {
            if (l > a && l < b && v < r) {
              const f = ((l - a) / 3) % 1
              mixc(o, 0.035, 0.035, 0.037, ss(0.35, 0.5, f) * ss(1, 0.88, f))
              z += 4 * Math.sin(f * Math.PI)
            }
          }
          if (kind === 0) {
            if (box(-150, -66, 30, 2.6) > 0) {
              fan(-130, 0, 14)
              fan(-88, 0, 14)
              vents(-113, -105, 24)
            }
            if (box(-40, 34, 26, 1.8) > 0) vents(-34, -8, 20)
            box(106, 122, 10, 1.4, true)
            const d = Math.hypot(l - 88, q + 22)
            if (d < 4) {
              mixc(o, 0.62, 0.62, 0.6)
              z += 14 * Math.sqrt(1 - (d / 4) ** 2)
              g = 0.8
            }
          } else if (kind === 1) {
            if (box(-92, -34, 30, 2.6) > 0) vents(-87, -39, 25)
            if (box(28, 92, 30, 2.6) > 0) {
              fan(45, 0, 13)
              fan(75, 0, 13)
            }
          } else if (kind === 2) {
            if (box(-92, -46, 28, 2.6) > 0) vents(-87, -51, 23)
            box(-26, 22, 24, 0.9, true)
            if (Math.abs(v - 18) < 2 && l > -30 && l < 52) {
              mixc(o, 0.32, 0.06, 0.02)
              z = 34
              g = 0.8
            }
            if (Math.abs(l - 60) < 7 && v < 20) {
              mixc(o, 0.14, 0.14, 0.145)
              z += 8
            }
          } else {
            if (box(-120, -44, 30, 2.6) > 0) {
              fan(-102, 0, 14)
              fan(-62, 0, 14)
              vents(-86, -78, 24)
            }
            if (box(-18, 40, 26, 1.8) > 0) vents(-12, 34, 21)
          }
        }
        o[4] = (z * U) / 4
        o[5] = g
      }),
      {
        ao: 1,
        R: 6,
        after: (g) => {
          if (!end) return
          g.save()
          g.translate(w / 2 + (HL - 13) * U, h / 2)
          g.rotate(Math.PI / 2)
          g.fillStyle = '#f1efe9'
          g.font = '600 32px "Helvetica Neue",Helvetica,Arial,sans-serif'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText('4416', 0, 0)
          g.restore()
        },
      },
    )
  },
  /** Door side: white, black glazing, white, red. Windows and doors as fractions of the section's length. */
  side(kind, HL, glow) {
    const w = HL * 6,
      h = 260,
      c = cvs(w, h),
      g = c.getContext('2d'),
      R = rng(31 + kind),
      Y = (t) => t * h,
      band = (a, b, t0, t1) => {
        const q = g.createLinearGradient(0, Y(t0), 0, Y(t1))
        q.addColorStop(0, a)
        q.addColorStop(1, b)
        g.fillStyle = q
        g.fillRect(0, Y(t0), w, Y(t1 - t0) + 1)
      }
    const lamp = (x, bw, y0, y1) => {
      const q = g.createLinearGradient(0, Y(y0), 0, Y(y1))
      q.addColorStop(0, '#fff6e2')
      q.addColorStop(0.24, '#ffeecb')
      q.addColorStop(0.5, '#d9c39a')
      q.addColorStop(1, '#8d7a5c')
      g.fillStyle = q
      g.fillRect(x, Y(y0), bw, Y(y1 - y0))
      g.fillStyle = 'rgba(255,255,250,.9)'
      g.fillRect(x, Y(y0 + 0.02), bw, 5)
    }
    if (!glow) {
      band('#f0eee8', '#dedbd3', 0, 0.2)
      band('#15171a', '#0c0d0f', 0.2, 0.64)
      band('#e9e6df', '#d6d3ca', 0.64, 0.77)
      band('#c01a22', '#8c1017', 0.77, 1)
    }
    const win = (x, bw) => {
      const q = g.createLinearGradient(x, Y(0.22), x + bw * 0.4, Y(0.62))
      q.addColorStop(0, '#6d7f8e')
      q.addColorStop(0.3, '#2c353d')
      q.addColorStop(0.6, '#1c2227')
      q.addColorStop(1, '#39424a')
      g.fillStyle = q
      g.fillRect(x, Y(0.225), bw, Y(0.39))
      if (glow) lamp(x, bw, 0.225, 0.615)
      g.fillStyle = '#0a0b0c'
      g.fillRect(x, Y(0.315), bw, 3)
      g.save()
      g.beginPath()
      g.rect(x, Y(0.33), bw, Y(0.285))
      g.clip()
      for (let i = 0; i < 2; i++) {
        const px = x + 14 + R() * (bw - 28)
        g.fillStyle = R() < 0.6 ? '#7a1f22' : '#20242a'
        g.beginPath()
        g.roundRect(px - 13, Y(0.5), 26, 48, 6)
        g.fill()
        if (R() < 0.55) {
          g.fillStyle = '#4a3a32'
          g.beginPath()
          g.arc(px, Y(0.44), 9, 0, TAU)
          g.fill()
        }
      }
      g.restore()
    }
    const door = (a, b, n) => {
      g.fillStyle = '#101214'
      if (!glow) g.fillRect(a * w, Y(0.2), (b - a) * w, Y(0.74))
      const dw = ((b - a) * w) / n
      for (let i = 0; i < n; i++) {
        const x = a * w + i * dw + 3,
          q = g.createLinearGradient(x, 0, x + dw, h)
        q.addColorStop(0, '#6c7d8b')
        q.addColorStop(0.4, '#262d33')
        q.addColorStop(1, '#3b444b')
        g.fillStyle = q
        g.fillRect(x, Y(0.225), dw - 6, Y(0.69))
        if (glow) lamp(x, dw - 6, 0.225, 0.915)
      }
    }
    const [wins, doors] = [
      [
        [
          [0.02, 0.15],
          [0.16, 0.29],
          [0.47, 0.6],
          [0.61, 0.71],
        ],
        [
          [0.31, 0.45, 2],
          [0.73, 0.81, 1],
        ],
      ],
      [
        [
          [0.03, 0.31],
          [0.69, 0.97],
        ],
        [[0.34, 0.66, 2]],
      ],
      [
        [
          [0.03, 0.49],
          [0.51, 0.97],
        ],
        [],
      ],
      [
        [
          [0.03, 0.29],
          [0.31, 0.56],
          [0.58, 0.8],
        ],
        [],
      ],
    ][kind]
    for (const [a, b] of wins) win(a * w, (b - a) * w)
    for (const d of doors) door(...d)
    if (glow) {
      if (kind === 0 || kind === 3) {
        const x = w - 150
        g.globalCompositeOperation = 'destination-out'
        g.beginPath()
        g.moveTo(x, Y(0.2))
        g.quadraticCurveTo(x + 44, Y(0.4), x + 76, Y(0.77))
        g.lineTo(w, Y(0.77))
        g.lineTo(w, Y(0.2))
        g.fill()
      }
      return { c, ...flatHeight(c, 0.4, 1, 64) }
    }
    g.fillStyle = 'rgba(20,16,16,.55)'
    for (const [a] of [...wins, ...doors]) g.fillRect(a * w - 6, Y(0.77), 2, h)
    if (kind === 0 || kind === 3) {
      const x = w - 150
      g.fillStyle = '#e9e6df'
      g.beginPath()
      g.moveTo(x, Y(0.2))
      g.quadraticCurveTo(x + 44, Y(0.4), x + 76, Y(0.77))
      g.lineTo(x + 108, Y(0.77))
      g.quadraticCurveTo(x + 76, Y(0.35), x + 36, Y(0.2))
      g.fill()
      g.fillStyle = '#0c0d0f'
      g.beginPath()
      g.moveTo(x + 36, Y(0.2))
      g.quadraticCurveTo(x + 76, Y(0.35), x + 108, Y(0.72))
      g.lineTo(w, Y(0.72))
      g.lineTo(w, Y(0.2))
      g.fill()
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(70,58,48,${R() * 0.12})`
      g.fillRect(R() * w, Y(0.7 + R() * 0.3), 2 + R() * 4, 6 + R() * 22)
    }
    return { c, ...flatHeight(c, 0.4, 1, 64) }
  },
  nose() {
    // roof lip, windshield, bumper: v runs from the roof down
    const w = 440,
      h = 420,
      c = cvs(w, h),
      g = c.getContext('2d'),
      Y = (t) => t * h
    let q = g.createLinearGradient(0, 0, 0, Y(0.2))
    q.addColorStop(0, '#b4151d')
    q.addColorStop(1, '#a1121a')
    g.fillStyle = q
    g.fillRect(0, 0, w, Y(0.2))
    g.fillStyle = '#07080a'
    g.fillRect(0, Y(0.2), w, Y(0.46))
    q = g.createLinearGradient(40, Y(0.3), 400, Y(0.6))
    q.addColorStop(0, '#4b5a66')
    q.addColorStop(0.35, '#1b2126')
    q.addColorStop(0.7, '#28313a')
    q.addColorStop(1, '#6b7b88')
    g.fillStyle = q
    g.beginPath()
    g.roundRect(26, Y(0.31), w - 52, Y(0.33), 16)
    g.fill()
    g.fillStyle = '#ff9a2a'
    g.font = '700 27px "Courier New",monospace'
    g.textAlign = 'center'
    g.fillText('504 KING', w / 2, Y(0.275))
    g.strokeStyle = '#050607'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(w / 2 - 10, Y(0.64))
    g.lineTo(w / 2 + 60, Y(0.42))
    g.stroke()
    g.fillStyle = '#d9d6cd'
    g.fillRect(0, Y(0.66), w, Y(0.06))
    q = g.createLinearGradient(0, Y(0.72), 0, h)
    q.addColorStop(0, '#c21a22')
    q.addColorStop(1, '#8a1016')
    g.fillStyle = q
    g.fillRect(0, Y(0.72), w, h)
    g.fillStyle = '#fbf8ea'
    for (const x of [70, 112, 328, 370]) {
      g.beginPath()
      g.arc(x, Y(0.69), 8, 0, TAU)
      g.fill()
    }
    return { c, ...flatHeight(c, 0.4, 1, 64) }
  },
  /** At night: the destination sign, and a cab kept dark so the driver can see out. */
  noseGlow() {
    const w = 440,
      h = 420,
      c = cvs(w, h),
      g = c.getContext('2d')
    g.fillStyle = 'rgba(150,170,190,.1)'
    g.beginPath()
    g.roundRect(26, 0.31 * h, w - 52, 0.33 * h, 16)
    g.fill()
    g.fillStyle = '#ffa938'
    g.font = '700 27px "Courier New",monospace'
    g.textAlign = 'center'
    g.fillText('504 KING', w / 2, 0.275 * h)
    g.fillText('504 KING', w / 2 + 1, 0.275 * h)
    return { c, ...flatHeight(c, 0.4, 1, 64) }
  },
  bellows() {
    return bake(
      relief(80, 448, (x, y, o) => {
        const f = Math.abs((((x + 200) / 11.4) % 1) - 0.5) * 2,
          v = Math.abs(y) / 224
        o[3] = 1
        const k = 0.018 + 0.03 * f
        mixc(o, k, k, k * 1.08)
        mixc(o, 0.09, 0.085, 0.075, f * 0.35 * N2(y * 0.05, x * 0.1))
        o[4] = 9 * f + 10 * Math.pow(1 - v ** 5, 0.6)
        o[5] = 0.3
      }),
      { ao: 1.4 },
    )
  },
}
/** The pictures on the streetcar. Painted once, and kept if the scene is mounted again. */
const painted = { r: [], s: [], sg: [] }
/** One step per picture, so a slow phone can breathe between them. A step that has been done does nothing. */
export const PAINTING = [
  ...[160, 101, 101, 130].flatMap((h, k) => [
    () => (painted.r[k] ??= FLEXI.roof(k, h)),
    () => (painted.s[k] ??= FLEXI.side(k, h)),
    () => (painted.sg[k] ??= FLEXI.side(k, h, true)),
  ]),
  () => (painted.n ??= FLEXI.nose()),
  () => (painted.b ??= FLEXI.bellows()),
  () => (painted.ng ??= FLEXI.noseGlow()),
]
/** What the raccoon is doing when it has eyes only for its food. */
const MEAL = ['sniff', 'feel', 'lift', 'eat', 'lick']
const CLEAR = { sun: [1, 1, 1], amb: [1, 1, 1], ex: 1 }
export const KING_STREET = {
  shadow: [0.62, 0.71],
  ...DAY,
  gnd: [0.36, 0.35, 0.33],
  fill: 1.5,
  make(E) {
    // Day or night. `n` runs from 0 (day) to 1 (night) and everything lit follows it, so a change of mind is a two-second dusk.
    const look = LOOKS[E.look] || LOOKS.clear,
      D = (E.def = { ...E.def, fur: look.fur, frost: look.frost, tone: null }),
      NT = {
        u_nt: 0,
        u_pool: new Float32Array(NIGHT.pools.flat()),
        u_hb: [0, 0, 34, 0],
        u_hd: [1, 0],
        u_hc: NIGHT.head,
        u_wc: NIGHT.win,
        u_win: 0,
        u_tl: [0, 0, 0, 0],
        u_ball: new Float32Array(40),
        u_nb: 0,
      }
    D.pools = null
    let n = -1,
      on = 0
    const dusk = (v) => {
        if (v === n) return
        n = v
        const a = ss(0, 0.6, n),
          l = ss(0.5, 1, n),
          k = ss(0, 0.85, n),
          m3 = (p, q, t) => p.map((v, i) => mix(v, q[i], t))
        on = ss(0.3, 0.6, n)
        D.sun = DAY.sun.map((v, i) => v * (1 - a) + NIGHT.lamp[i] * l)
        D.amb = m3(DAY.amb, NIGHT.amb, k)
        D.ex = mix(DAY.ex, NIGHT.ex, k)
        if (look.day) {
          const by = look.day,
            dark = look.night || CLEAR
          D.sun = D.sun.map((v, i) => v * mix(by.sun[i], dark.sun[i], l))
          D.amb = D.amb.map((v, i) => v * mix(by.amb[i], dark.amb[i], k))
          D.ex *= mix(by.ex, dark.ex, k)
        }
        D.gnd = m3([0.36, 0.35, 0.33], NIGHT.gnd, k)
        D.fill = mix(1.5, NIGHT.fill, k)
        NT.u_nt = ss(0.42, 0.6, n)
        D.night = n > 0 ? NT : null
        D.tone =
          n > 0
            ? (c, lit, glow) =>
                c.map(
                  (v, i) =>
                    v * mix(mix(0.5, 1, lit), (D.amb[i] + D.sun[i] * lit * 0.75 + (glow?.[i] || 0) + beam(lastAt[0], lastAt[1]) * NIGHT.head[i]) * 1.1, k),
                )
            : null
      },
      lastAt = [0, 0],
      pool = (x, y) => {
        if (!NT.u_nt) return 1
        let s = 0
        for (const [a, b, r, w] of NIGHT.pools) s += w / (1 + ((x - a) ** 2 + (y - b) ** 2) / (r * r)) ** 2
        return Math.min(1, mix(1, s, NT.u_nt))
      }
    const beam = (x, y) => {
      const [hx, hy, , w] = NT.u_hb,
        [c, s] = NT.u_hd
      if (w <= 0) return 0
      const f = (x - hx) * c + (y - hy) * s,
        q = -(x - hx) * s + (y - hy) * c
      return f <= 0
        ? 0
        : (w * (Math.exp(-(((q - 30) / (f * 0.25 + 8)) ** 2)) + Math.exp(-(((q + 30) / (f * 0.25 + 8)) ** 2))) * ss(-4, 24, f)) / (1 + (f * f) / 36000)
    }
    dusk(E.dark ? 1 : 0)
    const { HW, GAP, NOSE, Z0, Z1, Z2, CARS, LEN } = FX,
      CC = [240, 430, 1000],
      up = (x, y, z) => {
        const k = CC[2] / (CC[2] - z)
        return [CC[0] + (x - CC[0]) * k, CC[1] + (y - CC[1]) * k, k]
      },
      TX = painted
    for (const paint of PAINTING) paint()
    const RF = TX.r.map((r) => E.sprite(r)),
      SD = TX.s.map((r) => E.sprite(r)),
      NS = E.sprite(TX.n),
      BL = E.sprite(TX.b),
      ON = E.sprite(solid()),
      SG = TX.sg.map((r) => E.sprite(r)),
      NG = E.sprite(TX.ng)
    // the track by arc length, so every section sits on it
    const X0 = -2100,
      tab = [[X0, fy(X0), 0]]
    for (let x = X0 + 4; x <= 2300; x += 4) {
      const p = tab[tab.length - 1]
      tab.push([x, fy(x), p[2] + Math.hypot(4, fy(x) - p[1])])
    }
    const sAt = (x) => {
        const f = clamp((x - X0) / 4, 0, tab.length - 1.001),
          i = Math.floor(f)
        return mix(tab[i][2], tab[i + 1][2], f - i)
      },
      at = (s) => {
        let a = 0,
          b = tab.length - 1
        while (b - a > 1) {
          const m = (a + b) >> 1
          if (tab[m][2] <= s) a = m
          else b = m
        }
        const k = clamp((s - tab[a][2]) / (tab[b][2] - tab[a][2]), 0, 1)
        return [mix(tab[a][0], tab[b][0], k), mix(tab[a][1], tab[b][1], k)]
      }
    // the car: d is how far along the track its front is. It sets out from FAR, so that its headlights come first, and shows from IN.
    const FAR = sAt(-700),
      IN = sAt(-40),
      LINE = sAt(243),
      OUT = sAt(W + 90) + LEN,
      V = 155,
      car = {
        d: sAt(150) + LEN,
        v: V,
        /* the page opens as the streetcar pulls away, so the first snack isn't kept waiting */ off: 0,
        lamp: 0,
        held: 0,
        brake: 0,
        right: 0,
      },
      M = CARS.map(([hl, kind]) => ({ hl, kind, rev: kind === 3, x: 0, y: 0, a: 0, c: 1, n: 0 }))
    /** Lay the sections out along the track with the streetcar's front at d. */
    const lay = (d, sections) => {
      let S = d - NOSE
      for (const m of sections) {
        const f = at(S - 14),
          r = at(S - 2 * m.hl + 14)
        m.x = (f[0] + r[0]) / 2
        m.y = (f[1] + r[1]) / 2
        m.a = Math.atan2(f[1] - r[1], f[0] - r[0]) + (m.rev ? Math.PI : 0)
        m.c = Math.cos(m.a)
        m.n = Math.sin(m.a)
        m.seen = m.x > -m.hl - 90 && m.x < W + m.hl + 90
        S -= 2 * m.hl + GAP
      }
      return sections
    }
    lay(car.d, M)
    const wd = (m, lx, ly, z) => up(m.x + lx * m.c - ly * m.n, m.y + lx * m.n + ly * m.c, z),
      local = (m, x, y) => [(x - m.x) * m.c + (y - m.y) * m.n, -(x - m.x) * m.n + (y - m.y) * m.c]
    const cab = (m) => m.kind === 0 || m.rev,
      taper = (m, lx) => (cab(m) ? HW * (1 - 0.16 * Math.max(0, (lx - m.hl + 46) / 46) ** 2.2) : HW),
      front = (m, lx) => (cab(m) ? clamp((lx - m.hl + 42) / 42, 0, 1) : 0)
    const strip = (rows) => {
        const o = []
        for (let i = 0; i < rows.length - 1; i++)
          for (let j = 0; j < rows[i].length - 1; j++) {
            const a = rows[i][j],
              b = rows[i + 1][j],
              c = rows[i][j + 1],
              d = rows[i + 1][j + 1]
            o.push(...a, ...b, ...c, ...c, ...b, ...d)
          }
        return new Float32Array(o)
      },
      P = (p, u, v, t) => [p[0], p[1], u, v, ...t]
    const cols = (m) => {
      const o = []
      for (let i = 0; i <= 5; i++) o.push(-m.hl + ((2 * m.hl - 46) * i) / 5)
      for (let i = 1; i <= 6; i++) o.push(m.hl - 46 + (46 * i) / 6)
      return o
    }
    const bow = (q) => 20 * Math.abs(q) ** 2.7,
      QF = [-1, -0.985, -0.95, -0.9, -0.83, -0.74, -0.62, -0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.83, 0.9, 0.95, 0.985, 1],
      hq = (q) => {
        const a = Math.abs(q)
        return a > 0.74 ? 0.94 * Math.sqrt(Math.max(0, 1 - ((a - 0.74) / 0.26) ** 2)) : 1 - 0.06 * (a / 0.74) ** 2
      }
    /** A corner of the streetcar with its height, to throw shadows on: `p` is where it is drawn, and its scale there. */
    const tall = (p) => [p[0], p[1], CC[2] * (1 - 1 / p[2])]
    const roof = (m, V = P) =>
      strip(
        cols(m).map((lx) => {
          const w = taper(m, lx),
            f = front(m, lx)
          return QF.map((q) => V(wd(m, lx - bow(q) * f, q * w, mix(Z1, Z2, hq(q))), (lx + m.hl) / (2 * m.hl), q / 2 + 0.5, [-m.c, -m.n]))
        }),
      )
    const wall = (m) => {
      const sd = m.rev ? -1 : 1
      return strip(
        cols(m).map((lx0) => {
          const y = sd * taper(m, lx0),
            u = (lx0 + m.hl) / (2 * m.hl),
            lx = lx0 - bow(1) * front(m, lx0)
          return [P(wd(m, lx, y, Z1), u, 0, [-m.c, -m.n]), P(wd(m, lx, y, Z0), u, 1, [-m.c, -m.n])]
        }),
      )
    }
    const NR = [
      [0, 1, 0, 1],
      [4, 0, 0.18, 1],
      [19, 42, 0.6, 1],
      [23, 33, 0.7, 1],
      [29, 28, 0.78, 1],
      [29, Z0, 1, 1],
    ]
    const nose = (m, V = P) =>
      strip(
        NR.map(([o, z, v, k], i) =>
          QF.map((q) => {
            const w = taper(m, m.hl) * k,
              zz = i === 0 ? mix(Z1, Z2, hq(q)) : i === 1 ? Z1 - 2 : z
            return V(wd(m, m.hl - bow(q) + o * Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 3.4)), q * w, zz), q / 2 + 0.5, v, [m.n, -m.c])
          }),
        ),
      )
    const join = (m, ahead, q, z) => {
        const d = m.rev ? -1 : 1
        return wd(m, d * (ahead ? m.hl + 1 : -m.hl - 1), d * q * HW, z)
      },
      bell = (a, b, V = P) => {
        const t = a.rev ? 1 : -1
        return strip(
          [0, 1, 2, 3, 4].map((i) => {
            const k = i / 4
            return [
              [-0.97, Z1 - 4],
              [-0.8, Z2 - 7],
              [0, Z2 - 3],
              [0.8, Z2 - 7],
              [0.97, Z1 - 4],
              [0.97, Z0],
            ].map(([q, z], j) => {
              const p = join(a, false, q, z),
                r = join(b, true, q, z)
              return V(
                [0, 1, 2].map((i) => mix(p[i], r[i], k)),
                k,
                j === 5 ? 1 : q / 2 + 0.5,
                [t * a.c, t * a.n],
              )
            })
          }),
        )
      }
    /** Is (x, y) in the picture on the streetcar, or within `pad` of it? It leans, so look at the foot of its sides and at the edge of its roof. */
    const over = (x, y, pad = 0, sections = M) =>
      sections.some(
        (m) =>
          m.seen &&
          [Z0, Z1].some((z) => {
            const k = 1 - z / CC[2],
              [lx, ly] = local(m, mix(CC[0], x, k), mix(CC[1], y, k))
            return Math.abs(lx) < m.hl + 29 + pad && Math.abs(ly) < HW + pad
          }),
      )
    const under = (x, y, pad = 0) =>
      M.some((m) => {
        if (!m.seen) return false
        const [lx, ly] = local(m, x, y)
        return Math.abs(lx) < m.hl + 20 + pad && Math.abs(ly) < HW + pad
      })
    // The strip of the picture that a passing streetcar covers: its far edge and its near edge, every 8 units from x = -64. The roof
    // leans over the far side of the track, and on the bends the sections swing out.
    const ghost = M.map((m) => ({ ...m })),
      swath = Array.from({ length: 77 }, () => [H, 0])
    for (let d = IN; d < OUT; d += 16)
      for (const m of lay(d, ghost))
        if (m.seen)
          for (const side of [-HW, HW])
            for (const z of [Z0, Z1]) {
              const e = m.hl + (cab(m) ? 29 : 17),
                [a, b] = [wd(m, -e, side, z), wd(m, e, side, z)].sort((p, q) => p[0] - q[0])
              for (let i = Math.max(0, Math.ceil((a[0] + 64) / 8)); i < swath.length && i * 8 - 64 <= b[0]; i++) {
                const y = mix(a[1], b[1], (i * 8 - 64 - a[0]) / (b[0] - a[0]))
                swath[i][0] = Math.min(swath[i][0], y)
                swath[i][1] = Math.max(swath[i][1], y)
              }
            }
    /** Where (x, y) in the picture is from that strip: which side of it (-1 the far one), and how far outside it. */
    const beside = (x, y) => {
        const [far, near] = edges(x)
        return y < (far + near) / 2 ? [-1, far - y] : [1, y - near]
      },
      edges = (x) => {
        const f = clamp((x + 64) / 8, 0, swath.length - 1.001),
          i = Math.floor(f)
        return [0, 1].map((k) => mix(swath[i][k], swath[i + 1][k], f - i))
      },
      /** The spot at x, `far` outside the strip on one side of it. */
      spot = (x, side, far) => [x, edges(x)[side < 0 ? 0 : 1] + side * far]
    /** How much sun reaches (x, y), `z` above the road: 0 in the car's shadow. */
    const sunAt = (x, y, z = 0) => {
      const h = 74 - z
      if (h > 0)
        for (const m of M)
          if (m.seen)
            for (let k = 0; k <= 4; k++) {
              const [lx, ly] = local(m, x - (0.62 * h * k) / 4, y - (0.71 * h * k) / 4)
              if (Math.abs(lx) < m.hl + 14 && Math.abs(ly) < HW) return 0
            }
      return 1
    }
    /** The same for the shaders. */
    const shade = () => {
      const a = new Float32Array(20)
      let n = 0
      for (const m of M)
        if (m.seen) {
          const f = cab(m) ? 4 : 0
          a.set([m.x + m.c * f, m.y + m.n * f, m.a, m.hl + (f ? 20 : 17)], n++ * 4)
        }
      return { u_car: a, u_ce: [0, HW, Z1], u_nc: n }
    }
    /** All the light that comes down at (x, y): sun, or street lamp. And what a lit streetcar adds from the side. */
    const lightAt = (x, y, z) => sunAt(x, y, z) * pool(x, y),
      spill = (x, y) => {
        if (!on) return null
        let s = 0
        for (const m of M)
          if (m.seen) {
            const [lx, ly] = local(m, x, y),
              d = Math.max(0, Math.abs(ly) - HW)
            s += ss(12 + d * 0.4, -14 - d * 0.4, Math.abs(lx) - m.hl) * mix(0.8 + 0.3 * Math.cos(lx * 0.093 + m.hl + 17), 0.8, ss(0, 46, d)) * Math.exp(-d / 38)
          }
        return NIGHT.win.map((v) => v * s * on * 1.5)
      }
    // The raccoon lives by the crosswalk, and looks before it steps out. Distances from the strip, in the picture: closer than NEAR
    // and the streetcar stops for it; its nose keeps EDGE away until it is its turn. AHEAD is how far short of it the streetcar stops.
    const NEAR = 10,
      EDGE = 26,
      AHEAD = 32 + 26 * BIG,
      /* what the streetcar needs to stop */ room = (v) => (v * v) / 150,
      /** Could a part of the raccoon be at (x, y) without a streetcar already being there, or too close to stop? */
      clear = (x, y) => {
        const s = sAt(onTrack(x, y)[0])
        return beside(x, y)[1] > NEAR || car.off > 0 || car.d - LEN > s + 44 * BIG || car.d < s - 26 * (BIG - 1) - (car.v < 1 ? 26 : 74 + room(car.v))
      },
      coon = new Coon3(E, {
        len: 66 * BIG,
        x: 392,
        y: 224,
        a: -1.85,
        pace: 92,
        turn: 1.9,
        dash: 118,
        eye: CC,
        /** Somewhere to amble to, a little more often than not across the rails. Once it is on them it goes on to the side it was bound for. */
        roam: () => {
          const side = coon.out ? beside(...coon.to)[0] : beside(coon.g.x, coon.g.y)[0] * (Math.random() < 0.55 ? -1 : 1)
          return side > 0 ? spot(rnd(338, 420), 1, rnd(40, 66)) : spot(rnd(350, 400), -1, rnd(20, 30))
        },
        /** Must it wait before it walks on toward (tx, ty)? */
        gate(g, tx, ty) {
          const l = Math.hypot(tx - g.x, ty - g.y) || 1,
            w = Math.min(l, 40)
          if (!car.off) for (const r of [w, w * 0.5]) if (over(g.x + ((tx - g.x) / l) * r, g.y + ((ty - g.y) / l) * r, EDGE)) return true
          if (coon.out) return false
          const [side, far] = beside(g.x, g.y),
            [to, end] = beside(tx, ty)
          if ((side === to && end > EDGE + 4) || far > EDGE + 14) return false
          const s = sAt(onTrack(g.x, g.y)[0])
          coon.out = car.off > 0 || car.d - LEN > s + 44 * BIG || (!(car.right > 0 && car.d > IN) && s - AHEAD - car.d > (car.v < 1 ? -4 : room(car.v) + 16))
          return !coon.out
        },
        /** Until it is its turn it can walk along the edge of the strip, but no nearer than it was at (x, y). */
        keep(g, x, y) {
          if (coon.out) return
          const [side, far] = beside(g.x, g.y),
            least = Math.min(EDGE, beside(x, y)[1])
          if (far < least) g.y += side * (least - far)
        },
        /** As it turns, its back end swings: how far to step away from the strip, `most` at a time, so that its tail stays out of it. */
        aside(spine, most) {
          if (coon.out) return 0
          const side = beside(...spine[0])[0]
          let need = 0
          for (let i = 0; i < 28; i += 3) need = Math.max(need, NEAR + (i < 18 ? 16 : 12) - beside(...spine[i])[1])
          return side * Math.min(need, most)
        },
        land: (x, y, f, v) => {
          coon.spill([x, y, 1.2], f.i, Math.round(clamp(v / 26, 1, 9)), 34, f.B.v[0] * 0.35, f.B.v[1] * 0.35, 46)
          if (!f.hit) {
            flock.thud(x, y)
            sky?.trodden?.dent(x, y, 11, 0.7)
          }
        },
        foot: (l) => sky?.trodden?.paw(l, BIG),
        traffic: () => at(car.d),
        /**
         * Is there room to sit up at (x, y) facing `a`, in the picture and clear of any streetcar? How far it reaches up and down the
         * picture, stretched out too for when it gets up again. While it eats the view leans, and draws its head well above its feet.
         */
        room(x, y, a, eats) {
          const s = Math.sin(a),
            above = Math.max(eats ? 54 - (s > 0 ? 20 : 10) * s : 22 - 34 * Math.min(s, 0), 46 * s),
            below = Math.max(eats ? 28 + (s > 0 ? 29 : -8) * s : 22 + 14 * Math.max(s, 0), -46 * s),
            [side, far] = beside(x, y)
          if (x < 36 || x > W - 36 || y - above < -16 || y + below > H + 8) return false
          if (far > NEAR + (side < 0 ? below : above)) return true
          // or right on the rails, with the streetcar waiting for it
          return coon.out && coon.st !== 'carry' && far < 0 && [17, 34, 48].every((r) => clear(x + Math.cos(a) * r, y + s * r))
        },
        haven: () => haven(),
      })
    coon.rest = 5
    coon.to = offTrack(362, -118)
    coon.lit = 1
    /** How far the nearest part of the raccoon is from the strip, as drawn. */
    let margin = 0
    /** The nearest way clear of the rails that does not lead past the streetcar's nose: out, then along them, so that its tail is clear too. */
    const haven = () => {
      const { g } = coon,
        here = beside(g.x, g.y)[0]
      let best = [Infinity]
      for (let x = 50; x <= W - 50; x += 10)
        for (const side of [-1, 1])
          for (const on of [-75, 75]) {
            const way = [spot(x, side, 58), spot(x + on, side, 58)]
            if ((side !== here && !coon.out) || way.some(([x, y]) => x < 50 || x > W - 50 || y < 36 || y > H - 30)) continue
            // and rather on than back
            let far = Math.hypot(x - g.x, way[0][1] - g.y) - Math.cos(g.a) * on * 0.4
            if (!car.off) for (const t of [0.3, 0.5, 0.7, 0.9]) if (over(mix(g.x, x, t), mix(g.y, way[0][1], t), EDGE + 8)) far += 1e3
            if (far < best[0]) best = [far, way]
          }
      return best[1]
    }
    /** The streetcar's warning: its lamps flash, the raccoon makes way, and the pigeons near its front go up. */
    const ring = () => {
      car.lamp = 1.1
      car.right = 6
      if (coon.out || margin < NEAR + 14) coon.shoo(haven())
      else coon.startle()
      const [x, y] = at(car.off > 0 ? IN : car.d)
      coon.heed(x, y)
      flock.scare(x, y, 190, 0.7)
    }
    /** The lamps flash twice. */
    const flash = () => (car.lamp % 0.55 > 0.2 ? 1 : 0)
    /** What a visitor gets for tapping the streetcar. When the scene rings by itself it is silent. */
    const clang = () => {
      ring()
      gong()
    }
    /** Could a piece of food be at (x, y, z), t seconds from now, and be seen clear of the streetcar? */
    const free = (x, y, z, t) => {
      const [d, v] = car.off > 0 ? [FAR - car.off * V, V] : [car.d, car.v],
        [px, py] = up(x, y, z)
      return !over(px, py, 18, lay(d + Math.min(V * t, v * t + 22 * t * t), ghost))
    }
    // What the pigeons see of the raccoon: circles over its body, on the road and as drawn, as it stands this frame.
    let outline = []
    const measure = () => {
      outline = []
      for (let i = 0; i < 26; i += 2) outline.push([...coon.sp.p[i], i < 18 ? 11 : 6])
      for (const [n, r] of [
        ['hip', 11],
        ['chest', 11],
        ['head', 9],
        ['tail2', 6],
        ['tail4', 6],
        ['handL', 4],
        ['handR', 4],
      ]) {
        const p = coon.rig.ix[n].at
        outline.push([p[0], p[1], r], [...coon.proj(p), r])
      }
    }
    // The pigeons see the streetcar coming before it is in the picture. Its roof leans over the far side of the track, and would
    // hide a bird that stood close to it there. The higher the bird, the less it hides; but on the wing a bird is wider.
    const tram = (x, y, z = 0) => {
      const [q, side] = onTrack(x, y),
        s = sAt(q),
        front = car.off > 0 ? FAR - car.off * V : car.d,
        ahead = s - front,
        v = car.off > 0 ? V : car.v,
        // it picks up speed on the way: 44 a second, until it is at its usual pace
        run = (V * V - v * v) / 88,
        n = Math.hypot(1, fyd(q))
      return {
        ahead,
        due: ahead < 0 || v < 4 ? ahead / 60 : ahead < run ? (Math.sqrt(v * v + 88 * ahead) - v) / 44 : (V - v) / 44 + (ahead - run) / V,
        past: car.off <= 0 && s < car.d - LEN - 24,
        side,
        v,
        // the body swings out on the bends: north of the track on the left, south of it on the right, up to 14 at the edges
        berth:
          HW + Math.min(8, z * 0.4) + clamp((x - 240) * Math.sign(side) * 0.07, 0, 16) + (side < 0 ? 14 + (CC[1] - y) * 0.09 * Math.max(0, 1 - z / Z2) : 20),
        n: [-fyd(q) / n, 1 / n],
        at: at(car.off > 0 ? IN : Math.max(IN, car.d)),
      }
    }
    /**
     * Must a bird at (x, y, z) be drawn after the streetcar? Only if the two may touch in the picture, and the bird is above the roof or
     * on the viewer's side of the wall. The line of sight leans, so what counts is where it runs between the roof and the road.
     */
    const before = (x, y, z) => {
      const k = (Z2 - z) / (CC[2] - z),
        low = -z / (CC[2] - z),
        wing = 26
      let near = false
      for (const m of M) {
        if (!m.seen) continue
        const [lx, ly] = local(m, x, y),
          [ex, ey] = local(m, CC[0], CC[1]),
          x1 = lx + (ex - lx) * k,
          x2 = lx + (ex - lx) * low,
          y1 = ly + (ey - ly) * k,
          y2 = ly + (ey - ly) * low,
          long = m.hl + GAP / 2
        if (Math.min(x1, x2) > long + wing || Math.max(x1, x2) < -long - wing || Math.min(y1, y2) > HW + wing || Math.max(y1, y2) < -HW - wing) continue
        if (z < Z2 && !(ly * ey > 0 && Math.abs(ly) >= HW) && !(lx * ex > 0 && Math.abs(lx) >= long && Math.abs(ex) > long)) return false
        near = true
      }
      return near
    }
    const gap = (x, y) => {
      let best = [1e9, 1, 0]
      for (const [px, py, r] of outline) {
        const d = Math.hypot(x - px, y - py) || 0.01
        if (d - r < best[0]) best = [d - r, (x - px) / d, (y - py) / d]
      }
      return best
    }
    // pigeons: they keep out of the raccoon's way, and tidy up after it
    const flock = new Flock3(E, coon.S, {
      eye: CC,
      homes: [
        [196, 62],
        [150, 88],
        [206, 34],
        [118, 58],
        [262, 270],
        [236, 258],
        [170, 48],
      ],
      warm: !look.wet && !look.snow,
      sun: lightAt,
      glow: spill,
      asleep: () => n > 0.35,
      tram,
      before,
      above: (x, y, z) => z > Z1 && under(x + 0.62 * (z - Z2), y + 0.71 * (z - Z2), 26),
      car: shade,
      gap,
      raccoon() {
        measure()
        const { g, cur } = coon,
          c = coon.proj(coon.rig.ix.chest.at),
          keep = [{ x: c[0], y: c[1], r: (coon.show ? 46 : 38) * BIG }]
        if (cur) keep.push({ x: cur.p[0], y: cur.p[1], r: 30 * BIG })
        // about to turn on its haunches, to sit up with what it has
        const swing = coon.st === 'lift' && coon.hip ? { x: coon.hip[0], y: coon.hip[1], a: coon.hip[2], to: coon.face, r: coon.L + 16 } : null
        return {
          x: g.x,
          y: g.y,
          vx: Math.cos(g.a) * g.v,
          vy: Math.sin(g.a) * g.v,
          busy: MEAL.includes(coon.st),
          keep,
          to: cur && !coon.wait ? cur : null,
          swing,
        }
      },
      meal() {
        if (coon.cur && !coon.wait) return { x: coon.cur.p[0], y: coon.cur.p[1], r: 40 * BIG }
        const f = coon.food.find((f) => f.down && gap(f.p[0], f.p[1])[0] > 50)
        return f ? { x: f.p[0], y: f.p[1], r: 12 } : null
      },
      crumbs: () => coon.litter,
      /** Whole pieces lying on the road: `free` until the raccoon comes for them. */
      pieces() {
        const o = []
        for (const f of coon.food)
          if (f.down && f !== coon.held) {
            // and the last of a piece it is waiting to reach stays where it is
            lie(f).free = f !== coon.cur || (coon.wait && f.bite < 3)
            o.push(f.bait)
          }
        return o
      },
      /** Slide a piece over the road, and turn it. */
      shove(c, dx, dy, turn) {
        const f = c.food
        f.p = [clamp(f.p[0] + dx, 24, W - 24), clamp(f.p[1] + dy, 20, H - 20), f.p[2]]
        f.R = M3.mul(M3.euler(turn), f.R)
        lie(f)
      },
      /** A peck at a piece where its edge is (x, y): crumbs, and after enough of them it is ready to come apart. The last of it wears away. */
      peck(c, x, y) {
        const f = c.food
        coon.spill([x, y, c.z], f.i, coon.litter.length < 60 ? 1 + (Math.random() < 0.3 ? 1 : 0) : 0, 26)
        f.pecked = (f.pecked || 0) + 1
        if (f.bite > 2) {
          const was = [c.x, c.y]
          f.left = Math.max(0.5, 1 - f.pecked / 30)
          lie(f)
          this.shove(c, was[0] - c.x, was[1] - c.y, 0)
        }
        c.loose = f.pecked >= 15
      },
      /** The end comes off a piece: a bit for one bird to carry. After the third, that bit is all there was. */
      tear(c) {
        const f = c.food,
          whole = f.bite > 2
        coon.spill([c.x + c.ca * c.hx, c.y + c.sa * c.hx, c.z], f.i, 4, 24)
        if (whole) coon.food.splice(coon.food.indexOf(f), 1)
        else f.bite++
        f.pecked = 0
        c.loose = false
        lie(f)
        return coon.bit(f.i)
      },
      /** A bit goes to crumbs. */
      crumble: (b, n) => coon.spill(b.at, b.i, n, 22),
      /** Food to draw with the birds: all but what the raccoon holds. */
      loose: () => coon.food.filter((f) => f !== coon.held),
      item: (f) => coon.item(f),
      eat(c) {
        const i = coon.litter.indexOf(c)
        if (i >= 0) coon.litter.splice(i, 1)
      },
      toss(c, a) {
        this.eat(c)
        coon.crumbs.push({ p: [c.x, c.y, 4], v: [Math.cos(a) * 34, Math.sin(a) * 34, 62], s: c.s * 0.75, c: c.c })
      },
    })
    /** The front section as it comes into the picture. */
    const DOOR = { ...lay(IN, ghost)[0] }
    const aim = () => {
      // out of the picture the headlights come straight on, whatever the bends in the track there
      const far = Math.max(0, IN - car.d),
        h = far ? DOOR : M[0],
        t = M[M.length - 1]
      NT.u_win = on
      const [x, y] = [h.x + h.c * (h.hl + 22 - far), h.y + h.n * (h.hl + 22 - far)]
      NT.u_hb[0] = x
      NT.u_hb[1] = y
      NT.u_hd[0] = h.c
      NT.u_hd[1] = h.n
      NT.u_hb[3] = car.off > 0 || x > W + 20 ? 0 : (0.72 + 1.1 * flash()) * on * ss(-690, -420, x)
      const tx = t.x + t.c * (t.hl + 14),
        ty = t.y + t.n * (t.hl + 14)
      NT.u_tl = tx > -90 && tx < W + 90 && !car.off ? [tx, ty, (0.1 + 0.2 * car.brake) * on, 1] : [0, 0, 0, 0]
      let k = 0
      if (NT.u_hb[3]) {
        const R = coon.rig,
          put = (p, r) => {
            if (k < 10) NT.u_ball.set([p[0], p[1], p[2], r], k++ * 4)
          }
        for (const [b, p, r] of [
          ['hip', [-16, 0, 13], 10],
          ['spine', [-4, 0, 13], 9],
          ['chest', [8, 0, 12], 8],
          ['head', [27, 0, 20], 6.5],
          ['tail1', [-27, 0, 14], 5.5],
          ['tail2', [-34, 0, 14.5], 4.5],
          ['tail3', [-41, 0, 15], 4],
        ])
          put(R.pt(b, p), r * coon.k)
        for (const f of coon.food) if (f.p[2] < 40) put(f.p, f.e.half[1] * 1.1)
      }
      NT.u_nb = k
    }
    const gr = ground(
      E,
      'king',
      FS_CONCRETE(RAIL_KING, '1.7', SURF_KING),
      FS_DAYLIT(RAIL_KING, WIRE_KING),
      () => ({ ...shade(), ...sky?.ground }),
      look.snow && FS_SNOW(LANE_KING),
    )
    const sky =
      look === LOOKS.clear
        ? null
        : weather(E, look, {
            D,
            up,
            top: Z2,
            roof: under,
            sun: sunAt,
            lamp: (x, y) => pool(x, y),
            beam: (x, y) => beam(x, y) * NIGHT.head[1],
            streaks: (m, col, al) => E.mesh(m, ON, { u_mode: 1, u_col: col, u_alpha: al }),
            raccoon: () => coon.g,
            wind,
            beside: offTrack,
          })
    /** The push of air beside and behind a moving streetcar: along with it, and outward. */
    function wind(x, y) {
      if (car.off > 0 || car.v < 20) return null
      for (const m of M) {
        if (!m.seen) continue
        const [lx, ly] = local(m, x, y),
          near = Math.abs(ly) - HW
        if (near > 34 || Math.abs(lx) > m.hl + 26) continue
        const s = ly < 0 ? -1 : 1,
          f = car.v * (near > 0 ? 1 - near / 34 : 1),
          d = m.rev ? -1 : 1,
          [ax, ay] = [f * 0.3 * d + rnd(-60, 60), s * f * (near > 0 ? 0.7 : 1.5)]
        return [ax * m.c - ay * m.n, ax * m.n + ay * m.c]
      }
      return null
    }
    // The arm on its roof: along the section, across it and up, at both ends of each part. Then how thick, and its colour.
    const ARM = [
      [[44, 0, Z2 + 34], [-14, 0, Z2 + 4], 4.4, [0.035, 0.035, 0.04]],
      [[-6, 0, 146], [44, 0, Z2 + 34], 3, [0.035, 0.035, 0.04]],
      [[-8, -26, 146], [-8, 26, 146], 2.2, [0.06, 0.06, 0.065]],
      [[-1, -24, 146], [-1, 24, 146], 2.2, [0.06, 0.06, 0.065]],
    ]
    /** What the arm and its wire are to the sun on the roof: the higher they are, the softer their shadows. */
    const rods = () => {
      const m = M[2],
        on = ([lx, ly, z]) => [m.x + lx * m.c - ly * m.n, m.y + lx * m.n + ly * m.c, z],
        o = m.seen ? ARM.map(([a, b, w]) => [on(a), on(b), w, 0.5 + 0.024 * ((a[2] + b[2]) / 2 - Z2), 0.9]) : []
      for (let x = -160; x < 640; x += 100) o.push([[x, fy(x) - 1, 148], [x + 100, fy(x + 100) - 1, 148], 1.6, 0.6, 0.5])
      return o
    }
    const line = (pts, w, col, al = 1) => E.mesh(ribbon(pts, w), ON, { u_mode: 1, u_col: col, u_alpha: al })
    return {
      car,
      coon,
      flock,
      M,
      beam,
      hover(x, y) {
        coon.watch(x, y)
      },
      drag(x, y) {
        coon.watch(x, y)
        if (!over(x, y)) flock.scare(x, y, 34)
      },
      tap(x, y) {
        if (!car.off && over(x, y)) return clang()
        if (coon.near(x, y)) return coon.startle()
        if (!coon.toss(clamp(x, 26, W - 26), clamp(y, 22, H - 22), free)) return clang()
        coon.watch(x, y)
        if (flock.b.some((b) => b.st === 'walk' && Math.hypot(b.x - x, b.y - y) < 26)) flock.scare(x, y, 70, 0.6)
      },
      /** Go to day (0) or night (1) at once, or let step() ease there. */
      dusk,
      get night() {
        return n
      },
      step(dt) {
        {
          const to = E.dark ? 1 : 0
          if (n !== to) dusk(to > n ? Math.min(1, n + dt / 2.2) : Math.max(0, n - dt / 2.2))
        }
        // what is in the way? the raccoon, if any of it is where a streetcar would be drawn, or as good as
        let stop = Infinity
        const body = coon.shape(),
          along = body.map(([x, y]) => sAt(onTrack(x, y)[0]))
        margin = Math.min(...body.map(([x, y, r]) => beside(x, y)[1] - r))
        coon.out &&= margin < NEAR + 2
        const inWay = coon.out || margin < NEAR
        if (inWay && !car.off) {
          const s = Math.min(...along) - AHEAD
          if (Math.max(...along) > car.d - 24 * BIG) stop = s
          if (s > LINE - 10 && car.d < LINE + 8) stop = Math.min(stop, LINE)
        }
        if (car.off > 0) {
          car.off -= dt
          if (car.off <= 0) {
            car.d = FAR
            car.v = V
            car.off = 0
          }
        } else {
          const left = stop - car.d - 2,
            want = left < 0 ? 0 : Math.min(V, Math.sqrt(2 * 62 * left)),
            was = car.v
          car.go = want > 3 ? (car.go || 0) + dt : 0
          car.v += clamp((car.v < 1 && car.go < 0.9 ? 0 : want) - car.v, -115 * dt, 44 * dt)
          if (car.v < 0.4 && want < 3) car.v = 0
          car.brake += ((car.v < was - 0.02 || car.v === 0 ? 1 : 0) - car.brake) * ease(dt, 9)
          car.d += car.v * dt
          car.held = car.v === 0 ? car.held + dt : 0
          if (car.held > 4.2 && car.d > IN && inWay && coon.st !== 'carry' && coon.st !== 'flee' && coon.st !== 'roam') {
            ring()
            car.held = 0
          }
          if (car.held > 8 && car.d > IN && inWay && coon.st === 'roam') {
            ring()
            car.held = 0
          }
          if (car.d > OUT) car.off = rnd(4, 9)
        }
        const { x, y, v } = coon.g,
          there = coon.st === 'roam' && !coon.idle && !coon.wait && v < 3 && Math.hypot(coon.to[0] - x, coon.to[1] - y) < 11
        if (there && margin < NEAR + 2) {
          // it is across, but its back end is still over the edge: walk on, alongside the rails
          const [side] = beside(x, y)
          coon.to = spot(x + (x < (side > 0 ? 350 : 300) ? 90 : -90), side, side > 0 ? 40 : 31)
          coon.rest = 4.5
        }
        car.lamp = Math.max(0, car.lamp - dt)
        car.right -= dt
        lay(car.d, M)
        coon.step(dt)
        {
          let l = 0
          const n = [1, 5, 9, 13, 17]
          for (const j of n) {
            const p = coon.hip
              ? [coon.hip[0] + Math.cos(coon.hip[2]) * (j - 5) * 2.6 * BIG, coon.hip[1] + Math.sin(coon.hip[2]) * (j - 5) * 2.6 * BIG]
              : coon.sp.p[j]
            l += lightAt(p[0], p[1])
          }
          coon.lit += (l / n.length - coon.lit) * ease(dt, 9)
        }
        // Food on the road: the streetcar rolls over what lies between the rails, and its first wheels crush what lies on one.
        for (const f of coon.food.slice())
          if (f.down && f !== coon.held && !car.off && under(f.p[0], f.p[1])) {
            const [q, d] = onTrack(f.p[0], f.p[1]),
              past = car.d - sAt(q)
            if (past > 110 && past < 300 && Math.abs(Math.abs(d) - 33) < 5 + f.e.half[1]) coon.crush(f)
          }
        for (const f of coon.food) {
          f.lit += (lightAt(f.p[0], f.p[1]) - f.lit) * ease(dt, 9)
          f.glow = spill(f.p[0], f.p[1])
        }
        flock.step(dt)
        sky?.step(dt)
        coon.glow = spill(coon.g.x, coon.g.y)
        lastAt[0] = coon.g.x
        lastAt[1] = coon.g.y
        aim()
      },
      paint: gr.paint,
      dispose() {
        coon.dispose()
        gr.dispose()
        sky?.dispose()
      },
      over() {
        const SUN = D.sun
        coon.S.fresh()
        sky?.low()
        coon.bits()
        // the raccoon and the pigeons shade each other, and neither throws a shadow where the other's already is
        coon.cast()
        coon.S.swap()
        flock.low(coon.S.other(0.1))
        coon.S.swap()
        coon.draw(flock.over(...coon.ball()) ? coon.S.other(0.05) : undefined)
        const side = SUN.map((v) => v * 0.16)
        for (let i = M.length - 1; i >= 0; i--) {
          const m = M[i]
          if (!m.seen) continue
          E.mesh(wall(m), SD[m.kind], { u_bump: 0.2, u_spec: 0.1, u_sunc: side, u_amb: E.def.amb.map((v) => v * 1.25) })
          if (on) E.mesh(wall(m), SG[m.kind], { u_mode: 3, u_emi: 0.95, u_alpha: on })
          if (cab(m)) E.mesh(nose(m), NS, { u_bump: 0.2, u_spec: 0.5, u_sunc: SUN.map((v) => v * (m.rev ? 0.8 : 0.55)) })
          if (on && cab(m)) E.mesh(nose(m), NG, { u_mode: 3, u_emi: m.rev ? 0.5 : 1.7, u_alpha: on })
          E.mesh(roof(m), RF[m.kind], { u_bump: 0.75, u_spec: look.wet ? 1.2 : 0.55, u_snow: look.snow || 0 })
        }
        for (let i = M.length - 1; i > 0; i--) if (M[i].seen || M[i - 1].seen) E.mesh(bell(M[i - 1], M[i]), BL, { u_bump: 0.8, u_spec: 0.25 })
        const skin = M.flatMap((m, i) => [
          ...(m.seen ? [roof(m, tall)] : []),
          // the end that faces away from the sun is dark already
          ...(m.seen && cab(m) && m.c * D.L[0] + m.n * D.L[1] > 0 ? [nose(m, tall)] : []),
          ...(i && (m.seen || M[i - 1].seen) ? [bell(M[i - 1], m, tall)] : []),
        ])
        if (skin.length) flock.roof(pile(skin), rods())
        sky?.roof()
        const lit = flash(),
          pt = []
        // it shows wherever you look: the side lamps flash along its whole length
        if (lit)
          for (const m of M)
            if (m.seen)
              for (const q of [-1, 1]) {
                const [x, y] = wd(m, q * (m.hl - 14), m.rev ? -HW : HW, 62)
                pt.push({ x, y, s: 30, c: [4, 1.7, 0.2, 0.08] }, { x, y, s: 13, c: [4, 1.8, 0.25, 0.5] }, { x, y, s: 5, c: [6, 4, 1.4, 1] })
              }
        for (const m of M)
          if (cab(m) && m.seen)
            for (const q of [-0.68, -0.49, 0.49, 0.68]) {
              const [x, y] = wd(m, m.hl - bow(q) + 24 * Math.sqrt(1 - Math.abs(q) ** 3.4), q * taper(m, m.hl), 34)
              if (m.rev)
                pt.push(...(on ? [{ x, y, s: 30 + 14 * car.brake, c: [7, 0.24, 0.12, (0.012 + 0.03 * car.brake) * on] }] : []), {
                  x,
                  y,
                  s: 4 + 5 * car.brake + 2 * on,
                  c: [1.6 + 3.4 * on, 0.05 + 0.13 * on, 0.03 + 0.07 * on, Math.min(1, 0.35 + 0.5 * on + 0.6 * car.brake)],
                })
              else {
                if (on)
                  pt.push(
                    { x, y, s: 58, c: [9, 8.6, 7.6, 0.007 * on] },
                    { x, y, s: 24, c: [9, 8.6, 7.6, 0.022 * on] },
                    { x, y, s: 11, c: [6, 5.8, 5, 0.14 * on] },
                  )
                pt.push({ x, y, s: 4 + 1.5 * on, c: [1.5 + 2 * on, 1.45 + 1.9 * on, 1.3 + 1.6 * on, 0.9] })
                if (lit) pt.push({ x, y, s: 34, c: [5, 4.7, 4, 0.05] }, { x, y, s: 17, c: [3, 2.85, 2.4, 0.4] }, { x, y, s: 8, c: [5, 4.8, 4.2, 1] })
              }
            }
        E.points(pt)
      },
      top() {
        const m = M[2]
        if (m.seen) {
          for (const [p, q, w, col] of ARM) {
            const [a, b] = [wd(m, ...p), wd(m, ...q)]
            line([a, mix2(a, b), b], w, col)
          }
        }
        // no bird flies above the wires
        flock.high()
        const wire = (o) => {
          const p = []
          for (let x = 640; x >= -120; x -= 20) p.push(up(x, fy(x) + o, 148).slice(0, 2))
          return p
        }
        line(wire(-1), 1.3, [0.03, 0.03, 0.035], 0.9)
        line(wire(-153), 1.3, [0.03, 0.03, 0.035], 0.9)
        sky?.high()
      },
    }
  },
}
/** Meshes one after the other. */
const pile = (list) => {
  const o = new Float32Array(list.reduce((n, m) => n + m.length, 0))
  let n = 0
  for (const m of list) {
    o.set(m, n)
    n += m.length
  }
  return o
}
const mix2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
