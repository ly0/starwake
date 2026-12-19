import * as T from 'three'
import { phase, serverTick } from './timetable.js'
import { course } from './fairway.js'

// A trail is an optical event at a real handoff. It deliberately has
// no collision, selection, name or continuation in a second volume.
const material = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  forceSinglePass: true,
}
const square = new T.PlaneGeometry(2, 2)
const vertex = `
 uniform vec3 anchor, axis;
 uniform float age, power, span;
 varying vec2 q;
 void main(){
  q=position.xy;
  vec3 right=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]));
  vec3 up=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]));
  vec3 eye=cameraPosition-anchor;
  float d=length(eye);
  float t=age;
  #ifdef TRACE
    vec3 wing=cross(eye,axis);
    vec3 side=length(wing)<.001?right:normalize(wing);
    float w=clamp(d*.0015,.008,.09)+power*(.003+.025*(1.-t));
    float u=q.x*.5+.5;
    vec3 pt=anchor+axis*(span*(u*(.17+.83*sqrt(t))+.18*t*t))+side*q.y*w*3.8;
  #else
    float r=min(.83,max(.17,d*.016))*power*(1.+t*1.8);
    vec3 pt=anchor+(right*q.x*1.8+up*q.y)*r;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
 }`
const fragment = `
 varying vec2 q;
 uniform vec3 hue;
 uniform float age, power;
 void main(){
  float t=age;
  float fading=pow(1.-t,1.9);
  #ifdef TRACE
    float u=q.x*.5+.5;
    float strip=exp(-q.y*q.y*14.);
    float pulse=exp(-pow(abs(u-.84)*9.,2.));
    float trail=(.36+.42*u+pulse*2.4)*smoothstep(0.,.11,u)*(1.-smoothstep(.88,1.,u));
    float glow=(strip+exp(-q.y*q.y*130.)*1.55)*trail;
  #else
    float d=length(q*vec2(1.8,1.));
    float ring=exp(-pow(abs(d-(.24+.51*sqrt(t)))*58.,2.));
    float spike=exp(-abs(q.y)*68.-abs(q.x)*4.);
    float glow=exp(-d*d*68.)*2.+exp(-d*d*7.)*.5+ring*.45+spike*1.4;
  #endif
  gl_FragColor=vec4(hue*(glow*power),fading);
 }`
function flash(scene) {
  const u = {
    anchor: { value: new T.Vector3() },
    axis: { value: new T.Vector3() },
    hue: { value: new T.Color() },
    age: { value: 0 },
    span: { value: 0 },
    power: { value: 0 },
  }
  const pair = new T.Group()
  for (const trace of [false, true]) {
    const film = new T.ShaderMaterial({
      ...material,
      uniforms: u,
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: trace ? { TRACE: 1 } : {},
    })
    const mesh = new T.Mesh(square, film)
    mesh.renderOrder = 25
    mesh.frustumCulled = false
    pair.add(mesh)
  }
  pair.visible = false
  scene.add(pair)
  return { pair, u, t0: -1 }
}

export function shippingWakes(scene) {
  const pool = []
  function emit(t, p, direction, arrival) {
    let b = pool.find((f) => !f.pair.visible)
    if (!b) {
      if (pool.length >= 16) return
      b = flash(scene)
      pool.push(b)
    }
    b.t0 = t
    b.duration = 0.91
    const u = b.u
    u.anchor.value.copy(p)
    u.axis.value.copy(direction).multiplyScalar(arrival ? -1 : 1)
    u.span.value = 14
    u.hue.value.set(0x88e5ff)
    u.power.value = 1.15
    u.age.value = 0
    b.pair.visible = true
  }
  function update(t, reset = false) {
    for (const b of pool) {
      if (!b.pair.visible) continue
      const age = (t - b.t0) / b.duration
      if (reset || age >= 1 || age < 0) b.pair.visible = false
      else b.u.age.value = age
    }
  }
  function steer(s, actor, e, t, first) {
    if (e.kind !== 'trader' || !e.id.startsWith('pc')) return
    const service = s.scene.lines?.find((l) => 'pc' + l.code === e.id)
    if (!service) return
    const tick = serverTick(s),
      q = phase(service, tick)
    const state = actor.service
    if (state?.tick === tick) return state
    const sys = s.scene.sector.id,
      way = s.scene.sector.orbit || 0
    let heading = state?.heading
    const outgoing = q.stage !== 3 && q.stage !== 6
    if (!state || outgoing !== state.outgoing) {
      const point = course(sys, way, service)
      if (!point) return
      // Course and heading share the hull's reference frame. The normal
      // cockpit can reframe the sky, but never the velocity vector.
      heading = new T.Vector3().fromArray(point.n).multiplyScalar(outgoing ? 1 : -1)
    }
    if (!state) {
      actor.obj.rotation.order = 'YZX'
      actor.obj.rotation.y = Math.atan2(-heading.z, heading.x)
      if (!first && !s.saver && (q.stage === 3 || q.stage === 6) && q.at <= 3)
        emit(t, actor.obj.position, heading, true)
    }
    const power =
      q.stage === 0
        ? 0.025
        : q.stage === 6
          ? 0.9 - 0.85 * q.ratio
          : q.stage === 3
            ? 0.36
            : 0.24 + q.ratio ** 2 * 1.1
    const angle = Math.atan2(heading.y, Math.hypot(heading.x, heading.z))
    // Only reduce pitch alongside the quay. Line up before the hull
    // accelerates appreciably and keep the glide slope through a gate.
    const pitch =
      q.stage === 0
        ? 0
        : angle *
          (q.stage === 1
            ? T.MathUtils.smoothstep(q.ratio, 0, 0.22)
            : q.stage === 6
              ? T.MathUtils.smoothstep(1 - q.ratio, 0, 0.22)
              : 1)
    if (!state) actor.obj.rotation.z = pitch
    actor.service = { outgoing, heading, stage: q.stage, tick, pitch, power }
    return actor.service
  }
  function leave(s, t, actor, first) {
    const service = actor.service
    if (!service || first || s.saver || serverTick(s) - service.tick > 8) return
    if (service.stage !== 1 && service.stage !== 4) return
    emit(t, actor.obj.position, service.heading, false)
    return 0.93
  }
  return { update, steer, leave }
}
