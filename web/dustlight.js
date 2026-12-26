// The distant fields reuse the 4 x 4 survey atlas from the galaxy chart.
// Only the current region loads a full-resolution plate. Textures belong
// to their renderer: the main sky and the gate share the same two maps.
import * as T from 'three'
import { environment } from './regions.js'
import { skyPlume } from './stardust.js'
import { cloudFields, plateTransform } from './clouds.js'
import { stars } from './galaxy.js'
export function backdrop(texture) {
  return {
    galaxyLight: null,
    galaxyGain: 0,
    skyMosaic: texture('skychart'),
    highDust: texture('intertide', true),
    cloudFrames: new Float32Array(256),
    localPlate: -1,
  }
}
// Each camera owns its sampler. Canvas images come from a shared,
// bounded cache. In-flight work is detached before a change of system.
export function dropLight(uniforms) {
  const slot = uniforms.galaxyLight
  slot.cancel?.()
  slot.cancel = null
  slot.value?.dispose()
  slot.value = null
  slot.id = undefined
  uniforms.galaxyGain.value = 0
}
export function sightLight(uniforms, id, redraw = null) {
  const slot = uniforms.galaxyLight
  const enabled = localStorage.swSaver !== 'true'
  const target = enabled ? id : -1
  if (slot.id === target) return
  dropLight(uniforms)
  slot.id = target
  if (!enabled) return
  let sameTurn = true
  slot.cancel = skyPlume(id, (image) => {
    if (slot.id !== id) return
    const tex = new T.CanvasTexture(image)
    tex.wrapS = T.RepeatWrapping
    tex.minFilter = tex.magFilter = T.LinearFilter
    tex.generateMipmaps = false
    slot.value = tex
    uniforms.galaxyGain.value = 0.38
    if (!sameTurn) redraw?.()
  })
  sameTurn = false
}
export function alignClouds(uniforms, id, origin, redraw = null) {
  sightLight(uniforms, id, redraw)
  const frame = uniforms.cloudFrames
  const last = frame.position
  if (last && last.id === id && last.x === origin[0] && last.y === origin[1] && last.z === origin[2]) return
  frame.position = { id, x: origin[0], y: origin[1], z: origin[2] }
  uniforms.localPlate.value = stars[id].region
  plateTransform(frame.value, cloudFields(id, origin))
}
export const dustlight = `
 uniform mat4 cloudFrames[16];
 uniform sampler2D skyMosaic,highDust,galaxyLight;
 uniform float galaxyGain;
 uniform float localPlate;
 // Use the already-prefiltered survey for the diffuse component of
 // a long exposure. The cockpit supplies the sub-pixel stellar pass.
 vec3 cloudSample(sampler2D plateSampler,vec2 uv){
   #ifdef FLIGHT_SKY
     if(telephoto>.0)return mix(texture2D(plateSampler,uv).rgb,textureLod(plateSampler,uv,1.87).rgb,telephoto);
   #endif
   return texture2D(plateSampler,uv).rgb;
 }
 // Latitude fades to zero at the poles, and longitude is wrapped.
 // The smooth window kills any residual colour at a plate seam.
 vec3 wisp(vec3 d){
   vec2 st=vec2(.5+atan(d.x,-d.z)*.1591549431,.5+asin(clamp(d.y,-1.,1.))*.476);
   vec2 edge=1.-smoothstep(vec2(.412,.363),vec2(.5),abs(st-.5));
   return cloudSample(highDust,st)*(edge.x*edge.y);
 }
 vec3 carrier(vec3 n,vec3 disk,sampler2D galactic,sampler2D primaryPlate) {
   vec2 st=vec2(.5+atan(disk.x,disk.z)*.1591549431,.507+asin(clamp(disk.y,-1.,1.))/2.12);
   vec2 falloff=1.-smoothstep(vec2(.435,.38),vec2(.5),abs(st-.5));
   vec3 base=cloudSample(galactic,st)*(.76+.21*disk.z)*(falloff.x*falloff.y);
   vec3 dustA=vec3(.8*n.x-.6*n.z,.6*n.x+.8*n.z,-n.y);
   vec3 dustB=vec3(.7071*(n.y-n.x),.7071*(n.y+n.x),n.z);
   vec3 haze=wisp(dustA)*vec3(.61,.62,.67)+wisp(dustB)*vec3(.45,.41,.39);
   vec3 substrate=vec3(.003,.008,.019)+base+haze;
   if(galaxyGain>0.){
     vec2 at=vec2(.5+atan(n.x,-n.z)*.1591549431,.5+asin(clamp(n.y,-1.,1.))*.3183098862);
     vec3 emission=texture2D(galaxyLight,at).rgb;
     substrate+=emission*galaxyGain*(1.-clamp(substrate,0.,1.));
   }
   vec3 radiance=vec3(0.);
   float opticalDepth=0.;
   for(int i=0;i<16;i++){
     mat4 item=cloudFrames[i];
     float z=dot(n,item[2].xyz);
     if(z<=item[2].w)continue;
     vec2 tangents=vec2(dot(n,item[0].xyz),dot(n,item[1].xyz));
     vec2 uv=vec2(atan(tangents.x,z)*item[0].w,asin(clamp(tangents.y,-1.,1.))*item[1].w)+vec2(.49,.60);
     vec2 edge=abs(uv-.5);
     if(max(edge.x,edge.y)>=.5)continue;
     vec2 mask=1.-smoothstep(vec2(.313,.285),vec2(.5),edge);
     float weight=mask.x*mask.y*(1.-smoothstep(.70,1.19,length((uv-.5)*2.)));
     vec3 sampleLight;
     if(localPlate==item[3].w)sampleLight=cloudSample(primaryPlate,uv);
     else sampleLight=cloudSample(skyMosaic,item[3].xy+uv*.25);
     float gain=weight*item[3].z;
     vec3 layer=sampleLight*vec3(.89,.85,.83)*(.49+.51*smoothstep(.432,.67,uv.y));
     radiance+=layer*gain;
     opticalDepth+=gain;
   }
   // Add emissive filaments on the far side of the dust. A dense
   // foreground hides detail behind it, without sorting or draw pops.
   return substrate*exp(-1.8*opticalDepth)+radiance/(1.+.44*max(0.,opticalDepth-1.));
 }
`

// Both the optical camera and the descent see this same celestial sphere.
export const panorama = `
uniform sampler2D pano,cloud;
${dustlight}
uniform mat3 axes;
uniform float exposure;
vec3 skyAt(vec3 d){
 return vec3(.004,.006,.012)+carrier(d,axes*d,pano,cloud)*exposure;
}
`
export function setSurveySky(bg, id, get) {
  const s = stars[id],
    env = environment(id)
  const forward = new T.Vector3(-s.x - 17, -s.z - 3, -s.y + 12).normalize()
  const up = new T.Vector3(-0.18, 1, 0.047)
  up.addScaledVector(forward, -forward.dot(up)).normalize()
  const right = new T.Vector3().crossVectors(forward, up)
  bg.axes.value.set(...right.toArray(), ...up.toArray(), ...forward.toArray())
  bg.cloud.value = get(env.sky)
}
