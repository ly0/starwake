// The optics move about a point 5.18 m below the hull centre. Bearing
// and range are in the local spherical frame used by the flight solver.
import { basis, headingDelta, polar, rangeBearing } from './geodesy.js'
const { atan2, sin, cos, min, max, hypot, sqrt } = Math
// The flight buffer may still be drawing the final entry frame when
// the pilot is already in control. Only the current flight may arm it.
export function canAim(pose, controls = pose, clouds = false) {
  return (
    !!controls &&
    pose?.ref === controls.ref &&
    !controls.legs &&
    (['air', 'ground', 'settle', 'lift'].includes(controls.phase) || (clouds && controls.phase === 'orbit'))
  )
}

export const scopeLimit = 12000
export const pitchStop = (angle) => min(1.562, max(-1.26, angle))
export const eyeLevel = (height, floor) => max(height - 5.18, floor + 1.57)

// Keep the ship's heading independent. A tracked moving subject may
// cross the meridian or pass directly underneath the lens.
export function pointLens(o, state, height, radius) {
  const focus = state.focus
  if (!focus?.at || !Number.isFinite(focus.h) || (state.target >= 3 && state.target < 8)) return null
  const { range, az } = rangeBearing(state.at, focus.at, radius)
  // The radar fix is the summit. Centre the optics halfway down the
  // 21 m sampling volume so the crown and the base both fit on screen.
  const h = focus.h - (state.target >= 8 && state.target < 13 ? 10.5 : 0)
  const horizon = (x) => radius * Math.acos(min(1, radius / (radius + max(0, x))))
  if (range > horizon(height) + horizon(h) + 12) return null
  const arc = range / radius
  const radial = (radius + h) * sin(arc)
  const below = height - h + 2 * (radius + h) * sin(arc * 0.5) ** 2
  if (hypot(radial, below) < 1.06) return null
  const tilt = atan2(below, radial)
  if (tilt < -1.26) return null
  return {
    yaw: radial < 0.47 ? o.yaw : headingDelta(az, state.yaw),
    tilt: pitchStop(tilt),
    range: hypot(radial, below),
  }
}

// Intersect the centre ray with the same datum as surface flight.
// A reticle measures terrain and water, not the hulls or foliage in
// front of the terrain. The detailed district may contain narrow crests.
// Advance in short bounded steps, then bisect the first crossing.
export function sightline(c, origin, angle, tilt, limit = scopeLimit) {
  const { at, height } = origin
  if (!c.solid || !Number.isFinite(height + angle + tilt) || !(limit > 0)) return null
  const r = c.R + height
  const { u, e, n } = basis(at)
  const east = sin(angle) * cos(tilt),
    north = cos(angle) * cos(tilt),
    down = sin(tilt)
  const [x, y, z] = u.map((v) => r * v)
  const [a, b, d] = u.map((v, i) => east * e[i] + north * n[i] - down * v)
  const point = (s) => [x + a * s, y + b * s, z + d * s]
  const gap = (s) => {
    const X = x + a * s,
      Y = y + b * s,
      Z = z + d * s
    const length = sqrt(X * X + Y * Y + Z * Z)
    const m = c.R / length
    return length - c.R - c.levelXYZ(X * m, Y * m, Z * m)
  }
  let step = 0,
    s = 0,
    h = height - c.levelXYZ(...u.map((v) => c.R * v))
  if (!(h > 0)) return null
  limit = min(limit, scopeLimit)
  while (s < limit && step++ < 17300) {
    let prev = s
    // A large step above an open valley can skip an intervening
    // crest. Limit the advance by the previous vertical clearance.
    const width = min(38, 0.27 + 0.018 * s)
    s = min(s + min(width, max(min(0.706, 0.124 + 0.006 * s), h * 0.123)), limit)
    h = gap(s)
    if (h > 0) continue
    for (let i = 0; i < 18; i++) {
      const t = (s + prev) / 2
      if (gap(t) > 0) prev = t
      else s = t
    }
    // At a vertical quay or deck rim the first contact can be below
    // the top of the platform. Report the measured slant to the rim,
    // but use the navigable floor for the altitude of the ground fix.
    const target = point(s)
    const at = polar(target)
    const scale = c.R / hypot(...target)
    const level = c.levelXYZ(...target.map((v) => scale * v))
    return { at, height: level, range: s }
  }
  return null
}
