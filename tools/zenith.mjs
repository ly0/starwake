// Primary ports in the founding survey all sat on a 32,100 km shell.
// Vary the clearance above solid worlds. First try the existing meridian.
// If necessary rotate around the direction to the star, retaining the
// illumination angle at the ground below the station.
// Exclude existing relay legs, ports with a partner, ice/gas ring approaches
// and the authored flight routes. Preserve every earlier midcourse fix.
//
// A previously legal fix must be more than 3,000 km from a new port.
// An old approach at any progress is a convex combination of two grid
// origins. Screen the entire continuous segment, expanded on either side
// by 50 km (> the maximum berth or gate offset). No tick sampling.
import assert from 'node:assert/strict'
const AU = 149597870.7
const v = (w) => [w[0], w[1], w[6]]
const sub = (a, b) => a.map((x, i) => x - b[i])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const d2 = (p, a) => (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2
function inLane(p, a, b) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2]
  const u = ((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (x * x + y * y + z * z)
  if (u < 0 || u > 1) return false
  return (
    (a[0] - p[0] + x * u) ** 2 + (a[1] - p[1] + y * u) ** 2 + (a[2] - p[2] + z * u) ** 2 < 3050 ** 2
  )
}
export const clearOfCorridors = (p, old) => {
  for (let i = 0; i < old.length; i++) {
    if (d2(p, old[i]) < 3050 ** 2) return false
    for (let j = 0; j < i; j++) if (inLane(p, old[i], old[j])) return false
  }
  return true
}
function connection(s, p) {
  return s.gates.some((i) => {
    const au = Math.sqrt(d2(p, v(s.ways[i]))) / AU
    return au < 1.3 || (au >= 29.999 && au <= 42.001)
  })
}
// A port with dense feeder traffic has to leave room for longer final
// approaches. Smaller local settlements favour the low shelf. Heights
// remain comparable on planets of different sizes.
function heights(s, r) {
  const family =
    s.links.length >= 4 ? 1.12 : s.links.length === 3 ? 0.9 : s.links.length === 2 ? 0.72 : 0.58
  const span = s.links.length >= 4 ? 0.48 : s.links.length === 1 ? 0.41 : 0.61
  const phase = s.id * 0.618033988749895 + s.group * 0.275 + s.security * 0.47
  return [0, 1, 2, 3, 4].map((n) =>
    Math.max(2300, Math.round(r * (family + span * ((phase + n * 0.381966) % 1)))),
  )
}
function align(axis, sun, t) {
  const d = Math.cos(t),
    u = Math.sin(t)
  const x = dot(sun, axis) * (1 - d)
  return axis.map((v, i) => {
    const j = (i + 1) % 3,
      k = (i + 2) % 3
    return v * d + sun[i] * x + (sun[j] * axis[k] - sun[k] * axis[j]) * u
  })
}
export function zenith(stars, protectedSites) {
  const stats = { fixed: 0, rings: 0, paired: 0, relay: 0, corridor: 0, moved: 0, pivoted: 0 }
  for (const s of stars) {
    const hub = s.ways[0]
    assert(!s.formerHub && hub[2] && !hub[3] && hub[5])
    if (protectedSites.has(s.id)) {
      stats.fixed++
      continue
    }
    if ([1, 6].includes(hub[4])) {
      stats.rings++
      continue
    }
    if (s.ways.some((m, i) => i && m[5] && !m[3] && m[2] === hub[2])) {
      stats.paired++
      continue
    }
    const here = v(hub)
    if (connection(s, here)) {
      stats.relay++
      continue
    }
    const world = s.bodies[hub[2] - 1],
      radius = world[3]
    const axis = sub(here, world)
    const length = Math.sqrt(dot(axis, axis))
    assert(Math.abs(length - radius - 32100) < 1)
    const all = s.ways.map(v)
    const starDistance = Math.hypot(world[0], world[1], world[2])
    const sun = world.slice(0, 3).map((x) => -x / starDistance)
    const shells = heights(s, radius)
    find: for (const angle of [
      0, 0.085, -0.085, -0.19, 0.19, 0.32, -0.32, -0.46, 0.46, 0.61, -0.61, -0.78, 0.78,
    ]) {
      const direction = align(axis, sun, angle)
      for (const altitude of shells) {
        const q = direction.map((x, k) => Math.round(world[k] + ((radius + altitude) * x) / length))
        if (connection(s, q) || !clearOfCorridors(q, all)) continue
        // Keep mineral fields and all earlier neighbouring sites clear.
        if (s.belts.some(([i]) => i !== 2 && d2(q, all[i]) < 100000 ** 2)) continue
        s.formerHub = here
        s.ways[0] = [q[0], q[1], ...hub.slice(2, 6), q[2]]
        if (angle) stats.pivoted++
        break find
      }
    }
    if (s.formerHub) stats.moved++
    else stats.corridor++
  }
  return stats
}
