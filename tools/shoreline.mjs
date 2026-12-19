// Survey local routes still using a deep-space transfer point. Existing
// services on the 30–42 AU relay programme and protected landfalls stay put.
// Select an uninhabited orbital family. Constellation and regional crossings
// keep their long, deep approaches. Catalogue and jump IDs never change.
import assert from 'node:assert/strict'
import { clearOfCorridors } from './zenith.mjs'
const AU = 149597870.7
const xyz = (w) => [w[0], w[1], w[6]]
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const norm = (p) => Math.hypot(p[0], p[1], p[2])
const delta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const tau = Math.PI * 2
function approach(p, a, b) {
  const step = delta(b, a)
  const t = Math.max(0, Math.min(1, dot(delta(p, a), step) / dot(step, step)))
  return distance(
    p,
    a.map((x, i) => x + t * step[i]),
  )
}
const relay = (km) => km >= 29.999 * AU && km <= 42.001 * AU
function place(star, i, dest, hosts, past) {
  const { ways, gates, bodies } = star
  const axis = delta([dest.x, dest.y, dest.z], [star.x, star.y, star.z])
  const lon = Math.atan2(axis[1], axis[0])
  const lat = Math.atan2(axis[2], Math.hypot(axis[0], axis[1]))
  const range = distance(xyz(ways[i]), xyz(ways[0]))
  let best
  for (const body of hosts) {
    const p = bodies.indexOf(body) + 1
    const neighbours = gates.filter((k) => ways[k][2] === p)
    if (neighbours.length >= 2) continue
    const existing = neighbours.length ? xyz(ways[neighbours[0]]) : null
    const prior = existing && distance(existing, body)
    const radius = body[3]
    const fraction =
      0.5 +
      0.295 * Math.cos(star.id * 0.471 + i * 2.139) +
      0.205 * Math.sin(dest.id * 0.521 + p * 0.572)
    // Reflect the spread into the high-orbit envelope, allowing for
    // integer km quantisation. A hard clamp would stack gates on one shell.
    const height = radius * (3.02 + Math.abs(fraction - 0.32))
    const leading = Math.atan2(body[1], body[0]) - lon
    // Prefer independent approaches and retain long routes to the outer
    // planets. Separate orbital radii prevent a perfectly regular ring.
    const direct = distance(body, xyz(ways[0])) / range
    const value =
      0.64 * Math.log(Math.max(0.01, direct)) +
      0.14 * Math.cos(leading) -
      0.29 * Math.abs(Math.log(radius / 12500)) -
      (existing ? 0.84 : 0)
    if (best && value < best.value) continue
    for (let n = 0; n < 52; n++) {
      const turn = ((tau * Math.ceil(n / 2)) / 52) * (n % 2 ? 1 : -1)
      const a = lon + turn
      const b = 0.86 * lat + 0.12 * Math.sin(n * 1.297 + dest.id)
      const unit = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]
      const point = unit.map((x, j) => Math.round(body[j] + x * height))
      if (bodies.some((w) => distance(point, w) < w[3] + 3200)) continue
      // Preserve the existing mining and industrial approaches, including
      // the larger ore survey exclusion volume off the main belt.
      if (star.belts.some(([k]) => distance(point, xyz(ways[k])) < (k === 2 ? 12001 : 100001))) continue
      if (gates.some((k) => k !== i && ways[k][2] !== p && distance(point, xyz(ways[k])) < AU * 0.5))
        continue
      if (ways.some((w) => w[5] && distance(point, xyz(w)) < 1.3 * AU)) continue
      let score = value - 0.28 * Math.abs(turn)
      if (existing) {
        const d = distance(point, existing)
        if (
          d < Math.max(12000, 0.95 * height, 0.95 * prior) ||
          approach(body, point, existing) < 1.25 * radius
        )
          continue
        if (bodies.some((b) => b !== body && approach(b, point, existing) < b[3] + 200)) continue
        score -= 0.26 * Math.abs(d / Math.max(height, prior) - 1.38)
      }
      if (best && score <= best.value) continue
      // Midpoints in all known profiles lie along a chord between old
      // grids, plus a bounded local offset. Protect even unsampled times.
      if (!clearOfCorridors(point, past)) continue
      best = { p, point, value: score, twin: !!existing }
      if (!existing) break
    }
  }
  return best
}
export function shoreline(stars, reserved = new Set()) {
  const stats = { seen: 0, relay: 0, retained: 0, blocked: 0, harbours: 0, pairs: 0, systems: 0 }
  for (const s of stars) {
    const { gates, ways, bodies, planets } = s
    const local = gates.filter((i, j) => !ways[i][2] && stars[s.links[j]].group === s.group)
    if (!local.length) continue
    stats.seen += local.length
    const past = ways.map(xyz)
    if (s.formerHub) past.push(s.formerHub)
    const ports = ways.filter((w) => w[5])
    const hosts = bodies
      .slice(0, planets)
      .filter(
        (p, n) =>
          norm(p) >= 0.32 * AU && ports.every((w) => w[2] !== n + 1 && distance(p, xyz(w)) >= 1.3 * AU),
      )
    for (const i of local) {
      assert(!s.originGates?.[i])
      if (ports.some((w) => relay(distance(xyz(ways[i]), xyz(w))))) {
        stats.relay++
        continue
      }
      if (reserved.has(s.id)) {
        stats.retained++
        continue
      }
      const fit = place(s, i, stars[s.links[gates.indexOf(i)]], hosts, past)
      if (!fit) {
        stats.blocked++
        continue
      }
      if (!s.feederSurvey) stats.systems++
      s.originGates ??= {}
      s.feederSurvey ??= []
      s.originGates[i] = ways[i]
      s.feederSurvey.push(i)
      const {
        point: [x, y, z],
        p,
        twin,
      } = fit
      ways[i] = [x, y, p, 0, ways[p + 4][4], 0, z]
      stats.harbours++
      if (twin) stats.pairs++
    }
  }
  return stats
}
