import * as T from 'three'
import { rackRound, railStroke } from '../missilestream.js'
import { surfaceOf } from '../hardpoints.js'
import { V, smooth } from './course.js'
import { optic } from './focusing.js'
import { rearm, deckFrame } from './gallery.js'
import { cradles } from './loft.js'
import { Z, tau } from './foundry.js'
import { optics } from './ships.js'

function project(actor, p) {
  return p.clone().multiplyScalar(actor.size).applyQuaternion(actor.obj.quaternion).add(actor.obj.position)
}

// The numbered launch bays are part of the ships' existing steel, with
// paired sliding pressure doors and running lights. The gallery dataset
// defines its lip, bearing and clear span in the unscaled hull frame.
function magazine(actor) {
  const control = actor.obj.userData.solid.userData
  const deck = control.flightDeck
  const locks = control.flightLocks
  if (!deck || !locks) throw Error('缺少发射通道 ' + actor.obj.name)
  const lanes = Array.from({ length: locks.length }, () => [])
  const slots = []
  const body = rackRound.calibre * (rackRound.nose - rackRound.tail)
  const wide = actor.model === 202
  // Each pair is a numbered door and the guide to use inside it.
  // All waves leave the same installed hardware in place.
  const plan = wide
    ? [
        [5, 0],
        [5, 1],
        [1, 0],
        [5, -1],
        [2, 0],
      ]
    : [
        [1, 0],
        [2, 0],
        [1, -1],
        [2, 1],
        [1, 1],
      ]
  for (const [number, track] of plan) {
    const index = number - 1
    const { lip, axis, starboard, up, scale } = deckFrame(locks[index])
    const unit = deck.scale * 0.1
    lip.multiplyScalar(unit)
    const length = scale * unit
    const right = starboard.negate()
    const pitch = wide ? 0.131 : 0.16
    const drop = wide ? 0.057 : 0.012
    const start = lip
      .clone()
      .addScaledVector(right, track * pitch * length)
      .addScaledVector(up, -drop * length)
    // At the end of the loading stroke the tail has cleared the
    // pressure seal. It stays on the rails until it clears the sill.
    start.addScaledVector(axis, body / actor.size - 0.288 * length)
    const slot = { index, start, axis, up, right, lip, length, track, shots: [] }
    slots.push(slot)
    lanes[index].push(slot)
  }
  const current = cradles(actor, slots)
  function open(t) {
    current.value = 0
    for (const [index, tracks] of lanes.entries()) {
      let gap = 0
      for (const { shots, induction, length } of tracks) {
        induction.amp.value = 0
        for (const { at, life, series } of shots) {
          const age = t - at
          gap = Math.max(gap, smooth(age, -1.114, -0.61) * (1 - smooth(age, 0.32, 0.979)))
          const { release } = series
          const phase = age / life
          if (phase < -release.load || phase > release.at) continue
          const amp =
            (0.32 + 0.68 * smooth(age, -0.073, 0.09)) *
            smooth(phase, -release.load, 0) *
            (1 - smooth(phase, release.at * 0.78, release.at))
          if (amp <= induction.amp.value) continue
          induction.amp.value = amp
          induction.at.value = (railStroke(release, phase) + body * 0.5) / (length * actor.size) - 0.288
        }
      }
      deck.pose(index, gap)
      current.value = Math.max(current.value, gap * 0.53)
    }
  }
  function mouth(i) {
    const { start, axis } = slots[i]
    return { from: project(actor, start), axis: axis.clone().applyQuaternion(actor.obj.quaternion) }
  }
  return { slots, open, mouth }
}

// Intersections are in the target's local frame at the time of arrival.
// A contact through a gap is never promoted to a hit on a bounding sphere.
export function hullPoint(actor, source, aim = V(), body = actor.obj) {
  const inv = body.quaternion.clone().invert()
  const near = source.clone().sub(body.position).applyQuaternion(inv).divideScalar(actor.size)
  const d = aim.clone().sub(near)
  let hit = actor.skin.intercept(near, d)
  if (!hit) {
    const alt = actor.skin.strike(d.clone().normalize().negate(), 0)
    hit = actor.skin.intercept(near, d.subVectors(alt.point, near)) || alt
  }
  return {
    point: hit.point.multiplyScalar(actor.size).applyQuaternion(body.quaternion).add(body.position),
    normal: hit.normal.applyQuaternion(body.quaternion),
  }
}

// If a fin would strike an earlier plate when approaching a split bow,
// choose another exposed face. The homing leg is straight by this point.
export function terminal(actor, source, aim) {
  const { calibre, nose, fin, sweep, roll } = rackRound
  const inv = actor.obj.quaternion.clone().invert()
  const start = source.clone().sub(actor.obj.position).applyQuaternion(inv).divideScalar(actor.size)
  function clear(point) {
    const line = point.clone().sub(source)
    const reach = line.length() / actor.size
    const turn = new T.Quaternion().setFromUnitVectors(Z, line.normalize()).premultiply(inv)
    const axis = line.applyQuaternion(inv)
    for (let i = 0; i < 4; i++) {
      const a = roll + i * Math.PI * 0.5
      const origin = V(Math.cos(a) * fin, Math.sin(a) * fin, sweep - nose)
        .applyQuaternion(turn)
        .multiplyScalar(calibre / actor.size)
        .add(start)
      const h = actor.skin.intercept(origin, axis)
      if (h && origin.distanceTo(h.point) < reach + 0.00013) return false
    }
    return true
  }
  let hit = hullPoint(actor, source, aim)
  if (clear(hit.point)) return hit
  for (const radius of [0.037, 0.094, 0.153]) {
    for (let k = 0; k < 8; k++) {
      const a = (tau * k) / 8
      const offset = V(0, radius * Math.sin(a), radius * Math.cos(a)).add(aim)
      const alternate = hullPoint(actor, source, offset)
      if (clear(alternate.point)) return alternate
    }
  }
  return hit
}
export function arm(ships) {
  for (const [id, a] of ships) {
    const carrier = id === 'salvo' || id.startsWith('tube') || id.startsWith('screen')
    if (carrier) rearm(a)
    a.skin = surfaceOf(a.obj.userData.solid)
    if (!a.skin) throw Error('无法校准舰体 ' + id)
    if (optics[id]) a.battery = optic(a, optics[id])
    if (carrier) a.rack = magazine(a)
    if (id.startsWith('flank') || id === 'column3' || id === 'screen0') a.battery = optic(a)
  }
}
