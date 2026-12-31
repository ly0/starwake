import * as T from 'three'
import { fixturePoint } from './hardpoints.js'
import { revealAt } from './portflash.js'

const apertures = new WeakMap()
const retired = new WeakMap()
const V = () => new T.Vector3()

// Reuse the same surface triangle for an entire charge. The existing
// fixture tracer works through apertures and animated attachments.
// A receipt can arrive in the same scene that removes the entire target.
export function exposedPlate(body, shot, muzzle) {
  if (!body) return retired.get(shot)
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

// The new wreck is already a selectable server entity. Only the image of
// the live station waits for the round to reach the last steel triangle.
export function loseCitadel(scene, b, actor, state) {
  const body = actor.obj
  const event = state.impacts.findLast(
    (e) =>
      e.start === b.start && e.burst?.shape === 'daystar' && e.burst.mark === b.victim && e.source === b.source,
  )
  const shot = event?.burst
  const cached = shot && apertures.get(body)?.get(shot.sender + '/' + shot.key)
  const from = cached?.origin || (b.from && V().fromArray(b.from).add(body.position))
  const face = from && exposedPlate(body, shot, from)
  b.flashPoint = face?.point.clone() || body.position.clone()
  if (shot && face) {
    retired.set(shot, face)
    b.ignite = b.start + travelTime(shot.weapon, from.distanceTo(b.flashPoint))
  }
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
