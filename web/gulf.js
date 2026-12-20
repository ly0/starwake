// A mouth is a volume in local space. Each camera ray has its own
// impact parameter, bending angle and sample on the opposite sky. The
// star field remains fixed in space when the player turns the camera.
import * as T from 'three'
import { skyTexture } from './skytexture.js'

const ball = new T.SphereGeometry(1.74, 64, 48)
const surface = `
 varying vec3 relative;
 varying vec3 origin;
 void main(){
   vec4 p=modelMatrix*vec4(position,1.);
   float r=max(.00001,length(modelMatrix[0].xyz));
   relative=(p.xyz-cameraPosition)/r;
   origin=(cameraPosition-modelMatrix[3].xyz)/r;
   gl_Position=projectionMatrix*viewMatrix*p;
 }
`
const field = `
 varying vec3 relative;
 varying vec3 origin;
 uniform float clock,phase;
 uniform vec3 color;
 uniform sampler2D fog;
 float hash3(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.zyx+31.32);
    return fract((p.x+p.y)*p.z);
 }
 float specks(vec3 p,float res){
    vec3 a=p*res;
    float key=hash3(floor(a));
    vec3 q=fract(a)-.5;
    return smoothstep(.968,1.,key)*exp(-dot(q,q)*34.)*2.8;
 }
 vec2 latitude(vec3 ray){
   return vec2(.5+atan(ray.x,ray.z)*.159154943,.5+asin(clamp(ray.y,-1.,1.))*.31830989);
 }
 mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 vec3 screenDust(vec3 n,float t){
   vec2 uv=latitude(n);
   vec3 v=texture2D(fog,uv*vec2(1.3,.75)+vec2(.02*t,.22)).rgb;
   return v;
 }
`
const throat =
  field +
  `
 uniform sampler2D farSky,nearSky;
 uniform vec2 state;
 uniform float front;
 vec3 otherSide(vec3 n){
   vec3 d=n;d.xz*=turn(phase);d.xy*=turn(phase*.32);
   vec2 coord=latitude(d);
   vec2 tile=vec2(.5)+.45*vec2(sin(coord.x*6.283),sin((coord.y-.5)*3.1416));
   vec3 k=texture2D(farSky,tile).rgb;
   vec3 foglight=screenDust(d.yzx,0.);
   vec3 stars=vec3(.68,.9,1.)*(specks(d,39.)+.75*specks(d,92.));
   return pow(max(vec3(.01),k+.27*foglight),vec3(1.84))*(.36+1.03*color)+stars;
 }
 void main(){
   vec3 v=normalize(relative);
   float s=-dot(v,origin);
   vec3 axis=normalize(-origin+vec3(1e-6));
   vec3 side=origin+s*v;
   float r=length(side);
   if(r>=1.73||s<0.)discard;
   vec3 radial=side/max(.00001,r);
   float t=clock*(.18+.24*state.y);
   float flutter=.009*sin(t*4.33+phase)+.011*state.y*sin(7.5*t+1.83);
   float core=(.752-.132*state.x)*(1.+flutter);
   float impact=r/core;
   float x=impact-1.;
   float bend=clamp(-log(max(.0017,abs(x))),0.,6.);
   // The apparent rim is the unstable circular ray. Neighbouring rays
   // sample very different parts of both skies. Limit mip blur there.
   float a=min(6.2,.47*bend+impact*.41);
   vec3 leaving=normalize(v*cos(a)+radial*sin(a));
   vec3 farLight=otherSide(leaving);
   float angle=.363/(.065+max(0.,x))*(1.-smoothstep(.7,1.74,r));
   vec3 returning=normalize(v*cos(angle)-radial*sin(angle));
   vec2 xy=latitude(returning.zxy);
   vec3 light=texture2D(nearSky,.5+.401*sin(vec2(6.283,3.1415)*(xy-.5))).rgb;
   vec3 back=light*light*(.53+.21*color)+vec3(.006,.009,.018);
   back+=.7*screenDust(returning,0.)*screenDust(returning,0.);
   back+=vec3(.94,.8,.68)*specks(returning,57.);
   vec3 col=mix(farLight,back,smoothstep(-.009,.009,x));
   vec3 pole=normalize(vec3(.29,.9,.172));
   vec3 east=normalize(cross(axis,abs(dot(axis,pole))>.992?vec3(.73,.22,.68):pole));
   float theta=atan(dot(radial,east),dot(radial,cross(east,axis)));
   float u=theta*.15915494+.5;
   float wave=dot(radial,normalize(vec3(.1,.72,.46)));
   vec3 dye=mix(color,vec3(1.32,.28,.066),min(.84,state.x*.31+state.y*.094));
   float luma=.48+.41*sin(theta*1.91-x*4.+phase)+.27*cos(theta*3.-t);
   vec2 swirl=vec2(u-.034*t+.12*x,.52+.5*x+.065*cos(3.*theta+.43*t));
   vec3 jet=texture2D(fog,swirl).rgb;
   vec3 sparks=texture2D(fog,vec2(u*3.+.071*t+x*.32,.36+.34*x+.11*sin(theta*4.-t))).rgb;
   float thin=1./(1.+abs(x)*132.);
   float veil=exp(-abs(x)*4.55);
   float ripple=x-.051-.007*sin(theta*3.+.77*t)-.014*jet.g;
   vec3 lines=.8*vec3(.89,.94,1.)*thin+.84*dye*exp(-abs(ripple)*124.);
   float ray=.018*exp(-abs(x)*1.73)*(.28+abs(wave))*(1.+jet.b*3.);
   lines+=dye*ray*max(0.,sin(51.*x-1.1*t+5.*jet.g));
   col*=1.-.47*exp(-abs(x-.131)*9.3);
   col+=(lines*(.67+.45*luma+1.35*jet.g)
         +dye*veil*(.049+.83*jet+.57*sparks)*(.38+luma)*(.51+.64*wave*wave));
   // A short shell around the public throat. Its phase contains no
   // information about the vessel, its direction or its exit bearing.
   if(front>=0.) {
     float ridge=x-(.023+.58*front*(2.-front));
     float shell=exp(-59.*abs(ridge))+.21*exp(-33.*abs(ridge+.104));
     col+=shell*(.56*vec3(.5,.9,1.2)+.4*dye)*(1.-front*front);
   }
   float occlusion=(1.-smoothstep(.86,1.7,r))*smoothstep(.46,1.34,length(origin));
   float opacity=mix(.9,1.,veil)*occlusion;
   opacity*=1.-smoothstep(.008,.92,x);
   gl_FragColor=vec4(max(vec3(.0003),col),opacity);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const colours = [
  0xedbc9b, 0x76f9f0, 0x89bfff, 0xd4a7fe, 0xffba71, 0xf48563, 0xd85af9, 0xffd89c, 0xff7e42, 0x86bbfa,
  0xe189fa, 0xedc8a1, 0x84f4cf, 0xb2fcff,
]
const clouds = [
  'vela',
  'atoll',
  'aurora',
  'orchid',
  'cirrus',
  'afterlight',
  'spire',
  'goldrush',
  'nocturne',
  'umbra',
  'winterfire',
  'serica',
  'leeway',
  'sidereal',
]
export function tunnelLens(e) {
  const g = new T.Group(),
    c = e.variant || 0
  const u = {
    clock: { value: 0 },
    phase: { value: 1.48 * c },
    color: { value: new T.Color(colours[c] || 0x89bffc) },
    state: { value: new T.Vector2() },
    front: { value: -1 },
    nearSky: { value: skyTexture('nocturne') },
    farSky: { value: skyTexture(clouds[c] || 'vela') },
    fog: { value: skyTexture('intertide', true) },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: surface,
    fragmentShader: throat,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
  })
  const a = new T.Mesh(ball, material)
  a.renderOrder = 1
  g.add(a)
  let displaced = false,
    origin = null
  g.userData.read = (entity, reduced) => {
    const state = entity.livery || 0
    if (!(state & 16)) origin = null
    displaced = !!(state & 16)
    u.state.value.set(state & 3, (state >>> 2) & 3)
    g.userData.reduced = reduced
  }
  g.userData.animate = (t) => {
    u.clock.value = g.userData.reduced ? 0 : t
    if (displaced && origin === null) origin = t
    u.front.value = !displaced
      ? -1
      : g.userData.reduced
        ? 0.23
        : Math.min(1, Math.max(0, (t - origin) / 1.85))
  }
  g.userData.release = () => {
    material.dispose()
    for (const k of ['nearSky', 'farSky', 'fog']) u[k].value.dispose()
  }
  return g
}

let volume
function voxels() {
  if (volume) return volume
  const n = 40,
    field = new Uint8Array(n ** 3)
  let k = 272517
  for (let i = 0; i < field.length; i++) {
    k ^= k << 13
    k ^= k >>> 17
    k ^= k << 5
    field[i] = k & 255
  }
  volume = new T.Data3DTexture(field, n, n, n)
  volume.format = T.RedFormat
  volume.magFilter = volume.minFilter = T.LinearFilter
  volume.wrapR = volume.wrapS = volume.wrapT = T.RepeatWrapping
  volume.needsUpdate = true
  return volume
}
const nebula =
  field +
  `
 uniform float diffusion,condensate;
 precision highp sampler3D;
 uniform sampler3D gas;
 float noise(vec3 p){return textureLod(gas,p,0.).r;}
 float curls(vec3 p){
  return noise(p)*.56+noise(p.zxy*2.43)*.24+noise(p.yzx*5.23)*.136+noise(p*13.76)*.064;
 }
 float deposit(vec3 p){
   float r=length(p);
   p.xz*=turn(p.y*.63+clock*.008+.65*r);
   p.y+=.21*sin(p.x*4.+p.z*1.4)+.04*cos(clock*.21+phase);
   p*=vec3(.087,.133,.065);
   float f=curls(p+.075*noise(p.zxy*2.+phase));
   if(condensate>0.) {
     float front=noise(p.yzx*3.+clock*.0017);
     float ridge=1.-abs(2.*front-1.);
     f+=.09*ridge*ridge-.057;
   }
   float extent=smoothstep(.41,.86,f+.096*(1.-r));
   return extent*(1.-smoothstep(.17,1.35,r));
 }
 void main(){
   vec3 d=normalize(relative);
   float b=dot(origin,d);
   float h=b*b-dot(origin,origin)+2.2;
   if(h<=0.)discard;
   float from=max(0.,-b-sqrt(h)),end=-b+sqrt(h);
   if(end<=from)discard;
   float stepSize=(end-from)/31.;
   float t=from+stepSize*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   vec3 light=vec3(0.);
   float cover=0.;
   for(int k=0;k<31;k++){
     vec3 p=origin+d*t;
     float density=deposit(p);
     float weight=(1.-cover)*(1.-exp(-stepSize*density*5.2));
     float rim=min(1.,.105+max(0.,density-deposit(p+vec3(.06,.161,-.116)))*2.71);
     float core=exp(-2.74*length(p));
     vec3 direct=mix(color.zyx*.043,color*1.57,rim);
     light+=weight*(direct+vec3(.64,.87,.91)*core*.83);
     cover+=weight;
     t+=stepSize;
   }
   if(cover<.004)discard;
   // A pilot inside a collection volume needs a transparent line of sight.
   // Fade the near column only, preserving the filaments of the companion.
   float haze=mix(1.,smoothstep(.30,2.2,length(origin)),condensate);
   vec3 dust=light/max(.0001,cover);
   gl_FragColor=vec4(dust*mix(.57,1.,haze),cover*diffusion*mix(.26,1.,haze));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
export function gasBank(e) {
  const local = e.kind === 'billow'
  const marker = e.kind === 'cloud' ? e.variant - 8465 : -1
  const species = marker >= 0 && marker < 25 ? (marker >= 16 ? marker - 8 : marker % 8) : -1
  const colors = [
    0xff9935, 0x3c97ff, 0x70ffce, 0xffcf43, 0xbcf847, 0x2ceb96, 0xff4b38, 0x17f9fb, 0x61d6ff, 0xf69fe6,
    0xeb9953, 0xa67cff, 0x6dd2a0, 0xffad54, 0x2bc4ef, 0x712bec, 0xff5678,
  ]
  const tint =
    species >= 0
      ? colors[species]
      : local
        ? [0, 0xff7135, 0x2899ff, 0xc5e5ef][e.variant]
        : e.variant % 2
          ? 0x76f2a0
          : 0xcc77fa
  const u = {
    condensate: { value: species >= 0 ? 1 : 0 },
    diffusion: { value: local ? 0.46 : species >= 0 ? 0.84 : 0.94 },
    clock: { value: 0 },
    phase: { value: (species >= 0 ? marker + 11 : e.variant) * 0.38 },
    gas: { value: voxels() },
    color: { value: new T.Color(tint) },
  }
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: surface,
    fragmentShader: nebula,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
  })
  const vapor = new T.Mesh(ball, m)
  vapor.renderOrder = 2
  vapor.userData.read = (_, staticView) => {
    vapor.userData.reduced = staticView
  }
  vapor.userData.animate = (t) => (u.clock.value = vapor.userData.reduced ? 0 : t)
  vapor.userData.release = () => m.dispose()
  return vapor
}
