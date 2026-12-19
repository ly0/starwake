// A renderer only. Public ship actions have already gone through the
// server's lock, range, stock and energy checks. A local "mine" intention
// by itself must never create a beam.
import * as T from 'three'
import { vesselID } from './vessels.js'
import { collectors } from './collectors.js'
import { contactPoint } from './oreface.js'
import { seamLight } from './seamlight.js'

export function mineralClock() {
  let offset
  return (state, time) => {
    if (!Number.isFinite(state.scene?.frame) || !Number.isFinite(state.received)) return time
    const goal = state.scene.frame * 0.2 - state.received
    // Correct local presentation jitter gradually. A reconnect or a server
    // restart snaps the clock without catching up through intervening turns.
    if (offset == null || Math.abs(goal - offset) > 0.45) offset = goal
    else offset += (goal - offset) * 0.037
    return Math.min(state.scene.frame * 0.2 + 0.34, time + offset)
  }
}

const pairs = 12
const source = new T.Vector3(),
  center = new T.Vector3(),
  forward = new T.Vector3(),
  span = new T.Vector3(),
  up = new T.Vector3(),
  through = new T.Vector3()
const hit = contactPoint()
function workAxis(ship, target) {
  center.copy(target.position)
  forward.subVectors(center, ship.position).normalize()
  span.set(0, 0, 1).applyQuaternion(ship.quaternion)
  up.crossVectors(span, forward)
  if (up.lengthSq() < 0.02) up.set(0, 1, 0).applyQuaternion(ship.quaternion)
  span.crossVectors(forward, up).normalize()
  up.crossVectors(span, forward).normalize()
}

export function excavation(scene) {
  let mounts, glow
  const queue = [],
    byShip = new Map()
  return (s, actors, ship, time, focus, quiet) => {
    const local = s.id
    queue.length = 0
    const tagged = s.features?.mining
    byShip.clear()
    if (tagged && s.scene?.cuts) for (const cut of s.scene.cuts) byShip.set(cut.ship, cut)
    if (tagged && !byShip.size && !glow) return
    if (!tagged || byShip.size)
      for (const e of s.entities) {
        if (e.docked) continue
        const cue = byShip.get(e.id)
        const rock = cue?.rock || e.target
        if (tagged ? !cue : e.action !== 'mine' || !rock) continue
        const steady = e.action === 'mine' && e.target === rock
        const age = cue ? Math.max(0, time - cue.at * 0.2) : 0.5
        if (age >= 1.08) continue
        const gain = steady ? 1 : 1 - T.MathUtils.smoothstep(age, 0.12, 0.63)
        if (gain <= 0 || (quiet && !steady && age > 0.29)) continue
        const model = vesselID(e)
        if (!(model === 16 || e.kind === 'player')) continue
        const target = actors.get(rock)?.obj
        if (!target?.userData.solid.userData.face || !target.visible) continue
        const me = e.id === local
        if (me && !tagged && (!s.self?.sensors?.extracting || s.self.target !== rock)) continue
        const frame = me ? ship : actors.get(e.id)?.obj
        if (!frame?.visible) continue
        const distance = me ? -3 : e.id === focus ? -2 : rock === focus ? -1 : (e.distance ?? Infinity)
        queue.push({ frame, target, model, me, distance, age, gain, high: !!cue?.high })
      }
    if (!glow) {
      if (!queue.length) return
      mounts = collectors(scene, pairs * 2)
      glow = seamLight(scene, pairs * 2)
    }
    queue.sort((a, b) => a.distance - b.distance)
    mounts.begin()
    glow.begin(quiet ? 0 : time % 8192, quiet)
    for (let i = 0; i < Math.min(pairs, queue.length); i++) {
      const { frame, target, model, me, distance, age, gain, high } = queue[i]
      const detail = distance < 6.5
      const body = target.userData.solid.userData
      const length = frame.scale.x * (me ? 10 : 1)
      workAxis(frame, target)
      for (const side of [1, -1]) {
        // Aim along independent tracks across the exposed shoulder. Start
        // on a point inside the nominal body, then terminate at the first
        // actual triangle. The collar slews about its pivot, not the lens.
        const phase = quiet ? 0 : time * 0.78 + model * 0.761
        const width = 0.259 + 0.045 * Math.sin(phase + side)
        through
          .copy(center)
          .addScaledVector(span, side * width)
          .addScaledVector(up, 0.093 - 0.135 * side + 0.032 * Math.cos(phase * 1.37 + side))
        mounts.mount(source, frame, model, me, side, through, detail)
        if (!body.face.strike(source, through, hit) || hit.point.distanceToSquared(source) < 0.000004)
          continue
        const heat = quiet ? 1 : 1 + (high ? 0.35 : 0.14) * Math.exp(-age * 3.7)
        body.ignite(hit.local, gain * heat)
        glow.light(source, hit, length, body.ore, side * 0.74, detail, age, high, gain)
      }
    }
    mounts.end()
    return glow.end()
  }
}
