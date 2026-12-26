// The same survey coordinates and system space used by the optical
// telescope. Convert X east / Y south / Z up to the descent frame and
// remove the planet's baseline in doubles before going to the GPU.
import * as T from 'three'
import { stars, starTints, KM_LY, lyPerUnit } from './galaxy.js'
import { celestialIndex } from './ephemerides.js'
import { cloudFields, sightUV } from './clouds.js'
import { transit } from './satellites.js'
import { relativeLights } from './starlight.js'

const tints = starTints.map((hex) => new T.Color(hex).convertLinearToSRGB())
export function primaryFlux(spectral, distance) {
  return relativeLights[spectral] / Math.max(1e-9, distance * distance)
}
export function chartCentre(chart) {
  const home = stars[chart.sector]
  if (!home) return [0, 0, 0]
  const body = Number.isInteger(chart.way) ? celestialIndex(home.id, chart.way)?.current : null
  const centre = body?.center ?? (!chart.broken ? home.bodies?.[chart.body - 1] : null) ?? [0, 0, 0]
  return [centre[0], centre[2], centre[1]]
}
export function nearChart(chart) {
  const home = stars[chart.sector]
  if (!home) return null
  const n = stars.length - 1
  const origin = chartCentre(chart).map((x) => x / KM_LY)
  const coords = new Float32Array(n * 3),
    light = new Float32Array(n * 4),
    ids = new Uint32Array(n)
  let j = 0
  for (const s of stars) {
    if (s === home) continue
    const x = (s.x - home.x) * lyPerUnit - origin[0],
      y = (s.z - home.z) * lyPerUnit - origin[1],
      z = (s.y - home.y) * lyPerUnit - origin[2]
    const d = Math.hypot(x, y, z)
    const tint = tints[s.star]
    ids[j] = s.id
    coords[3 * j] = x
    coords[3 * j + 1] = y
    coords[3 * j + 2] = z
    light[4 * j] = tint.r
    light[4 * j + 1] = tint.g
    light[4 * j + 2] = tint.b
    light[4 * j + 3] = primaryFlux(s.star, d)
    j++
  }
  return { coords, light, ids, origin }
}

// Unresolved background stars provide a faint sky beyond charted space.
// Their directions and colour temperatures stay fixed in the wider dish.
// Keep them out of the list of identifiable navigable systems.
export const outerCount = 32768
let remote
export function deepField() {
  if (remote) return remote
  let seed = 0x726164
  function uniform() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return (seed + 0.5) / 4294967296
  }
  const coords = new Float32Array(outerCount * 3),
    light = new Float32Array(outerCount * 4)
  for (let j = 0; j < outerCount; j++) {
    const lon = uniform() * Math.PI * 2
    const thin = j % 4 === 0
    const loft = thin
      ? Math.max(-0.85, Math.min(0.85, (uniform() + uniform() + uniform() - 1.5) * 0.42))
      : uniform() * 2 - 1
    const along = Math.sqrt(1 - loft * loft)
    const x = along * Math.sin(lon),
      y = loft,
      z = along * Math.cos(lon)
    coords[j * 3] = x * 8000
    coords[j * 3 + 1] = y * 8000
    coords[j * 3 + 2] = z * 8000
    const warm = uniform()
    const tint = warm < 0.23 ? [1, 0.801, 0.593] : warm < 0.75 ? [0.824, 0.885, 1] : [0.685, 0.819, 1]
    const mag = 8.32 - 2.03 * uniform() ** 3 - (thin ? 0.31 : 0)
    light[j * 4] = tint[0]
    light[j * 4 + 1] = tint[1]
    light[j * 4 + 2] = tint[2]
    light[j * 4 + 3] = 0.482 * 10 ** (-0.4 * mag)
  }
  remote = { coords, light }
  return remote
}

// Integrate a smooth absorbing envelope for each luminous survey plate.
// The distance window keeps local bright stars in front of remote clouds.
// The metre-scale change along a flight is negligible here. Run once per
// chart and keep the resulting colour with the immutable instance data.
export function veilStars(sector, centre, coords, light) {
  const plates = cloudFields(sector, centre)
  const d = [0, 0, 0]
  for (let v = 0, p = 0; v < coords.length; v += 3, p += 4) {
    const len = Math.hypot(coords[v], coords[v + 1], coords[v + 2])
    if (len < 1e-8) continue
    for (let j = 0; j < 3; j++) d[j] = coords[v + j] / len
    let tau = 0
    for (const q of plates) {
      if (len < q.distance * 0.72) continue
      const z = d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2]
      if (z <= q.limit) continue
      const uv = sightUV(q, d)
      if (!uv) continue
      const x = uv[0] - 0.5,
        y = uv[1] - 0.5
      const core = Math.max(0, 1 - 4 * (x * x + y * y))
      const frac = Math.min(1, (len / q.distance - 0.72) / 0.56)
      tau += q.flux * core * core * frac * frac * (3 - 2 * frac)
    }
    light[p] *= Math.exp(-0.225 * tau)
    light[p + 1] *= Math.exp(-0.415 * tau)
    light[p + 2] *= Math.exp(-0.735 * tau)
  }
}

const vertex = `
attribute vec3 primary;
attribute vec4 starlight;
uniform mat3 globalFrame;
uniform vec3 daylight, moonRay;
uniform float worldR, heightEye, groundAir, moonRadius, lookMoon, solarSize;
uniform vec2 screenSize;
uniform vec4 storm;
varying vec2 offset;
varying vec3 energy;
varying float gain;
varying vec3 dir;
void main(){
  // An angular point source keeps its apparent width in detector pixels
  // as the field narrows. Each quad extends beyond its centre so that a
  // star enters gradually at the film edge.
  vec3 eye=vec3(cameraPosition.x,worldR+heightEye,cameraPosition.z);
  vec3 ray=normalize(primary*globalFrame-eye/9.4607304725808e15);
  vec3 local=mat3(viewMatrix)*ray;
  vec4 p=projectionMatrix*vec4(local,1.);
  float dip=sqrt(max(0.,1.-worldR*worldR/dot(eye,eye)));
  float horizon=dot(normalize(eye),ray)+dip;
  float pixel=2./(screenSize.y*projectionMatrix[1][1]);
  float shade=smoothstep(-.41*pixel,1.75*pixel,horizon);
  float sun=length(daylight-ray);
  shade*=smoothstep(solarSize,solarSize+max(.00001,pixel*2.),sun);
  if(lookMoon>.5&&dot(ray,moonRay)>0.){
    float gap=length(cross(ray,moonRay));
    shade*=smoothstep(moonRadius-.47*pixel,moonRadius+1.14*pixel,gap);
  }
  if(local.z>=-.001||shade<.0001){
    gl_Position=vec4(2.,2.,0.,1.);
    return;
  }
  // Smooth camera response on top of inverse-square stellar flux.
  float lens=clamp(log2(projectionMatrix[1][1]*.5),0.,4.);
  float exposure=starlight.w*(390.+65.*lens);
  gain=clamp(log2(1.+exposure)*.188,0.,1.);
  float scale=clamp(screenSize.y/1032.,.81,1.78);
  float core=(.663+.721*gain)*scale;
  offset=position.xy*9.5;
  p.xy+=2.*offset*core*p.w/screenSize;
  gl_Position=vec4(p.xy,p.w*.995,p.w);
  float path=groundAir*exp(-max(heightEye,0.)*.000104)*inversesqrt(horizon*horizon+.022);
  if(local.z<.0&&ray.y<0.){
    float miss=length(cross(eye,ray))-worldR;
    path+=5.2*groundAir*exp(-max(.0,miss)*.000093)*smoothstep(.0,.06,-ray.y);
  }
  float day=smoothstep(-.192,.047,daylight.y);
  float haze=1.-smoothstep(8400.,68100.,heightEye);
  shade*=1.-smoothstep(.0,.3,groundAir)*day*haze;
  shade*=1.-.76*storm.y;
  vec3 dust=exp(-vec3(.116,.175,.291)*path);
  energy=starlight.rgb*dust*shade*(1.72*exposure/(1.+.73*exposure));
  dir=ray;
}
`
const fragment = `
${transit}
uniform float hasRings,worldR,heightEye;
uniform vec3 equator;
uniform sampler2D bandProfile;
varying vec2 offset;
varying vec3 energy;
varying float gain;
varying vec3 dir;
void main(){
  vec3 col=energy*(1.-transitLight().a);
  float r2=dot(offset,offset);
  if(r2>90.)discard;
  if(hasRings>.5){
    vec3 eye=vec3(cameraPosition.x,worldR+heightEye,cameraPosition.z);
    float d=dot(equator,dir);
    if(abs(d)>.000001){
      float t=-dot(equator,eye)/d;
      float r=length(eye+t*dir)/worldR;
      if(t>0.&&r>1.23&&r<2.21){
        float tau=texture2D(bandProfile,vec2((r-1.23)/.98,.5)).r;
        col*=exp(-tau*1.7/max(.02,abs(d)));
      }
    }
  }
  float kernel=exp(-r2*.69);
  float shoulder=(.052+.149*gain)*exp(-.082*r2);
  vec2 spike=exp(-3.76*offset*offset);
  float diffraction=(spike.x+spike.y)*exp(-.035*r2)*.185*gain*gain;
  vec3 photons=col*(kernel+shoulder+diffraction)*(1.-smoothstep(56.,90.,r2));
  gl_FragColor=vec4(1.-exp(-photons),1.);
}
`

// Small quads avoid centre clipping at the edge of a narrow lens. Keep
// attributes immutable from the instant the flight chart is installed.
export function primaryField(chart, u) {
  const catalogue = nearChart(chart)
  if (!catalogue) return
  const far = deepField()
  const count = catalogue.ids.length + outerCount
  const coords = new Float32Array(count * 3),
    light = new Float32Array(count * 4)
  coords.set(catalogue.coords)
  coords.set(far.coords, catalogue.coords.length)
  light.set(catalogue.light)
  light.set(far.light, catalogue.light.length)
  veilStars(chart.sector, chartCentre(chart), coords, light)
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.setAttribute('primary', new T.InstancedBufferAttribute(coords, 3))
  g.setAttribute('starlight', new T.InstancedBufferAttribute(light, 4))
  g.instanceCount = count
  const screenSize = new T.Vector2()
  const m = new T.ShaderMaterial({
    uniforms: {
      satelliteBox: { value: new T.Vector4() },
      satellitePlate: { value: null },
      ...u,
      screenSize: { value: screenSize },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneMinusDstColorFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
  const root = new T.Mesh(g, m)
  root.frustumCulled = false
  root.name = 'Stellar catalogue'
  return {
    root,
    update(gl) {
      gl.getDrawingBufferSize(screenSize)
      root.visible = u.daylight.value.y < 0.05 || u.heightEye.value > 8400 || u.groundAir.value < 0.3
    },
    dispose() {
      root.removeFromParent()
      m.dispose()
      g.dispose()
    },
  }
}
