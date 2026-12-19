import * as T from 'three'
import { reachKind, deepWeather, night, pocketCentre } from './reach.js'

// Chromatic emission in a 65 km shell, fixed to the simulation grid. An
// approaching observer sees the filaments move outward from the boundary
// normal. Room-to-room weather comes from the public entrance beacon.
export const tides = `
uniform vec3 stormCore,stormVeil,stormAt;
uniform float stormClock,stormPower,stormForm,stormSeed;
float sheet(float x,float width){return exp2(-abs(x)*width);}
vec3 tideSky(vec3 colour,vec3 dir){
  if(stormPower<=0.)return colour;
  vec3 p=stormAt;
  float rad=length(p),w=dot(p,dir);
  float h=sqrt(max(.0,w*w+1.-dot(p,p)));
  float reach=max(.0,-w+h);
  vec3 outRay=normalize(p+max(reach,.002)*dir);
  float across=smoothstep(.76,1.,rad);
  float t=stormClock;
  // A folded, wind-sheared sheet. Derive the distance to a bright rim
  // once per ray, then layer several uncorrelated scales of obscuring dust.
  vec3 n=outRay;
  float u=stormForm;
  float phase=stormSeed*.49;
  mat2 rotation=mat2(cos(phase),-sin(phase),sin(phase),cos(phase));
  n.xz=rotation*n.xz;
  vec3 core=stormCore,veil=stormVeil;
  float luma=dot(colour,vec3(.319,.527,.154));
  vec3 ink=vec3(.019,.026,.043)+luma*veil*.52;
  vec3 x=vec3(n.x,n.y*.7,n.z)*2.8+stormSeed;
  x.y+=t*.007;
  vec3 q=x+vec3(fray(x),fray(x.zxy),fray(x.yzx));
  const mat3 spin=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60);
  vec2 smoke=vec2(0.);
  float amount=.65;
  for(int i=0;i<5;i++){
    float f=fray(q);
    smoke+=vec2(f,abs(f))*amount;
    q=spin*q*2.19+vec3(f*.95,smoke.x,smoke.y*.44);
    amount*=.595;
  }
  float bend=.177*n.z-.143*n.x+.033*sin(8.*n.z+2.5*n.x);
  float polar=n.y+bend-.235*smoke.x;
  float wall=polar-.052;
  float rim=abs(wall)-.32;
  float flake=smoothstep(.010,.23,smoke.y);
  float density=.22+1.21*smoke.y+smoke.x*.47;
  float edge=.27*sheet(rim,7.)+.109*sheet(rim,31.)+.11*sheet(rim,136.);
  float silt=smoothstep(-.082,.132,smoke.x);
  float grainMask=smoothstep(.25,1.02,smoke.y+smoke.x*.42);
  float stretch=.28*sin(4.*n.z+2.*n.y);
  vec3 flows=vec3((n.x-stretch)*20.,polar*6.,n.z*21.);
  float warp=fray(flows+vec3(t*.04,0.,0.));
  float rib=fray(2.87*flows+warp*.73);
  float sparks=.29*sheet(rim+.103*smoke.y-.053,37.)*smoothstep(-.12,.27,rib+.12);
  float rayon=smoothstep(.13,.77,abs(n.y)+.18);
  float glimmer=.63+.37*sin(n.x*3.+n.z*2.-.079*t);
  float torque=sheet(wall-.097-.032*sin(5.6*n.x),8.);
  float ribbon=sheet(wall-.128-.019*warp,72.);
  float flare=.02;
  float alpha=.92;
  if(u<.5){
    // Ion lanes dart along fixed cloud folds without flashing the frame.
    float crack=wall-.096+.013*warp+.009*rib;
    float arcs=sheet(crack,245.)+.18*sheet(crack+.019*smoke.x,740.);
    flare+=.87*arcs*(.24+.95*glimmer)+.28*torque*grainMask;
    sparks+=.27*sheet(smoke.x-.028*warp,149.)*density*rayon;
  }else if(u<1.5){
    float beam=.5+warp+.52*rib;
    flare+=.21*ribbon+.41*pow(max(.0,beam),2.)*sheet(abs(wall)-.23,7.);
    flare+=.21*sheet(smoke.y-.135,30.)*rayon;
  }else if(u<2.5){
    float vein=sheet(wall-.105-.123*smoke.x-.039*warp,61.);
    float ember=pow(max(.0,grainMask),2.)*sheet(rim,6.);
    flare+=.5*ember+.17*vein+.18*torque*glimmer;
    sparks+=.33*sheet(smoke.x-.26,84.)*sheet(wall+.22,4.);
  }else if(u<3.5){
    float drift=sheet(.03+polar+.05*warp,14.);
    flare+=.26*drift*(.5+rib)+.25*ribbon;
    alpha=.62;
  }else{
    float spoke=wall+.075*n.z+.012*smoke.y;
    flare+=.29*sheet(spoke+.23,113.)+.15*sheet(spoke+.244,350.)+.09*sheet(spoke-.22,21.);
    sparks+=.32*sheet(rim+.028*warp,91.)*glimmer;
  }
  // Let the background's structure and dust extinction show through the veil.
  float hotWall=.133+.111*n.x-.12*n.z+.049*sin(4.7*n.x+3.*n.z);
  float layer=n.y-hotWall-.124*smoke.x-.024*warp;
  float arcLight=(.52+.3*glimmer)*(.6+smoke.y);
  float crest=sheet(layer,17.)+.34*sheet(layer+.014,89.);
  float mist=sheet(layer+.05,5.)*(.74+.45*warp+.51*smoke.x);
  float cavity=1.-.67*smoothstep(.007,.13,layer)*sheet(layer-.072,9.);
  vec3 body=colour*.34+ink*(.25+.75*silt)+veil*(.02+.125*grainMask+.066*torque);
  body+=colour*(.59+.73*luma)*mix(veil,core,smoothstep(.13,.74,smoke.y));
  body=body*cavity+(mix(veil,core,.83)*mist*.37+vec3(1.,.86,.69)*crest*.26)*arcLight*(.49+.65*density);
  body+=mix(veil,core,.93)*arcLight*mist*sheet(.78*smoke.x+.042,9.)*.34;
  body+=core*(flare+.68*edge+.138*rayon*grainMask)*density;
  body+=mix(veil,core,.56)*sparks*density*flake;
  body+=.51*max(0.,luma-.29)*vec3(.82,.85,.94);
  body=max(vec3(.0),body)*alpha;
  // Close to the threshold the nearest wall brightens toward its own
  // physical normal, even when the view is looking away from the beacon.
  float nearWall=across*(1.-smoothstep(.01,.34,reach));
  float hazard=nearWall*max(.08,.4+.83*smoke.x+.63*rib);
  body=mix(body,vec3(.96,.163,.047),min(.61,hazard));
  return mix(colour,body,stormPower);
}
`

const dives = [
  [0x81dfff, 0x3355d6, 0xb9e1ff],
  [0xa9ffee, 0x4187b2, 0xb6fff0],
  [0xff853a, 0xab3246, 0xffd49c],
  [0x826dff, 0x33489f, 0xb1bfff],
  [0xf9d388, 0x6951c4, 0xffe6bd],
]
const seas = [
  null,
  [0x73e6ff, 0x6a4de0, 0xa0e7ff],
  [0x78ffe3, 0x4680ff, 0x9ef0f5],
  [0xff9d42, 0xad262e, 0xffbd82],
  [0x8e8aff, 0xa14bb1, 0xa8c7ff],
  [0xffb2d0, 0xff873b, 0xffdfc4],
  [0xaac5ff, 0x7b72ec, 0xa4caff],
]
export function windlight() {
  const u = {
    stormCore: { value: new T.Color() },
    stormVeil: { value: new T.Color() },
    stormAt: { value: new T.Vector3() },
    stormPower: { value: 0 },
    stormClock: { value: 0 },
    stormSeed: { value: 0 },
    stormForm: { value: 0 },
  }
  let last = -1,
    cache = -1,
    score = -1
  const fill = new T.Color(),
    centre = new T.Vector3()
  function frame(id, grid, camera, condition, t, mode, key, bounce, primary) {
    const deep = reachKind(grid) === 11
    const k = deep ? condition?.family : night(grid) ? deepWeather(id, grid) : 0
    const wash = deep ? dives[k] : seas[k]
    if (!wash || !condition || mode.instrument) {
      u.stormPower.value = 0
      return
    }
    const amp = deep ? 1 : 0.235
    u.stormPower.value = amp
    if (cache !== grid || last !== id || score !== k) {
      last = id
      cache = grid
      score = k
      u.stormCore.value.setHex(wash[0]).convertLinearToSRGB()
      u.stormVeil.value.setHex(wash[1]).convertLinearToSRGB()
      u.stormSeed.value = ((grid >>> 8) % 97) * 0.139 + (grid & 7) * 1.73
      u.stormForm.value = deep ? k : (k + 3) % 5
      fill.setHex(wash[2])
      if (deep) {
        const [x, y, z] = pocketCentre(grid)
        centre.set(x, z, -y)
      }
    }
    if (deep)
      u.stormAt.value
        .copy(camera.position)
        .sub(centre)
        .multiplyScalar(1 / 65)
    else u.stormAt.value.setScalar(0)
    u.stormClock.value = condition.still ? 0 : t
    if (deep && key && bounce) {
      key.color.copy(fill)
      bounce.color.setHex(wash[1])
      bounce.intensity = 2.22
      key.intensity = 3.43
      if (primary) primary.intensity *= 0.22
    }
  }
  return { u, frame }
}
