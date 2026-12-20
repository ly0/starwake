import * as T from 'three'
import { postCasting } from './portcast.js'

const axis = new T.Vector3(0, 1, 0)
const metres = [1.52, 1.84, 2.12, 2.96, 3.68, 6.18, 7.41]
export const roundBody = (h) => (metres[h.weapon - 8324] || 1) * 0.001

// The ballistic pass, a pilot's view, and the optional tracking camera
// must use the same point. Do not extrapolate past the most recent tick.
export function tangent(h, t, from, to, vector) {
  const a = h.from,
    b = h.to,
    c = h.next
  from.set(a[0], a[2], -a[1]).multiplyScalar(1e-6)
  to.set(b[0], b[2], -b[1]).multiplyScalar(1e-6)
  vector.set(c[0], c[2], -c[1]).multiplyScalar(1e-6)
  const age = Math.min(0.2, Math.max(0, t), from.distanceTo(to) / Math.max(0.001, vector.length()))
  from.addScaledVector(vector, age)
}
// Exit plane along -Y in the casting's frame. Radial layers taper at
// different rates. A faint fan survives at grazing angles to the nozzle.
const plumeMesh = new T.PlaneGeometry(2, 1).translate(0, -0.5, 0)
function nozzle(h) {
  const skin = new T.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      heat: { value: new T.Color(h.weapon >= 8329 ? '#5ceafa' : '#afc4ff') },
      clock: { value: 0 },
    },
    vertexShader: `varying vec2 plane;
 void main(){
   plane=vec2(uv.x*2.-1.,1.-uv.y);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `varying vec2 plane;
 uniform vec3 heat;
 uniform float clock;
 void main(){
   float t=plane.y;
   float scale=.42+.38*t+.08*sin(35.*t-clock*2.)*exp(-6.*t);
   float j=abs(plane.x)/scale;
   float env=pow(1.-t,1.95);
   float glow=exp(-2.8*j*j);
   float shock=max(0.,cos(55.*t+sin(clock*2.)*.53))*.32;
   float core=exp(-11.5*j*j)*(1.1+shock)*exp(-6.5*t);
   vec3 col=heat*glow*env*.63+vec3(1.,1.,.98)*core;
   gl_FragColor=vec4(col,.64);
 }`,
  })
  const flame = new T.Group()
  for (let i = 0; i < 3; i++) {
    const ray = new T.Mesh(plumeMesh, skin)
    ray.rotation.y = (i * Math.PI) / 3
    ray.renderOrder = 7
    flame.add(ray)
  }
  const span = [0.23, 0.29, 0.26, 0.36, 0.45, 0.53, 0.62][h.weapon - 8324] || 0.33
  flame.position.y = -0.77
  flame.scale.set(span, h.weapon >= 8329 ? 2.68 : 4.25, span)
  flame.userData.skin = skin
  return flame
}
export function shotModels(group, canvas) {
  const live = new Map()
  let followed = 0
  function show(h, from, velocity, distance, focus, t) {
    const radius = roundBody(h)
    if (!focus && distance > Math.min(5, radius * 230)) return false
    if (!focus && live.size >= 10 && !live.has(h.key)) return false
    let obj = live.get(h.key)
    if (!obj) {
      obj = postCasting({ kind: 'salvo', variant: h.weapon }, radius)
      obj.scale.setScalar(radius)
      obj.userData.motor = nozzle(h)
      obj.add(obj.userData.motor)
      group.add(obj)
      live.set(h.key, obj)
    }
    obj.userData.motor.userData.skin.uniforms.clock.value = t
    obj.position.copy(from)
    obj.quaternion.setFromUnitVectors(axis, velocity.clone().normalize())
    obj.visible = obj.userData.cast === h.weapon
    if (focus && obj.visible) followed = h.weapon
    return obj.visible
  }
  function finish() {
    for (const [id, obj] of live) {
      if (obj.userData.lastFrame) {
        obj.userData.lastFrame = false
        continue
      }
      group.remove(obj)
      obj.userData.motor.userData.skin.dispose()
      obj.userData.release()
      live.delete(id)
    }
    if (followed) {
      if (String(followed) !== canvas.dataset.missile) canvas.dataset.missile = String(followed)
    } else if (canvas.dataset.missile) delete canvas.dataset.missile
    followed = 0
  }
  function frame(h, from, v, distance, focus, t) {
    const ok = show(h, from, v, distance, focus, t)
    const obj = live.get(h.key)
    if (obj && (focus || distance <= Math.min(5, roundBody(h) * 230))) obj.userData.lastFrame = true
    return ok
  }
  return { frame, finish }
}
