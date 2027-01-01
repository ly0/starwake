import * as T from 'three'
import { fixturePoint } from './hardpoints.js'
import { revealAt } from './portflash.js'

const apertures = new WeakMap()
const V = () => new T.Vector3()

// Reuse the same surface triangle for an entire charge. The existing
// fixture tracer works through apertures and animated attachments.
// A receipt can arrive in the same scene that removes the entire target.
export function exposedPlate(body, shot, muzzle) {
  if (!body) return
  let records = apertures.get(body)
  if (!records) apertures.set(body, (records = new Map()))
  const key = shot && shot.sender + '/' + shot.key
  let face = records.get(key)
  if (!face) {
    if (records.size >= 16) records.delete(records.keys().next().value)
    face = { point: V(), normal: V(), origin: V() }
    if (key) records.set(key, face)
  }
  if (muzzle) face.origin.copy(muzzle)
  const outward = V().subVectors(face.origin, body.position).normalize()
  if (!fixturePoint(face, body, face.origin, outward, false, face.point, face.normal)) return
  if (face.normal.dot(outward) < 0) face.normal.negate()
  return face
}

// Travel is visual only, after confirmation. A charge indication never
// creates a projectile, a scorch, a breach or a second damage event.
export function travelTime(id, length) {
  if (id === 7648) return 0.045
  return T.MathUtils.clamp(length / (id === 7651 ? 396 : 611), 0.13, 0.6)
}

// A fixed installation is the one case where the current server step
// determines the entire remaining run. The public end tick is propellant
// life, not impact. Keep range, damage and the tactical trace on the server
// track. Only the optical path joins a real muzzle to a visible triangle.
export function portRound(signal, frame, body, origin, bore, radius) {
  if (!origin || !signal.step || !radius || frame - signal.start > 1) return
  const step = Math.hypot(...signal.step)
  if (step <= 0) return
  const [x, y, z] = signal.from
  const remaining = V().set(x, z, -y).distanceTo(body.position) - radius
  const ticks = Math.ceil(remaining / step) + frame - signal.start
  if (ticks < 5 || ticks > signal.end - signal.start) return
  const face = exposedPlate(body, { sender: signal.ship, key: signal.seq }, origin)
  if (!face) return
  const start = origin.clone()
  const end = face.point.clone()
  const span = start.distanceTo(end)
  const axis = bore?.clone() || end.clone().sub(start).normalize()
  if (axis.dot(end.clone().sub(start)) <= 0) return
  return {
    start, end, ticks,
    wave: { ...signal, end: signal.start + ticks },
    // Separate the exhaust streams of simultaneous rounds before their
    // terminal approach. No additional missile is created by the camera.
    series: { axis, bank: signal.seq * 2.399963, open: signal.start - 2, capital: true },
    rise: Math.min(19, span * 0.11),
  }
}

// A confirmed hit has already completed its flight. The wreck is
// immediately selectable and replaces the retained shell in the flare.
export function loseCitadel(scene, b, actor) {
  const body = actor.obj
  const from = b.from && V().fromArray(b.from).add(body.position)
  const face = from && exposedPlate(body, null, from)
  b.flashPoint = face?.point.clone() || body.position.clone()
  return {
    update(age, camera, coil) {
      body.visible = age < revealAt
      if (age < 0 || age > 0.81 || !camera) return
      const light = 1 - T.MathUtils.smoothstep(age, 0.11, 0.81)
      coil.light(b.flashPoint, b.radius * 0.65, 0xffeac4, 4.2 * light)
      coil.flood(b.flashPoint, b.radius * 1.35, 0xffe3c4, 8.4 * light)
    },
    dispose() {},
  }
}
