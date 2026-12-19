import { hostWay } from './orbitaddress.js'
// Optical axes throughout: east / up / south in system kilometres.
// A subpoint is a geometric construction on the body's catalogue radius.
// The labels move with the observer. Their ground normals do not.
import { stars, gateName, stationName, surveyChart } from './galaxy.js'
import { dot, distance, unit, delta, sum, scale, cross } from './orbitalframe.js'
import { offset, angles, minCone, maxCone } from './parallax.js'

const catalogue = new WeakMap()
const empty = []
export function groundTracks(id, body, historical = false) {
  if (!(body >= 5) || !stars[id]) return empty
  const a = surveyChart(id, historical)
  if (!catalogue.has(a)) {
    const bank = new Map()
    for (const [i, w] of a.ways.entries()) {
      if (!w[2] || !(w[5] || i === 1 || a.gates.includes(i))) continue
      const host = hostWay(a, i)
      const b = a.bodies[host - 5]
      const vector = [w[0] - b[0], w[6] - b[2], w[1] - b[1]]
      const normal = unit(vector)
      const kind = w[5] ? 'port' : i === 1 ? 'lift' : 'gate'
      const name =
        kind === 'port' ? stationName(id, i) : kind === 'gate' ? gateName(a, i) : '远望号天梯'
      const prior = bank.get(host) || []
      prior.push({
        id,
        host,
        way: i,
        name,
        kind,
        giant: a.ways[host][4] === 1 || a.ways[host][4] === 6,
        normal,
        radius: b[3],
        height: distance(vector) - b[3],
      })
      bank.set(host, prior)
    }
    catalogue.set(a, bank)
  }
  return catalogue.get(a).get(body) || empty
}

// Keep the range test even when the target sits at the centre of
// another body's apparent disk. A background planet is not a blocker.
export function inFront(field, q, v, len) {
  for (const other of field.discs) {
    if (other === q || other.distance - other.radius >= len) continue
    const angle = offset(v, other.n)
    if (angle >= other.half) continue
    const impact = other.distance * Math.sin(angle)
    const near =
      other.distance * Math.cos(angle) -
      Math.sqrt(Math.max(0, (other.radius - impact) * (other.radius + impact)))
    if (near < len) return other
  }
  return null
}

// Use cross products instead of 1-dot^2, which cancels small diameters.
export function surfaceHit(field, q, direction) {
  const cosine = dot(direction, q.n)
  if (cosine <= 0) return null
  const contact = scale(cross(direction, cross(direction, q.n)), q.distance / q.radius)
  const r = distance(contact)
  if (r > 1) return null
  const z = Math.sqrt((1 - r) * (1 + r))
  const range = cosine * q.distance - z * q.radius
  if (inFront(field, q, direction, range)) return null
  return { normal: delta(contact, scale(direction, z)), range, ray: direction }
}

export function groundPoint(field, q, site) {
  if (!site || q.way !== site.host || field.id !== site.id || !q.light) return null
  const toward = sum(scale(q.n, q.distance), scale(site.normal, q.radius))
  const range = distance(toward)
  const ray = scale(toward, 1 / range)
  const face = -dot(ray, site.normal)
  const behind = face <= 0
  const occluder = behind ? null : inFront(field, q, ray, range)
  const visible = !behind && !occluder
  const incidence = dot(site.normal, q.light)
  const height = Math.asin(Math.max(-1, Math.min(1, face)))
  return { site, range, ray, visible, behind, occluder, incidence, height }
}

export function surfaceArc(site, normal) {
  return site.radius * offset(site.normal, normal)
}

export function spotLens(spot) {
  if (!spot?.visible) return null
  // Fit a patch in actual kilometres with a small floor for moons.
  const span = spot.site.giant ? spot.site.radius * 0.094 : Math.min(410, spot.site.radius * 0.37)
  const cone = Math.min(maxCone, Math.max(minCone, 2 * Math.atan((0.5 * span) / spot.range)))
  return { ...angles(spot.ray), cone }
}

// Shorter spherical path. Project every sample through the actual camera,
// omitting any part beyond the limb or behind a foreground satellite.
export function groundArc(field, q, a, b, count = 96) {
  const omega = offset(a.normal, b.normal)
  const sine = Math.sin(omega)
  if (sine < 1e-10) return []
  const line = []
  for (let k = 0; k <= count; k++) {
    const t = k / count
    const normal = unit(
      sum(scale(a.normal, Math.sin(omega * (1 - t))), scale(b.normal, Math.sin(omega * t))),
    )
    const v = groundPoint(field, q, { ...a, normal })
    line.push(v?.visible ? v.ray : null)
  }
  return line
}
