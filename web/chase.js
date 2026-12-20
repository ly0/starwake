// Keep the camera on the selected zoom sphere. Only its elevation may
// change. This never modifies the aircraft, its aim, or the server's floor.
import {
  basis,
  flightSpan,
  headingDelta,
  offsetPoint,
  rangeBearing,
  skidHeight,
  smooth,
  unitPoint,
} from './crust.js'
import { surveyRadius } from './stand.js'
const { sin, cos, atan2, acos, min, max, abs, sqrt } = Math

// A ridge can be cleared by looking over it or by ending the horizontal
// run before it. The latter is important when the last few metres of the
// boom brush a very tall cliff. Both solutions keep the same length.
function over(top, near, far) {
  if (top >= 0) return min(atan2(top, near), acos(near))
  // A point beneath the ship and outside the sphere cannot touch even a
  // fully depressed camera. Avoid nudging a clear view of the belly.
  if (top * top + near * near >= 1) return -Math.PI / 2
  return atan2(top, min(far, sqrt(1 - top * top)))
}

export function chaseCamera(c) {
  let field, center, reach, held, previous
  const nearby = []
  function collect(at, distance, survey) {
    if (!survey || rangeBearing(survey.at, at, c.R).range + distance + 64 > surveyRadius) return
    if (survey === field && rangeBearing(center, at, c.R).range + distance <= reach) return nearby
    center = at.slice()
    field = survey
    reach = distance + 400
    const [x, y, z] = unitPoint(at, c.R),
      p = field.points
    nearby.length = 0
    for (let i = 0; i < p.length; i += 6) {
      const d2 = (p[i] - x) ** 2 + (p[i + 1] - y) ** 2 + (p[i + 2] - z) ** 2
      if (d2 <= (reach + p[i + 4] + 28) ** 2) nearby.push(i)
    }
    return nearby
  }
  function reset() {
    previous = held = undefined
  }
  function required(at, height, yaw, distance, slope, survey, preview = false) {
    const { u, e, n } = basis(at)
    const a = sin(yaw),
      b = cos(yaw)
    const back = e.map((v, i) => -v * a - n[i] * b)
    const side = e.map((v, i) => v * b - n[i] * a)
    let angle = slope
    // Sample along a great circle, including pads and water. Keep a
    // half-step guard for a crest between two samples.
    const R = c.R
    const step = preview ? 7 : 2
    for (let r = step; r <= distance + step; r += r < 120 ? step : step * 2) {
      const near = max(0.5, r - step)
      if (near >= distance) break
      // The corridor narrows towards the camera. Close to the hull the
      // wingtip rays are only useful outside the aircraft itself.
      const wing = max(0, min(0.72 * r, flightSpan * (1 - r / distance)))
      const k = R * cos(r / R),
        l = R * sin(r / R)
      const x = u[0] * k + back[0] * l,
        y = u[1] * k + back[1] * l,
        z = u[2] * k + back[2] * l
      const q = cos(wing / R),
        w = R * sin(wing / R)
      const level = max(
        c.levelXYZ(x, y, z),
        c.levelXYZ(q * x + side[0] * w, q * y + side[1] * w, q * z + side[2] * w),
        c.levelXYZ(q * x - side[0] * w, q * y - side[1] * w, q * z - side[2] * w),
      )
      const top = level + 5.5 - height
      if (top > 0 || angle < 0)
        angle = max(angle, over(top / distance, near / distance, (r + step) / distance))
    }

    // Use the same local survey as the low-flight instrument. Work in
    // metres in the aircraft's frame, even across the date line or poles.
    const obstacles = collect(at, distance, survey)
    if (obstacles) {
      const p = survey.points
      for (const i of obstacles) {
        const x = p[i],
          y = p[i + 1],
          z = p[i + 2]
        const d = back[0] * x + back[1] * y + back[2] * z
        const width = p[i + 4] + 2
        if (d < -width || d > distance + width) continue
        const span = max(0, min(d * 0.45, flightSpan * (1 - d / distance)))
        const across = abs(side[0] * x + side[1] * y + side[2] * z)
        const cross = max(0, across - span)
        const margin = max(4, min(24, 4 + d * 0.17))
        if (cross >= width + margin) continue
        const half = sqrt(max(0, width * width - cross * cross))
        if (d + half <= 0 || d - half >= distance) continue
        // The wing corridor widens at most 0.45 m per metre behind
        // the hull. A tower abeam cannot be any closer than this.
        const radial = (sqrt(d * d + across * across) - width) / sqrt(1 + 0.45 ** 2)
        const near = max(0.5, d - half, radial)
        if (near >= distance) continue
        const far = min(distance, d + half)
        const limit = over((p[i + 3] + 2 - height) / distance, near / distance, far / distance)
        // Ease into the silhouette on a turn, before it covers the ship.
        angle = max(angle, slope + (limit - slope) * smooth((width + margin - cross) / margin))
      }
    }
    return min(1.547, angle)
  }
  function solve(at, height, yaw, distance, slope, survey, dt, cut = false) {
    if (!c.solid || height >= 4200) {
      reset()
      return slope
    }
    if (cut) reset()
    const floor = required(at, height, yaw, distance, slope, survey)
    let angle = floor
    // Preview the approach to a wall before it can fill the frame.
    // Angles along a turn are unwrapped so crossing north is continuous.
    if (previous && dt > 0 && slope < 1.48) {
      const { range, az } = rangeBearing(at, previous.at, c.R)
      const turn = headingDelta(yaw, previous.yaw) / dt
      const v = range / dt,
        climb = max(-120, min(280, (height - previous.height) / dt))
      if ((abs(turn) > 0.015 || v > 1 || climb < -1) && abs(turn) < 5 && v < 960) {
        const clearance = min(70, max(skidHeight, height - c.level(at)))
        for (const t of [0.033, 0.075, 0.125, 0.185, 0.25, 0.32, 0.4, 0.5]) {
          const pos = offsetPoint(at, -v * t * sin(az), -v * t * cos(az), c.R)
          const h = max(height + climb * t, c.level(pos) + clearance)
          const next = required(pos, h, yaw + turn * t, distance, slope, survey, true)
          angle = max(angle, next - 0.7 * t)
        }
      }
    }
    previous = { at: at.slice(), height, yaw }
    // Only damp the correction. Unobstructed mouse input stays immediate.
    // Always enforce the current minimum, including after a cut or hitch.
    const prior = held ?? slope
    if (angle > prior) angle = max(floor, min(angle, prior + dt * 1.19))
    if (held != null && angle < held) {
      const drop = (held - angle) * (1 - Math.exp(-dt * 5.2))
      angle = max(floor, held - min(1.08 * dt, drop))
    }
    held = angle > slope + 0.0001 ? angle : undefined
    return angle
  }
  return { solve, reset }
}
