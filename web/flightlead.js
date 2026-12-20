// Forecast in the same tangent plane as the clipmap. The velocity here
// belongs to the displayed ground track (including wind and sideslip).
// Neither the flight simulation nor the visible camera is extrapolated.
import { clipBounds, levelCount, pitch, snapped } from './heightfield.js'

export function flightLead() {
  let prev,
    vx = 0,
    vz = 0
  function step(x, z, dt, speed) {
    const dx = x - prev?.x,
      dz = z - prev?.z
    prev = { x, z }
    const d = Math.hypot(dx, dz)
    if (!(dt > 0 && dt < 0.15 && speed > 0 && d <= speed * dt * 1.65 + 1)) {
      vx = vz = 0
      return
    }
    const k = Math.min(1 / dt, speed / Math.max(0.0001, d))
    const f = dx * vx + dz * vz <= 0 ? 1 : 1 - Math.exp(-dt * 23)
    vx += (dx * k - vx) * f
    vz += (dz * k - vz) * f
  }
  function ahead(seconds, limit) {
    const span = Math.min(seconds, limit / Math.max(0.001, Math.hypot(vx, vz)))
    return [prev.x + span * vx, prev.z + span * vz]
  }
  return { step, ahead }
}

// Workers send only changed rings. Keep each forecast as a complete set
// of references so a cancelled turn never mixes two centre positions.
// Early results wait for the overlap. A reversal can bypass several
// predictions without losing a coarser ring from an intermediate message.
function miss({ left, right, top, bottom }, x, z) {
  const dx = Math.max(0, left - x, x - right),
    dz = Math.max(0, top - z, z - bottom)
  return dx * dx + dz * dz
}

export function clipQueue() {
  let latest, active
  const waiting = [],
    recent = []
  function reset() {
    latest = active = null
    waiting.length = recent.length = 0
  }
  function needed(x, z, queued) {
    if (!latest) return true
    return latest.some((v, i) => {
      const d = pitch(i)
      return (
        snapped(x, d) !== (queued ? snapped(queued.x, d) : v.x) ||
        snapped(z, d) !== (queued ? snapped(queued.z, d) : v.z)
      )
    })
  }
  function push({ changes }) {
    if (!latest && changes.length !== levelCount) throw Error('Incomplete terrain')
    const layers = latest ? latest.slice() : Array(levelCount)
    for (const v of changes) layers[v.i] = v
    latest = layers
    waiting.push({ layers, bounds: clipBounds(layers) })
    if (waiting.length > 3) waiting.shift()
  }
  function take(x, z) {
    let best = -1,
      back = -1,
      dist = active ? miss(active.bounds, x, z) : Infinity
    // A tight turn can revisit a strip before the worker has caught up.
    // Keep the last two sets of references until the new view is closer.
    if (dist > 0)
      for (const [i, p] of recent.entries()) {
        const d = miss(p.bounds, x, z)
        if (d < dist) {
          back = i
          dist = d
        }
      }
    for (const [i, p] of waiting.entries()) {
      const d = miss(p.bounds, x, z)
      if (d <= dist) {
        best = i
        dist = d
      }
    }
    if (best < 0 && back < 0) return
    const p = best < 0 ? recent.splice(back, 1)[0] : waiting.splice(0, best + 1).at(-1)
    if (active && Object.keys(p.bounds).some((k) => active.bounds[k] !== p.bounds[k])) recent.push(active)
    if (recent.length > 2) recent.shift()
    active = p
    return p
  }
  return { reset, needed, push, take }
}
