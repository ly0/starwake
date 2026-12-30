// In the descent renderer the view origin is always near the vehicle.
// A unit ray, local radial height and a double-precision frame on the CPU
// retain the outline of a distant sphere without losing the landing feet.
import * as T from 'three'
import { alignClouds, dropLight, panorama, setSurveySky } from './dustlight.js'
import { skyFamily, satelliteLayer, transit, skyLamps, satelliteAir } from './satellites.js'
import { chartCentre } from './distant.js'
import { cumulus, weatherField, shellRay } from './weather.js'
import { cloudVolume } from './billow.js'
import { cycloneField, gasClouds, hasCloudSea, turbulenceBytes, weatherCell } from './cloudsea.js'
import { stormBase } from './eyewall.js'
import { northernLights } from './aurora.js'
import { limb } from './aircolumn.js'
import { gravel } from './gravel.js'
import { skyTexture } from './skytexture.js'
import { mix, smooth, saturate, basis, unitPoint, dot3 } from './crust.js'
import { worlds, environment } from './regions.js'
import { bandTexture, ringSeed, ringPole } from './annuli.js'

export function localFrame(at, frame = basis(at)) {
  const { e, n, u } = frame
  return new T.Matrix3().set(e[0], u[0], -n[0], e[1], u[1], -n[1], e[2], u[2], -n[2])
}
export function localRay(at, d) {
  const { e, n, u } = basis(at)
  return new T.Vector3(dot3(d, e), dot3(d, u), -dot3(d, n))
}
function turbulence(seed) {
  const texels = turbulenceBytes(seed)
  const t = new T.DataTexture(texels, 256, 256)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const quadVertex = `
varying vec2 windowXY;
void main(){
 windowXY=position.xy;
 gl_Position=vec4(position.xy,1.,1.);
}
`
// All skydome and water colours here are display-referred. Physical
// materials on the hull and the outpost go through Three's sRGB transfer.
export const opticsField = `
varying vec2 windowXY;
uniform sampler2D grain;
uniform mat3 globalFrame, lookRay;
uniform bool reflectedSky;
uniform vec3 daylight, mist, upper;
uniform float groundAir, starTime, worldR, heightEye, dust, kind, baseLight;
const float pi=3.14159265359;
float keep(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
float luma(vec3 c){return dot(c,vec3(.224,.653,.123));}
vec2 sphereUV(vec3 p){
 return vec2(.5+atan(p.x,p.z)*.15915494309,.5-asin(clamp(p.y,-1.,1.))*.31830988618);
}
float gr(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
float oct(vec2 p){
 vec2 q=fract(p);q=q*q*(3.-2.*q);
 return texture2D(grain,(floor(p)+q+.5)/256.,-10.).r;
}
float cloudy(vec2 p){
 mat2 r=mat2(1.39,1.42,-1.42,1.39);
 float a=.49*oct(p);p=r*p+23.;
 a+=.246*oct(p);p=r*p-17.;
 a+=.137*oct(p);p=r*p+8.4;
 a+=.079*oct(p);p=r*p;
 return a+.048*oct(p);
}
${weatherCell}
float haze(float h){
 return groundAir*exp(-max(0.,h)*.000074);
}
vec3 airDome(vec3 ray){
 float day=keep(daylight.y*1.8+.33);
 float loft=max(0.,ray.y);
 float sun=keep(dot(ray,daylight));
 vec3 zen=mix(upper,vec3(.025,.082,.168),smoothstep(900.,23000.,heightEye));
 vec3 sky=mix(mist,zen,pow(keep(loft*1.21),.5));
 sky+=vec3(1.,.733,.482)*(.194*pow(sun,6.)+.27*pow(sun,41.))*day;
 sky+=vec3(.27,.138,.056)*pow(1.-loft,8.)*smoothstep(-.18,.26,daylight.y)*(1.-smoothstep(.18,.56,daylight.y));
 return sky;
}
`

const horizon =
  panorama +
  opticsField +
  limb +
  weatherField +
  shellRay +
  `
#ifdef POLAR_CURTAINS
uniform sampler2D auroraMap;
uniform float auroraRadius;
vec3 spreadSky(vec2 uv,float lod){
 vec2 w=.62*exp2(lod)/vec2(textureSize(auroraMap,0));
 return .25*(textureLod(auroraMap,uv+w,lod).rgb+textureLod(auroraMap,uv-w,lod).rgb
     +textureLod(auroraMap,uv+vec2(w.x,-w.y),lod).rgb+textureLod(auroraMap,uv+vec2(-w.x,w.y),lod).rgb);
}
#endif
${transit}
${satelliteAir}
uniform sampler2D bandProfile,planetPaint,bathymetry,firstPass,companion;
uniform float sharpen;
uniform vec3 equator,moonRay;
uniform float chartReady,hasRings,shards,lookMoon,moonRadius,solarSize;
float sphereDistance(vec3 origin,vec3 ray,float h){
 float along=dot(origin,ray);
 float span=h*(2.*worldR+h)+dot(origin.xz,origin.xz);
 float near2=along*along-span;
 if(near2<0.||along>=0.)return -1.;
 return span/max(.001,-along+sqrt(near2));
}
vec3 warpDusk(vec3 p){
 float r=dot(p,vec3(.32,.45,.23));
 return vec3(.20,.43,.59)*pow(keep(1.3*r),4.);
}
vec3 stellar(vec3 ray,vec3 gd){
 // Composite the same sixteen plates, diffuse dust volume and
 // galactic disk as the orbital survey before atmospheric scattering.
 float skyDay=smoothstep(-.24,.146,daylight.y)*groundAir*(1.-smoothstep(14800.,74300.,heightEye));
 vec3 radiance=skyAt(gd);
 vec3 black=vec3(.009,.015,.024)+(1.-skyDay)*radiance/(1.+.51*radiance);
 if(lookMoon>.5){
   float t=dot(moonRay,ray);
   vec3 p=t*ray-moonRay;
   float disc=dot(p,p)/(moonRadius*moonRadius);
   if(t>0.&&disc<=1.){
      vec3 n=normalize(p-ray*moonRadius*sqrt(max(0.,1.-disc)));
      vec3 rock=texture2D(companion,sphereUV(globalFrame*n)).rgb;
      black=rock*(.045+1.27*max(0.,dot(n,daylight)))+vec3(.1,.34,.52)*pow(disc,7.);
   }
 }
 return black;
}
vec3 landTint(float h,vec3 img,vec4 map,vec2 uv){
 float rock=keep((luma(img)-.31)*.84+map.g*.57+.32);
 vec3 col=img;
 if(kind==7.||kind==0.){
    vec3 sea=mix(vec3(.018,.076,.146),vec3(.034,.155,.225),keep(.89+h*.00148));
    sea=mix(sea,vec3(.137,.43,.481),.24*smoothstep(-85.,0.,h));
    vec3 land=mix(vec3(.15,.278,.179),vec3(.40,.435,.243),map.b*.85);
    land=mix(land,vec3(.59,.49,.35),smoothstep(303.,739.,h));
    land=mix(land,vec3(.96,.947,.887),smoothstep(739.,1420.,h));
    if(kind==0.){
       sea=mix(sea,vec3(.11,.479,.46),smoothstep(-67.,0.,h)*.63);
       land=mix(vec3(.097,.224,.143),vec3(.379,.464,.198),map.b);
       land=mix(land,vec3(.347,.251,.183),.63*smoothstep(437.,1130.,h));
    }
    col=mix(sea*(.84+.23*rock),land*(.63+.55*rock),smoothstep(-13.,56.,h));
 }else if(kind==2.){
    col=mix(vec3(.11,.093,.088),vec3(.49,.359,.27),rock*.59);
    col+=vec3(1.,.42,.068)*(1.-smoothstep(-135.,8.,h))*(.73+.41*rock);
 }else if(kind==3.)col=mix(vec3(.169,.447,.597),vec3(.858,.931,.966),clamp(rock*.91+.1,0.,1.));
 else if(kind==4.)col=mix(img*.51,vec3(.57,.566,.573),map.g*.36+rock*.34);
 else if(kind==5.)col=mix(img,vec3(.705,.403,.231)*(.59+.49*rock),.5);
 return col;
}
// Unnormalised angular step on each screen axis, before neighbouring
// rays take different planet, star and ring branches.
vec2 skyPixel;
${gasClouds}
vec3 dayside(vec3 ray, vec3 n,float depth,vec3 eye){
 vec3 g=globalFrame*n;
 vec3 sunlight=globalFrame*daylight;
 #ifdef CLOUD_SEA
   return gasDeck(globalFrame*ray,g,sunlight,depth,keep(-dot(n,ray)));
 #else
 vec2 uv=sphereUV(g);
 vec3 img=texture2D(planetPaint,uv).rgb;
 vec4 chart=texture2D(bathymetry,uv);
 if(sharpen<1.)chart=mix(texture2D(firstPass,uv),chart,sharpen);
 float h=(chart.r-.5)*3760.;
 bool gas=kind==1.||kind==6.;
 vec3 col=gas||shards>.5?img:mix(img,landTint(h,img,chart,uv),chartReady*.89);
 float facing=keep(-dot(n,ray));
 // Stable octaves across the limb. The footprint grows rapidly near
 // the tangent of the planet. Suppressing subpixel octaves prevents the
 // cloud veil sparkling during the transition through 240 km.
 float pixel=max(length(dFdx(g)),length(dFdy(g)));
 float med=1.-smoothstep(.00069,.0043,pixel);
 float lo=1.-smoothstep(.00024,.00153,pixel);
 float hi=1.-smoothstep(.000083,.00046,pixel);
 float fine=.49*cell(g*119.)+.31*cell(g*251.)+.2*mix(.5,cell(g*574.),med);
 float detail=.57*mix(.5,cell(g*1091.+fine*2.),lo)+.28*mix(.5,cell(g*2139.),lo)+.15*mix(.5,cell(g*4781.),hi);
 float small=mix(.5,cell(g*5231.+detail*2.),hi);
 float key=dot(n,daylight),noon=smoothstep(-.065,.098,key);
 float rim=pow(1.-facing,2.);
 if(!gas){
    float rock=.67+.31*fine+.32*detail+.11*(small-.5);
    float shoals=1.-smoothstep(30.,335.,abs(h));
    if(kind==7.||kind==0.){
       float coast=h+(fine-.5)*263.+(detail-.5)*122.;
       col=mix(col,landTint(coast,img,chart,uv),shoals*.86*chartReady);
       if(h<0.)rock=mix(.82+.31*fine,rock,.39);
    }
    col*=rock;
 }
 if(gas){
    float nearCloud=1.-smoothstep(.038,.169,depth/worldR);
    // Small-scale shear visible when a single stripe occupies the whole
    // window. Tilt the flow by latitude; keep it continuous at longitude 180.
    vec3 jet=cross(g,vec3(0.,1.,0.));
    float bands=.5+.5*sin(215.*g.y+fine*2.65);
    vec3 p=(g+jet*(.00038*sin(346.*g.y)+.0000014*starTime))*671.;
    float cellA=cell(p*.68+fine*1.77);
    float cellB=cell(p*2.13+jet*cellA*2.57);
    float updraft=cell(p*5.+jet*cellB*2.836);
    float sky=.34*cellA+.24*cellB+.17*updraft+.25*detail;
    float line=sin((g.y*4280.+cellA*2.8+cellB*3.2+fine*2.9)*1.7);
    float haze=smoothstep(.237,.83,sky+.069*line);
    vec3 deep=kind==1.?vec3(.139,.234,.33):vec3(.081,.294,.323);
    vec3 frost=kind==1.?vec3(.79,.782,.692):vec3(.64,.76,.81);
    vec3 swirl=mix(deep,frost,haze);
    col=mix(col,swirl*(.79+.29*bands+.22*small),.755*nearCloud);
 }
 float cloud=0.;
 if(groundAir>.14&&!gas){
   // Shear the vapour with the pressure field in a spherical frame so
   // that the circulation has no equirectangular seam or polar pinching.
   vec3 p=g*10.+vec3(starTime*.00037,.128,0.);
   vec3 jet=normalize(vec3(.4,1.,-.3)+.17*g);
   vec3 flow=cross(jet,g);
   float e=cell(p);
   float q=cell(p*1.783+e*1.66);
   vec3 v=p+flow*1.93*(.62*e+.38*q-.45);
   float mass=.36*e+.38*q+.26*cell(v*3.6);
   float cover=.38*cell(v*9.91+q*2.)+.31*cell(v*22.3+fine)+.21*cell(v*39.8+fine)+.10*detail;
   float top=mass*.53+cover*.32+fine*.108+detail*.042;
   float layer=smoothstep(.515,.697,top);
   float feather=cell(v*51.+q+flow*cover*4.5);
   float threads=smoothstep(.43,.73,cover*.39+mass*.28+feather*.33);
   cloud=keep(layer*(.82+threads*.27)+smoothstep(.516,.686,top+.066)*threads*.21);
   if(shards<.5 && heightEye>6500.){
     // Resolve distant cloud banks on a spherical sheet. As the observer
     // approaches, the same field gains depth in the volume pass.
     float span=band(eye,ray,4870.).x;
     vec3 place=eye+ray*max(0.,span);
     vec3 q=weatherPoint(place);
     float cover=banks(q);
     float footprint=max(length(dFdx(q)),length(dFdy(q)));
     float rough=mix(.5,weatherNoise(q*.75+cover*1.62),1.-smoothstep(.18,1.19,footprint));
     float ridge=mix(.5,weatherNoise(q*1.41+rough),1.-smoothstep(.109,.65,footprint));
     float top=smoothstep(.462,.616,cover*.8+rough*.14+ridge*.06);
     float area=smoothstep(6500.,40700.,heightEye)*(1.-smoothstep(279000.,880000.,span));
     float reach=mix(67000.,246000.,smoothstep(4500.,73000.,heightEye));
     float farLayer=1.-(1.-smoothstep(reach*.5,reach,span))*(1.-smoothstep(82000.,153000.,heightEye));
     float streak=smoothstep(.491,.689,.56*cover+.27*threads+.17*detail);
     cloud=mix(cloud,keep(top*(.6+.31*rough)+.34*streak)*farLayer,area);
   }
   if(kind==2.||kind==5.)cloud*=.41;
   vec3 vapor=mix(vec3(.55,.631,.708),vec3(1.,.976,.94),keep(.86*cover+detail*.32+layer*.24-.2));
   col=mix(col*(1.-.23*threads),vapor,cloud);
 }
 vec3 lit=col*(.11+1.185*pow(max(.0,key),.525));
 if((kind==0.||kind==7.)&&h<0.){
    float spot=dot(reflect(ray,n),daylight);
    lit+=vec3(1.,.81,.62)*.54*pow(keep(spot),119.)*noon*(1.-cloud);
 }
 if(kind==2.&&h<0.)lit+=vec3(.76,.23,.035)*(.7+.38*fine);
 if(kind==7.&&h>0.&&h<480.)lit+=vec3(.97,.62,.23)*(1.-noon)*.55*pow(keep(fine+.092),10.)*detail;
 float remote=(!gas&&shards<.5)?max(1.-step(.01,groundAir),smoothstep(2300.,14400.,heightEye)):0.;
 vec3 globe=upperGround(lit,facing,key);
 float atm=groundAir*noon;
 lit=mix(lit,mist,atm*keep(pow(1.-facing,3.1)*.74+.087));
 lit+=vec3(.088,.278,.5)*rim*atm*(gas?.52:1.);
 float high=1.-smoothstep(0.,14800.,heightEye);
 lit=mix(lit,mist,high*smoothstep(3700.,28500.,depth)*max(.46,groundAir));
 return mix(lit,globe,remote);
 #endif
}
void main(){
 vec3 cameraRay=lookRay*vec3(windowXY,-1.);
 vec3 ray=normalize(cameraRay);
 skyPixel=vec2(dFdx(windowXY.x),dFdy(windowXY.y))/length(cameraRay);
 vec3 gd=globalFrame*ray;
 vec3 eye=vec3(cameraPosition.x,worldR+heightEye,cameraPosition.z);
 float depth=sphereDistance(eye,ray,heightEye);
 vec3 col=stellar(ray,gd);
 vec4 transit=transitLight();
 col=col*(1.-transit.a)+transit.rgb;
 if(depth>0.){
    vec3 n=normalize(eye+depth*ray);
    col=afterglow(dayside(ray,n,depth,eye),ray,depth);
 }else{
    float miss=length(cross(eye,ray))-worldR;
    vec3 highView=upperSky(col,ray,eye,miss);
    float glint=exp(-max(0.,miss)*.00008)*smoothstep(-.1,.05,-ray.y);
    glint*=groundAir*smoothstep(-.19,.18,dot(normalize(eye-ray*dot(eye,ray)),daylight));
    col+=vec3(.12,.46,1.)*glint;
    float atmosphere=haze(heightEye);
    float light=smoothstep(-.21,.0,daylight.y);
    float dome=min(1.,max(.49,groundAir)*step(.03,groundAir))*exp(-max(0.,heightEye-2550.)*.000072);
    dome=mix(dome,pow(dome,.37),1.-smoothstep(.0,.35,max(0.,ray.y)));
    float cover=min(1.,dome*(.925+.114*light));
    // The optical survey measures reflected light above the scattering
    // layer. Sky radiance and beam transmission are distinct quantities.
    col=mix(col,airDome(ray),cover);
    float airMass=groundAir*exp(-max(.0,heightEye)*.000104)*inversesqrt(.022+ray.y*ray.y);
    col+=transit.rgb*cover*exp(-vec3(.129,.176,.248)*airMass)*(.96-.46*light);
    if(airMass>.005&&light<.99)col+=throughHaze(gd,airMass)*(1.-light)*(1.-.87*transit.a);
    if(kind==3.){
       float dusk=(1.-smoothstep(-.19,.01,daylight.y))*(1.-smoothstep(3500.,42000.,heightEye));
       col=mix(col,col*vec3(.44,.78,1.)+vec3(.006,.067,.114)*(1.-.7*max(0.,ray.y)),dusk);
       // Retain the neutral ice colour above the blue surface bounce.
       col+=vec3(.27,.107,.005)*transit.rgb*dusk*exp(-.21*airMass);
    }
    if(kind!=1.&&kind!=6.)col=mix(col,highView,smoothstep(7200.,45000.,heightEye));
    float horizonShift=sqrt(max(0.,2.*heightEye/worldR));
    float hazeLine=(1.-smoothstep(.0,.087,abs(ray.y+horizonShift)))*(1.-smoothstep(3600.,21600.,heightEye));
    col=mix(col,mist,hazeLine*groundAir);
    float sun=length(ray-daylight),dist=sun/max(.0027,solarSize);
    col+=vec3(1.,.748,.46)*(.043/max(.012,sun+.004))*(.55+.45*light);
    if(hasCells>.5){
       // Match the colour at the very same tangent used in the
       // heightfield and sphere. The photosphere remains a hard disc.
       float y=max(0.,heightEye);
       float dip=sqrt(y*(worldR*2.+y))/(worldR+y);
       float joinAir=(1.-smoothstep(.0,.033,abs(ray.y+dip)))*(1.-smoothstep(8600.,27800.,y));
       col=mix(col,mist+lowSun(ray,dip),joinAir);
    }
    col+=vec3(1.,.94,.75)*(1.-smoothstep(.89,1.11,dist))*2.*(1.-transit.a);
 }
 if(hasRings>.5){
   float denom=dot(equator,ray);
   float t=abs(denom)>1.e-8?-dot(equator,eye)/denom:-1.;
   if(t>0.&&(depth<0.||t<depth)){
      vec3 pos=(eye+ray*t)/worldR;
      float r=length(pos);
      if(r>1.23&&r<2.21){
        // Project both screen axes onto the ring plane before taking
        // radial texture gradients. An adjacent ray can miss the ring.
        vec3 radial=pos/r;
        vec3 slope=radial-equator*dot(ray,radial)/denom;
        vec2 dr=vec2(dot(slope,lookRay[0]),dot(slope,lookRay[1]))*skyPixel*(t/(.98*worldR));
        vec3 band=textureGrad(bandProfile,vec2((r-1.23)/.98,.5),vec2(dr.x,0.),vec2(dr.y,0.)).rgb;
        float trans=1.-exp(-band.r*1.7/max(.02,abs(denom)));
        float shadow=length(cross(daylight,pos));
        float light=dot(daylight,pos)<0.?smoothstep(.95,1.05,shadow):1.;
        vec3 palette=mix(vec3(.66,.504,.36),vec3(.84,.87,.91),band.g)*(.24+.97*band.b)*(.095+light);
        col=mix(col,palette,trans);
      }
   }
 }
 #ifdef POLAR_CURTAINS
 if(auroraRadius>=0.){
    vec2 uv=windowXY*.5+.5;
    float size=auroraRadius;
    vec3 polar=.26*spreadSky(uv,max(.0,size-.75))+.48*spreadSky(uv,size+.77)+.42*spreadSky(uv,size+2.86);
    float mask=depth>0.?smoothstep(6000.,79000.,depth):1.;
    col+=max(vec3(0.),1.-col)*polar*mask;
 }
 #endif
 // Overcast attenuates the direct disk before the cloud pass.
 col=mix(col,mix(mist,upper,smoothstep(.0,.75,ray.y)),storm.y*.72);
 // The mirror target holds linear light alongside standard materials.
 gl_FragColor=vec4(reflectedSky?col*col:col,1.);
}
`

const vapour = opticsField + cumulus

const scheme = [
  [[0.112, 0.304, 0.54], [0.712, 0.823, 0.851], 0.000265],
  [[0.23, 0.253, 0.44], [0.73, 0.8, 0.903], 0.00013],
  [[0.246, 0.097, 0.119], [0.744, 0.45, 0.297], 0.000183],
  [[0.047, 0.182, 0.308], [0.617, 0.807, 0.908], 0.000291],
  [[0.009, 0.012, 0.026], [0.283, 0.291, 0.327], 0.000052],
  [[0.221, 0.224, 0.263], [0.87, 0.644, 0.45], 0.000234],
  [[0.04, 0.127, 0.174], [0.555, 0.779, 0.769], 0.000138],
  [[0.072, 0.254, 0.442], [0.631, 0.769, 0.87], 0.000208],
]
export async function groundPictures(c, kin) {
  const atlas = {}
  const scene = environment(c.chart.sector)
  const names = [scene.sky, worlds[c.terrain].map]
  if (kin) names.push(worlds[kin.terrain].map)
  const family = skyFamily(c.chart)
  const surfacePictures = family ? [...family.pictures] : []
  // Borrow the decoded sky and moon images from the orbital view.
  // Each renderer owns its own sampler and uploads only visible moons.
  const list = new Set(names.concat(['meridian', 'skychart', 'intertide'], surfacePictures))
  async function load(name) {
    const texture = await new Promise((resolve, reject) => {
      atlas[name] = skyTexture(name, true, resolve, () => reject(Error('无法加载星图 ' + name)))
      atlas[name].wrapT = T.RepeatWrapping
    })
    if (texture.image.decode) await texture.image.decode()
  }
  const results = await Promise.allSettled([cloudVolume(c), ...Array.from(list, load)])
  const cloudMap = results[0].value
  function release() {
    for (const t of Object.values(atlas)) t.dispose()
    cloudMap?.dispose()
  }
  const failed = results.find((item) => item.status === 'rejected')
  if (failed) {
    release()
    throw failed.reason
  }
  const grain = turbulence(c.seed)
  return {
    cloudMap,
    family,
    picture: (name) => atlas[name],
    sky: atlas[scene.sky],
    meridian: atlas.meridian,
    skychart: atlas.skychart,
    intertide: atlas.intertide,
    ground: atlas[names[1]],
    moon: atlas[names[2]] || atlas[names[1]],
    rock: gravel(),
    grain,
    kin,
    dispose() {
      release()
      grain.dispose()
    },
  }
}
export function airLight(c, assets) {
  const chart = c.chart,
    kind = chart.terrain,
    ring = !chart.moon && (kind === 1 || kind === 6)
  const host = chart.realm >= 4096 ? 2 ** 27 + 2 ** 26 + 256 * chart.body + 120 : chart.body + 4
  const seed = ringSeed(chart.sector, host, kind)
  const pole = ringPole(chart.sector, host),
    sun = unitPoint(chart.sun)
  const [zenith, rim, density] = scheme[kind]
  const kin = assets.family ? undefined : assets.kin
  const uniforms = {
    lookRay: { value: new T.Matrix3() },
    reflectedSky: { value: false },
    globalFrame: { value: new T.Matrix3() },
    grain: { value: assets.grain },
    planetPaint: { value: assets.ground },
    rockMap: { value: assets.rock },
    bathymetry: { value: assets.ground },
    firstPass: { value: assets.ground },
    sharpen: { value: 1 },
    companion: { value: assets.moon },
    starTime: { value: 0 },
    rainFront: { value: new T.Vector4(0, 0, 0, 0) },
    storm: { value: new T.Vector4(0, 0, 0, 0) },
    flurry: { value: new T.Vector4(720, 0, 0, 0) },
    adhesion: { value: new T.Vector2() },
    mantleMap: { value: null },
    cloudBody: { value: assets.cloudMap },
    hasCells: { value: assets.cloudMap ? 1 : 0 },
    cloudTrack: { value: new T.Vector3() },
    rainBelt: { value: new T.Vector2() },
    rippleAt: { value: new T.Vector3() },
    heightEye: { value: 0 },
    worldR: { value: c.R },
    kind: { value: kind },
    daylight: { value: new T.Vector3() },
    mist: { value: new T.Vector3() },
    upper: { value: new T.Vector3() },
    chartReady: { value: 0 },
    dust: { value: density },
    baseLight: { value: 1 },
    groundAir: { value: chart.broken ? 0 : Math.min(1, chart.air > 0 ? 0.43 + 0.58 * chart.air : 0) },
    bandProfile: { value: ring ? bandTexture(seed) : assets.grain },
    equator: { value: new T.Vector3() },
    hasRings: { value: +ring },
    moonRay: { value: new T.Vector3() },
    moonRadius: { value: 0 },
    lookMoon: { value: +!!kin },
    satellitePlate: { value: null },
    satelliteBox: { value: new T.Vector4() },
    ...skyLamps(),
    solarSize: { value: chart.solar || 0.0077 },
    shards: { value: +!!chart.broken },
  }
  const quad = new T.PlaneGeometry(2, 2)
  // Instanced foliage receives just this small group of weather uniforms.
  Object.assign(uniforms.flurry, { adhesion: uniforms.adhesion, mantleMap: uniforms.mantleMap })
  function screen(fragmentShader, transparent) {
    const q = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: quadVertex,
        fragmentShader,
        depthWrite: false,
        depthTest: transparent,
        transparent,
      }),
    )
    q.frustumCulled = false
    return q
  }
  const sky = screen(horizon, false),
    cloud = screen(vapour, true)
  const survey = {
    cloudFrames: { value: new Float32Array(256) },
    axes: { value: new T.Matrix3() },
    localPlate: { value: -1 },
    cloud: { value: assets.sky },
    pano: { value: assets.meridian },
    skyMosaic: { value: assets.skychart },
    highDust: { value: assets.intertide },
    galaxyGain: { value: 0 },
    galaxyLight: { value: null },
    exposure: { value: 0.62 },
  }
  setSurveySky(survey, chart.sector, () => assets.sky)
  alignClouds(survey, chart.sector, chartCentre(chart))
  // Start a blend only when a new, uncached density plate arrives.
  let litAt = survey.galaxyLight.value ? -Infinity : undefined
  const brightness = { value: survey.galaxyGain.value }
  sky.material.uniforms = { ...uniforms, ...survey, galaxyGain: brightness }
  let quiet, discharge, jetStart
  if (hasCloudSea(chart)) {
    quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    discharge = { value: 0 }
    sky.material.uniforms.jetSpark = discharge
    sky.material.defines.CLOUD_SEA = 1
    const storms = cycloneField(chart)
    jetStart = stormBase(chart, storms.jetCores.value)
    Object.assign(sky.material.uniforms, storms, { jetStart })
  }
  const system = assets.family ? satelliteLayer(assets.family, uniforms, assets) : undefined
  const polar = northernLights(c, uniforms)
  if (polar) {
    sky.material.defines.POLAR_CURTAINS = 1
    Object.assign(sky.material.uniforms, polar.surface)
  }
  let readyAt, atlas, firstPass, sharpenAt
  function setMap(data) {
    // The globe can already be on screen when the full resolution pass
    // arrives. Keep the 512 px preview registered through the handoff.
    firstPass?.dispose()
    firstPass = atlas
    sharpenAt = undefined
    uniforms.firstPass.value = firstPass || assets.ground
    uniforms.sharpen.value = firstPass ? 0 : 1
    atlas = new T.DataTexture(data.out, data.width, data.height)
    atlas.wrapS = T.RepeatWrapping
    atlas.magFilter = T.LinearFilter
    atlas.minFilter = T.LinearMipmapLinearFilter
    atlas.generateMipmaps = true
    atlas.needsUpdate = true
    uniforms.bathymetry.value = atlas
  }
  const base = new T.Matrix3()
  const overcast = new T.Vector3()
  function update(cam, at, h, t, weather, planetTime = t) {
    const u = uniforms
    const day = localRay(at, sun)
    const skyLevel = smooth((day.y + 0.238) / 0.61)
    const glow = (1 - smooth((day.y + 0.033) / 0.43)) * smooth((day.y + 0.3) * 4.7)
    // Reconstruct the same ray as the terrain, including off-centre views.
    const p = cam.projectionMatrix.elements
    base.set(1 / p[0], 0, -p[8] / p[0], 0, 1 / p[5], -p[9] / p[5], 0, 0, 1)
    u.lookRay.value.setFromMatrix4(cam.matrixWorld).multiply(base)
    u.globalFrame.value.copy(localFrame(at))
    jetStart?.update(at)
    u.daylight.value.copy(day)
    u.equator.value.copy(localRay(at, pole))
    if (kin) {
      const v = localRay(at, kin.offset)
      v.y -= c.R + h
      v.sub(cam.position)
      u.moonRadius.value = kin.radius / v.length()
      u.moonRay.value.copy(v.normalize())
    }
    const night = 0.095 + 0.905 * skyLevel
    u.upper.value.fromArray(zenith).multiplyScalar(0.081 + 0.919 * skyLevel)
    u.mist.value.fromArray(rim).multiplyScalar(night)
    u.mist.value.lerp(new T.Vector3(0.843, 0.468, 0.294), glow * 0.61)
    u.baseLight.value = night
    u.dust.value = density / (1 + Math.max(0, h - 3750) * 0.0003)
    u.heightEye.value = h + cam.position.y
    u.starTime.value = t
    if (discharge) discharge.value = quiet?.matches ? 0 : 1
    polar?.update(planetTime)
    if (survey.galaxyLight.value) {
      litAt ??= t
      // A replay can seek backwards in simulation time. Do not un-develop
      // a plate that is already exposed and resident in the renderer.
      brightness.value = Math.max(brightness.value, survey.galaxyGain.value * smooth((t - litAt) / 1.1))
    }
    u.groundAir.value = chart.broken ? 0 : Math.min(1, chart.air > 0 ? 0.43 + 0.58 * chart.air : 0)
    if (atlas) {
      readyAt ??= t
      u.chartReady.value = smooth((t - readyAt) * 1.7)
      if (firstPass) {
        sharpenAt ??= t
        u.sharpen.value = smooth((t - sharpenAt) * 1.32)
        if (u.sharpen.value === 1) {
          firstPass.dispose()
          firstPass = null
          u.firstPass.value = atlas
        }
      }
    }
    cloud.visible = u.groundAir.value > 0.01 && c.solid && u.heightEye.value < 153000
    u.storm.value.set(0, 0, 0, 0)
    u.flurry.value.set(720, 0, 0, 0)
    u.rainBelt.value.set(0, 0)
    u.cloudTrack.value.set(0.015 * t, 0.003 * t, -0.008 * t)
    const salt = uniforms.sandLayer?.value?.sky
    if (salt) {
      const sand = salt.load * (1 - smooth((h - 2510) / 2850))
      u.dust.value += sand * 0.000164
      u.baseLight.value *= 1 - 0.135 * sand
      u.mist.value.lerp(overcast.set(0.97, 0.726, 0.472).multiplyScalar(night), sand * 0.421)
      u.cloudTrack.value.set(
        1127 * Math.sin(salt.seconds / 81000),
        416 * Math.sin(salt.seconds / 135000),
        759 * Math.cos(salt.seconds / 92000),
      )
    }
    if (weather) {
      const { dim, cloud, wet, falling, field, seconds } = weather
      const damp = wet * (1 - smooth((h - 2100) / 2800))
      u.storm.value.set(weather.rain, dim, damp * (1 - weather.front), field)
      u.flurry.value.set(weather.freeze, wet, weather.snow, u.heightEye.value - weather.freeze)
      u.rainBelt.value.set(cloud, field)
      u.rainFront.value.fromArray(weather.phase)
      // Keep cloud positions bounded for long sessions. The phase
      // follows the planet clock, not the browser's tab creation time.
      u.cloudTrack.value.set(
        1127 * Math.sin(seconds / 81000),
        416 * Math.sin(seconds / 135000),
        759 * Math.cos(seconds / 92000),
      )
      u.rippleAt.value.fromArray(unitPoint(at, c.R).map((x) => x % 256))
      const tone = night * (1 - 0.137 * dim)
      u.mist.value.lerp(overcast.set(0.57, 0.656, 0.712).multiplyScalar(tone), dim * 0.93)
      u.upper.value.lerp(overcast.set(0.279, 0.365, 0.458).multiplyScalar(tone), dim)
      u.dust.value += 0.000086 * dim + 0.000252 * falling
      u.baseLight.value = night * (1 - 0.22 * dim)
    }
    return { day, skyLevel, glow }
  }
  return {
    uniforms,
    sky,
    system,
    polar,
    cloud,
    update,
    setMap,
    dispose() {
      dropLight(survey)
      polar?.dispose()
      system?.dispose()
      quad.dispose()
      sky.material.dispose()
      cloud.material.dispose()
      atlas?.dispose()
      firstPass?.dispose()
      assets.dispose()
    },
  }
}
