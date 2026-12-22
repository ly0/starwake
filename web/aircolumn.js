// The outer relief grid extends almost 200 km from its sampling centre.
// Open the view of this grid while the entry leg is still far above the
// volumetric clouds. Use the coarser sphere outside its useful footprint.
import { smooth } from './crust.js'
import { half, pitch, levelCount } from './heightfield.js'

export const reliefCeiling = 116000

export function surfaceCover(height, distance, span) {
  const high = smooth((height - 31800) / (reliefCeiling - 31800))
  // The entry grid stays at the landing fix until the final approach.
  // Fade it in as the sub-spacecraft point enters the captured area.
  const edge = smooth((distance / span - 0.84) / 1.02)
  return (1 - high) * (1 - edge * smooth((height - 14300) / 17600))
}

// A late join can already be showing the globe while the first ground
// packets are in transit. Bring the bed and water in together. Ordinary
// tile handovers retain their old data and never restart this transition.
export function surfaceReveal() {
  let ready = 1,
    last
  return (h, visible, t, force) => {
    if (force || h > reliefCeiling || h <= 1900) ready = 1
    else if (!visible) {
      if (h >= 6650) ready = 0
      last = undefined
    } else if (ready < 1) {
      if (last != null) ready = Math.min(1, ready + Math.min(0.05, Math.max(0, t - last)) / 0.84)
      last = t
    }
    return 1 - (1 - smooth(ready)) * smooth((h - 1900) / 3700)
  }
}

// A grid edge in the tangent plane projects to a great circle. The
// distance to that plane is a lower bound for the chord to the edge.
// Take a one-cell guard plus room for relief and the chase camera.
const extent = (half - 1) * pitch(levelCount - 1)
export function groundLimit(radius, x, z, cx, cz) {
  const distance = extent - Math.max(Math.abs(x - cx), Math.abs(z - cz))
  const offset = extent + Math.max(Math.abs(cx), Math.abs(cz))
  const chord = distance * (radius / Math.hypot(radius, x, z)) * (radius / Math.hypot(radius, offset))
  return Math.min(131500, Math.max(1, chord - 3900))
}

export const slantPath = `
uniform float outerRange;
float veil(float d){
 float low=1.-exp(-pow(max(0.,d-56.)*dust,1.09));
 float h=max(80.,heightEye);
 float slant=d/h;
 float lower=.291*(1.-exp(-h*.00084));
 float upperAir=.107*(1.-exp(-h*.000089));
 float depth=(lower+upperAir)*slant*groundAir;
 float falloff=1.-exp(-depth);
 return mix(low,falloff,smoothstep(1760.,9120.,h));
}
vec3 overland(vec3 ground, float d){
 float t=veil(d);
 float zenith=clamp(heightEye/max(1.,d),0.,1.);
 vec3 blue=mix(mist,upper,.15+zenith*.26);
 return mix(ground,mix(mist,blue,smoothstep(1700.,10700.,heightEye)),t);
}
float footprint(float d){
 float xz=sqrt(max(0.,d*d-heightEye*heightEye));
 return 1.-smoothstep(.551*outerRange,outerRange,xz);
}
`

// Look along the limb, where the ray crosses a much longer column of
// air than it would directly overhead. Treat the higher, diffuse band
// separately from the warmer haze near the terminator.
export const limb = `
vec3 edgeLight(float key, float altitude){
  float twilight=1.-smoothstep(.012,.205,abs(key-.031));
  float amount=smoothstep(-.196,.113,key+altitude*.00000158);
  float wet=exp(-altitude*.000125);
  vec3 day=mix(vec3(.152,.371,.719),vec3(.711,.854,.964),wet);
  vec3 sunset=mix(vec3(.224,.292,.505),vec3(1.23,.684,.321),exp(-altitude*.000182));
  vec3 gas=mix(day,sunset,twilight);
  if(kind==2.||kind==5.)gas=mix(gas,vec3(.927,.59,.426),.53);
  return gas*(.024+.976*amount);
}
vec3 upperSky(vec3 space,vec3 ray,vec3 eye,float miss){
  float h=max(0.,miss);
  vec3 radial=normalize(eye-ray*dot(eye,ray));
  float k=dot(radial,daylight);
  float nearSide=smoothstep(-.005,.044,-ray.y);
  float weight=groundAir*nearSide*(1.-exp(-2.95*exp(-h*.000098)));
  vec3 scattered=edgeLight(k,h);
  return mix(space,scattered,weight);
}
vec3 upperGround(vec3 col, float f, float k){
  float shallow=1.-smoothstep(.012,.155,f);
  float path=inversesqrt(f*f+.0028);
  float depth=.37*groundAir*path;
  vec3 sky=mix(mix(mist,upper,.17+.26*f),edgeLight(k,0.),shallow);
  return mix(col,sky,1.-exp(-depth));
}
`

// Once a pixel spans several metres, derive the broad tones from the
// planet coordinate and relief. The fine gravel map repeats at this
// scale. Band-limit the material octaves before they alias in flight.
export const aerialRock = `
vec3 airSurvey(vec3 delta,float metres){
 vec3 centre=delta+vec3(cameraPosition.x,heightEye+worldR,cameraPosition.z);
 vec3 p=globalFrame*centre*.001;
 float scale=metres*.001;
 float layer=weatherNoise(p*.041);
 float shelf=weatherNoise(p*.19+layer);
 float folds=weatherNoise(p*.62+shelf*1.46);
 float ribs=mix(.5,weatherNoise(p*1.74+folds*1.53),1.-smoothstep(.082,.41,scale));
 float soil=mix(.5,weatherNoise(p*5.92+ribs*.8),1.-smoothstep(.026,.141,scale));
 float grain=mix(.5,weatherNoise(p*21.6+folds),1.-smoothstep(.008,.041,scale));
 float strata=.23*layer+.19*shelf+.17*folds+.16*ribs+.14*soil+.11*grain;
 float fault=1.-smoothstep(.02,.158,abs(.37*ribs+.25*folds+.29*soil+.09*grain-.535));
 float steep=1.-ramp(trueNormal.y);
 float h=bed.x;
 float rock=smoothstep(.024,.37,steep+strata*.084);
 float grainLight=.67+.37*strata+.18*ribs+.12*grain-.054*fault;
 vec3 pigment;
 if(kind==0.||kind==7.){
    float grass=smoothstep(.37,.648,strata+.11*shelf-.16*soil);
    vec3 grove=mix(vec3(.107,.194,.143),vec3(.347,.424,.243),grass);
    grove*=.86+.196*folds+.27*soil;
    vec3 strand=vec3(.558,.493,.322);
    pigment=mix(strand,grove,smoothstep(.0,14.,h+8.*folds-6.));
    pigment=mix(pigment,vec3(.313,.325,.314)*(.79+.44*soil),rock);
    float lee=dot(trueNormal.xz,vec2(.57,-.82));
    float hold=1.-smoothstep(.157,.399,steep+.06*lee+.14*bed.w+.186*(soil-.5));
    float drift=136.*bed.z+86.*bed.y+62.*lee+129.*(ribs-.5)+87.*(soil-.5);
    float snow=hold*smoothstep(695.,854.,h+drift+hold*86.);
    if(kind==0.){
       vec3 lush=mix(vec3(.077,.189,.12),vec3(.347,.441,.177),grass);
       vec3 outcrop=mix(vec3(.221,.188,.163),vec3(.453,.329,.231),soil);
       float reef=smoothstep(-18.,2.,h);
       vec3 bank=mix(vec3(.188,.411,.427),vec3(.78,.708,.531),reef);
       pigment=mix(bank,lush,smoothstep(1.,14.,h+4.*folds));
       pigment=mix(pigment,outcrop,smoothstep(.195,.514,steep-.26*bed.w+.23*(strata-.5)));
       pigment*=.875+.293*ribs+.23*(soil-.5);
    }else pigment=mix(pigment,vec3(.776,.843,.89)*(.86+.24*soil),snow);
 }else if(kind==4.){
    float ash=smoothstep(.18,.86,strata+.19*folds-.057);
    pigment=mix(vec3(.243,.237,.237),vec3(.517,.501,.472),ash);
    pigment*=.947+.068*soil+.125*grain-.207*rock;
 }else if(kind==3.){
    float dust=smoothstep(.076,.506,.52*strata+.19*folds+.0023*h);
    pigment=mix(vec3(.119,.312,.452),vec3(.815,.863,.926),dust);
    pigment=mix(pigment,vec3(.176,.344,.494),rock*.89);
 }else if(kind==2.){
    pigment=mix(vec3(.112,.106,.119),vec3(.409,.326,.301),strata);
    pigment*=.87+rock*.21+soil*.142;
 }else{
    pigment=mix(vec3(.48,.258,.18),vec3(.863,.613,.429),strata+.38*soil-.39*rock);
    pigment*=.893+.165*soil+.15*grain-.056*fault;
 }
 pigment*=grainLight;
 return pigment*pigment;
}
`
