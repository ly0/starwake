import { basis, dot3, unitPoint } from './geodesy.js'

// Match the close-range cull on the flight display. A transponder
// still works when the other hull is too close for the renderer.
export const nearHull = 24

// Use the local tangent frame of the pilot. The line of sight to an
// adjacent craft is a chord. Its vertical component includes curvature.
export function wingContact(state, radius, key) {
  if (!state.traffic?.length || !(radius > 0)) return
  const { e, n, u } = basis(state.at)
  let found
  for (const link of state.traffic) {
    if (key != null && link.key !== key) continue
    const p = unitPoint(link.at, radius + link.height)
    const x = dot3(p, e)
    const z = -dot3(p, n)
    const radial = dot3(p, u)
    const y = radial - radius - state.height
    const distance = Math.hypot(x, y, z)
    if (distance > 2500) continue
    if (found && (distance > found.distance ||
      (distance === found.distance && link.key >= found.key))) continue
    const level = link.height - state.height
    const ground = radius * Math.atan2(Math.hypot(x, z), radial)
    const near = Math.hypot(ground, level) < nearHull
    found = { x, y, z, distance, level, near, key: link.key }
  }
  return found
}
