// All GLSL. World units are art pixels, y points down, the ground surface is around y = 0.
// Order each frame: SCENE (sky + ground, lit) → SPRITE quads → BLUR (glow) → FINAL (upscale to the screen).

/** Terrain texture: covers x -1024..1024, y -128..896. */
export const TERRAIN = { w: 2048, h: 1024, x: -1024, y: -128 }
export const MAX_LIGHTS = 96
/** How deep the dirt goes before solid rock. */
export const DIRT = 120
/** The one big cave, running the whole width of the world: middle depth and half height. */
export const CAVE = { y: 615, ry: 122 }
/** Middle and half height of the cave at x (same formula as in cave()). */
export const caveAt = (x: number) => ({ mid: CAVE.y + 24 * Math.sin(x * 0.0065 + 0.6), half: CAVE.ry + 20 * Math.sin(x * 0.0112 + 2) })

export const FULL_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0., 1.); }`

const NOISE = `
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p+vec2(57.3,19.1))); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s/.9375; }
`

const CAVES = `
float ground(float x){ float a=x<0.?smoothstep(915.,995.,-x):smoothstep(730.,900.,x);
  return floor(a*(-14.*sin(x*.011+1.)-9.*sin(x*.027+2.3)-3.*sin(x*.071))); }
// Signed distance to the great cave in pixels, negative inside. Lumpy, with stone teeth above and below.
float cave(vec2 p){
  vec2 q=vec2(p.x, p.y-${CAVE.y}.-24.*sin(p.x*.0065+.6));
  float d=abs(q.y)-${CAVE.ry}.-20.*sin(p.x*.0112+2.);
  d+=(fbm(p*.009+vec2(5.,2.))-.5)*95.+(vn(p*.06)-.5)*13.;
  float up=smoothstep(10.,-40.,q.y), dn=smoothstep(10.,50.,q.y);
  float x=p.x+(vn(p*.05+8.)-.5)*9., c=floor(x/23.), t=max(0.,1.-abs(fract(x/23.)-.5)*2.3);
  d+=t*(up*46.*pow(h1(vec2(c,71.)),1.8)+dn*30.*pow(h1(vec2(c,72.)),1.8));
  return d; }
float depth(vec2 p){ return p.y-ground(p.x)+.5+(fbm(p*vec2(.008,.02))-.5)*46.; }
// Small caves: below zero is open air. They start well under the dirt.
float pocket(vec2 p){
  float lim=.335*smoothstep(40.,130.,abs(p.x))*smoothstep(${DIRT+45}.,${DIRT+90}.,depth(p))*(1.-smoothstep(300.,370.,p.y));
  return fbm(p*vec2(.013,.022)+90.)-lim; }
`

// The ground is drawn once, when the game loads, in small steps that each add to the last. One big shader took
// 10 to 40 seconds to compile on Windows; small ones compile side by side in a few.
/** Art pixels per texel of the cave map. */
export const AIR = 4
/** Marks the caves on a small map; render.ts turns it into the distance to the nearest cave. */
export const AIR_FS = `#version 300 es
precision highp float; precision highp int;
out vec4 o;
${NOISE}${CAVES}
void main(){ vec2 p=floor(gl_FragCoord.xy)*${AIR}.+${AIR / 2}.+vec2(${TERRAIN.x}.,${TERRAIN.y}.); o=vec4(cave(p)<4.||pocket(p)<.02?1.:0.,0.,0.,1.); }`

/** Turns the heights into the surface direction + open air mask. */
export const SLOPE_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uH; out vec4 o;
float h(ivec2 i){ vec4 v=texelFetch(uH,clamp(i,ivec2(0),textureSize(uH,0)-1),0); return (v.x*65280.+v.y*255.)/65535.*16.; }
void main(){ ivec2 i=ivec2(gl_FragCoord.xy); vec4 v=texelFetch(uH,i,0);
  if(v.a<.5){ o=vec4(0); return; }
  float a=h(i); vec3 n=normalize(vec3((a-h(i+ivec2(1,0)))*1.6,(a-h(i+ivec2(0,1)))*1.6,1.));
  o=vec4(n.xy*.5+.5, v.z, 1.); }`

/** One step: colour + glow (oCol) and height + mark (oHgt). The mark is "this is dirt" until the last step, then "open air". */
const step = (body: string, last = false) => `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uAir, uC, uH;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oHgt;
${NOISE}${CAVES}
vec3 voro(vec2 p){ vec2 n=floor(p), f=fract(p); float a=9., b=9., id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 o=h2(n+g); float d=length(g+o-f);
    if(d<a){ b=a; a=d; id=h1(n+g+71.7); } else if(d<b) b=d; }
  return vec3(a, b-a, id); }

// Distance to the nearest wandering line, in noise units.
float thread(vec2 q){ float n=vn(q)*.7+vn(q*2.1+9.)*.3; vec2 e=vec2(.05,0.);
  vec2 g=vec2(vn(q+e.xy)*.7+vn((q+e.xy)*2.1+9.)*.3-n, vn(q+e.yx)*.7+vn((q+e.yx)*2.1+9.)*.3-n)/.05;
  return abs(n-.5)/max(length(g),.25); }
// True when a buried thing this size sits whole in the ground, clear of caves, shaft and surface.
bool whole(vec2 c, float R){
  return abs(c.x)>R+15. && c.y-ground(c.x)>R+8. && texelFetch(uAir,clamp((ivec2(c)-ivec2(${TERRAIN.x},${TERRAIN.y}))/${AIR},ivec2(0),ivec2(${TERRAIN.w / AIR - 1},${TERRAIN.h / AIR - 1})),0).x*255.>R; }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 p = vec2(px)+vec2(${TERRAIN.x}.,${TERRAIN.y}.);
  vec4 c0 = texelFetch(uC,px,0), h0 = texelFetch(uH,px,0);
  vec3 col = c0.rgb; float em = c0.a, hgt = (h0.x*65280.+h0.y*255.)/65535.*16., gHollow = 0.; bool dirt = h0.z>.5;
  float d = p.y - ground(p.x) + .5, dd = depth(p), grain = vn(p*.55);
  vec2 w = p + (vec2(vn(p*.035), vn(p*.035+40.))-.5)*16.;
${body}
  float q16 = floor(clamp(hgt/16.,0.,1.)*65535.+.5);
  oCol = vec4(col,em); oHgt = vec4(floor(q16/256.)/255., mod(q16,256.)/255., ${last ? 'gHollow' : 'dirt?1.:0.'}, 1.);
  ${last ? 'if(p.y<ground(p.x)){ oCol=vec4(0); oHgt=vec4(0); }' : ''}
}`

export const GROUND_STEPS = [
  // rock and dirt
  step(`
  em=0.; // nothing drawn yet
  vec3 base; float s; 
  if(dd<${DIRT + 50}.){ base=vec3(.40,.385,.37); s=17.; }
  else if(dd<300.){ base=vec3(.30,.33,.38); s=24.; }
  else if(dd<450.){ base=vec3(.30,.27,.38); s=20.; }
  else if(dd<680.){ base=vec3(.38,.27,.245); s=30.; }
  else { base=vec3(.17,.19,.25); s=38.; }
  vec3 v = voro(w*vec2(1.,1.5)/s);
  float edge = smoothstep(.015,.13,v.y);
  float shade = (.62+.5*v.z)*mix(.42,1.,edge) + (grain-.5)*.2;
  // thin bedding lines, broken up
  if(fract((dd+vn(p*.05)*9.)/13.)<.08 && vn(p*.08+5.)>.5) shade *= .74;
  shade = floor(shade*7.+.5)/7.;
  col = base*shade;
  hgt = edge*(.55+.45*v.z)+grain*.22;

  // dirt: soft clods, roots near the top, loose stones where it meets the rock
  dirt = dd+(v.z-.5)*44.<${DIRT}.;
  if(dirt){
    float cl=fbm(p*.10+30.), fine=vn(p*.9+7.); vec3 k=voro(p/5.5+13.);
    vec3 so=mix(vec3(.43,.315,.215), vec3(.29,.215,.165), smoothstep(0.,${DIRT}.,dd+(cl-.5)*50.));
    float sh=.56+.62*cl+(fine-.5)*.26; hgt=.4+cl*1.3+fine*.3;
    if(k.z>.62 && k.x<.42){ sh*=1.16; hgt+=.35-k.x*.5; } else if(k.y<.09 && cl<.52) sh*=.72;
    sh=floor(sh*8.+.5)/8.;
    col=so*sh; base=mix(so,vec3(.42,.40,.38),.6);
    float rt=thread(p*vec2(.055,.026)+vec2(20.+(vn(p*.08)-.5)*.4,3.))/.04, thin=smoothstep(78.,8.,dd);
    if(thin>0. && vn(p*.03+77.)<.62 && rt<.35+.75*thin){ col=vec3(.56,.44,.31)*(.65+.4*fine); hgt=1.3; }
  }

  // pebbles
  vec3 pb = voro(p/6.5);
  if(pb.z>.955 && pb.x<.36){ col = base*(1.15+.35*pb.z); hgt = 1.3-pb.x*1.5; }

`),
  // the old city's rubble, and ore
  step(`
  // buried slabs of the old city, with rebar
  for(int k=0;k<2;k++){
    vec2 cs=vec2(88.,56.); vec2 q0=p+float(k)*vec2(44.,28.); vec2 id=floor(q0/cs)+float(k)*31.;
    float r=h1(id+3.);
    if(r<.42 && dd<230.){
      vec2 c=(floor(q0/cs)+.5)*cs+(h2(id)-.5)*vec2(30.,18.); float an=(h1(id+9.)-.5)*1.5;
      vec2 q=q0-c; q=vec2(cos(an)*q.x+sin(an)*q.y, -sin(an)*q.x+cos(an)*q.y);
      vec2 hs=vec2(9.+15.*h1(id+4.), 4.+4.*h1(id+5.));
      if(abs(q.x)<hs.x+7. && abs(q.y)<hs.y && p.y-q0.y+c.y-ground(p.x)<150. && whole(p-q0+c,hs.x+3.)){
      float bite = (vn(q*.25+id)-.4)*5.;
      if(abs(q.x)<hs.x-max(bite,0.) && abs(q.y)<hs.y){
        float g=vn(q*.4+id*7.);
        col=vec3(.55,.545,.53)*(.8+.28*g); 
        if(q.y<-hs.y+1.5) col*=1.25; if(q.y>hs.y-1.5) col*=.6;
        if(h1(floor(q/2.)+id)>.93) col*=.55;
        hgt=1.25+g*.2; }
      else if(abs(q.y-1.5)<.6||abs(q.y+2.)<.6){ col=vec3(.50,.27,.16); hgt=1.; } }
    }
  }

  // ore
  float zone = vn(p*.022+9.)*.7+vn(p*.06+3.)*.3;
  // chunky nuggets packed at the heart of a vein, thinning to flecks at its edge
  float rich = smoothstep(.705,.82,zone);
  vec3 o = voro(w/8.);
  if(!dirt && zone>.705){
    float size = .16+.36*rich*(.5+.5*fract(o.z*7.));
    if(o.z>.62-.3*rich && o.x<size){
      float hot = 1.-o.x/size; vec2 fc=floor(p/2.);
      float facet = floor((hot*.7+h1(fc)*.45)*3.)/3.;
      float kd=vn(p*.0075+77.); vec3 hi=kd<.42?vec3(1.,.80,.32):kd<.54?vec3(.62,.82,1.):kd<.66?vec3(.36,.95,.60):vec3(.72,.48,1.);
      col = mix(hi*vec3(.45,.32,.28), hi, facet); em = facet>.6 ? .5 : .12; hgt=1.6-o.x*1.4; }
    else col = mix(col, col*vec3(1.25,.95,.62), rich); }

  // static ore: rare white crystals, only deep down
  float z2 = vn(p*.031+140.);
  if(dd>300. && z2>.86){ vec3 so=voro(w/6.+50.);
    if(so.x<.40 && so.z>.35){ float f=floor((1.-so.x/.40)*3.+h1(floor(p/2.)))/3.; col=mix(vec3(.30,.32,.42),vec3(.92,.97,1.),min(f,1.)); em=f>.6?.7:.1; hgt=1.7-so.x*2.; } }

`),
  // boulders and fossils
  step(`
  // boulders: big round stones of other rock
  for(int k=0;k<2;k++){
    vec2 cs=vec2(132.,104.); vec2 q0=p+float(k)*vec2(66.,52.); vec2 id=floor(q0/cs)+float(k)*57.;
    float r=h1(id+21.);
    if(r<.46){
      vec2 q=q0-(floor(q0/cs)+.5)*cs-(h2(id+6.)-.5)*vec2(44.,34.);
      float R=8.+16.*h1(id+8.)*h1(id+8.)+2.; vec2 e=q*vec2(.8,1.05); float ang=atan(e.y,e.x);
      float rr=length(e)+sin(ang*3.+r*40.)*R*.07+sin(ang*7.+r*90.)*R*.035;
      if(rr<R && whole(p-q,R*1.4)){
        vec3 st = r<.13?vec3(.52,.50,.49): r<.25?vec3(.43,.31,.27): r<.36?vec3(.27,.34,.36): vec3(.36,.32,.42);
        float dome=sqrt(max(0.,1.-rr*rr/(R*R)));
        float ck=abs(vn(q*.16+id*3.)-.5);
        col=st*(.72+.4*dome+.22*(vn(q*.7+id)-.5)); if(ck<.022) col*=.5; if(h1(floor(q)+id)>.94) col*=1.35;
        if(r>.36 && abs(fract(rr*.22+vn(q*.1)*.6)-.5)<.12) col*=1.3; // banded agate
        if(rr>R-1.3) col*=.35;
        hgt=.4+dome*R*.32; em=0.; }
    }
  }
  // fossils: coiled shells
  { vec2 cs=vec2(260.,190.); vec2 id=floor(p/cs); float r=h1(id+33.);
    if(r<.5){ vec2 q=p-(id+.5)*cs-(h2(id+2.)-.5)*vec2(120.,90.); float R=9.+7.*h1(id+5.), l=length(q);
      if(l<R && whole(p-q,R+1.)){ float a=atan(q.y,q.x)/6.2832; float sp=fract(log(l+1.)*1.55-a); bool wall=sp<.22; bool ribs=fract(a*22.+log(l+1.)*2.)<.3;
        col=vec3(.62,.57,.48)*(wall?.42:ribs?.78:1.05); hgt=wall?.5:1.3; em=0.; if(l>R-1.2) col*=.5; } } }
`),
  // caves, surface and shaft
  step(`
  // hollow pockets
  float cv = pocket(p);
  if(cv<0.){ gHollow=1.; col*=.24; em=0.; hgt*=.25; }
  else if(cv<.012 && dd>${DIRT + 60}. && p.y<360.){ col*=1.35; hgt=1.4; }

  // the great cave, wrapped in glowing mycelium
  float dc=cave(p);
  if(dc<60.){
    vec3 sc=mix(vec3(.25,.85,1.),vec3(1.,.25,.85),smoothstep(-420.,460.,p.x+(vn(p*.012)-.5)*260.));
    if(dc<0.){ gHollow=1.; // open air: coloured haze, thicker toward the floor, with far pillars standing in it
      vec2 q=vec2(p.x,p.y-${CAVE.y}.);
      float low=smoothstep(-90.,120.,q.y), hz=.35+.75*low+(fbm(p*vec2(.012,.03)+60.)-.5)*.9;
      for(int k=0;k<2;k++){ float fk=float(k), cw=k==0?74.:118.; float x=p.x+fk*31.+(vn(vec2(p.y*.035,fk*9.+floor(p.x/cw)))-.5)*9.; float c=floor(x/cw);
        float hh=abs(q.y)/${CAVE.ry}., wd=(k==0?.055:.075)*(.6+h1(vec2(c,80.+fk)))*(1.+2.6*hh*hh*hh);
        if(h1(vec2(c,90.+fk))<.6 && abs(fract(x/cw)-.5)<wd) hz*=k==0?.62:.34; }
      hz=floor(max(hz,.0)*7.+h1(p)*.5)/7.;
      col=mix(vec3(.055,.05,.085),sc*.17,.55)*(.25+hz)*smoothstep(0.,7.,-dc+2.); em=.5; hgt=.5; }
    else if(dc<2.5){ col*=1.3; hgt=1.4; em=0.; }
    float reach=20.+36.*vn(p*.025+11.);
    float near=dc<0.?max(0.,1.+dc/11.):max(0.,1.-dc/reach);
    vec2 tp=mat2(.80,.60,-.60,.80)*p+(vec2(vn(p*.07),vn(p*.07+50.))-.5)*14.; // turned and bent, so no thread follows the grid
    float a=thread(tp*.045+3.), b=thread(tp*.10+vec2(41.,7.)), w=0.;
    if(dc>=0.){
      if(dc<1.4+2.4*vn(p*.12)) w=.5+.5*vn(p*.07+5.);                 // the thick cord on the rim
      w=max(w, (1.-smoothstep(.5,1.1,a/.045))*smoothstep(0.,.5,near)); // main threads
      w=max(w, (1.-smoothstep(.4,.9,b/.10))*near*near*.75);            // fine hairs close in
    } else {
      w=(1.-smoothstep(.4,.9,b/.10))*near*near*.55;
      // strands hanging from the roof, a bead of light at the tip
      float cx=floor(p.x/11.), sx=(cx+.2+.6*h1(vec2(cx,61.)))*11.+sin(p.y*.09+cx)*1.6, len=12.+58.*pow(h1(vec2(cx,62.)),2.);
      if(p.y<${CAVE.y}. && h1(vec2(cx,63.))<.62 && -dc<len){
        if(abs(p.x-sx)<.6) w=max(w,.55*(1.-.5*(-dc/len)));
        if(-dc>len-2.5 && abs(p.x-sx)<1.2) w=1.; }
    }
    col=mix(col+sc*.05*near, sc, w); em=max(em*(1.-w), .8*w);
  }

  // ashy grass lip
  float lip = 2.+floor(h1(vec2(floor(p.x/2.),4.))*4.);
  if(d<lip){ col = d<1.2 ? vec3(.60,.62,.58) : vec3(.40,.42,.385)*(.85+.3*h1(p)); hgt=1.; }
  else if(d<lip+2.) col*=.6;

  // drill shaft: cased all the way down, through the great cave and out of sight
  float ax=abs(p.x+.5);
  if(ax<9.){ gHollow=1.; float rib=mod(p.y,12.)<1.5?1.5:1.; col = vec3(.115,.115,.13)*rib; em=0.; hgt=.2+grain*.3; }
  else if(ax<12.){ float m=mod(p.y,24.); em=0.;
    col = vec3(.44,.45,.47)*(ax<10.?.65:1.); if(m<1.) col*=.4; else if(m<4.) col*=1.25; hgt=1.; }
`, true),
]

const LIGHT = `
uniform int uLn; uniform vec4 uLp[${MAX_LIGHTS}]; uniform vec3 uLc[${MAX_LIGHTS}];
vec3 light(vec2 p, vec3 n, vec3 amb){
  vec3 s=amb;
  for(int i=0;i<uLn;i++){ vec2 d=uLp[i].xy-p; float r=uLp[i].z; float q=dot(d,d)/(r*r);
    if(q<1.){ float a=(1.-q); a*=a; vec3 l=normalize(vec3(d,r*.28)); s+=uLc[i]*a*(.25+.95*max(0.,dot(n,l))); } }
  return s; }
float bayer(vec2 p){ ivec2 i=ivec2(p)&3; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[i.y*4+i.x])+.5)/16.; }
// Steps the shading like hand-placed pixels instead of a smooth gradient.
vec3 steps(vec3 c, vec2 p){ float l=max(c.r,max(c.g,c.b))+1e-4; float s=sqrt(l)*18.; float q=floor(s+mix(.5,bayer(p),.55)); q/=18.; return c*(q*q/l); }
`

export const SCENE_FS = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uOrg, uCam; uniform float uT; uniform vec4 uZone; uniform sampler2D uCol, uNrm, uCity0, uCity1, uCity2;
out vec4 o;
${NOISE}${LIGHT}
const vec3 FOG=vec3(.50,.485,.50);
vec4 city(sampler2D t, vec2 p, float f, float base){
  vec2 q=vec2(p.x-uCam.x*(1.-f), p.y-uCam.y*(1.-f)*.6-base)+vec2(512.,360.);
  q=floor(q); if(q.y<0.) return vec4(0); q.y=min(q.y,359.);
  return texelFetch(t, ivec2(int(mod(q.x,float(textureSize(t,0).x))),int(q.y)),0); }
void layer(inout vec3 c, inout float em, vec4 b, vec3 tint, float haze, vec2 p, float seed){
  if(b.a<.5) return;
  em=0.;
  vec3 k = tint*(.55+.9*b.r);
  float h = clamp((p.y+150.)/190.,0.,1.);
  c = mix(k, FOG, clamp(haze+(1.-haze)*h*.72,0.,1.));
  if(b.g>.5){ vec3 w = b.b<.3?vec3(1.,.74,.32):b.b<.6?vec3(.35,.9,1.):vec3(1.,.35,.8);
    float on = step(.22, h1(vec2(b.g*91.+b.b*37., seed+floor(uT*.12+b.g*60.))));
    c=mix(c,w,.8*on*(1.-haze*.65)); em=.42*on*(1.-haze); }
}
void main(){
  vec2 p=floor(gl_FragCoord.xy)+uOrg;
  ivec2 tp=ivec2(p)-ivec2(${TERRAIN.x},${TERRAIN.y});
  if(tp.y>=${TERRAIN.h}) { o=vec4(.01,.01,.015,0.); return; }
  if(tp.y>=0 && tp.x>=0 && tp.x<${TERRAIN.w}){
    vec4 nr=texelFetch(uNrm,tp,0);
    if(nr.a>.5){
      vec4 a=texelFetch(uCol,tp,0); vec2 nx=nr.xy*2.-1.; vec3 n=vec3(nx,sqrt(max(0.,1.-dot(nx,nx))));
      float d=max(0.,p.y);
      float sky=exp(-d/46.);
      vec3 amb=vec3(.82,.80,.86)*sky*(.55+.75*max(0.,-n.y+.35)) + mix(vec3(.30,.31,.38),vec3(.25,.24,.33),clamp(d/420.,0.,1.));
      amb*=.8+.5*(-n.y*.6-n.x*.4);
      // deeper raids: this part of the cave has its own colour
      a.rgb=mix(a.rgb,dot(a.rgb,vec3(.35,.45,.3))*uZone.rgb,uZone.a);
      vec3 c=a.rgb*light(p+.5,n,amb);
      c=mix(c,a.rgb,a.a*.85);
      float pulse=.65+.35*sin(uT*1.4+p.x*.03+p.y*.05);
      o=vec4(steps(c,p)*mix(1.,pulse,smoothstep(.55,.8,a.a)),a.a); return; }
  }
  // sky
  float y=(p.y-uCam.y*.35);
  float g=clamp((y+430.)/430.,0.,1.);
  vec3 c=mix(vec3(.085,.088,.115), vec3(.30,.295,.335), smoothstep(0.,.62,g));
  c=mix(c, FOG*1.04, smoothstep(.5,1.,g));
  float em=0.;
  // stars
  vec2 sp=p-uCam*.98; if(g<.55 && h1(sp)>.9975){ c+=.35*(1.-g*1.8)*(.6+.4*sin(uT*2.+h1(sp+4.)*40.)); }
  // the broken moon: a pale disc cut into slipping bands
  vec2 mc=vec2(uCam.x*.95+74., uCam.y*.9-150.);
  vec2 m=p-floor(mc); float band=floor(m.y/5.);
  float slip = h1(vec2(band,floor(uT*.35)))>.72 ? (h1(vec2(band,9.+floor(uT*5.)))-.5)*16. : 0.;
  slip = floor(slip + (h1(vec2(band,2.))>.8 ? 7.:0.));
  float md=length(vec2(m.x+slip,m.y));
  if(md<44. && mod(m.y,5.)<4.6){ float cr=vn((m+vec2(slip,0.))*.075+8.);
    c=mix(vec3(.93,.90,.86),vec3(.70,.69,.71),step(.52,cr)*.75)*(m.y>26.?.92:1.); em=.17; }
  else c+=vec3(.20,.19,.20)*exp(-max(0.,md-44.)/38.);
  // smog
  float cl=fbm(vec2((p.x-uCam.x*.85)*.006+uT*.006,(p.y-uCam.y*.7)*.022));
  float cm=floor(smoothstep(.46,.78,cl)*4.+bayer(p)*.8)/4.;
  c=mix(c,mix(vec3(.17,.17,.205),FOG*.95,g),cm*.75); em*=1.-cm*.8;
  layer(c,em,city(uCity0,p,.12,6.),vec3(.285,.285,.325),.50,p,1.);
  layer(c,em,city(uCity1,p,.28,10.),vec3(.205,.205,.24),.26,p,2.);
  layer(c,em,city(uCity2,p,.52,16.),vec3(.125,.125,.15),.06,p,3.);
  // lamps and neon hang in the smog
  c+=light(p+.5,vec3(0.,0.,1.),vec3(0.))*.085;
  // low mist drifting in front of the ruins
  float mi=fbm(vec2((p.x-uCam.x*.3)*.011-uT*.012,p.y*.03+uT*.004));
  float mm=smoothstep(-85.,5.,p.y)*smoothstep(.3,.75,mi);
  c=mix(c,FOG,floor(mm*6.+bayer(p))/6.*.6); em*=1.-mm;
  o=vec4(steps(c,p),em);
}`

export const SPRITE_VS = `#version 300 es
layout(location=0) in vec4 aDst; layout(location=1) in vec4 aSrc; layout(location=2) in vec4 aTint; layout(location=3) in vec2 aOpt;
uniform vec2 uOrg, uSize; out vec2 vUv, vP; flat out vec4 vTint; flat out vec2 vOpt;
void main(){ vec2 k=vec2(gl_VertexID&1, gl_VertexID>>1); vP=aDst.xy+k*aDst.zw; vUv=aSrc.xy+k*aSrc.zw; vTint=aTint; vOpt=aOpt;
  gl_Position=vec4((vP-uOrg)/uSize*2.-1.,0.,1.); }`

/** Atlas alpha: 1 = lit by the scene, about .8 = glows on its own, 0 = empty. aOpt = (glow, opacity as dithering). */
export const SPRITE_FS = `#version 300 es
precision highp float; precision highp int;
in vec2 vUv, vP; flat in vec4 vTint; flat in vec2 vOpt; uniform sampler2D uAtlas; out vec4 o;
${LIGHT}
void main(){
  vec4 t=texelFetch(uAtlas,ivec2(vUv),0); if(t.a<.4) discard;
  vec2 p=floor(vP); if(vOpt.y<0.){ if(mod(p.y,2.)<1.) discard; } // hologram: every other line
  else if(vOpt.y<1. && bayer(p)>=vOpt.y) discard;
  float em = t.a<.95 ? 1. : 0.; vec3 c=t.rgb*vTint.rgb;
  if(em<.5 && vOpt.x<=0.){ vec3 amb=mix(vec3(.80,.79,.84),vec3(.34,.34,.40),clamp(p.y/60.,0.,1.));
    c=steps(c*light(p+.5,vec3(0,-.25,.95),amb),p); o=vec4(c,0.); }
  else o=vec4(c, max(vOpt.x, em*vTint.a));
}`

export const BLUR_FS = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uDir, uOut; uniform float uFirst; out vec4 o;
vec3 s(vec2 u){ vec4 t=texture(uTex,u); return uFirst>.5 ? t.rgb*t.a : t.rgb; }
void main(){ vec2 u=gl_FragCoord.xy/uOut; vec3 c=s(u)*.204;
  c+=(s(u+uDir*1.4)+s(u-uDir*1.4))*.304; c+=(s(u+uDir*3.3)+s(u-uDir*3.3))*.094; o=vec4(c,1.); }`

export const FINAL_FS = `#version 300 es
precision highp float; uniform sampler2D uScene,uB1,uB2; uniform vec2 uScreen,uOff,uSize; uniform float uScale; out vec4 o;
void main(){
  vec2 s=vec2(gl_FragCoord.x, uScreen.y-gl_FragCoord.y);
  vec2 t=s/uScale+uOff; vec2 u=t/uSize;
  // crisp pixels at any zoom: only blend across the last screen pixel of each art pixel
  vec2 e=floor(t+.5); vec2 q=(e+clamp((t-e)*uScale,-.5,.5))/uSize;
  vec3 c=texture(uScene,q).rgb;
  c+=texture(uB1,u).rgb*1.05+texture(uB2,u).rgb*1.9;
  vec2 v=s/uScreen-.5; c*=1.-dot(v,v)*.62;
  c=mix(c,c*c*(3.-2.*c),.35);
  o=vec4(c,1.);
}`
