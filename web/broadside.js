import * as T from 'three'
import { warheads } from './warheads.js'
import { missileStream, motorPower, clearTube } from './missilestream.js'
import { engineWash } from './exhaustarc.js'
import { flashBank } from './battlelight.js'
import { batteryLight, warheadHues } from './coil.js'

// Each optical layer costs one depth-tested draw for the whole field.
// These are optical components of reported shots. They never acquire a
// target, count a new hit, or alter the strike point on the original hull.
const quad = new T.PlaneGeometry(2, 2)
function layer(scene, name, count, vertexShader, fragmentShader, shape = quad, materials) {
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(shape.index)
  geo.setAttribute('position', shape.attributes.position)
  const attributes = ['origin', 'tip', 'flux']
  if (shape !== quad) attributes.push('curve')
  const stride = attributes.length * 4
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(count * stride), stride)
  buffer.setUsage(T.DynamicDrawUsage)
  for (const [i, key] of attributes.entries())
    geo.setAttribute(key, new T.InterleavedBufferAttribute(buffer, 4, i * 4))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      vertexShader: 'attribute vec4 ' + attributes.join(', ') + ';\n' + vertexShader,
      fragmentShader,
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      ...materials,
    }),
  )
  mesh.name = name
  mesh.renderOrder = 9
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.raycast = () => {}
  let at = 0
  return {
    add(p, r, q, width, tint, power, curvature) {
      if (!(power > 0.008) || at >= buffer.array.length) return
      const data = buffer.array
      p.toArray(data, at)
      data[at + 3] = r
      q.toArray(data, at + 4)
      data[at + 7] = width
      tint.toArray(data, at + 8)
      data[at + 11] = power
      curvature?.toArray(data, at + 12)
      at += stride
    },
    flush() {
      mesh.visible = at > 0
      geo.instanceCount = at / stride
      if (at) {
        // Keep spare pools out of scene traversal and shader warmup.
        // Attach each layer once, on the frame of its first live instance.
        if (!mesh.parent) scene.add(mesh)
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, at)
        buffer.needsUpdate = true
      }
      at = 0
    },
  }
}

// The luminous aperture has a narrow horizontal diffraction lobe. It
// stays at the depth of its source. Near-camera clipping also suppresses
// the star when the pilot looks out along a gun barrel.
const starVertex = `
  varying vec2 v;
  varying vec4 light;
  void main() {
    vec4 c=viewMatrix*vec4(origin.xyz,1.);
    float size=origin.w*projectionMatrix[1][1]/max(.0001,-c.z);
    float scale=clamp(size,tip.w,.42);
    v=position.xy*vec2(2.8,1.);
    c.xy+=v*scale*(-c.z)/projectionMatrix[1][1];
    float drop=smoothstep(.01,.16,-c.z)*(1.-smoothstep(.42,2.3,size));
    light=vec4(flux.rgb,flux.a*drop*min(1.,size/scale+.26));
    gl_Position=projectionMatrix*c;
  }
`
const starPixel = `
  varying vec2 v;
  varying vec4 light;
  void main() {
    vec2 a=abs(v);
    float pixel=min(.1,max(.002,fwidth(v.y)*.42));
    float r=length(v);
    float shoulder=exp2(-10.*r);
    float blade=exp2(-a.y*1.48/(pixel+.012))*exp2(-1.9*a.x);
    blade*=.32+.68*.012/(pixel+.012);
    float ray=exp2(-abs(a.x-.63*a.y)*2./(.013+pixel)-r*7.);
    float core=exp2(-r*3./(.052+pixel));
    vec3 colour=light.rgb*(shoulder*2.3+exp2(-4.9*r)*.36+blade*1.21+ray*.41);
    colour+=mix(vec3(1.),light.rgb,.08)*(5.*core+shoulder*shoulder*.47+blade*.18);
    gl_FragColor=vec4(colour,light.a*(1.-smoothstep(.53,1.,max(a.x/2.8,a.y))));
  }
`

const trailVertex = `
  varying vec2 st;
  varying vec4 light;
  void main() {
    vec3 a=(viewMatrix*vec4(origin.xyz,1.)).xyz;
    vec3 b=(viewMatrix*vec4(tip.xyz,1.)).xyz;
    vec3 n=cross(b-a,-a);
    n*=inversesqrt(max(1.e-16,dot(n,n)));
    float u=.5+.5*position.x;
    vec3 p=mix(a,b,u);
    float r=clamp(-p.z*origin.w/projectionMatrix[1][1],.000035,.091);
    p+=n*position.y*r*mix(tip.w,1.,u);
    st=vec2(u,position.y);
    light=flux;
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`
const trailPixel = `
  varying vec2 st;
  varying vec4 light;
  void main() {
    float r=min(1.,abs(st.y));
    float aa=clamp(.42*fwidth(st.y),.014,.43);
    float spine=exp2(-pow(r/(.146+aa),2.))*.168/(.146+aa);
    float hot=smoothstep(.68,1.,st.x);
    float along=clamp(st.x,0.,1.);
    float fade=along*along*(.62+hot*.85)*smoothstep(.0,.12,1.-along);
    vec3 col=light.rgb*(exp2(-6.*r*r)*.9+spine)+vec3(1.,.95,.84)*spine*(1.+hot);
    gl_FragColor=vec4(col,light.w*fade*(1.-smoothstep(.72,1.,r)));
  }
`

// Only the heavy prism batteries have a wide exit plume.
// The first few kilometres of the optical path pass through a pair of
// collapsing shock cells. Sweep real cross-sections around the firing
// axis so an end-on view retains the bore and occlusion by the ship.
const throatVertex = `
  varying vec4 flow;
  varying vec4 radiance;
  void main(){
    float t=tip.w;
    vec3 axis=normalize(tip.xyz-origin.xyz);
    float x=.5+.5*position.y;
    float turn=3.14159265*position.x;
    vec3 radial=curve.xyz*cos(turn)+cross(axis,curve.xyz)*sin(turn);
    float t0=1.-exp(-32.*t);
    float x0=x*(.22+.78*t0);
    float phase=10.33*x0-.81*t0;
    float lip=sin(phase);
    float folding=abs(lip)*exp(-x0*2.3);
    float hot=.64+.36*exp(-t*5.);
    float width=(.135+folding*1.64)*(.42+.58*smoothstep(0.,.08,x0));
    float textureA=sin(5.*turn-15.*x0+t*13.)*.09+sin(13.*turn+7.*x0)*.051;
    vec3 p=mix(origin.xyz,tip.xyz,x0)+radial*origin.w*width*hot*(1.+textureA);
    vec3 eye=cameraPosition-p;
    float oblique=1.-abs(dot(radial,normalize(eye)));
    flow=vec4(x,turn,phase,t);
    radiance=vec4(flux.rgb,flux.a*(.23+.66*oblique*oblique)*smoothstep(.1,2.,length(eye)));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const throatPixel = `
  varying vec4 flow;
  varying vec4 radiance;
  void main(){
    float x=flow.x,a=flow.y,p=flow.z,t=flow.w;
    float twist=3.*a-11.*x+t*14.;
    float channel=cos(7.*a+15.*x+1.86*sin(twist)-21.*t);
    float weave=cos(17.*a-21.*x+2.*channel+19.*t);
    float gas=.41+.34*channel+.21*weave;
    float knot=exp2(-17.*sin(p)*sin(p));
    float rim=exp2(-7.*cos(p)*cos(p));
    float v=(.38*gas+.12+.63*rim)*exp(-1.31*x);
    vec3 plume=radiance.rgb*(v+knot)+vec3(1.,.95,.88)*(.44*knot+.17*gas*gas);
    float fade=smoothstep(0.,.039,x)*(1.-smoothstep(.45,1.,x));
    gl_FragColor=vec4(plume,radiance.a*fade);
  }
`

// A charge packet has a hot bow, a pair of induction collars and a
// rapidly cooling wake. Render only the short occupied part of the line.
const chargeVertex = `
  varying vec2 uvBeam;
  varying vec4 pulse;
  varying float polarity;
  void main(){
    vec3 a=(viewMatrix*vec4(origin.xyz,1.)).xyz;
    vec3 b=(viewMatrix*vec4(tip.xyz,1.)).xyz;
    vec3 lateral=cross(b-a,-a);
    lateral*=inversesqrt(max(1.e-15,dot(lateral,lateral)));
    float u=.5+.5*position.x;
    vec3 p=mix(a,b,u);
    float s=clamp(-p.z*origin.w/projectionMatrix[1][1],.00008,.137);
    p+=lateral*position.y*s;
    uvBeam=vec2(u,position.y);
    polarity=tip.w;
    pulse=vec4(flux.rgb,flux.a*smoothstep(.012,.22,-p.z));
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`
const chargePixel = `
  varying vec2 uvBeam;
  varying vec4 pulse;
  varying float polarity;
  float curve(float v){return exp2(-v*v);}
  void main(){
    float u=uvBeam.x,v=abs(uvBeam.y);
    float aa=clamp(fwidth(uvBeam.y)*.43,.021,.34);
    float spread=clamp(fwidth(uvBeam.x),.008,.214);
    float d=1.-u;
    float gas=smoothstep(.0,.84,u);
    float head=curve((d-.13)/(.095+spread));
    float tail=curve(v/(.087+aa))*gas;
    float bow=curve(length(vec2((d-.16)*3.21,v))/(.324+aa));
    float rim=.21+.119*polarity;
    float lens=length(vec2(v,(u-.52)*4.38));
    float throat=length(vec2(v,(u-.24)*4.52));
    float collar=curve((lens-rim)/(.045+aa))+.7*curve((throat-rim*.74)/(.031+aa));
    collar*=1.-smoothstep(.02,.122,spread);
    float cov=gas*(.35+1.68*head)*curve(v/(.32+.087*polarity));
    vec3 col=pulse.rgb*(cov+1.49*bow+.72*tail+.63*collar);
    col+=mix(vec3(1.),pulse.rgb,.18)*(.59*bow+.48*head+.92)*tail*.128/(.074+aa);
    gl_FragColor=vec4(col,pulse.w*smoothstep(0.,.082,d)*(1.-smoothstep(.68,.98,v)));
  }
`

const axis = new T.Vector3(),
  ortho = new T.Vector3(),
  transverse = new T.Vector3()
const a = new T.Vector3(),
  b = new T.Vector3(),
  ray = new T.Vector3()
const hue = new T.Color(),
  pale = new T.Color(),
  white = new T.Color(0xffeccd)
function axes(n) {
  if (Math.abs(n.y) < 0.8) ortho.set(0, 1, 0)
  else ortho.set(0, 0, 1)
  ortho.cross(n).normalize()
  transverse.crossVectors(n, ortho)
}
// Stable seeds on both sides of a frame skip.
function sample(x) {
  let h = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function broadside(scene) {
  const bank = flashBank(scene)
  const wash = engineWash(layer.bind(null, scene))
  const stars = layer(scene, 'Ordnance glare', 184, starVertex, starPixel)
  const trails = layer(scene, 'Incandescent fragments', 2688, trailVertex, trailPixel)
  const charges = layer(scene, 'Pulse train', 256, chargeVertex, chargePixel)
  const missiles = missileStream(scene)
  const impact = warheads(layer.bind(null, scene), sample)
  const coil = batteryLight(layer.bind(null, scene), bank, flare)
  const throat = layer(scene, 'Prism vent', 12, throatVertex, throatPixel, new T.PlaneGeometry(2, 2, 56, 44))
  let activity = 0,
    eye
  function start(cam, now = 0, sector) {
    missiles.begin(cam, now, sector)
    eye = cam?.position
    bank.start(cam)
    activity = 0
  }
  function flare(p, size, color, energy, minimum = 0.042) {
    stars.add(p, size, p, minimum, color, energy)
  }
  // Individual pellets leave points within a finite muzzle. With no
  // steering thrust each one follows a straight segment to the contact.
  function fire(fx, start, end, length, tint, age, transit, fitted = false) {
    const laser = fx.effect === 'prism'
    const steel = fx.effect === 'shard'
    const size = 0.21 + Math.sqrt(Math.min(18, length)) * 0.67
    const span = start.distanceTo(end)
    if (span < 0.01) return
    axis.subVectors(end, start).multiplyScalar(1 / span)
    hue.setHex(tint)
    const strength = (laser ? 1.22 : 0.95) * (0.68 + 0.46 * Math.min(size, 1.7))
    const burn = strength * (laser ? Math.max(0, 1 - age * 1.67) : Math.exp(-age * 13))
    const radius = Math.min(span * 0.29, 0.16 + 0.65 * size)
    if (!laser && burn > 0.018) {
      flare(start, radius, hue, burn * 1.42)
      bank.lamp(start, axis, tint, radius * 1.67, burn * 4.3)
    }
    if (fx.optics) coil.discharge(fx, start, end, size, age, transit)
    if (!(transit > 0) || age > (laser ? 0.58 : transit)) return
    activity++
    if (laser) {
      // At orbital engagement ranges the light reaches the target
      // within a frame. The hit flash may outlast the light itself.
      if (fx.optics?.spool == null) {
        const width = Math.min(span * 0.009, 0.003 + 0.007 * Math.sqrt(Math.max(length, 0)))
        coil.laser(start, end, width, tint, burn, age)
      }
      if (length > 4 && span > 0.4) {
        const mass = Math.min(1, (length - 4) / 9)
        const height = Math.min(length * 0.048, span * 0.23)
        const width = Math.min(height * 0.109, length * 0.009)
        const peak = burn * mass * (0.51 + 1.3 * Math.exp(-age * 6))
        axes(axis)
        a.copy(start).addScaledVector(axis, height)
        throat.add(start, width, a, age, hue, peak, ortho)
        b.copy(start).addScaledVector(axis, height * 0.367)
        flare(b, width * 1.29, hue, peak * 0.64, 0.022)
        bank.lamp(b, axis, tint, Math.max(2, height), peak * 3)
      }
      return
    }
    // A short, staggered train of pulse rounds. Fragmentation batteries
    // instead disperse in a wider fan and converge on the same contact.
    const part = age / transit
    axes(axis)
    const group = length < 0.08 ? 1 : steel ? 7 : 3
    // A resolved physical aperture already supplies the lateral offset.
    // Keep the launch train staggered in time along that same bore.
    const drift = fitted ? 0 : Math.min(span * 0.002, length * 0.004, steel ? 0.018 : 0.007)
    const opening = sample(fx.seq * 37) * 6.283
    for (let i = 0; i < group; i++) {
      const seed = (fx.seq % 65521) * 57 + i * 7
      const theta = opening + (steel ? i * 2.4 + sample(seed) * 0.43 : i * 2.094)
      const lateral = (0.37 + 0.63 * sample(seed + 1)) * drift
      const head = part - (1 - part) * (steel ? 0.38 * sample(seed + 2) : i * 0.268)
      if (head <= 0) continue
      const tail = Math.max(0, head - (steel ? 0.048 + 0.051 * sample(seed + 3) : 0.117))
      ray.copy(ortho).multiplyScalar(Math.sin(theta)).addScaledVector(transverse, Math.cos(theta))
      a.lerpVectors(start, end, tail).addScaledVector(ray, (1 - tail) * lateral)
      b.lerpVectors(start, end, head).addScaledVector(ray, (1 - head) * lateral)
      if (steel) trails.add(a, 0.00397, b, 0.24, hue, strength * 2.43)
      else charges.add(a, 0.0123, b, i % 2, hue, strength * 2.11)
      if (!i || !steel)
        flare(b, radius * (steel ? 0.18 : 0.226), hue, strength * (steel ? 0.59 : 0.98), 0.016)
    }
  }

  function hit(fx, p, n, length, tint, t, skin) {
    if (t < 0 || t > 0.655) return
    const warhead = fx.effect === 'tide'
    const force = Math.min(1.9, 0.61 + 0.09 * Math.sqrt(fx.amount || 1)) * (warhead ? 1.55 : 1)
    const extent = 0.074 + 0.36 * Math.sqrt(Math.min(16, length)) + 0.079 * force
    const flash = force * (0.69 + 0.81 * Math.exp(-12 * t)) * Math.exp(-5.2 * t)
    const metal = !skin || fx.parts?.[1] || fx.parts?.[2]
    const band = warhead && fx.optics?.band
    const light = band ? warheadHues[band] : metal ? 0xff852b : warhead ? 0x63cbff : tint
    hue.setHex(light)
    flare(p, extent * (1.31 + 1.32 * t), hue, flash * (metal ? 0.79 : warhead ? 0.42 : 0.86))
    bank.lamp(p, n, light, extent * 2.5, 6.7 * flash)
    activity += Math.max(0, 1 - 1.62 * t)
    // Hot secondary spray moves in the hemisphere outside the struck
    // plate. A pure shield contact scatters a shorter fan of cold ions.
    axis.copy(n)
    if (axis.lengthSq() < 0.01) return
    axis.normalize()
    axes(axis)
    if (band) coil.impact(p, axis, extent * 1.42, band, t * 2.28, fx.seq)
    impact.strike(fx, p, axis, ortho, transverse, extent, t, skin, force)
    const scale = (metal ? 1.39 : 0.9) * extent * Math.min(1.43, force)
    const count = metal ? (warhead ? 38 : fx.effect === 'shard' ? 31 : 12) : warhead ? 16 : 7
    for (let i = 0; i < count; i++) {
      const seed = (fx.seq % 65521) * 931 + i * 11
      const life = (0.23 + 0.63 * sample(seed)) * (metal ? 1 : 0.74)
      const age = (t - 0.056 * sample(seed + 1)) / life
      if (age < 0 || age >= 1) continue
      const theta = 6.283185 * sample(seed + 2)
      ray.copy(ortho).multiplyScalar(Math.cos(theta)).addScaledVector(transverse, Math.sin(theta))
      ray.addScaledVector(axis, sample(seed + 3) ** 2 * 1.95 + 0.035)
      ray.multiplyScalar(scale * (0.23 + sample(seed + 4) ** 2 * 2.08))
      const h = 1 - Math.exp(-age * 2.3)
      const tail = Math.max(0, age - 0.086 - sample(seed + 5) * 0.27)
      a.copy(p).addScaledVector(ray, 1 - Math.exp(-tail * 2.3))
      b.copy(p).addScaledVector(ray, h)
      pale.copy(hue).lerp(white, 0.56 * sample(seed + 6) * (1 - age))
      trails.add(a, 0.00165 + sample(seed + 7) * 0.0026, b, 0.22, pale, 2.8 * force * (1 - age) ** 2)
    }
  }
  function rocket(head, tail, release, age) {
    if (release) {
      // Do not leave a glowing trail inside a still occupied sleeve.
      // Reconstruct both ends at their own ages across the hand-off.
      clearTube(a, head, release, age)
      clearTube(b, tail, release, Math.max(0.065, age - 0.188))
      axis.subVectors(a, b)
      if (age <= 0.065 || axis.lengthSq() < 1e-12) axis.copy(release.bore)
      else axis.normalize()
      const gain = T.MathUtils.smootherstep(age, 0.065, 0.13)
      if (!missiles.tracked(a, axis, release.calibre, gain, ray)) return
      activity++
      if (!gain) return
      hue.setHex(0xff9334)
      const far = T.MathUtils.smoothstep(eye?.distanceTo(ray) ?? 11, 0.65, 6)
      const width = release.calibre * 0.33 + far * 0.33
      flare(ray, width, hue, 0.94 * gain, 0.021)
      bank.lamp(ray, null, 0xff8833, width * 2.45, gain * 2.1)
      if (age > 0.122 && ray.distanceToSquared(b) > 0.000001 && axis.dot(ray) > axis.dot(b)) {
        trails.add(b, Math.min(0.014, width * 0.118), ray, 0.32, hue, 0.83 * gain)
      }
      return
    }
    if (head.distanceToSquared(tail) < 0.000001) return
    hue.setHex(0xff9334)
    flare(head, 0.48, hue, 1.47, 0.027)
    trails.add(tail, 0.014, head, 0.32, hue, 0.88)
    bank.lamp(head, null, 0xff8833, 0.61, 2.7)
    activity++
  }
  function torpedo(signal, start, end, phase, friendly, head, rise = null, series = null) {
    const span = start.distanceTo(end)
    if (span < 0.003) return
    axis.subVectors(end, start).multiplyScalar(1 / span)
    axes(axis)
    const offset = sample(signal.seq * 71)
    const height = rise ?? Math.min(span * 0.206, 8.89)
    if (
      !missiles.fly(
        signal,
        start,
        end,
        ortho,
        transverse,
        height,
        phase,
        friendly,
        rise == null,
        head,
        a,
        series,
      )
    )
      return
    const burn = motorPower(series, phase)
    if (!burn) return
    const tint = friendly ? 0x7cd9ff : 0xff993c
    hue.setHex(tint)
    const range = eye?.distanceTo(a) ?? 11
    const far = T.MathUtils.smoothstep(range, 0.43, 4.12)
    const distant = series?.capital ? T.MathUtils.smoothstep(range, 9, 110) : 0
    flare(
      a,
      (0.033 + 0.174 * far + 1.32 * distant) * (1 + 0.29 * offset),
      hue,
      burn * (0.125 + 1.28 * far + 1.39 * distant) * (1 + 0.21 * offset),
      0.015,
    )
    if (series?.release) bank.lamp(a, null, tint, 0.461, 1.841 * burn)
    else bank.lamp(head, null, tint, 1.06, 2.4)
    if (!series?.release && phase < 0.128) {
      const charge = 1.5 * (1 - phase / 0.128)
      flare(start, series?.axis ? 0.139 : 0.72, hue, charge)
      bank.lamp(start, axis, tint, 1.6, charge * 3.4)
    }
    activity++
  }
  function finish(t, losses, actors, exposure = 0) {
    activity += exposure
    wash(actors, t)
    for (const q of losses || []) {
      const age = t - q.ignite
      if (age < 0 || age > q.duration || !q.rotation || q.ruin || q.type === 'scrap') continue
      const pulse = (1.52 * Math.exp(-age * 8.4) + 0.16) * Math.max(0, 1 - age / q.duration)
      const r = Math.min(15, 0.29 + q.size * 1.21)
      a.fromArray(q.center)
      const tint = q.type === 'node' ? 0x69eafe : 0xff7625
      hue.setHex(tint)
      flare(a, r * 0.774, hue, pulse * 0.864, 0.057)
      bank.lamp(a, null, tint, r * 2.4, pulse * 9.8)
      activity += pulse * 4
      if (q.type !== 'ship' || q.size < 0.36) continue
      bank.front(a, q.size, age / q.duration, q.rotation, q.seq)
      // Fore magazines and the drive fail in succession. The hot jets
      // and gas pockets in breakLight follow the same two vent times.
      const [dx, dy, dz] = q.motion
      for (const side of [1, -1]) {
        const clock = age - q.duration * (side > 0 ? 0.16 : 0.31)
        if (clock < 0 || clock > 0.96) continue
        axis.set(side, 0, 0).applyQuaternion(q.rotation)
        const gain = (1 - Math.exp(-clock * 32)) * Math.exp(-clock * 4.43)
        b.set(dx, dz, -dy)
          .multiplyScalar(age)
          .add(a)
          .addScaledVector(axis, q.size * 0.36)
        const hot = side > 0 ? 0xffa143 : 0xff5933
        hue.setHex(hot)
        flare(b, r * 0.373, hue, gain * 1.127, 0.039)
        bank.lamp(b, axis, hot, r * 0.84, gain * 10)
      }
    }
    stars.flush()
    charges.flush()
    trails.flush()
    throat.flush()
    missiles.finish()
    impact.finish()
    coil.flush()
    bank.finish(t, activity)
  }
  return { start, fire, hit, rocket, torpedo, finish, coil, cameraPass: missiles.cameraPass }
}
