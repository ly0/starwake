// Three independent measures share one immutable itinerary. The map is
// free to rotate its projection. None of those transforms affects the
// distance through gates or the distance between two public beacons.
import {
  stars,
  sector,
  groups,
  gateWay,
  gateType,
  wayAt,
  edgeLength,
  constellationExtent,
  KM_LY,
  KM_UNIT,
} from './galaxy.js'
import { leg, orbitOf, KM_AU } from './astrometry.js'
import { route } from './graph.js'
import { linkAxis } from './gateaxis.js'
import { pairedOrbit, pairObserver } from './twinorbit.js'
import { crewReports } from './crewplot.js'
import { delta, distance, waypoint, sideView, observer, unit, cross } from './orbitalframe.js'
import { atlasChord, solarModel, framesFor } from './atlasfocus.js'

const valid = (id, i) => Number.isSafeInteger(i) && !!wayAt(sector(id), i)
export function makeCourse({ from, to, origin = null, arrival = null, path = null }) {
  const a = sector(from),
    b = sector(to)
  if (!a || !b || from === to) return null
  const jumps = path ?? route(from, to)
  if (!Array.isArray(jumps) || !jumps.length || jumps.at(-1) !== to) return null
  const ids = [from, ...jumps]
  const direct = edgeLength(a, b)
  const rows = []
  let alongStars = 0,
    alongGates = 0,
    au = 0,
    folds = 0
  for (const [n, id] of ids.entries()) {
    const star = sector(id),
      prev = ids[n - 1],
      next = ids[n + 1]
    if (!star || (n && !star.links.includes(prev)) || (next != null && !star.links.includes(next)))
      return null
    const entry = n ? gateWay(id, prev) : (origin ?? gateWay(id, next))
    const exit = next != null ? gateWay(id, next) : (arrival ?? entry)
    if (!valid(id, entry) || !valid(id, exit)) return null
    const span = leg(id, entry, exit).au
    const ly = next != null ? edgeLength(star, stars[next]) : 0
    const tier = next != null ? gateType(star, stars[next]) : null
    const axis = next != null ? linkAxis(id, exit) : null
    if (axis) alongGates += axis.ly
    rows.push({ n, id, entry, exit, prev, next, span, tier, ly, axis })
    if (span > 0) folds++
    au += span
    alongStars += ly
  }
  return {
    from,
    to,
    ids,
    rows,
    alongStars,
    alongGates,
    au,
    folds,
    direct,
    count: jumps.length,
    groups: [...new Set(ids.map((i) => stars[i].group))],
    regions: [...new Set(ids.map((i) => stars[i].region))],
  }
}

// An observation follows public reports. A pilot in transit can only
// plan ahead from a confirmed public endpoint, never an invented fix.
export function crewCourse(s, key) {
  const r = crewReports(s).find((x) => x.key === key)
  const from = s.scene.sector.id
  if (!r || from === r.id || r.waiting) return null
  const origin = s.self?.action === 'cross' ? null : orbitOf(s)
  const arrival = r.flow ? r.leg.to : r.way
  if (!stars[r.id].ways[arrival]) return null
  return { from, to: r.id, origin, arrival, member: key, name: r.name, inFlight: r.flow }
}

export function starOffset(id, base) {
  const a = stars[id],
    b = stars[base]
  return [(a.x - b.x) * KM_UNIT, (a.y - b.y) * KM_UNIT, (a.z - b.z) * KM_UNIT]
}
const zero = [0, 0, 0]
export function starPlot(course, n, mode, peer = null) {
  const row = course.rows[n]
  const star = stars[row.id]
  if (mode === 'fold') {
    const system = solarModel(star),
      p = waypoint(wayAt(star, row.entry)),
      q = waypoint(wayAt(star, row.exit))
    const twins = pairedOrbit(star, row.entry, row.exit)
    return {
      mode,
      row,
      course,
      system,
      twins,
      base: row.id,
      p,
      q,
      kv: row.span * KM_AU,
      ids: [row.id],
    }
  }
  const group = groups[star.group]
  const extent =
    mode !== 'group'
      ? null
      : peer !== row.id && group.members.includes(peer)
        ? {
            a: row.id,
            b: peer,
            ly: edgeLength(star, stars[peer]),
            hops: route(row.id, peer).length,
          }
        : constellationExtent(group)
  const ids = extent ? group.members : course.ids
  const base = extent ? extent.a : course.from
  const goal = extent ? extent.b : course.to
  const p = zero,
    q = starOffset(goal, base)
  return {
    mode,
    row,
    course,
    extent,
    group,
    ids,
    p,
    q,
    base,
    goal,
    kv: distance(q),
    points: ids.map((id) => starOffset(id, base)),
  }
}

// The coordinates never move for legibility. Compare camera angles
// using on-screen star spacing and the clearance of the direct chord.
// When side-on is requested every candidate looks normal to that chord.
function readScore(plot, frame, box) {
  const fit = crossingFrame(plot, frame, box)
  const k = box.min / fit.span
  const pts = plot.points.map((v) => {
    const [x, y] = frame.project(v)
    return [x * k, y * k]
  })
  const [u, v] = frame.project(plot.q)
  const flat = Math.hypot(u, v)
  if (flat < plot.kv * 0.32) return -Infinity
  let score = 0,
    worst = Infinity
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]
    let near = Infinity
    for (let j = 0; j < pts.length; j++) {
      if (plot.ids[i] === plot.ids[j]) continue
      const dx = pts[j][0] - x,
        dy = pts[j][1] - y
      near = Math.min(near, Math.sqrt(dx * dx + dy * dy))
    }
    worst = Math.min(worst, near)
    score += Math.sqrt(Math.min(near, 135))
    if (plot.ids[i] !== plot.base && plot.ids[i] !== plot.goal) {
      const at = (x * u + y * v) / (flat * flat * k)
      if (at > 0.02 && at < 0.98)
        score -= Math.max(0, 1 - Math.abs(v * x - u * y) / (flat * 17)) * 4
    }
  }
  // Give the route a natural reading direction when views are close.
  return (
    score / pts.length +
    Math.min(52, worst) * 0.078 +
    Math.min(1, worst / 12) * 1.4 +
    (flat / plot.kv) * 1.1 +
    (u > 0 ? 0.17 : 0) +
    Math.min(1, (flat * k) / box.width) * 0.6
  )
}
export function courseSide(plot, box, exact = true) {
  if (!plot.kv) return observer()
  if (plot.twins) return pairObserver(plot.twins)
  const canonical = sideView(plot.p, plot.q)
  if (!box || plot.mode === 'fold') return canonical
  const normal = unit(plot.q)
  const edge = Math.abs(normal[2]) < 0.99 ? [0, 0, 1] : [1, 0, 0]
  const e = unit(cross(normal, edge)),
    f = cross(normal, e)
  let best = canonical,
    score = readScore(plot, best, box)
  function consider(v) {
    const test = readScore(plot, v, box)
    if (test > score) {
      score = test
      best = v
    }
  }
  for (let j = 0; j < 18; j++) {
    const a = (Math.PI * j) / 18
    const [x, y, z] = e.map((n, i) => n * Math.cos(a) + f[i] * Math.sin(a))
    const yaw = Math.atan2(x, y)
    const tilt = Math.atan2(Math.hypot(x, y), z)
    consider(observer(yaw, z >= 0 ? tilt : tilt - Math.PI))
    if (!exact) {
      const t = a * 2
      for (const b of [0, 0.47, 0.93]) consider(observer(t, b))
    }
  }
  return best
}
export function projection(plot, frame) {
  const [x, y, z] = frame.project(delta(plot.q, plot.p))
  return { flat: Math.hypot(x, y), depth: Math.abs(z) }
}
export function crossingFrame(plot, frame, box, catalog) {
  const { row, mode, system } = plot
  if (mode === 'fold' && !plot.twins) {
    if (row.entry !== row.exit) return atlasChord(system, row.entry, row.exit, frame, box)
    const list = framesFor(system, row.exit, catalog)
    return list.find((f) => f.kind === 'local') ?? list.find((f) => f.kind === 'site') ?? list[0]
  }
  // Include every intermediate node. The shortest gate path can extend
  // well outside the rectangle enclosing just its end stars.
  let x = Infinity,
    y = Infinity,
    u = -Infinity,
    v = -Infinity
  const enclose = (p, r = 0) => {
    const [a, b] = frame.project(p)
    x = Math.min(x, a - r)
    y = Math.min(y, b - r)
    u = Math.max(u, a + r)
    v = Math.max(v, b + r)
  }
  if (plot.twins) {
    enclose(plot.p)
    enclose(plot.q)
    enclose(plot.twins.center, plot.twins.radius * 1.1)
  } else for (const p of plot.points) enclose(p)
  const small = box.w <= 515,
    short = box.h <= 300
  const top = (short ? 73 : small ? 103 : 126) + (plot.twins ? 18 : 0)
  const floor = box.h - (short ? 68 : small ? 93 : 113)
  const width = Math.max(48, box.width - (small ? 78 : 118))
  const height = Math.max(35, floor - top)
  const center = frame.world([(x + u) * 0.5, (y + v) * 0.5, 0])
  const span = Math.max(
    plot.twins ? 0 : KM_LY * 0.035,
    ((u - x) * box.min) / width,
    ((v - y) * box.min) / height,
    plot.kv * 0.12,
  )
  return { center, span, cy: (floor + top) * 0.5 }
}
