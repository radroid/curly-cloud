import { COMMON, POOL, VS_FULL } from './engine'

// Two daylight scenes on Toronto streetcar track, drawn after photographs: a close-up of crossing rails, and (in king.js) a King Street crosswalk with a Flexity going by.

// ---- track: rails(p) fills A,B (distance to the nearest two rails) and the masks for running head, flangeway and guard strip.
export const RAILS = (k, body) => `
const float K=${k};float A,B,hd,gv,gu;
void R(float t){t/=K;hd=max(hd,smoothstep(2.9,2.1,abs(t+.3)));gv=max(gv,smoothstep(2.1,2.9,t)*smoothstep(7.4,6.5,t));gu=max(gu,smoothstep(6.6,7.4,t)*smoothstep(15.2,14.3,t));float d=max(-3.-t,t-15.);if(d<A){B=A;A=d;}else B=min(B,d);}
void pair(float y,float g){R(y+g);R(g-y);}
void rails(vec2 p){A=B=1e4;hd=gv=gu=0.;${body}}
float steelM(){return max(max(hd,gu),smoothstep(8.,1.,B))*(1.-gv);}`
export const FS_CONCRETE = (rails, S, extra) =>
  COMMON +
  rails +
  `
in vec2 v_uv;out vec4 o;
vec3 stone(vec2 p,float s){vec2 q=p/s,i=floor(q),f=fract(q);float a=9.;vec2 id=i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=h2(i+g);float d=length((g+.15+.7*r-f)*vec2(1.,1.1+.5*r.x));if(d<a){a=d;id=i+g;}}return vec3(a,h1(id+3.),h1(id+8.7));}
float dip(vec2 q,vec2 c,vec2 r,float s){float d=length((q-c)/r)+(fbm(q*.035+s)-.47)*1.15+(vn(q*.14+s)-.5)*.16;return 1.-smoothstep(.25,1.15,d);}
float ln(float d,float w){return 1.-smoothstep(w*.45,w,abs(d));}
float scuff(vec2 q,vec2 r,float s){return (1.-smoothstep(.55,1.,length(q/r)+(vn(q*.16+s)-.5)*.7))*smoothstep(.3,.55,vn(q*vec2(.12,.9)+s));}
vec3 c;float h;
${extra}
void main(){vec2 p=wp(v_uv);const float S=${S};vec2 z=p*S;rails(p);
 float mt=fbm(p*.013+11.),fi=fbm(p*.06+3.);
 c=vec3(.268,.262,.246)*(.58+.78*mt)*(.9+.2*fi)*(.9+.2*vn(z*1.9));
 vec3 g=stone(z+31.,1.9),g2=stone(z+7.,3.4);
 c=mix(c,mix(vec3(.13,.125,.12),vec3(.58,.56,.51),g.z*g.z),(1.-smoothstep(.16,.42,g.x))*step(.36,g.y)*.62);c=mix(c,mix(vec3(.17,.16,.15),vec3(.6,.57,.52),g2.z*g2.z),(1.-smoothstep(.12,.34,g2.x))*step(.66,g2.y)*.6);
 c=mix(c,c*vec3(.62,.6,.58),smoothstep(.55,.8,fbm(p*.03+31.))*.5);
 h=.5+.012*(mt-.5)+.007*vn(z*1.6)+.006*(1.-g.x)*step(.42,g.y);
 surface(p);
 // the pour stops short of the steel: a ragged black gap, then a paler chipped lip
 float n=vn(z*.42)*2.6+vn(z*1.3)*1.2-1.6,e=A+n*.8,off=smoothstep(0.,.5,A);
 c=mix(c,c*1.42+.03,smoothstep(1.4,2.8,e)*(1.-smoothstep(4.,11.,e+2.*vn(z*.2)))*.75*off);
 c=mix(c,vec3(.03,.028,.027),(1.-smoothstep(.9,1.9,e))*off);h-=.05*(1.-smoothstep(1.,2.4,e))*off;
 c*=1.-.2*exp(-max(A-8.,0.)/16.)*smoothstep(.35,.7,vn(p*.05+4.));
 // steel
 float br=vn(vec2(A*3.1,B*.02+p.x*.03+p.y*.03)),pl=smoothstep(8.,1.,B),st=max(max(hd,gu),pl);
 vec3 sc=mix(vec3(.075,.08,.09),vec3(.125,.135,.155),br);sc=mix(sc,vec3(.13,.09,.065),smoothstep(.55,.85,fbm(p*.09+8.))*.45);sc=mix(sc,mix(vec3(.19,.19,.195),vec3(.4,.4,.41),br),hd);
 c=mix(c,sc,st);h=mix(h,.5+.02*hd,st);
 float gm=gv*(1.-0.*pl);vec3 gc=mix(vec3(.014,.013,.013),vec3(.07,.055,.04),smoothstep(.55,.8,fbm(z*.12))*.7);c=mix(c,gc,gm);h=mix(h,.44,gm);
 o=vec4(sqrt(max(c,0.)),h);}`

export const FS_DAYLIT = (rails, extra) =>
  COMMON +
  rails +
  POOL +
  `
in vec2 v_uv;out vec4 o;uniform sampler2D u_bed,u_sim;uniform float u_t;uniform vec3 u_amb,u_sunc,u_L;uniform vec4 u_car[5];uniform vec3 u_ce;uniform int u_nc;
${extra}
uniform vec4 u_hb,u_ball[10],u_tl;uniform vec2 u_hd;uniform vec3 u_hc,u_wc;uniform int u_nb;uniform float u_win,u_wet,u_snow;uniform sampler2D u_trod;
/** One headlight on the road, less whatever the animal and its food keep off it. */
float head(vec2 p,float k){vec2 n=vec2(-u_hd.y,u_hd.x),r=p-u_hb.xy;float f=dot(r,u_hd),q=(dot(r,n)-k*30.)/(f*.25+8.);if(f<=0.||q*q>7.)return 0.;float b=u_hb.w*exp(-q*q)*smoothstep(-4.,24.,f)/(1.+f*f/36000.);
 vec3 A=vec3(u_hb.xy+n*k*30.,u_hb.z),D=vec3(p,0.)-A;float l=dot(D,D),o=1.;for(int i=0;i<10;i++){if(i>=u_nb)break;vec3 c=u_ball[i].xyz-A;float t=clamp(dot(c,D)/l,0.,1.);if(t>.995)continue;float s=1.+.35*(1.-t);o*=smoothstep(u_ball[i].w*.55,u_ball[i].w*1.15*s,length(c-D*t));}return b*o;}
vec3 sky(vec2 e){float cl=smoothstep(.42,.72,fbm(e*.0075+vec2(u_t*.006,2.)));vec3 c=mix(vec3(.2,.38,.74),vec3(.92,.93,.95),cl);c=mix(c,vec3(.4,.43,.47)*(.35+cl),u_wet);return mix(c,vec3(.011,.015,.03)*(1.+u_wet),u_nt)*(1.-.75*wire(e+60.));}
/** How deep the snow lies, 0 to 1: thin where people cross and wheels run, none on the rails, and trodden down by paws. */
float trod(vec2 p){return texture(u_trod,uvOf(p)).r;}
float lies(vec2 p){float y=lane(p),n=vn(p*.12)-.5,a=abs(abs(y)-33.)+5.*n,b=abs(abs(y+150.)-33.)+5.*n,rail=min(smoothstep(4.,17.,a),smoothstep(4.,17.,b));
 float walk=smoothstep(296.,322.,p.x+.28*y+16.*n)*(1.-smoothstep(424.,452.,p.x+.28*y+16.*n));
 return clamp((fbm(p*.019+3.)*1.05+.24*fbm(p*.14)+.16*fbm(p*.6)-.19-.2*walk)*mix(.25,1.,rail),0.,1.);}

float Bh(vec2 p){return texture(u_bed,uvOf(p)).a;}float S(vec2 p){return texture(u_sim,uvOf(p)).r;}
float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){vec2 p=wp(v_uv);float e=.55;vec4 b=texture(u_bed,uvOf(p));rails(p);float steel=steelM();
 vec2 gh=vec2(Bh(p+vec2(e,0))-Bh(p-vec2(e,0)),Bh(p+vec2(0,e))-Bh(p-vec2(0,e)))/(2.*e);
 vec2 gs=vec2(S(p+vec2(2,0))-S(p-vec2(2,0)),S(p+vec2(0,2))-S(p-vec2(0,2)))*.25+.004*vec2(sin(p.x*.16+p.y*.07+u_t*1.3),sin(p.y*.19-p.x*.05-u_t*1.1));
 float dep=.418-b.a,w=smoothstep(.0,.022,dep),damp=smoothstep(-.05,.0,dep),cov=0.,film=0.,rim=0.;
 if(u_wet>0.){float q=fbm(p*.0105+vec2(4.,9.))+.05*vn(p*.09)+.03*vn(p*.35)-.2*steel;float pud=smoothstep(.525,.555,q);film=u_wet;rim=pud*(1.-smoothstep(.555,.6,q))*u_wet;w=max(w,pud*u_wet);w=max(w,gv*u_wet*.8);damp=max(damp,u_wet);}
 if(u_snow>0.){cov=smoothstep(.3,.56,lies(p))*(1.-gv)*(1.-.8*steel)*u_snow;cov*=1.-.72*trod(p);w*=1.-cov;}
 vec3 al=b.rgb*b.rgb;if(w>0.){vec3 r=texture(u_bed,uvOf(p+gs*13.)).rgb;al=mix(al,r*r*.6*exp(-max(dep,0.)*vec3(5.,3.6,3.)),w);}al*=mix(1.,.55,damp*(1.-w))*mix(1.,.82,film)*(1.-.45*rim);
 if(u_snow>0.){float d=.7,tx=trod(p+vec2(d,0.))-trod(p-vec2(d,0.)),ty=trod(p+vec2(0.,d))-trod(p-vec2(0.,d));vec3 sn=vec3(.72,.76,.84)*(.84+.2*fbm(p*.11))*(.95+.08*vn(p*1.7));al=mix(al*mix(1.,.62,u_snow),sn*(1.-.35*trod(p)),cov);steel*=1.-.6*cov;
  vec2 g2=vec2(lies(p+vec2(1.5,0.))-lies(p-vec2(1.5,0.)),lies(p+vec2(0.,1.5))-lies(p-vec2(0.,1.5)));gh=mix(gh,g2*.16*(1.-cov*.6)-vec2(tx,ty)*.05+.01*(vec2(vn(p*.9),vn(p*.9+7.))-.5),smoothstep(0.,.4,cov));}
 vec3 n=normalize(vec3(-gh*mix(15.,2.,steel),1.)),nw=normalize(vec3(-gs*2.2,1.));n=normalize(mix(n,nw,w));vec3 L=normalize(u_L);
 vec2 off=-L.xy/L.z;float sh=1.-.62*wire(p),ao=1.,wg=0.;
 for(int i=0;i<5;i++){if(i>=u_nc)break;float cs=cos(u_car[i].z),sn=sin(u_car[i].z);vec2 q=p-u_car[i].xy,be=vec2(u_car[i].w,u_ce.y);float bx=1e4;vec2 l=vec2(q.x*cs+q.y*sn,-q.x*sn+q.y*cs);ao*=mix(.2,1.,smoothstep(-8.,26.,rb(l,be,16.)));if(u_win>0.){float ds=max(abs(l.y)-u_ce.y,0.);wg+=smoothstep(12.+ds*.4,-14.-ds*.4,abs(l.x)-be.x+18.)*mix(.8+.3*cos(l.x*.093+u_car[i].w),.8,smoothstep(0.,46.,ds))*exp(-ds/38.)*smoothstep(-6.,8.,ds);}
  for(int k=0;k<=5;k++){vec2 r=q-off*u_ce.z*float(k)/5.;bx=min(bx,rb(vec2(r.x*cs+r.y*sn,-r.x*sn+r.y*cs),be,16.));}sh*=smoothstep(-2.5,4.5,bx);}sh*=pool(p);float hl=0.;if(u_hb.w>0.)hl=head(p,-1.)+head(p,1.);vec3 ex=u_hc*hl*(.55+.45*n.z)+u_wc*u_win*wg*n.z;if(u_tl.w>0.){vec2 d=p-u_tl.xy;ex+=vec3(.9,.035,.02)*u_tl.w*u_tl.z/(1.+dot(d,d)/2600.);}
 float foc=clamp(1.+(S(p+vec2(3,0))+S(p-vec2(3,0))+S(p+vec2(0,3))+S(p-vec2(0,3))-4.*S(p))*-1.6,.4,2.2);
 vec3 c=al*(u_amb*(.62+.45*n.z)*ao+ex+u_sunc*max(dot(n,L),0.)*sh*mix(1.,foc,w*.7));c+=steel*(.3+.7*hd)*ex*(.1+.25*vn(vec2(A*2.,p.x*.021+p.y*.013)));
 vec3 hv=normalize(L+vec3(0,0,1.));float ph=max(dot(n,hv),0.);
 c+=steel*(sky(p*1.4+n.xy*60.)*.10*ao+u_sunc*sh*(.04+.12*hd)*(.4+.9*vn(vec2(A*2.,p.x*.021+p.y*.013)))*pow(ph,3.));
 c+=u_sunc*sh*.035*pow(ph,10.)*(1.-steel)*(1.-w);
 float tilt=clamp(1.+dot(gs,vec2(.62,.78))*9.,.15,3.);
 c+=sky(p+nw.xy*95.)*w*mix(.34,.2*tilt*(1.-.6*rim),film)*mix(.6,1.,ao)+u_sunc*sh*w*.9*pow(max(dot(nw,normalize(L+vec3(.0,.0,1.02))),0.),260.);
 // rain: a film of water over the concrete that catches the lamp, the headlights and a little sky
 if(film>0.){float dry=film*(1.-w)*(1.-steel*.5);float lp=u_nt*pool(p),gr=.3+.9*vn(p*vec2(.9,1.6));c+=dry*(sky(p+n.xy*40.)*.045+u_sunc*sh*lp*lp*.3*pow(ph,5.)*gr+ex*.16*pow(ph,2.)*gr);c+=w*film*(ex*.5*tilt+u_sunc*sh*lp*.34*tilt*tilt);}
 c+=u_sunc*.05*(1.-smoothstep(.0,.007,abs(dep-.006)))*(.4+.6*vn(p*.2))*(1.-u_snow);
 o=vec4(c,1);}`

/** Bed + daylight ground for a scene; returns { paint, dispose }. */
export function ground(E, name, bedFS, litFS, vals) {
  const bed = E.target(1800, 1200, true)
  bed.world = true
  E.full(E.prog('bed' + name, VS_FULL, bedFS), {}, bed)
  E.mips(bed)
  const none = new Float32Array(20)
  return {
    paint: (fb) =>
      E.full(
        E.prog('lit' + name, VS_FULL, litFS),
        {
          u_bed: bed.t,
          u_sim: E.a.t,
          u_t: E.t,
          u_amb: E.def.amb,
          u_sunc: E.def.sun,
          u_L: E.def.L,
          u_car: none,
          u_ce: [0, 0, 0],
          u_nc: 0,
          u_wet: 0,
          u_snow: 0,
          u_trod: E.a.t,
          ...E.def.night,
          ...vals?.(),
        },
        fb,
      ),
    dispose: () => E.free(bed),
  }
}
/** Night on the same street: a lamp where the sun was, so every shadow keeps its direction, and a little blue from the sky. */
export const NIGHT = {
  amb: [0.029, 0.043, 0.084],
  lamp: [0.9, 0.62, 0.35],
  ex: 1.12,
  gnd: [0.09, 0.07, 0.05],
  fill: 1.7,
  pools: [
    [340, 162, 172, 1],
    [-14, 336, 120, 0.45],
    [30, -70, 110, 0.3],
  ],
  head: [1.02, 1, 0.92],
  win: [0.4, 0.36, 0.27],
}
export const DAY = { L: [-0.45, -0.52, 0.73], amb: [0.27, 0.33, 0.44], sun: [1.2, 1.06, 0.84], ex: 0.95 }

/** Crumbs knocked loose: they fly, land, and lie there a while. */
export const CRUMB = [
  [0.62, 0.38, 0.16],
  [0.72, 0.42, 0.12],
  [0.6, 0.42, 0.2],
  [0.6, 0.36, 0.13],
]
