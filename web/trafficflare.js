import { shipModel } from './shipkeys.js'
import * as T from 'three'
import { receiveWave } from './receivewave.js'
import { transitHeight } from './gateevents.js'
import { pilotPhase } from './approachplan.js'
import { shipLength } from './vessels.js'

// Spectators see the light of a handover after the authority has moved
// the ship. Each path begins tangent to the aperture normal, then bends
// to the actual local arrival or departure, even for an oblique approach.
// No projected ships, click targets, or remote coordinates are involved.
const vertex = `
uniform vec3 end, normalAxis, wing;
uniform float time, nearRadius, span, hull, arriving, spread, phaseOffset;
varying vec3 point;
const float tau=6.2831853;
void main(){
  float a=uv.x*tau, s=uv.y;
  float v=1.-s;
  float q=s*v;
  float drift=sin(7.*a+4.*s+2.*time+phaseOffset)+.45*sin(13.*a-18.*s-3.*time);
  float nozzle=min(.89*span,max(1.3*nearRadius,.19*span));
  vec3 ramp=normalAxis*nozzle;
  vec3 middle=end*s*s*(2.-s)+ramp*q*v;
  vec3 along=normalize(end*s*(4.-3.*s)+ramp*v*(1.-3.*s));
  vec3 flank=cross(wing,along);
  float phase=a+s*(1.7+.42*sin(s*5.+time))-.4*time+phaseOffset;
  float r=mix(nearRadius,hull,s);
  float front=mix(1.-s,s,arriving);
  float edge=exp(-abs(front-time*1.42)*8.);
  float longRun = smoothstep(2.6,7.,span);
  r*=.69+.21*v+.043*q*drift+.068*edge;
  r+=q*(.72*time+.25*edge+.27*drift)*(.18+.82*longRun);
  vec3 ray=wing*cos(phase)+flank*sin(phase);
  point=vec3(a,s,drift);
  // Thin the individual rays when many ships draw from one aperture.
  // Keep the terminal halo sized to its particular receiving hull.
  float crowd=mix(spread,1.,smoothstep(.58,1.,s)*.38);
  vec3 lane=wing*cos(phaseOffset)+cross(normalAxis,wing)*sin(phaseOffset);
  middle+=lane*(1.-spread)*nearRadius*.79*v*v;
  vec3 pos=middle+ray*r*crowd;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`
const fragment = `
uniform float time, arriving, spread;
uniform vec3 hue;
varying vec3 point;
float ribs(float x,float w){return exp(-w*abs(sin(x)));}
void main(){
 float a=point.x,s=point.y,n=point.z;
 float p=mix(1.-s,s,arriving);
 float lead=p-time*1.42;
 float fringes=.31*sin(a*3.+s*3.)+.26*sin(a*5.-s*1.7)+.33*n;
 float curl=sin(13.*p-time*8.+a*3.);
 float arc=a*6.+fringes-.57*time;
 float strand=ribs(arc+.11*curl,9.);
 float fine=ribs(arc*5.+.39*n,7.);
 float glint=ribs(arc*13.+sin(a*31.+s*4.)*.49,4.);
 float band=ribs(lead*22.+n*.019,7.);
 float edge=exp(-abs(lead)*56.);
 float wave=exp(-abs(lead)*6.);
 float plasma=(.021+strand*.39+fine*.069+glint*.039+band*.067)*(.27+.73*wave);
 plasma+=edge*.51+(.064+strand*.23+fine*.068)*wave;
 float fade=(1.-smoothstep(.27,1.,time))*(1.-smoothstep(.93,1.,s));
 vec3 tint=mix(hue,vec3(.91,.987,1.),.15+edge*.46+strand*.18+wave*.16);
 float strength=mix(.25+.75*spread,1.,smoothstep(.06,.73,s));
 gl_FragColor=vec4(tint,plasma*fade*strength);
}`

const seconds = 1.6
const maxVisible = 32
function flare(geometry) {
  const uniforms = {
    hue: { value: new T.Color() },
    normalAxis: { value: new T.Vector3() },
    wing: { value: new T.Vector3() },
    end: { value: new T.Vector3() },
  }
  for (const name of ['nearRadius', 'span', 'time', 'arriving', 'hull', 'spread', 'phaseOffset'])
    uniforms[name] = { value: 0 }
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
  )
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.renderOrder = 1
  return { mesh, u: uniforms }
}
export function trafficFlare(scene, canvas) {
  const wave = receiveWave(canvas)
  const pool = []
  const scale = new T.Vector3(),
    hot = new T.Color(0xffb674),
    cold = new T.Color(0x6af3ff)
  let geometry
  function clear() {
    wave.clear()
    for (const p of pool) {
      if (!p.event) continue
      p.mesh.removeFromParent()
      p.event = null
    }
    if (canvas.dataset.trafficPulse) delete canvas.dataset.trafficPulse
  }
  function start(p, q, disk, s, y) {
    const { mesh, u } = p
    disk.getWorldPosition(mesh.position)
    disk.getWorldScale(scale)
    const end = u.end.value.set(q.x, y, -q.y).sub(mesh.position)
    u.span.value = end.length()
    if (u.span.value < 0.025) return false
    const normal = disk.getWorldDirection(u.normalAxis.value)
    if (normal.dot(end) < 0) normal.negate()
    const wing = u.wing.value.crossVectors(normal, end)
    if (wing.lengthSq() < 1e-9) wing.set(0, 1, 0).applyQuaternion(disk.getWorldQuaternion(mesh.quaternion))
    wing.normalize()
    mesh.quaternion.identity()
    u.nearRadius.value = scale.x * 607
    u.hull.value = Math.max(0.081, shipLength(q.packet ? 10 : shipModel(q.hull), s.catalog) * 0.00072)
    u.arriving.value = q.arriving ? 1 : 0
    u.phaseOffset.value = ((pilotPhase(q.ship) % 997) * 2.39996323) % (2 * Math.PI)
    u.hue.value.copy(disk.material.uniforms.tone.value).lerp(q.arriving ? cold : hot, 0.72)
    p.event = q
    scene.add(mesh)
    return true
  }
  function draw(s, t, disk) {
    if (!disk) return clear()
    let n = 0,
      waveAge = 1,
      arrivals = 0,
      mark = ''
    for (const q of s.gateWatch.events()) {
      const age = Math.max(0, t - q.at) / seconds
      if (age >= 1 || q.quiet) continue
      // Anonymous arrivals illuminate the aperture via relayPulse. Never
      // synthesize a nearby hull position to draw a traffic line.
      if (q.hidden) {
        waveAge = Math.min(waveAge, age)
        arrivals += q.count
        mark += (mark ? ' ' : '') + 'in-' + q.frame
        continue
      }
      if (n === pool.length) {
        geometry ??= new T.PlaneGeometry(1, 1, 72, 42)
        pool.push(flare(geometry))
      }
      const p = pool[n]
      if (p.event !== q && !start(p, q, disk, s, transitHeight(q))) continue
      p.u.time.value = age
      mark += (mark ? ' ' : '') + (q.arriving ? 'in' : 'out') + '-' + q.frame
      n++
      if (n === maxVisible) break
    }
    wave.draw(disk, waveAge, arrivals)
    if (n) {
      const spread = 1 / Math.pow(n, 0.43)
      for (let i = 0; i < n; i++) {
        const p = pool[i]
        p.u.spread.value = spread
      }
    }
    for (let i = n; i < pool.length; i++) {
      const p = pool[i]
      if (!p.event) break
      p.mesh.removeFromParent()
      p.event = null
    }
    if (mark && mark !== canvas.dataset.trafficPulse) canvas.dataset.trafficPulse = mark
    else if (!mark && canvas.dataset.trafficPulse) delete canvas.dataset.trafficPulse
  }
  return { clear, draw }
}
