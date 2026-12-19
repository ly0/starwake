// Companion berths occupy their own navigation grids. Append after the
// established gate addresses so a saved contract, bookmark, freight lane
// or approach still refers to precisely its original point in space.
import assert from 'node:assert/strict'
import { deepRoute } from '../web/midcourse.js'

const AU = 149597870.7
const xyz = (w) => [w[0], w[1], w[6]]
const sub = (a, b) => a.map((x, i) => x - b[i])
const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0)
const norm = (v) => Math.hypot(...v)
const unit = (v) => v.map((x) => x / norm(v))
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
const distance = (a, b) => norm(sub(a, b))
const spread = (i, k) => 0.5 + 0.5 * Math.sin(i * 2.163 + k * 1.7) * Math.cos(i * 0.39 - k * 2.87)
function clearance(a, b, q) {
  const to = sub(q.slice(0, 3), a),
    d = sub(b, a)
  const t = Math.min(1, Math.max(0, dot(to, d) / dot(d, d)))
  return norm(to.map((x, i) => x - t * d[i])) - q[3]
}

// Saved mid-flight fixes are quantised by the drive tick.  Build the
// small subset of the old address space near a proposed installation.
// A former legal coordinate must remain at least 3000 km from every
// station. Clip by distance to the whole segment before stepping a
// curve, since most of the system cannot interact with this volume.
function reservation(s, chart, start, range) {
  const points = []
  const old = s.ways.map(xyz)
  // Each grid origin differs from the installation by less than 35 km.
  for (let b = 1; b < old.length; b++)
    for (let a = 0; a < b; a++) {
      if (clearance(old[a], old[b], [...start, range + 3050]) > 0) continue
      const au = distance(old[a], old[b]) / AU
      const base = 2 ** 25 + (a * 64 + b) * 8 * 1024
      const record = (i) => {
        const p = xyz(deepRoute(s, i, chart).point)
        if (distance(start, p) >= range + 3002 || old.some((q) => distance(q, p) < 2999.99)) return
        points.push(p)
      }
      record(base)
      for (const [h, v] of chart.warpSpeed.entries()) {
        const frames = 15 + Math.ceil(5 * (Math.min(1.8, Math.sqrt(au)) + au / v))
        for (let j = 1; j < frames; j++) if (j * 2 !== frames) record(base + h * 1024 + j)
      }
    }
  return (p) => points.some((q) => distance(p, q) < 3001)
}

function match(s, moon, chart) {
  const used = new Set(s.ways.map((w) => w[5]))
  const host = moon ? s.ways.findIndex((w) => w[5] === 2) : 0
  if (used.has(6) || s.ways.length >= 47 || host < 0) return
  const w = s.ways[host],
    n = moon ? host - 5 : w[2] - 1
  if (!moon && w[4] === 1) return
  const body = s.bodies[n],
    center = body.slice(0, 3)
  const start = xyz(w),
    v = sub(start, center)
  const r = norm(v),
    up = unit(v),
    height = r - body[3]
  // At a moon put production beside a refinery. Above a capital world
  // favour training and exchange. A system never repeats a service.
  const office = moon && !used.has(3) ? 3 : moon && !used.has(4) ? 4 : 6
  // Use the existing port, the local surface normal and the bearing
  // of its shortest outbound crossing to define the orbital plane.
  const gates = s.gates
    .map((i) => xyz(s.ways[i]))
    .sort((a, b) => distance(a, start) - distance(b, start))
  const side = cross(up, sub(gates[0], start))
  if (norm(side) < 1) return
  const normal = unit(side)
  const east = cross(normal, up)
  const altitude = height * (moon ? 0.49 + 0.97 * spread(s.id, 1) : 0.13 + 0.91 * spread(s.id, 2))
  const radius = body[3] + altitude
  const angle = moon ? 0.08 + 0.68 * spread(s.id, 5) : 0.037 + 0.41 * spread(s.id, 8)
  const across = radius * Math.sin(angle)
  const along = radius * Math.cos(angle)
  let reserved
  for (let j = 0; j < 32; j++) {
    const turn = 0.63 * Math.sin(s.id * 1.124) + j * 2.39996323
    const end = center.map((x, i) =>
      Math.round(
        x + along * up[i] + across * (east[i] * Math.cos(turn) + normal[i] * Math.sin(turn)),
      ),
    )
    const km = distance(start, end)
    if (km < 500 || km > 50000) continue
    if (s.bodies.some((q) => clearance(start, end, q) < 300)) continue
    if (gates.some((p) => distance(end, p) < 1.3 * AU)) continue
    // Disjoint 384 km grid cubes, including both local apron offsets.
    if (s.ways.some((q) => Math.max(...sub(end, xyz(q)).map(Math.abs)) <= 455)) continue
    reserved ??= reservation(s, chart, start, km + 3)
    if (reserved(end)) continue
    return { host, target: [end[0], end[1], w[2], w[3], w[4], office, end[2]], km }
  }
}

export function moorings(stars, groups, heritage, chart) {
  const totals = { planet: 0, moon: 0, shipyard: 0, store: 0, school: 0 }
  const km = []
  for (const g of groups) {
    // Connect industry in the busiest eligible member. In districts
    // without a local yard give an isolated refinery first choice.
    // The historic capitals and racing circuits retain their original approaches.
    const order = g.members.map((i) => stars[i]).filter((s) => !heritage.has(s.id))
    const lacksYard = (s) => Number(g.id % 5 === 0 && !s.ways.some((w) => w[5] === 3))
    order.sort(
      (a, b) =>
        lacksYard(b) - lacksYard(a) ||
        b.links.length - a.links.length ||
        b.security - a.security ||
        a.id - b.id,
    )
    const preferMoon = g.id % 5 < 3
    for (const s of order) {
      const pair = match(s, preferMoon, chart) || match(s, !preferMoon, chart)
      if (!pair) continue
      const { host, target } = pair
      s.companion = [host, s.ways.length]
      s.ways.push(target)
      km.push(pair.km)
      totals[host ? 'moon' : 'planet']++
      totals[{ 3: 'shipyard', 4: 'store', 6: 'school' }[target[5]]]++
      assert(s.ways.length < 48)
      break
    }
  }
  km.sort((a, b) => a - b)
  return { ...totals, shortest: km[0], median: km[km.length >> 1], longest: km.at(-1) }
}
