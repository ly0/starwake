import * as T from 'three'
import { portWorker } from './harborcraft.js'

// One plume per *observed* working boat, without its own clock, position
// integrator or spawn table. The near-field engines live on the hull itself.
// The far-field glow keeps a subpixel nozzle legible at orbital distances.
const vertexShader = `
attribute vec3 nozzle;
attribute vec3 flow;
attribute vec3 light;
uniform float viewport;
varying vec2 xy;
varying vec3 tint;
void main() {
  vec4 a = viewMatrix * vec4(nozzle, 1.);
  vec4 delta = viewMatrix * vec4(flow, 0.);
  vec2 heading = delta.xy - a.xy * (delta.z / min(-.00001, a.z));
  vec2 across = vec2(-heading.y, heading.x) / max(length(heading), .000001);
  xy = position.xy;
  tint = light;
  vec4 p = a + delta * position.x;
  // The alpha core occupies ~1 pixel. The outer halo fades more slowly.
  p.xy += across * position.y * min(.035, .008 + 5.5 * abs(p.z) / (viewport * projectionMatrix[1][1]));
  gl_Position = projectionMatrix * p;
}`
const fragmentShader = `
varying vec2 xy;
varying vec3 tint;
void main() {
  float u = clamp(xy.x, 0., 1.);
  float y = abs(xy.y);
  float bulb = 1. - smoothstep(0., .28, u);
  float core = exp(-y*y*66.) * (1. - smoothstep(.01, .97, u));
  float mist = exp(-y*y*4.) * (1. - smoothstep(.0, 1., u));
  vec3 hue = mix(tint, sqrt(tint), bulb*.25);
  gl_FragColor = vec4(hue * (core*1.27 + mist*(.24 + bulb*.67)), 1.);
}`

function plumes(size) {
  const g = new T.InstancedBufferGeometry()
  g.setIndex([0, 1, 2, 1, 3, 2])
  g.setAttribute('position', new T.Float32BufferAttribute([0,-1,0, 1,-1,0, 0,1,0, 1,1,0], 3))
  for (const key of ['nozzle', 'flow', 'light']) {
    const a = new T.InstancedBufferAttribute(new Float32Array(3 * size), 3)
    g.setAttribute(key, a.setUsage(T.DynamicDrawUsage))
  }
  g.instanceCount = 0
  return g
}

// When the camera encompasses a hundred-kilometre installation, the
// entire hull can be smaller than one pixel. The navigation light is
// depth tested at the contact's own position; it never travels alone.
function lamps(size) {
  const g = new T.BufferGeometry()
  for (const key of ['position', 'light']) {
    const a = new T.BufferAttribute(new Float32Array(3 * size), 3)
    g.setAttribute(key, a.setUsage(T.DynamicDrawUsage))
  }
  g.setDrawRange(0, 0)
  return g
}

function signalLights(scene) {
  const lights = new T.Points(lamps(64), new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthTest: true, depthWrite: false,
    vertexShader: `
      attribute vec3 light;
      varying vec3 tint;
      void main(){
        tint = light;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = 8.;
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        vec2 v = gl_PointCoord * 2. - 1.;
        float r = dot(v, v);
        gl_FragColor = vec4(tint * (1.9*exp(-r*27.) + .35*exp(-r*4.5)), 1.);
      }`,
  }))
  lights.frustumCulled = false
  lights.visible = false
  scene.add(lights)
  return lights
}

export function portWake(scene) {
  const lampsOnHulls = signalLights(scene)
  const uniforms = { viewport: { value: 1 } }
  const plume = new T.Mesh(plumes(64), new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, side: T.DoubleSide,
    blending: T.AdditiveBlending, depthTest: true, depthWrite: false, forceSinglePass: true,
  }))
  plume.frustumCulled = false
  plume.visible = false
  scene.add(plume)
  const stern = new T.Vector3(), course = new T.Vector3()
  return (actors, cam, height, enabled) => {
    plume.visible = lampsOnHulls.visible = false
    lampsOnHulls.geometry.setDrawRange(0, 0)
    plume.geometry.instanceCount = 0
    if (!enabled) return
    if (actors.size > plume.geometry.attributes.flow.count) {
      plume.geometry.dispose()
      lampsOnHulls.geometry.dispose()
      const size = T.MathUtils.ceilPowerOfTwo(actors.size)
      plume.geometry = plumes(size)
      lampsOnHulls.geometry = lamps(size)
    }
    const { nozzle, flow, light } = plume.geometry.attributes
    uniforms.viewport.value = Math.max(height, 1)
    const focal = height * cam.projectionMatrix.elements[5] * .5
    const dots = lampsOnHulls.geometry.attributes
    let n = 0, count = 0
    for (const { obj, prior: e, exhaust, inFocus } of actors.values()) {
      if (!obj.visible || inFocus || !portWorker(e)) continue
      const length = obj.scale.x
      const d = obj.position.distanceTo(cam.position)
      const px = length * focal / Math.max(d, cam.near)
      if (px >= 64 || d < .1) continue
      if (px < 5) {
        const gain = .94 * (1 - T.MathUtils.smoothstep(px, 1, 5))
        dots.position.setXYZ(count, obj.position.x, obj.position.y, obj.position.z)
        if (e.action === 'hold') dots.light.setXYZ(count, gain, gain*.79, gain*.33)
        else if (e.action === 'dock') dots.light.setXYZ(count, gain, gain*.52, gain*.19)
        else dots.light.setXYZ(count, gain*.37, gain*.84, gain)
        count++
      }
      if (!e.wake?.[3] || !exhaust) continue
      course.set(e.wake[0], e.wake[2], -e.wake[1]).multiplyScalar(.0001)
      const v = course.length()
      if (v < .012) continue
      stern.set(-1, 0, 0).applyQuaternion(obj.quaternion)
      // Don't extend a forward-facing streak through a ship that's braking.
      const push = Math.max(0, -stern.dot(course) / v) * Math.min(1, Math.hypot(...exhaust))
      const gain = push * (.90 - .80 * T.MathUtils.smoothstep(px, 15, 64)) *
        T.MathUtils.smoothstep(v, .012, .12) * (1 - T.MathUtils.smoothstep(d, 46, 80))
      if (gain < .015) continue
      const p = obj.position
      nozzle.setXYZ(n, p.x + stern.x*length*.44, p.y + stern.y*length*.44, p.z + stern.z*length*.44)
      flow.setXYZ(n, -course.x*.62, -course.y*.62, -course.z*.62)
      if (e.class === 10 || e.class === 16) light.setXYZ(n, gain, gain*.62, gain*.23)
      else light.setXYZ(n, gain*.25, gain*.76, gain)
      n++
    }
    if (count) {
      dots.position.needsUpdate = dots.light.needsUpdate = true
      lampsOnHulls.geometry.setDrawRange(0, count)
      lampsOnHulls.visible = true
    }
    if (!n) return
    plume.geometry.instanceCount = n
    nozzle.needsUpdate = flow.needsUpdate = light.needsUpdate = true
    plume.visible = true
  }
}
