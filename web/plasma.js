import * as T from 'three'
import { broadside } from './broadside.js'
import { gunEcho } from './gunecho.js'
import { pulseColour } from './projectors.js'
import { item } from './chartkit.js'
import { contactDelay, tracer, setTracer, passBy } from './salvolight.js'
import { shieldSkin, shieldField, intercept } from './shieldskin.js'
import { shipModel } from './shipkeys.js'
import { pointOnHull, fixturePoint } from './hardpoints.js'
import { portRound } from './fortressfall.js'
import { rocketTrace } from './rockettrack.js'
import { batteries } from './batteries.js'
import { aidSignals } from './aidsignal.js'
import { breaches } from './ablation.js'
import { destruction, storeRupture, stillBurning } from './rupture.js'
import { axialFire } from './axialfire.js'
import { novaMesh, novaRadius } from './surge.js'

const quad = new T.PlaneGeometry(1, 1)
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
  miss: 0x8db6c9,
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
  mesh.name = 'Ion flare'
  mesh.renderOrder = 8
  return mesh
}

const emit = (scene, mesh) => {
  scene.add(mesh)
  return mesh
}
// Remote hulls share a unit-length frame, including NPC variants.
// Use the actor's fitted scale for its light shell, never a class average.
const size = (actor) =>
  actor?.kind === 'drone'
    ? 0.022
    : actor?.model >= 0
      ? actor.obj.scale.x * 0.57
      : (actor?.prior?.rimM || 127) * 0.001

// Keep the pilot's own volleys and incoming fire visible on a crowded
// grid. Prefer recent receipts, then use spare slots for sustained effects.
// Keep network order intact for damage logs, armour marks and audio.
function* foreground(s, now) {
  const list = s.impacts
  if (!list?.length) return
  for (let pass = 0; pass < 3; pass++)
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]
      if (now < b.start || now - b.start > 0.9) continue
      const rank =
        b.source === s.id || b.victim === s.id
          ? 0
          : b.source === s.selected || b.victim === s.selected
            ? 1
            : 2
      if (rank === pass) yield b
    }
}
const dir = new T.Vector3(),
  pos = new T.Vector3(),
  fallback = new T.Vector3(),
  source = new T.Vector3()
export function pulses(scene, prepare, canvas) {
  const support = aidSignals(scene, canvas)
  const guns = broadside(scene)
  const project = axialFire(scene, canvas)
  const echo = gunEcho()
  const mounts = batteries(scene)
  const scars = breaches(scene)
  const launches = new Map()
  const contact = new T.Vector3(),
    normal = new T.Vector3(),
    axis = new T.Vector3(),
    answer = new T.Vector3(),
    muzzle = new T.Vector3(),
    barrier = new T.Vector3(),
    struck = new T.Vector3(),
    through = new T.Vector3()
  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  const shieldHits = new Map()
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
  const draw = (s, actors, ship, t, active, mountPixels, camera) => {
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
        const first = pick(shields, 0, shieldField)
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
    const locate = (fx, id, body, source, heading, launch, out, axis) =>
      art(id)
        ? pointOnHull(fx, body, art(id), heading, length(id), launch, out, axis)
        : fixturePoint(fx, body, source, heading, launch, out, axis)
    const length = (id) => (id === s.id ? ship.scale.x * 10 : actors.get(id)?.obj?.scale.x || 0.2)
    const model = (id) => (id === s.id ? shipModel(s.self.class ?? 0) : actors.get(id)?.model)
    const skinSize = (id) => (model(id) >= 0 ? length(id) : 2 * radius(id))
    const calm = quiet.matches || s.saver
    const lit = camera && !calm && !s.tactical && !self?.docked
    const sector = s.scene?.sector
    guns.start(lit ? camera : null, t, sector && sector.id + '/' + sector.orbit)
    echo.start()
    // Follow the same cached plate or shield facet that receives the hit.
    // The preliminary muzzle sights the fixture through any openings in it.
    function focus(b, body, from) {
      if (b.detached) return fallback.set(b.x, b.z || 0, -b.y)
      if (b.effect === 'miss')
        return passBy(from, body.position, radius(b.victim), b.seq, pos) ? pos : body.position
      dir.subVectors(ship.position, body.position).normalize()
      if (b.parts?.[0] > 0 || b.effect === 'immune' || b.effect === 'limit')
        return intercept(
          shieldSkin(model(b.victim)),
          body,
          skinSize(b.victim),
          dir,
          struck,
          barrier,
          b,
          ship.position.distanceTo(body.position) * 0.85,
        )
      if ((b.parts?.[1] || b.parts?.[2]) && locate(b, b.victim, body, from, dir, false, contact, normal))
        return contact
      return body.position
    }
    mounts.draw(s, ship, lookup, t, calm, active, null, mountPixels, focus)
    support.start()
    scars.start()
    const line = (a, b, tint, age, feed = 0, calibre = 0) => {
      if (i >= 28) return
      setTracer(pick(rays, i++, tracer), a, b, tint, age, feed, canvas?.height || 900, calm, calibre)
    }
    shieldHits.clear()
    const lightShield = (id, age, n, tint, steady = false, impulse = 0) => {
      if (j >= 18) return
      const body = lookup(id)
      if (!body) return
      const mesh = pick(shields, j++, shieldField)
      mesh.geometry = shieldSkin(model(id)).geometry
      mesh.scale.setScalar(skinSize(id))
      mesh.position.copy(body.position)
      mesh.quaternion.copy(body.quaternion)
      const u = mesh.material.uniforms
      u.age.value = age
      // Several guns may strike one panel in the same fleet volley.
      // Keep the leading front legible under the overlapping decays.
      const overlap = lit && !steady ? shieldHits.get(id) || 0 : 0
      if (lit && !steady) shieldHits.set(id, overlap + 1)
      u.level.value = n / (1 + 0.82 * overlap)
      u.tint.value.setHex(tint)
      u.continuous.value = steady ? 1 : 0
      u.hush.value = calm ? 1 : 0
      u.impulse.value = lit ? impulse : 0
      u.flux.value = calm ? 0.56 : 1
      if (!steady) u.spot.value.copy(struck)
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
        if (locate(b, b.victim, target, src?.position, axis, false, contact, normal))
          scars.show(b, contact, normal, radius(b.victim), age - (b.bloom || 0), false)
      }
    for (const b of foreground(s, t)) {
      const age = t - b.start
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
      if (!src && b.effect !== 'tide') continue
      if (src && src !== target) dir.subVectors(src.position, end).normalize()
      else if (target) dir.set(0.3, 1, 0.2).normalize().applyQuaternion(target.quaternion)
      else dir.set(0, 1, 0)
      const spentShield = b.parts?.[0] > 0
      const spentMetal = !!(b.parts?.[1] || b.parts?.[2])
      const protectedHull = b.effect === 'immune' || b.effect === 'limit'
      const missed = b.effect === 'miss'
      const skin = spentShield || protectedHull || b.effect === 'supply'
      const supply = b.effect === 'supply',
        linked = b.effect === 'link' || supply,
        prism = b.effect === 'prism',
        jam = b.effect === 'null'
      const barrels = b.source === s.id && !linked ? mounts.muzzles(b.effect, b.bank, b.seq) : []
      let punched = false
      if (target && spentMetal) {
        punched = locate(b, b.victim, target, barrels[0] || src?.position, dir, false, contact, normal)
        if (!punched) {
          normal.copy(dir)
          contact.copy(end).addScaledVector(dir, radius(b.victim) * 0.42)
        }
      }
      if (target) {
        if (skin) {
          const reach = src && src !== target ? end.distanceTo(src.position) * 0.85 : Infinity
          end = intercept(
            shieldSkin(model(b.victim)),
            target,
            skinSize(b.victim),
            dir,
            struck,
            barrier,
            b,
            reach,
          )
        } else if (spentMetal) end = contact
      }
      const wing = actors.get(b.source)?.prior
      const lineTint =
        wing?.livery === 73 && (b.effect === 'pulse' || b.effect === 'shard' || prism)
          ? wing.kind === 'guard'
            ? prism
              ? 0x29baff
              : b.effect === 'shard'
                ? 0x67ffcf
                : 0x728dff
            : prism
              ? 0xff4321
              : b.effect === 'shard'
                ? 0xffb037
                : 0xff4c54
          : null
      const tint =
        b.optics?.spool != null
          ? 0xff5069
          : (lineTint ??
            (b.ring
              ? pulseColour(item(s, b.ring))
              : linked
                ? supply
                  ? pigments.supply
                  : 0x41ffc1
                : b.effect !== 'pulse' && pigments[b.effect]
                  ? pigments[b.effect]
                  : b.source === s.id
                    ? self?.flare
                      ? 0xff482c
                      : 0x68cfff
                    : b.victim === s.id
                      ? 0xff3d43
                      : 0x9ae3ff))
      const delay = b.bloom ?? contactDelay(b.effect)
      echo.listen(s, camera, b, src, end, age)
      if (
        src &&
        src !== target &&
        !b.ring &&
        b.effect !== 'tide' &&
        age < (linked ? 0.895 : prism ? 0.68 : 0.55) &&
        src.position.distanceToSquared(end) > 0.001
      ) {
        const r = radius(b.source)
        const tips = barrels
        const fitted = tips.length > 0
        if (!fitted) {
          axis.copy(dir).negate()
          if (!locate(b, b.source, src, end, axis, true, muzzle, answer)) {
            muzzle.copy(src.position).addScaledVector(axis, Math.min(r * 0.32, 0.04))
            answer.copy(axis)
          }
          if (linked) {
            if (target && src.visible && target.visible)
              support.show(b, src, art(b.source), length(b.source), muzzle, answer, end, age, calm)
          } else tips.push(muzzle)
        }
        for (const tip of tips) {
          // Never invent a replacement beam through the ship when both
          // paired emplacements are masked. Keep the authoritative impact.
          if (!mounts.clear(tip)) continue
          source.copy(tip)
          if (lit && !missed && (prism || b.effect === 'pulse' || b.effect === 'shard'))
            guns.fire(b, source, end, length(b.source), tint, age, delay, fitted)
          if (missed) {
            if (target && passBy(source, end, radius(b.victim), b.seq, pos)) line(source, pos, tint, age, 4)
          } else if (prism) {
            if (!lit) line(source, end, tint, age, 3, 0)
          } else if (jam || b.effect === 'echo') {
            for (let i = 0; i < 3; i++) if (age >= 0.091 * i) line(source, end, tint, age - 0.091 * i, 5)
          } else if (!lit || (b.effect !== 'pulse' && b.effect !== 'shard'))
            line(source, end, tint, age, b.effect === 'shard' ? 4 : 0)
          if (!linked && age < (prism ? 0.6 : 0.158))
            spark(
              source,
              tint,
              prism ? 0.48 * (1 - age / 0.64) : 0.91 * Math.exp(-age * 18),
              prism ? 0.55 : 0.46,
            )
        }
      }
      if (age >= delay && (spentMetal || skin)) {
        const surge = lit && skin && b.effect === 'tide'
        const elapsed = age - delay
        if (lit && !linked && !protectedHull && !missed && (spentShield || spentMetal))
          guns.hit(b, end, skin || !target ? dir : normal, length(b.victim), tint, elapsed, skin)
        if (!linked && !protectedHull)
          spark(
            end,
            surge ? 0xbdeaff : skin ? tint : 0xff9e56,
            (lit ? 0.36 : 0.84) * Math.exp(-elapsed * 7),
            b.effect === 'tide' ? 1.45 : 0.69,
          )
        if (target && skin && elapsed < 0.65)
          lightShield(
            b.victim,
            elapsed,
            (surge ? 0.783 : jam ? 1.48 : 1.18) * (1 - elapsed * 0.5),
            surge
              ? 0x399dff
              : supply
                ? pigments.supply
                : linked
                  ? 0x61ffe5
                  : b.victim === s.id
                    ? 0x5dbbff
                    : tint,
            false,
            !spentShield || protectedHull || linked
              ? 0
              : surge
                ? 1
                : prism
                  ? 0.79
                  : b.effect === 'shard'
                    ? 0.64
                    : 0.49,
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
    for (const key of launches.keys()) if (!s.scene?.signals?.some((q) => q.seq === key)) launches.delete(key)
    for (const signal of s.scene?.signals || []) {
      const target = lookup(signal.mark)
      if (!target) continue
      if (signal.unit) {
        const trace = rocketTrace(signal, t - s.received, s.scene.frame)
        const [x, y, z] = trace.head,
          [tx, ty, tz] = trace.tail
        pos.set(x, z, -y)
        source.set(tx, tz, -ty)
        const launch = (s.scene.frame - signal.start) * 0.2 + T.MathUtils.clamp(t - s.received, 0, 0.2)
        const release = lit && signal.ship === s.id && mounts.release(signal.seq)
        const visibleAge = release
          ? (s.scene.frame - release.observed) * 0.2 + T.MathUtils.clamp(t - s.received, 0, 0.2)
          : launch
        // For the local launch, constrain the photographed arc to the
        // sleeve that actually fired. A late observer keeps the live fix.
        if (lit && actors.get(signal.mark)?.kind === 'habitat') {
          let track = launches.get(signal.seq)
          if (!track && s.scene.frame - signal.start <= 1) {
            const slot = signal.ship === s.id && s.self.systems?.runs?.find((r) => r.launch === signal.seq)?.slot
            const origin = release?.origin || (Number.isInteger(slot) && mounts.muzzles('tide', 1 << slot, signal.seq)[0])
            const rim = actors.get(signal.mark).prior?.rimM
            track = portRound(signal, s.scene.frame, target, origin, release?.bore, rim * 0.001)
            if (track) launches.set(signal.seq, track)
          }
          if (track?.wave) {
            const phase = Math.min(1, launch / (track.ticks * 0.2))
            guns.torpedo(track.wave, track.start, track.end, phase, true, pos, track.rise, track.series)
            continue
          }
        }
        if (lit) guns.rocket(pos, source, release, visibleAge)
        else if (source.distanceToSquared(pos) > 0.000001) line(source, pos, pigments.tide, t, 2)
        if (release) continue
        spark(pos, pigments.tide, 1.06)
        // No identified local launch tube on an incoming or late record.
        if (launch < 0.46 && s.scene.frame >= signal.start) {
          const slot =
            signal.ship === s.id && s.self.systems?.runs?.find((r) => r.launch === signal.seq)?.slot
          const emitter = lookup(signal.ship)
          let barrel = Number.isInteger(slot) && mounts.muzzles('tide', 1 << slot, signal.seq)[0]
          if (!barrel && emitter) {
            axis.subVectors(target.position, emitter.position).normalize()
            if (locate(signal, signal.ship, emitter, target.position, axis, true, muzzle, answer))
              barrel = muzzle
          }
          if (barrel) spark(barrel, pigments.tide, 1.15 * (1 - launch / 0.46), 0.55)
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
          const reported =
            signal.ship === s.id && s.self.systems?.runs?.find((r) => r.launch === signal.seq)?.slot
          const ignition =
            signal.ship === s.id &&
            mounts.muzzles('tide', Number.isInteger(reported) ? 1 << reported : 0, signal.seq)[0]
          axis.subVectors(target.position, emitter.position).normalize()
          if (ignition) origin.add(answer.subVectors(ignition, emitter.position))
          else if (locate(signal, signal.ship, emitter, target.position, axis, true, muzzle, normal))
            origin.add(answer.subVectors(muzzle, emitter.position))
        }
        launches.set(signal.seq, origin)
      }
      const curve = Math.min(1.25, 0.05 * origin.distanceTo(target.position))
      axis.subVectors(origin, target.position).normalize()
      const surface = actors.get(signal.mark)?.prior?.shield || (signal.mark === s.id && s.self.shield)
      contact.copy(target.position)
      if (surface)
        intercept(shieldSkin(model(signal.mark)), target, skinSize(signal.mark), axis, struck, contact)
      else locate(signal, signal.mark, target, origin, axis, false, contact, normal)
      const battery = actors.get(signal.ship)?.prior
      if (lit) {
        const fleet = battery?.livery === 73
        guns.torpedo(
          signal,
          origin,
          contact,
          phase,
          fleet && battery.kind === 'guard',
          pos,
          fleet ? null : curve,
        )
        continue
      }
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
    const flicker = calm ? 0 : Math.sin(t * 3.8)
    for (const e of s.entities) {
      if (e.docked) continue
      const a = lookup(e.id)
      if (!a) continue
      if (!s.features?.gateVeil && s.scene?.reception?.[e.id])
        lightShield(e.id, t, 0.155 + 0.05 * flicker, 0x6ef9cd, true)
      if (e.barrier) lightShield(e.id, t, 0.52 + 0.13 * flicker, 0x319bff, true)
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
    echo.pass(s, camera, actors, t)
    echo.finish(s, t)
    project(s, actors, ship, active, guns.coil, t, camera, calm)
    for (const q of s.ruptures || []) q.fall?.update(t - q.ignite, lit ? camera : null, guns.coil)
    guns.finish(t, lit ? s.ruptures : null, lit && s.features?.wakes ? actors : null)
    support.finish()
  }
  draw.cameraPass = guns.cameraPass
  return draw
}

export function ingest(state, scene, changed, previous) {
  const start = performance.now() / 1000
  if (changed) {
    state.impacts = []
    state.vents = []
    state.seq = 0
  }
  state.ruptures = changed ? [] : (state.ruptures || []).filter((q) => stillBurning(q, start))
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
        if (!changed) storeRupture(state.ruptures, destruction(state, e, previous, start))
        // Stamp the last volley in space before the same pilot id starts
        // representing a pod. Hits after this event belong to the new hull.
        for (const fx of state.impacts) if (fx.victim === e.victim) fx.detached = true
        state.vents = state.vents.filter((v) => v.victim !== e.victim)
      }
      const item = { ...e, start, bloom: contactDelay(e.effect) }
      state.impacts.push(item)
      if (e.parts?.[2] && e.effect !== 'link') {
        if (state.vents.length >= 12) state.vents.shift()
        state.vents.push(item)
      }
    }
  }
  if (state.impacts.length > 120) state.impacts.splice(0, state.impacts.length - 120)
}
