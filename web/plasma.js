import * as T from 'three'
import { pointOnHull } from './hardpoints.js'
import { rocketTrace } from './rockettrack.js'
import { batteries } from './batteries.js'
import { aidSignals } from './aidsignal.js'
import { breaches } from './ablation.js'
import { novaMesh, novaRadius } from './surge.js'

const quad = new T.PlaneGeometry(1, 1)
const globe = new T.SphereGeometry(1, 36, 22)
const basis = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  forceSinglePass: true,
}
// Beam colors, hit text and projected arcs describe the same server events.
// We interpolate only between snapshots. No guessed hit if the mark disappears.
export const pigments = {
  pulse: 0x6ed9ff,
  prism: 0xe992ff,
  shard: 0xff745b,
  tide: 0xffb242,
  kite: 0x4aebac,
  null: 0x9383ff,
  immune: 0x73c5ff,
  limit: 0x75c8e6,
  link: 0x45ffc7,
  supply: 0xffde68,
  shatter: 0xffad6b,
}
export const flightPhase = (s, t, signal) =>
  Math.min(
    1,
    Math.max(
      0,
      (s.scene.frame - signal.start + Math.min(1, Math.max(0, (t - s.received) * 5))) /
        Math.max(1, signal.end - signal.start),
    ),
  )
function seed() {
  const mesh = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      ...basis,
      uniforms: { tint: { value: new T.Color() }, fade: { value: 1 }, spread: { value: 1 } },
      vertexShader: `varying vec2 p;uniform float spread;
    void main(){
     p=uv*2.-1.;
     vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
     c.xy+=p*clamp(-c.z*.041,.041,.47)*spread;
     gl_Position=projectionMatrix*c;
    }`,
      fragmentShader: `varying vec2 p;uniform vec3 tint;uniform float fade;
    void main(){
      float d=length(p);
      float glare=exp(-d*3.3)+exp(-d*15.)*1.7;
      float flare=exp(-abs(p.y)*61.)*(1.-smoothstep(0.,1.,d));
      vec3 energy=vec3(exp(-d*28.)*2.8)+tint*(glare+flare*.39);
      gl_FragColor=vec4(energy,fade*(1.-smoothstep(.6,1.,d)));
    }`,
    }),
  )
  mesh.renderOrder = 8
  return mesh
}

function bolt() {
  // Build a camera-facing strip between two points in world space, with
  // the flare width bounded in pixels as well as in physical kilometres.
  const mat = new T.ShaderMaterial({
    ...basis,
    side: T.DoubleSide,
    uniforms: {
      a: { value: new T.Vector3() },
      b: { value: new T.Vector3() },
      age: { value: 0 },
      tint: { value: new T.Color() },
      feed: { value: 0 },
      width: { value: 1 },
    },
    vertexShader: `uniform vec3 a,b;uniform float width;
      varying vec2 v;
      void main(){
        vec3 ba=(viewMatrix*vec4(a,1.)).xyz;
        vec3 bb=(viewMatrix*vec4(b,1.)).xyz;
        vec3 axis=bb-ba;
        vec3 eye=normalize(-mix(ba,bb,.5));
        vec3 side=normalize(cross(axis,eye)+vec3(.000001));
        v=uv;
        vec3 p=mix(ba,bb,uv.x);
        float w=clamp(-p.z*.009,.009,.22)*width;
        gl_Position=projectionMatrix*vec4(p+side*w*(uv.y*2.-1.),1.);
      }`,
    fragmentShader: `uniform float age,feed;uniform vec3 tint;varying vec2 v;
      void main(){
        float d=abs(v.y-.5)*2.;
        float t=age*3.76;
        float nose=t-v.x;
        float front=smoothstep(-.15,.035,nose)*exp(-max(0.,nose)*3.4);
        float mist=smoothstep(0.,.27,nose)*(1.-smoothstep(1.04,1.83,t));
        float power=feed>0.?(.75+.16*cos(v.x*65.-age*36.)):front+mist*.5;
        if(feed>1.5)power=feed<2.5?smoothstep(0.,1.,v.x):(.9+.24*cos(v.x*31.-age*23.))*(1.-smoothstep(.24,.69,age));
        float core=1.-smoothstep(.032,.15,d);
        vec3 c=tint*(exp(-5.*d)+.46*exp(-3.3*d*d))+vec3(1.)*core;
        gl_FragColor=vec4(c,power*(1.-smoothstep(.8,1.,d)));
      }`,
  })
  const mesh = new T.Mesh(quad, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return mesh
}
function field() {
  const shader = new T.ShaderMaterial({
    ...basis,
    side: T.DoubleSide,
    uniforms: {
      tint: { value: new T.Color() },
      age: { value: 0 },
      level: { value: 0 },
      spot: { value: new T.Vector3() },
      continuous: { value: 0 },
    },
    vertexShader: `varying vec3 n,v,p;
      void main(){
        n=normalize(normalMatrix*normal);
        vec4 corner=modelViewMatrix*vec4(position,1.);
        v=corner.xyz;
        p=position;
        gl_Position=projectionMatrix*corner;
      }`,
    fragmentShader: `uniform float level,age,continuous;uniform vec3 tint,spot;
      varying vec3 n,v,p;
      float hex(vec2 pt){
        vec2 q=vec2(1.0,1.73205);
        vec2 a=mod(pt,q)-q*.5;
        vec2 b=mod(pt-q*.5,q)-q*.5;
        vec2 c=abs(dot(a,a)<dot(b,b)?a:b);
        return max(dot(c,vec2(.5,.8660254)),c.x);
      }
      void main(){
        float rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.73);
        float edge=hex(vec2(atan(p.z,p.x)*9.55,asin(clamp(p.y,-1.,1.))*9.23));
        float mesh=smoothstep(.448,.498,edge);
        float d=distance(p,spot);
        // Let the aft silhouette read through repeated impacts. A brief
        // compression front propagates away from the actual source vector.
        float hit=exp(-5.3*d-8.*age);
        float ripple=exp(-18.*abs(d-age*2.51));
        float wake=exp(-4.7*abs(d-age*2.31));
        float local=exp(-1.85*d);
        float risk=1.-smoothstep(.19,.68,age);
        float film=(.027+.16*local)*rim+mesh*local*.37;
        float front=1.86*hit+.74*ripple+(.09+.46*mesh)*wake;
        float q=continuous>.5 ? .061+.52*rim+.175*mesh : (film+front)*risk;
        vec3 color=continuous>.5?tint:mix(tint,vec3(.77,.97,1.),min(1.,hit*.6+ripple*.23));
        gl_FragColor=vec4(color,level*q);
      }`,
  })
  const mesh = new T.Mesh(globe, shader)
  mesh.renderOrder = 6
  return mesh
}
const emit = (scene, mesh) => {
  scene.add(mesh)
  return mesh
}
// Remote hulls share a unit-length frame, including NPC variants.
// Use the actor's fitted scale for its light shell, never a class average.
const size = (actor) => (actor?.kind === 'drone' ? 0.022 : actor?.model >= 0 ? actor.obj.scale.x * 0.57 : 0.127)
const dir = new T.Vector3(),
  pos = new T.Vector3(),
  fallback = new T.Vector3(),
  source = new T.Vector3()
export function pulses(scene, prepare, canvas) {
  const support = aidSignals(scene, canvas)
  const mounts = batteries(scene)
  const scars = breaches(scene)
  const launches = new Map()
  const contact = new T.Vector3(),
    normal = new T.Vector3(),
    axis = new T.Vector3(),
    answer = new T.Vector3(),
    muzzle = new T.Vector3(),
    barrier = new T.Vector3(),
    through = new T.Vector3()
  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  const surges = [],
    sparks = []
  let warm = false
  const rays = [],
    shields = []
  const pick = (items, index, create) => {
    if (!items[index]) items[index] = emit(scene, create())
    const mesh = items[index]
    mesh.visible = true
    return mesh
  }
  return (s, actors, ship, t, active, mountPixels) => {
    let i = 0,
      j = 0
    let k = 0,
      w = 0
    for (const entry of sparks) entry.visible = false
    for (const entry of surges) entry.visible = false
    for (const entry of rays) entry.visible = false
    for (const entry of shields) entry.visible = false
    const self = s.self
    // Prepare the expanding cloud before the first actual nova. Use a
    // different phase of the scan than the two spherical warning passes.
    if (!surges.length && (self?.sectorScan === 1 || self?.action === 'breach' || s.nearArray)) {
      const sample = pick(surges, 0, novaMesh)
      sample.visible = false
      const compiling = prepare?.(sample)
      // Prepare the first real shield slot while the site charges. It stays
      // invisible until the server reports a hit or shield transfer.
      if (compiling && !shields.length) {
        const first = pick(shields, 0, field)
        first.visible = false
        prepare(first)
      }
      const ready = () => {
        warm = true
      }
      if (compiling) compiling.then(ready, ready)
      else ready()
    }
    if (warm) {
      warm = false
      const sample = pick(surges, 0, novaMesh)
      sample.position.set(0, -65536, 0)
      sample.frustumCulled = false
    }
    const lookup = (id) => (id === s.id ? ship : actors.get(id)?.obj)
    const radius = (id) => (id === s.id ? ship.scale.x * 5.72 : size(actors.get(id)))
    const art = (id) =>
      id === s.id ? active : actors.get(id)?.model >= 0 ? actors.get(id).obj.userData.solid : null
    const length = (id) => (id === s.id ? ship.scale.x * 10 : actors.get(id)?.obj?.scale.x || 0.2)
    const calm = quiet.matches || s.saver
    mounts.draw(s, ship, lookup, t, calm, active, null, mountPixels)
    support.start()
    scars.start()
    const line = (a, b, tint, age, feed = 0) => {
      if (i >= 28) return
      const mesh = pick(rays, i++, bolt)
      const u = mesh.material.uniforms
      u.a.value.copy(a)
      u.b.value.copy(b)
      u.tint.value.setHex(tint)
      u.age.value = age
      u.feed.value = feed
      u.width.value = feed === 3 ? 1.26 : feed ? 0.67 : 1
    }
    const globeAt = (id, age, n, tint, steady = false) => {
      if (j >= 18) return
      const body = lookup(id)
      if (!body) return
      const mesh = pick(shields, j++, field)
      const r = radius(id)
      mesh.scale.setScalar(r)
      mesh.position.copy(body.position)
      const u = mesh.material.uniforms
      u.age.value = age
      u.level.value = n
      u.tint.value.setHex(tint)
      u.continuous.value = steady ? 1 : 0
      u.spot.value.copy(dir)
    }
    for (const e of s.entities) {
      if (e.docked) continue
      const a = lookup(e.id)
      if (!a) continue
      if (!s.features?.gateVeil && s.scene?.reception?.[e.id])
        globeAt(e.id, t, 0.155 + 0.05 * Math.sin(t * 3.8), 0x6ef9cd, true)
      if (e.barrier) globeAt(e.id, t, 0.52 + 0.13 * Math.sin(t * 3.8), 0x319bff, true)
      if (!['recover', 'salvage'].includes(e.action)) continue
      const target = lookup(e.target)
      if (!target || a.position.distanceTo(target.position) > 2.24) continue
      const tint = e.action === 'recover' ? 0x25ffc0 : 0xffbd43
      const r = radius(e.id)
      for (const side of [-1, 1]) {
        source.set(0.55 * r, 0.09 * r, side * 0.22 * r)
        source.applyQuaternion(a.quaternion).add(a.position)
        pos.copy(target.position)
        pos.y += 0.076 * Math.cos(2.4 * t + side * 3.78)
        pos.z += 0.068 * Math.sin(5.1 * t * side)
        line(source, pos, tint, t, 1)
      }
    }
    const spark = (point, tint, fade, spread = 1) => {
      if (w >= 32) return
      const mesh = pick(sparks, w++, seed)
      mesh.position.copy(point)
      const u = mesh.material.uniforms
      u.tint.value.setHex(tint)
      u.fade.value = fade * (quiet.matches ? 0.46 : 1)
      u.spread.value = spread
    }
    for (const key of launches.keys()) if (!s.scene?.signals?.some((q) => q.seq === key)) launches.delete(key)
    for (const signal of s.scene?.signals || []) {
      const target = lookup(signal.mark)
      if (!target) continue
      if (signal.unit) {
        const trace = rocketTrace(signal,t-s.received,s.scene.frame)
        const [x,y,z]=trace.head, [tx,ty,tz]=trace.tail
        pos.set(x,z,-y)
        source.set(tx,tz,-ty)
        if(source.distanceToSquared(pos)>.000001)line(source,pos,pigments.tide,t,2)
        spark(pos,pigments.tide,1.06)
        // Explicit launch flash, separate from the server's moving pulse.
        const launch=(s.scene.frame-signal.start)*.2+Math.max(0,t-s.received)
        if(launch<.46){
          const slot = signal.ship === s.id && s.self.systems?.runs?.find(r=>r.launch === signal.seq)?.slot
          const barrel = Number.isInteger(slot) && mounts.muzzles('tide', 1 << slot)[0]
          spark(barrel||source,pigments.tide,1.15*(1-launch/.46),.55)
        }
        continue
      }
      const [x, y, z] = signal.from
      const phase = flightPhase(s, t, signal)
      const emitter = lookup(signal.ship)
      let origin = launches.get(signal.seq)
      if (!origin) {
        origin = new T.Vector3(x, z, -y)
        if (emitter) {
          const ignition = signal.ship === s.id && mounts.muzzles('tide')[0]
          axis.subVectors(target.position, emitter.position).normalize()
          if (ignition) origin.add(answer.subVectors(ignition, emitter.position))
          else if (
            pointOnHull(signal, emitter, art(signal.ship), axis, length(signal.ship), true, muzzle, normal)
          )
            origin.add(answer.subVectors(muzzle, emitter.position))
        }
        launches.set(signal.seq, origin)
      }
      const curve = Math.min(1.25, 0.05 * origin.distanceTo(target.position))
      axis.subVectors(origin, target.position).normalize()
      const surface = actors.get(signal.mark)?.prior?.shield || (signal.mark === s.id && s.self.shield)
      contact.copy(target.position)
      if (surface) contact.addScaledVector(axis, radius(signal.mark))
      else pointOnHull(signal, target, art(signal.mark), axis, length(signal.mark), false, contact, normal)
      const point = (q, u) => {
        q.copy(origin).lerp(contact, u)
        q.y += curve * 4 * u * (1 - u)
        return q
      }
      point(pos, phase)
      point(source, Math.max(0, phase - 1.16 / (signal.end - signal.start)))
      if (source.distanceToSquared(pos) > 0.0001) line(source, pos, pigments.tide, t, 2)
      spark(pos, pigments.tide, 0.96)
      if (phase < 0.23) spark(origin, pigments.tide, (0.23 - phase) * 2.3, 0.55)
    }
    // A breached plate can still vent after the beam and hit text fade.
    if (!calm)
      for (const b of s.vents || []) {
        const age = t - b.start
        if (age <= 0.9 || age > 3.84) continue
        const target = lookup(b.victim)
        if (!target || !target.visible || (b.victim === s.id && !s.self?.breach)) continue
        const src = lookup(b.source)
        if (src) axis.subVectors(src.position, target.position).normalize()
        else axis.set(0, 1, 0)
        if (pointOnHull(b, target, art(b.victim), axis, length(b.victim), false, contact, normal))
          scars.show(b, contact, normal, radius(b.victim), age - (b.bloom || 0), false)
      }
    for (const b of s.impacts || []) {
      const age = t - b.start
      if (age < 0 || age > 0.9) continue
      if (b.effect === 'nova') {
        if (!b.radius || k >= 2) continue
        const mesh = pick(surges, k++, novaMesh),
          u = mesh.material.uniforms
        mesh.frustumCulled = true
        mesh.position.set(b.x, b.z || 0, -b.y)
        const calm = quiet.matches || s.saver
        mesh.scale.setScalar(b.radius * novaRadius(age, calm))
        u.age.value = age
        u.hush.value = calm ? 1 : 0
        continue
      }
      if (pigments[b.effect] == null && !['salvage', 'echo'].includes(b.effect)) continue
      const src = lookup(b.source)
      const target = b.detached ? null : lookup(b.victim)
      let end = target?.position || fallback.set(b.x, b.z || 0, -b.y)
      if (b.effect === 'shatter') {
        // The pilot keeps the same id after launch into a new escape pod.
        // Destruction is anchored to the impact's world coordinates.
        if (Number.isFinite(b.x) && Number.isFinite(b.y)) end = fallback.set(b.x, b.z || 0, -b.y)
        spark(end, pigments.shatter, (1 - age / 0.9) * 1.5, 1 + age * 3)
        if (!quiet.matches && !s.saver && age < 0.64) {
          for (let j = 0; j < 6; j++) {
            const theta = b.seq * 0.23 + j * 2.39996
            dir.set(Math.cos(theta), Math.sin(theta * 3.5) * 0.73, Math.sin(theta))
            pos.copy(end).addScaledVector(dir, 0.013 + age * 0.5)
            source.copy(end).addScaledVector(dir, age * 0.39)
            line(source, pos, pigments.shatter, age * 0.68)
          }
        }
        continue
      }
      if (!src && b.effect !== 'tide') continue
      if (src && src !== target) dir.subVectors(src.position, end).normalize()
      else if (target) dir.set(0.3, 1, 0.2).normalize().applyQuaternion(target.quaternion)
      else dir.set(0, 1, 0)
      const spentShield = b.parts?.[0] > 0
      const spentMetal = !!(b.parts?.[1] || b.parts?.[2])
      const protectedHull = b.effect === 'immune' || b.effect === 'limit'
      const skin = spentShield || protectedHull || (!b.parts && b.effect !== 'salvage')
      let punched = false
      if (target && spentMetal) {
        punched = pointOnHull(b, target, art(b.victim), dir, length(b.victim), false, contact, normal)
        if (!punched) {
          normal.copy(dir)
          contact.copy(end).addScaledVector(dir, radius(b.victim) * 0.42)
        }
      }
      if (target) {
        if (skin)
          end = barrier
            .copy(end)
            .addScaledVector(
              dir,
              Math.min(
                radius(b.victim),
                src && src !== target ? end.distanceTo(src.position) * 0.85 : Infinity,
              ),
            )
        else if (spentMetal) end = contact
      }
      const supply = b.effect === 'supply',
        linked = b.effect === 'link' || supply,
        prism = b.effect === 'prism',
        jam = b.effect === 'null'
      const tint = linked
        ? supply ? pigments.supply : 0x41ffc1
        : b.effect !== 'pulse' && pigments[b.effect]
          ? pigments[b.effect]
          : b.source === s.id
            ? self?.flare
              ? 0xff482c
              : 0x68cfff
            : b.victim === s.id
              ? 0xff3d43
              : 0x9ae3ff
      const delay = b.effect === 'tide' ? 0 : prism || linked ? 0.028 : b.effect === 'shard' ? 0.154 : 0.232
      b.bloom = delay
      if (
        src &&
        src !== target &&
        b.effect !== 'tide' &&
        age < (linked ? .895 : prism ? 0.68 : 0.55) &&
        src.position.distanceToSquared(end) > 0.001
      ) {
        const r = radius(b.source)
        const tips = b.source === s.id && !linked ? mounts.muzzles(b.effect, b.bank) : []
        if (!tips.length) {
          axis.copy(dir).negate()
          if (!pointOnHull(b, src, art(b.source), axis, length(b.source), true, muzzle, answer)) {
            muzzle.copy(src.position).addScaledVector(axis, Math.min(r * 0.32, 0.04))
            answer.copy(axis)
          }
          if (linked) {
            if (target && src.visible && target.visible)
              support.show(b, src, art(b.source), length(b.source), muzzle, answer, end, age, calm)
          } else tips.push(muzzle)
        }
        for (const tip of tips) {
          source.copy(tip)
          if (prism) line(source, end, tint, age, 3)
          else if (jam) {
            for (let i = 0; i < 3; i++) if (age >= 0.091 * i) line(source, end, tint, age - 0.091 * i)
          } else line(source, end, tint, age * (b.effect === 'shard' ? 1.53 : 1))
          if (!linked && age < (prism ? 0.6 : 0.158))
            spark(
              source,
              tint,
              prism ? 0.48 * (1 - age / 0.64) : 0.91 * Math.exp(-age * 18),
              prism ? 0.55 : 0.46,
            )
        }
      }
      if (age > delay) {
        const elapsed = age - delay
        if (!linked && !protectedHull)
          spark(end, skin ? tint : 0xff9e56, 0.84 * Math.exp(-elapsed * 7), b.effect === 'tide' ? 1.45 : 0.69)
        if (target && skin)
          globeAt(
            b.victim,
            elapsed,
            (jam ? 1.6 : 1.15) * (1 - age / 0.91) * (calm ? 0.5 : 1),
            supply ? pigments.supply : linked ? 0x61ffe5 : b.victim === s.id ? 0x5dbbff : tint,
          )
        if (spentMetal && target) {
          if (skin && elapsed < 0.155 && !linked) {
            through.lerpVectors(end, contact, Math.min(1, elapsed * 15))
            line(end, through, 0xffb771, elapsed * 2.4, 2)
          }
          if (punched) scars.show(b, contact, normal, radius(b.victim), elapsed, calm)
          if (linked || skin)
            spark(contact, linked ? 0x5df5c3 : 0xff8e52, 0.65 * Math.exp(-elapsed * 5.3), 0.76)
        }
      }
    }
    support.finish()
  }
}

export function ingest(state, scene, changed) {
  const start = performance.now() / 1000
  if (changed) {
    state.impacts = []
    state.vents = []
    state.seq = 0
  }
  state.vents = (state.vents || []).filter((v) => start - v.start < 4)
  state.impacts = (state.impacts || []).filter((v) => start - v.start < 1.55)
  for (const e of scene.effects || []) {
    if (e.seq <= (state.seq || 0)) continue
    state.seq = e.seq
    const r = e.effect === 'nova' && (scene.rift || (!changed && state.scene?.rift))
    if (r && r.id === e.source && r.radius > 0) {
      state.impacts.push({ ...e, start, x: r.x, y: r.y, z: r.z || 0, radius: r.radius })
    } else {
      if (e.effect === 'shatter') {
        // Stamp the last volley in space before the same pilot id starts
        // representing a pod. Hits after this event belong to the new hull.
        for (const fx of state.impacts) if (fx.victim === e.victim) fx.detached = true
        state.vents = state.vents.filter((v) => v.victim !== e.victim)
      }
      const item = { ...e, start }
      state.impacts.push(item)
      if (e.parts?.[2] && e.effect !== 'link') {
        if (state.vents.length >= 12) state.vents.shift()
        state.vents.push(item)
      }
    }
  }
  if (state.impacts.length > 120) state.impacts.splice(0, state.impacts.length - 120)
}
