// Project a territory onto a plane through its actual longest baseline.
// The end stars share the same map depth, so the extent has no perspective
// shortening. Use a second in-plane axis of maximal projected variance.
import {
  stars,
  groups,
  regions,
  lyPerUnit,
  constellationExtent,
  gateType,
  edgeLength,
} from './galaxy.js'
import { route, courseReport } from './graph.js'

const maps = new Map()
const trips = new WeakMap()
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function unit(p) {
  const d = Math.hypot(...p)
  return p.map((x) => x / d)
}
const point = (a, b) => [(a.x - b.x) * lyPerUnit, (a.y - b.y) * lyPerUnit, (a.z - b.z) * lyPerUnit]
export function neighborhood(id, scope = 'group') {
  const a = stars[id]
  if (!a || !['region', 'group'].includes(scope)) return null
  const wide = scope === 'region'
  const key = wide ? 'R' + a.region : 'G' + a.group
  if (maps.has(key)) return maps.get(key)
  const subject = wide ? regions[a.region] : groups[a.group]
  const members = wide ? subject.groups.flatMap((n) => groups[n].members) : subject.members
  const extent = constellationExtent({ members })
  const origin = stars[extent.a]
  const X = unit(point(stars[extent.b], origin))
  const A = unit(cross(X, Math.abs(X[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1]))
  const B = cross(X, A)
  const all = members.map((i) => point(stars[i], origin))
  let ax = 0,
    ay = 0,
    xx = 0,
    xy = 0,
    yy = 0
  for (const p of all) {
    const u = dot(p, A),
      v = dot(p, B)
    ax += u
    ay += v
    xx += u * u
    xy += u * v
    yy += v * v
  }
  const t =
    0.5 *
    Math.atan2(
      2 * (xy - (ax * ay) / members.length),
      xx - yy - (ax * ax - ay * ay) / members.length,
    )
  const Y = A.map((v, j) => Math.cos(t) * v + Math.sin(t) * B[j]),
    Z = cross(X, Y)
  const points = new Map(
    members.map((n, j) => [n, { id: n, x: dot(all[j], X), y: dot(all[j], Y), z: dot(all[j], Z) }]),
  )
  const internal = [],
    outbound = []
  for (const id of members)
    for (const other of stars[id].links) {
      if (points.has(other)) {
        if (id < other) internal.push([id, other, gateType(stars[id], stars[other])])
      } else outbound.push([id, other])
    }
  const data = { scope, subject, members, extent, points, internal, outbound }
  maps.set(key, data)
  return data
}
export function closeTo(data, id) {
  if (!data?.points.has(id)) return null
  const from = stars[id]
  const nearest = data.members
    .filter((k) => k !== id)
    .map((k) => ({ id: k, ly: edgeLength(from, stars[k]), direct: from.links.includes(k) }))
    .sort((a, b) => a.ly - b.ly || a.id - b.id)[0]
  return nearest
}

// Reference trip along a minimum-gate path. This deliberately ignores
// user waypoints and avoidance. Only include the AU leg if the actual
// departure site is known. Arrival is at the receiving gate.
export function nearestTrip(sky, id, site = null) {
  if (!sky?.points.has(id)) return null
  let cache = trips.get(sky)
  if (!cache) trips.set(sky, (cache = new Map()))
  if (!cache.has(id)) {
    const n = closeTo(sky, id)
    const path = route(id, n.id)
    const distance = path.reduce(
      (sum, next, i) => sum + edgeLength(stars[path[i - 1] ?? id], stars[next]),
      0,
    )
    cache.set(id, { ...n, path, distance })
  }
  const trip = cache.get(id)
  if (site === null) return trip
  return { ...trip, au: courseReport(id, site, trip.path).au }
}

// Only auto-frame an explicit constellation view. Off-centre and rotated
// groups may extend well beyond the position chosen for their text label.
export function frameGroup(group, project, width, height) {
  const pts = group.members.map((id) => project(stars[id]))
  const x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1])
  const l = Math.min(...x),
    r = Math.max(...x),
    t = Math.min(...y),
    b = Math.max(...y)
  const padX = Math.min(130, width * 0.32),
    padY = Math.min(135, height * 0.4)
  const k = Math.min(
    (width - padX) / Math.max(r - l, 12),
    (height - padY) / Math.max(b - t, 12),
    65,
  )
  return { x: (l + r) / 2, y: (t + b) / 2, k }
}
