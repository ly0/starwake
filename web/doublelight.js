// Apparent angular sky on the flight camera. Camera bearings are fixed in
// the system frame. Only the stellar surface and the companion streams move.
import * as T from 'three'
import { seaAtlas, reachKind } from './reach.js'

export function secondaryLight() {
  const u = { skyTwin: { value: new T.Vector4() }, twinDisc: { value: new T.Vector3() } }
  let last = null
  function frame(id, grid, t, mode, still) {
    const source = !mode.instrument && reachKind(grid) !== 11 && seaAtlas(id, grid)?.luminary
    if (!source) {
      u.skyTwin.value.w = 0
      last = null
      return
    }
    const { yaw, latitude, effect, angular, magnitude } = source
    if (last !== source) {
      const r = Math.cos(latitude)
      u.skyTwin.value.set(Math.sin(yaw) * r, Math.sin(latitude), -Math.cos(yaw) * r, effect)
      last = source
    }
    u.twinDisc.value.set(angular, magnitude * 0.01, still ? 0 : t % 6000)
  }
  return { u, frame }
}
export const twins = `
uniform vec4 skyTwin;
uniform vec3 twinDisc;
float twHash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1379,.1597,.1391));
  a+=dot(a,a.zyx+39.31);
  return fract((a.x+a.y)*a.z);
}
float twCell(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(twHash(i),twHash(i+vec2(1,0)),u.x),
            mix(twHash(i+vec2(0,1)),twHash(i+vec2(1,1)),u.x),u.y);
}
float twCloud(vec2 p){
 float n=.0,h=.54;
 mat2 r=mat2(1.58,-1.47,1.47,1.58);
 for(int j=0;j<4;j++){
    n+=h*twCell(p); p=r*p+11.3;h*=.48;
 }
 return n;
}
mat2 twRotate(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float twRing(float x,float w){return exp2(-abs(x)*w);}
float twFold(float x){return abs(fract(x+.5)-.5);}
vec3 twSource(vec2 x,float t,vec3 warm,vec3 bright){
 float r=length(x);
 float rim=twRing(r-1.,22.);
 vec3 fire=warm*(.105/(.1+r*r)+.45*rim+.63*exp(-max(.0,r-1.)*4.));
 if(r<1.6){
    float axis=sqrt(max(.0,1.-r*r));
    float n=twCloud(13.*x+vec2(t*.062,axis*4.));
    float f=twCloud(21.*x+vec2(n+.1*t,axis*7.6));
    float w=.74+.37*axis+.48*(n-.43)+.39*(f-.4);
    fire=mix(fire,mix(warm,bright,clamp(w-.33,.0,1.))*w,1.-smoothstep(.985,1.014,r));
    fire+=warm*(.16+.63*n)*twRing(r-1.02,7.+f*11.);
 }
 return fire;
}
vec3 twinSky(vec3 base,vec3 d){
 if(skyTwin.w<.5)return base;
 float b=dot(skyTwin.xyz,d);
 if(b<.84)return base;
 vec3 right=normalize(cross(skyTwin.xyz,vec3(0,1,0)));
 vec3 up=normalize(cross(right,skyTwin.xyz));
 vec2 px=vec2(dot(d,right),dot(d,up))/max(.001,twinDisc.x);
 float kind=skyTwin.w,t=twinDisc.z,r=length(px),ang=atan(px.y,px.x+.000001);
 float vis=smoothstep(.84,.94,b)*(.82+.18*twinDisc.y);
 vec3 light=vec3(0);
 vec2 p=twRotate(-.31)*px;
 const vec3 orange=vec3(1.,.4,.108);
 const vec3 ice=vec3(.48,.79,1.);
 const vec3 ruby=vec3(1.,.16,.076);
 const vec3 mint=vec3(.12,.82,.84);
 const vec3 violet=vec3(.53,.31,1.);
 float haze=exp(-r*.78);
 if(kind<1.5){
  // Polar beams precess through a cold torus of corrugated wind.
  p=twRotate(.103*sin(.32*t))*p;
  float h=abs(p.y),w=abs(p.x);
  float rho=length(p*vec2(.89,2.8));
  float torus=twRing(rho-1.03,4.4)*(.28+.72*twCell(vec2(rho*27.,ang*3.-.33*t)));
  float band=.68+.32*cos(27.*h-4.*t);
  float jet=exp2(-w*19./(.27+h*.61))*(.54+band)*exp(-h*.62);
  float cusp=twRing(w-.1*h,23.)*haze*band;
  light=ice*(jet+cusp*.5+.87*torus+.088/(.03+r*r))+violet*(.28*haze+torus*.55);
  light+=vec3(.4,.81,1.)*twRing(w,155.)*exp(-h*.7);
  light+=vec3(.38,.54,.92)*twRing(px.y,160.)*exp(-abs(px.x)*1.2);
 }else if(kind<2.5){
  // Thermal ring, upper and lower deflected paths and a dark central shadow.
  p=twRotate(.08)*px;
  float iso=p.y*.91+.018;
  float disk=length(vec2(p.x,5.45*iso));
  float bend=sqrt(max(0.,1.54-p.x*p.x));
  float upper=length(vec2(p.x,(iso-.69*bend)*2.64));
  float under=length(vec2(p.x,(iso+.54*bend)*3.77));
  float adv=atan(p.y*3.4,p.x+.00001);
  float flow=twCloud(vec2(disk*8.8,adv*1.22-t*.18));
  float curl=twCloud(vec2(upper*10.9+1.,p.x*1.46-t*.26));
  float blue=.5+.5*tanh(p.x*1.32);
  float horizon=smoothstep(.575,.615,r);
  vec3 tint=mix(vec3(.83,.23,.068),vec3(.96,.82,.58),blue);
  float arc=twRing(upper-1.18,9.)*smoothstep(.16,.71,iso)*(1.-smoothstep(.92,1.21,abs(p.x)));
  arc+=twRing(under-1.11,10.)*smoothstep(.17,.5,-iso)*.38;
  float bar=twRing(disk-1.18,2.28)*smoothstep(.6,1.16,disk);
  float glare=twRing(r-.635,87.);
  light=tint*(.29+.81*blue)*((1.+2.*flow)*bar+(1.+1.37*curl)*arc+.9*glare);
  light+=vec3(.66,.81,1.)*(.14*twRing(r-.713,22.)+.13*haze)*horizon;
  light+=orange*.48*twRing(p.y,90.)*haze;
  float shade=1.-horizon;
  base*=max(.025,1.-shade*.98-.52*twRing(r-.97,2.1));
  light*=max(horizon,smoothstep(.30,.62,disk)*step(iso,.0)*.81);
 }else if(kind<3.5){
  // Tied magnetic loops on a compact primary.
  float twist=ang+r*.91-.16*t;
  float f=twCloud(px*3.+sin(ang*2.+.13*t));
  float rib=twFold(1.27324*twist+.143*f);
  float swell=.7+.35*cos(3.*ang-t*.3)+.38*f;
  light=violet*.34*haze+mix(ruby,ice,.53+.43*sin(twist))*(.5+.9*f)*twRing(rib,13.)*haze;
  light+=ice*twRing(r-.93*swell,14.)*(.32+.38*f);
  light+=mix(vec3(.24,.53,1.),ice,smoothstep(.0,.23,r))*(.059/(.013+r*r));
  light+=ice*twRing(px.y,95.)*haze*.6;
 }else if(kind<4.5){
  // A hot dwarf accretes from a secondary via the inner saddle.
  vec2 a=p+vec2(.91,.0),b1=p-vec2(.95,.0);
  float rho=length(b1*vec2(.85,1.90)),phi=atan(b1.y,b1.x+.00001);
  float disk=twRing(rho-.43,6.)*(.6+twCell(vec2(rho*49.,phi-.57*t)));
  float q=clamp((p.x+.91)/1.86,0.,1.);
  float vein=twRing(p.y-.33*sin(3.14159*q),12.+16.*q)*sin(3.14159*q);
  float knot=twCell(p*23.-vec2(.6*t,.11*t));
  light=twSource(a/.58,t,orange,vec3(1.,.91,.72))+.77*twSource(b1/.154,t,ice,vec3(.85,.91,1.));
  light+=mix(orange,ice,q)*vein*(.53+knot)+ice*disk*.82+violet*haze*.14;
  light+=ice*twRing(b1.y,66.)*exp(-length(b1)*1.43)*.44;
 }else if(kind<5.5){
  vec2 a=p*.94;
  float n=twCloud(2.62*a+vec2(t*.054,0.));
  float radial=twCloud(9.4*normalize(a+.00001)+r*2.3-t*.058);
  float arc=twRing(length(a)-1.-.28*n,15.)*smoothstep(.31,.68,radial);
  float haze0=twRing(length(a)-1.,2.9)*max(.0,radial-.12);
  light=twSource(a,t,vec3(.78,.131,.062),vec3(1.,.75,.34));
  light+=orange*(.52*haze0+.6*arc)+ruby*(.34*haze+.41*arc);
 }else{
  float f=twCloud(twRotate(.3*t)*p*(1.3+.5*r));
  float x=ang*.47746+1.26*sqrt(r)-.09*t;
  float ribbon=twFold(x+f*.23);
  float bend=twFold(x-.19);
  float a=twRing(ribbon,9.)+.4*twRing(bend,19.);
  light=mix(violet,mint,f)*(.47+1.36*f)*haze*a;
  light+=twSource(p/.30,t,ice,vec3(1.))*1.255+.34*violet*haze;
  light+=ice*twRing(px.y,110.)*haze*.49;
 }
 return base+vis*light;
}
`
