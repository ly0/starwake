// Live projectors share hardware and light transport with the range, but
// only a replicated charge or discharge can energize them. Positions on
// this side of the wire are render coordinates (east, up, south) in km.
import * as T from 'three'
import { pointOnHull, surfaceOf } from './hardpoints.js'
import { optic, optics } from './siege/focusing.js'
import { shotZone, telegraph } from './shotzones.js'
import { travelTime } from './fortressfall.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const { smoothstep, clamp } = T.MathUtils
const xAxis = V(1),
  zAxis = V(0, 0, 1)
const tint = [0x7fdcff, 0xff7736, 0xffac65, 0xbba0ff]
const xyz = (p) => V(p[0], p[2], -p[1])
const origin = V(),
  head = V(),
  tip = V(),
  dir = V(),
  local = V(),
  lateral = V(),
  above = V(),
  tail = V()
const inverse = new T.Quaternion()

// An iron core and an optically thin annular jet. The opaque sphere and
// the back of the disk take part in the same depth test as the muzzle.
function payload(scene) {
  const group = new T.Group()
  group.name = '坠星 · 加速芯'
  const body = new T.Mesh(
    new T.SphereGeometry(1, 40, 24),
    new T.ShaderMaterial({
      vertexShader: `
   varying vec3 n,e;
   void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    n=normalMatrix*normal;
    e=-v.xyz;
    gl_Position=projectionMatrix*v;
   }`,
      fragmentShader: `
   varying vec3 n,e;
   void main(){
    float f=1.-abs(dot(normalize(e),normalize(n)));
    vec3 colour=mix(vec3(.003,.001,.009),vec3(.131,.028,.29),f*f);
    colour+=vec3(.97,.761,1.61)*pow(f,6.);
    gl_FragColor=vec4(colour,1.);
   }`,
    }),
  )
  const swirl = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 }, drive: { value: 0 } },
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
     varying vec2 at;
     void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
    uniform float clock,drive;
    varying vec2 at;
    void main(){
      float d=length(at);
      float a=atan(at.y,at.x+.00001);
      float helix=a*3.+10.*log(.01+d)-clock*8.4;
      float field=.37+.31*cos(helix)+.19*sin(helix*4.+clock*13.)+.12*sin(helix*9.+a*3.);
      float width=max(.035,fwidth(d)*.843);
      float arc=exp(-abs(d-.332-.024*cos(2.*a+clock))*1.47/width);
      float soft=smoothstep(.19,.34,d)*(1.-smoothstep(.42,1.,d));
      vec3 colour=mix(vec3(.29,.024,.87),vec3(.37,.58,1.55),.5+.5*sin(a-clock*.94));
      gl_FragColor=vec4(colour*soft*(1.311+field*2.)+arc*vec3(2.4,1.96,3.85),drive);
    }`,
    }),
  )
  swirl.material.forceSinglePass = true
  swirl.scale.setScalar(3.71)
  swirl.rotation.x = 0.31
  swirl.renderOrder = 9
  group.add(body, swirl)
  scene.add(group)
  return {
    group,
    run(p, n, size, power, time) {
      group.position.copy(p)
      group.quaternion.setFromUnitVectors(zAxis, n)
      group.scale.setScalar(size)
      swirl.material.uniforms.clock.value = time
      swirl.material.uniforms.drive.value = power
      group.visible = true
    },
  }
}

// The two measured axial castings share the same material/LOD as their
// host. They remain installed after discharge. Other hulls use the
// exposed physical face of the fitted bank, including an occlusion check.
function fit(body, art, length, own) {
  const role = art.userData.artwork === 213 ? 'end' : art.userData.artwork === 206 ? 'lance' : ''
  if (!role || !art.userData.detailed?.()) return
  const skin = surfaceOf(art),
    spec = optics[role]
  if (!skin?.bore(V(0, spec.y), xAxis)) return
  const anchor = new T.Group()
  anchor.name = role
  anchor.userData.solid = art
  anchor.scale.setScalar(own ? 10 : 1)
  body.add(anchor)
  const chamber = optic({ obj: anchor, size: length, skin }, spec)
  return {
    anchor,
    art,
    body,
    chamber,
    metal: art.children[0],
    dispose() {
      anchor.removeFromParent()
      const materials = new Set()
      anchor.traverse((n) => {
        if (n.material?.isShaderMaterial) materials.add(n.material)
      })
      for (const m of materials) m.dispose()
    },
  }
}

function energize(coil, port, n, hue, phase, t, r, key, calm) {
  const gain = 0.05 + 0.89 * phase ** 1.83
  tip.copy(port).addScaledVector(n, r * (0.08 + 0.21 * phase))
  coil.flood(tip, r * 2.1, hue, gain * 4.3)
  coil.light(tip, r * (0.23 + 0.29 * phase), hue, gain * 0.62)
  head.copy(port).addScaledVector(n, r * (0.12 + 0.88 * phase))
  if (calm) return
  const level = smoothstep(phase, 0.1, 1)
  coil.globe(head, n, r * (0.097 + 0.471 * phase), hue, 0.65 * gain, t, 0, key)
  for (let j = 0; j < 3; j++) {
    const f = (phase * 2.1 + j / 3) % 1
    if (f > phase * 2.1) continue
    tail.copy(port).addScaledVector(n, r * (0.014 + f * 0.79 * phase))
    coil.filament(
      tail,
      head,
      0.018 * r,
      hue,
      Math.sin(f * Math.PI) * level * 0.91,
      t,
      3,
      r * (0.116 + 0.414 * (1 - f)),
      j,
    )
  }
  coil.filament(tip, head, 0.064 * r, hue, 0.81 * level, t, 1, 0.31 * r, key)
  if (phase > 0.64) coil.light(tip, 0.981 * r, hue, 0.41 * (phase - 0.64) * 2.6)
}

// A hot lip at the entry point, then a narrow fan of droplets moving
// freely off that surface. The long-lived fragments use the breakup
// solver. A shield-only receipt never heats the plating.
function ejecta(coil, point, normal, r, age, key, laser) {
  const edge = laser ? 0.13 : 0
  const u = Math.max(0, age - edge)
  if (u > 0.91) return
  const gain = Math.exp(-4.14 * u)
  const steel = laser ? 0xffb566 : 0xff8841
  coil.light(point, r * (laser ? 7.6 : 10.1), steel, 1.68 * gain)
  // The incident direction is kept in dir. Even a grazing strike
  // must throw its ejecta into the outward half-space.
  local.copy(dir).reflect(normal).addScaledVector(normal, 0.36).normalize()
  lateral.crossVectors(local, Math.abs(local.y) > 0.88 ? xAxis : V(0, 1)).normalize()
  above.crossVectors(local, lateral)
  for (let j = 0; j < (laser ? 10 : 18); j++) {
    const seed = key * 1.374 + j * 7.77
    const ageAt = u - 0.13 * (0.5 + 0.5 * Math.sin(seed * 9.81))
    if (ageAt <= 0) continue
    const phase = seed * 41.52
    const spread = 0.55 + 0.32 * Math.cos(phase * 2.1)
    const speed = (laser ? 16.4 : 26.7) * (1 + 0.52 * Math.sin(phase * 1.16))
    const heat = gain * (0.79 + 0.54 * Math.cos(seed * 0.337))
    tip
      .copy(local)
      .addScaledVector(lateral, spread * Math.cos(phase))
      .addScaledVector(above, spread * Math.sin(phase))
      .normalize()
    if (tip.dot(normal) < 0) tip.reflect(normal)
    tail.copy(point).addScaledVector(tip, Math.max(0, ageAt - 0.065) * speed)
    tip.multiplyScalar(speed * ageAt).add(point)
    coil.filament(tail, tip, r * (0.053 + 0.029 * Math.sin(seed)), steel, 5.1 * heat, u)
  }
}

function release(coil, weapon, key, face, accepted, t, r, calm) {
  const { point, normal, origin: port } = face
  dir.subVectors(point, port)
  const span = dir.length()
  if (span < 0.001) return
  dir.normalize()
  const hue = tint[weapon - 7648]
  const flight = travelTime(weapon, span)
  const u = clamp(t / flight, 0, 1)
  const age = t - flight
  const intensity = calm ? 0.37 : 1
  const pulse = intensity * Math.exp(-t * 5.7)
  coil.light(port, r * 1.33, hue, pulse * 2.1)
  coil.flood(port, r * 3.7, hue, 6.1 * pulse)
  head.lerpVectors(port, point, u)
  if (weapon === 7648) {
    coil.laser(port, head, 0.12 * r, hue, 1.49 * intensity * (1 - smoothstep(t, 0.12, 0.74)), t, false)
  } else if (weapon === 7649) {
    lateral.crossVectors(dir, Math.abs(dir.y) > 0.89 ? xAxis : V(0, 1)).normalize()
    above.crossVectors(lateral, dir)
    const track = (p, v, j) => {
      const a = j * Math.PI * 0.4 + v * 1.51
      const m = Math.sin(v * Math.PI) * 3.73 * r
      return p
        .lerpVectors(port, point, v)
        .addScaledVector(lateral, m * Math.sin(a))
        .addScaledVector(above, m * Math.cos(a))
    }
    for (let j = 0; j < 5 && age < 0.119; j++) {
      track(tip, u, j)
      track(tail, clamp((t - 0.117) / flight, 0, 1), j)
      coil.filament(tail, tip, 0.187 * r, hue, 1.39 * intensity, t)
      coil.light(tip, 0.918 * r, hue, 1.36 * intensity)
    }
  } else {
    const kinetic = weapon === 7651
    tail.lerpVectors(port, point, clamp((t - (kinetic ? 0.112 : 0.32)) / flight, 0, 1))
    coil.filament(tail, head, r * (kinetic ? 0.327 : 1.08), hue, 1.48 * intensity, t)
    if (!calm) {
      for (let j = 0; j < 4; j++)
        coil.filament(
          tail,
          head,
          r * (kinetic ? 0.073 : 0.16),
          hue,
          1.6,
          t,
          1,
          r * (kinetic ? 0.41 : 1.18),
          j,
        )
    }
    if (age < 0) {
      coil.light(head, 1.61 * r, hue, 1.23 * intensity)
      coil.globe(head, dir, 1.16 * r, hue, 1.51 * intensity, t, kinetic ? 1 : 2, key)
    }
  }
  if (age >= 0) {
    // Only an accepted damage event supplies a destructive flash.
    const fade = intensity * Math.exp(-3.7 * age)
    if (!accepted) {
      coil.sheet(point, normal, 4.1 * r, 0x70bcff, 0.43 * fade, age, key)
      return
    }
    if (accepted.parts?.[0] > 0 && !accepted.parts[1] && !accepted.parts[2]) {
      coil.sheet(point, normal, 14.37 * r, 0x92bfff, 1.56 * fade, age, key)
      coil.light(point, 8.3 * r, 0xc6eeff, 1.33 * fade)
      return
    }
    coil.flood(point, 32 * r, hue, 9.7 * fade)
    coil.light(point, 8.7 * r, hue, 2.1 * fade)
    if (calm) return
    if (weapon === 7651 || weapon === 7648) ejecta(coil, point, normal, r, age, key, weapon === 7648)
    else coil.impact(point, normal, 6.67 * r, weapon === 7649 ? 2 : 4, age, key)
  }
}

export function axialFire(scene, canvas) {
  const mounts = new Map(),
    cores = []
  const fired = new WeakMap()
  function mount(body, art, length, own) {
    let bank = mounts.get(body)
    if (bank && (bank.art !== art || bank.metal !== art.children[0])) {
      bank.dispose()
      mounts.delete(body)
      bank = null
    }
    if (!bank) {
      bank = fit(body, art, length, own)
      if (bank) mounts.set(body, bank)
    }
    if (bank) bank.keep = true
    return bank
  }
  function draw(s, actors, ship, active, coil, t, cam, calm) {
    let count = 0,
      used = 0,
      label = ''
    for (const m of mounts.values()) {
      m.chamber.park()
      m.keep = false
    }
    if (cam && active && (active.userData.artwork === 206 || active.userData.artwork === 213)) {
      const equipped = s.brief?.career?.equipment?.instruments?.[s.self?.class]
      if (equipped?.some((id) => id >= 7648 && id <= 7651)) mount(ship, active, ship.scale.x * 10, true)
    }
    function render(x, event) {
      if (
        x?.shape !== 'daystar' ||
        x.mark?.startsWith('yard-') ||
        x.weapon < 7648 ||
        x.weapon > 7651 ||
        !cam ||
        used >= 8
      )
        return
      const z = shotZone(x)
      if (!z) return
      const own = x.sender === s.id
      const source = own ? ship : actors.get(x.sender)?.obj
      const art = own ? active : source?.userData.solid
      const target = x.mark === s.id ? ship : actors.get(x.mark)?.obj
      const skin = x.mark === s.id ? active : target?.userData.solid
      const size = source ? source.scale.x * (own ? 10 : 1) : 15
      const r = clamp(size * 0.094, 1, 2)
      const age = event ? t - event.start : 0
      const phase = event ? Math.exp(-age * 6) : telegraph(x, t - s.received)
      const hue = tint[x.weapon - 7648]
      const key = x.key % 193
      dir.copy(xyz(z.unit))
      let place = event && fired.get(event)
      if (!place) {
        // Without an actual hull there is no valid emission point.
        if (!source || art?.userData.modelState !== 'ready') return
        const bank = mount(source, art, size, own)
        local.copy(dir).applyQuaternion(inverse.copy(source.quaternion).invert())
        if (bank && local.x > 0.948) {
          origin.copy(bank.chamber.aim(local, phase))
        } else {
          const surface = surfaceOf(art)
          const outlet = surface?.muzzle(local)
          if (!outlet) return
          origin
            .copy(outlet.point)
            .multiplyScalar(size)
            .applyQuaternion(source.quaternion)
            .add(source.position)
        }
        // A lethal discharge can replace the target with a capsule
        // in the same frame. Never aim at the replacement.
        const point = xyz(z.b)
        const normal = dir.clone().negate()
        const lost = event && s.ruptures?.some((b) => b.victim === x.mark && b.start === event.start)
        if (target && skin && !lost) {
          const length = target.scale.x * (x.mark === s.id ? 10 : 1)
          pointOnHull(x, target, skin, normal, length, false, point, normal)
        }
        place = { point, origin: origin.clone(), normal }
        if (event) fired.set(event, place)
      }
      dir.subVectors(place.point, place.origin).normalize()
      used++
      if (own || !label) label = event ? 'release' : 'charge'
      if (!event) {
        energize(coil, place.origin, dir, hue, phase, calm ? 0 : t, r, key, calm)
        if (!calm && x.weapon === 7651 && phase > 0.25) {
          const power = smoothstep(phase, 0.25, 0.94)
          const b = (cores[count] ??= payload(scene))
          count++
          b.run(head, dir, r * (0.031 + 0.257 * power), power, t)
        }
      } else {
        const paid = s.impacts.find(
          (e) =>
            e.start === event.start &&
            e.effect === 'nova' &&
            e.amount > 0 &&
            e.victim === x.mark &&
            e.source === x.sender,
        )
        release(coil, x.weapon, key, place, paid, age, r, calm)
        if (!calm && x.weapon === 7651 && age < travelTime(x.weapon, place.point.distanceTo(place.origin))) {
          const b = (cores[count] ??= payload(scene))
          count++
          b.run(head, dir, r * 0.32, 1, t)
        }
      }
    }
    if (!s.self?.docked && !s.tactical) {
      for (const x of s.scene?.hazards || []) if (x.delay > 0) render(x)
      for (const event of s.impacts || [])
        if (event.burst && t - event.start >= 0 && t - event.start < 1.54) render(event.burst, event)
    }
    for (; count < cores.length; count++) cores[count].group.visible = false
    for (const [key, m] of mounts)
      if (!m.keep) {
        m.dispose()
        mounts.delete(key)
      }
    if (canvas) {
      if (label) {
        if (canvas.dataset.daystar !== label) canvas.dataset.daystar = label
      } else if (canvas.dataset.daystar) delete canvas.dataset.daystar
    }
  }
  return draw
}
