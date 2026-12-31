import * as T from 'three'
import { fixturePoint, fixtureMesh } from './hardpoints.js'
import { splitInstallation, fallSeconds } from './xlfracture.js'
import { castFragments } from './siege/spall.js'
import { depressurize } from './siege/outgassing.js'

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

export function loseCitadel(scene, b, actor, state) {
  const body = actor.obj,
    art = body.userData.solid?.userData
  if (!art?.citadel || !art.heat || !b.from) return
  const event = state.impacts.findLast(
    (e) =>
      e.start === b.start &&
      e.burst?.shape === 'daystar' &&
      e.burst.mark === b.victim &&
      e.source === b.source,
  )
  const shot = event?.burst
  const cached = shot && apertures.get(body)?.get(shot.sender + '/' + shot.key)
  const from = cached?.origin || V().fromArray(b.from).add(body.position)
  const face = exposedPlate(body, shot, from)
  if (!face) return
  const { point } = face
  const fall = splitInstallation(art.citadel, actor.prior.variant, body.position, face, fixtureMesh(face))
  if (!fall) return
  if (shot) {
    retired.set(shot, face)
    b.ignite = b.start + travelTime(shot.weapon, from.distanceTo(point))
  }
  b.duration = fallSeconds
  const debris = new T.Group()
  debris.name = '驻港城塞 · 失压区'
  const shards = castFragments(debris, fall.sites)
  const gas = depressurize(debris, fall.sites)
  scene.add(debris)
  const heat = art.heat
  let lights
  const glow = {
    light(p, r, hue, k) {
      lights.light(p, r, hue, k)
    },
    flood(p, r, hue, k) {
      heat.light(p, r * 1.79, hue, k * 0.166)
      lights.flood(p, r * 1.12, hue, k * 0.75)
    },
  }
  function update(age, cam, coil) {
    debris.visible = !!cam && age >= 0 && age < fallSeconds
    if (!debris.visible) return
    lights = coil
    fall.move(age)
    heat.loss(point, age)
    gas(age, cam, glow, false)
    shards.update(age)
  }
  function dispose() {
    debris.removeFromParent()
    debris.traverse((node) => {
      if (!node.isMesh) return
      node.geometry.dispose()
      node.material.dispose()
    })
  }
  return { update, dispose }
}
