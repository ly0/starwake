import { bodyIndex } from './orbitaddress.js'
// A chart location has a parent star, a heliocentric position (km),
// and a local vector (km). Never add a 100 metre offset to a galactic
// position. Subtract like coordinate components before combining them.
import {
  inDeep,
  wayAt,
  surveyChart,
  stars,
  groups,
  constellationExtent,
  edgeLength,
  gateDest,
  gateSite,
  gateWay,
  stationName,
  orbitalCode,
  bodyCode,
  surfaces,
} from './galaxy.js'
import { leg, separation, KM_AU, KM_LY, KM_UNIT } from './astrometry.js'
import { courseReport } from './graph.js'
import {
  waypoint,
  delta,
  sum,
  scale,
  distance,
  observer,
  orbitView,
  ephemeris,
} from './orbitalframe.js'
import { incomingLane } from './approachplan.js'
import { referencePlanet, berthPosition } from './installation.js'
import { gateDrop, autoDrop, jumpRange, reception } from './fastest.js'

export { KM_LY, KM_UNIT }
const zero = [0, 0, 0]
export function location(id, way = -1, offset = zero, epoch = false) {
  const star = surveyChart(id, epoch)
  return { id, way, base: way >= 0 ? waypoint(wayAt(star, way)) : zero, offset }
}
export function relativeTo(a, b) {
  const m = stars[a.id],
    n = stars[b.id]
  const local = sum(delta(b.base, a.base), delta(b.offset, a.offset))
  if (a.id === b.id) return local
  return sum([(n.x - m.x) * KM_UNIT, (n.y - m.y) * KM_UNIT, (n.z - m.z) * KM_UNIT], local)
}
// Door centres, including the local offsets of both facilities from their stars.
export function gateSpanLY(id, way, other, paired = gateWay(other, id)) {
  return Math.hypot(...relativeTo(location(id, way), location(other, paired))) / KM_LY
}
export function move(p, km) {
  return { ...p, offset: sum(p.offset, km) }
}
export function midpoint(a, b) {
  return move(a, scale(relativeTo(a, b), 0.5))
}
const round = (n, places = 0) => n.toLocaleString('en-US', { maximumFractionDigits: places })
export function formatLength(km) {
  if (km >= KM_LY * 0.01) return round(km / KM_LY, km >= KM_LY ? 2 : 3) + ' 光年'
  if (km >= KM_AU * 0.01) return round(km / KM_AU, km >= KM_AU ? 2 : 3) + ' AU'
  if (km >= 1) return round(km, km < 50 ? 2 : 0) + ' km'
  return round(km * 1000) + ' m'
}
export function placeName(id, way) {
  const star = stars[id]
  if (way < 0) return star.name
  if (inDeep(way)) return reachLabel(star,way)
  const w = wayAt(star, way),
    dest = gateDest(star, way)
  if (dest !== null) return '通往' + stars[dest].name + '的星门'
  if (w[5]) return stationName(id, way)
  if (way < 5) return orbitalCode(star, way)
  return bodyCode(w) + ' ' + surfaces[w[4]] + (w[3] ? '卫星' : '行星')
}
export function shortestApproach(id, from, hull) {
  const a = stars[id]
  const other = a.gates.filter((i) => i !== from)
  let to = -1,
    km = Infinity
  for (const i of other) {
    const d = leg(id, from, i, hull).au * KM_AU
    if (d < km) {
      km = d
      to = i
    }
  }
  return to >= 0 ? to : from
}

// Deterministic direction of the incoming arc, also used by sector.approach.
// The range is a difference from the gate beacon in the local server plane.
import {reachLabel} from './reach.js'
export function approachVector(pilot, km, port = null) {
  const [x, y] = port ? berthPosition(port.id, port.way) : [-7.8, 10.4]
  const { dx, dy } = incomingLane(pilot, { x, y })
  return [km * dx, -km * dy, 0]
}

function shot(type, p, fields = {}) {
  return { type, p, ...fields }
}
function localViews(p, role, info, sequence) {
  const star = stars[p.id],
    w = wayAt(star, p.way)
  const gate = gateDest(star, p.way) !== null
  const q = shot('site', p, { role, gate, port: !!w[5], caption: placeName(p.id, p.way), ...info })
  const set = [q]
  if (w[2]) {
    const host = bodyIndex(star, p.way)
    const [x, y, z, radius] = star.bodies[host]
    const b = { id: p.id, way: -1, base: [x, y, z], offset: zero }
    const km = distance(relativeTo(b, p))
    set.push(
      shot('orbit', p, {
        host,
        b,
        km,
        altitude: km - radius,
        radius,
        role,
        gate,
        port: !!w[5],
        caption: bodyCode(star.ways[host + 5]) + ' · ' + (gate ? '星门高轨' : w[5] ? '空间站' : '航标'),
      }),
    )
  } else if (gate) {
    const { km, n } = referencePlanet(star, p.way)
    const b = { id: p.id, way: -1, base: star.bodies[n - 5].slice(0, 3), offset: zero }
    set.push(
      shot('deep', p, {
        b,
        host: n - 5,
        km,
        role,
        gate: true,
        caption: '深空 · 最近行星 ' + bodyCode(wayAt(star, n)),
      }),
    )
  }
  if (sequence === 'down') set.reverse()
  return set
}

// Build an itinerary from the actual shortest/fastest plan already chosen
// by the pilot. Don't recompute a route, invent a missing leg or charge
// for a comparison with a port the pilot has not selected.
export function itinerary(from, origin, report, hull = 0, observation = false) {
  const sectors = []
  const shots = []
  let r = from,
    j = origin
  let lastSite = null
  const add = (label, id, ...views) => {
    const section = { index: sectors.length, label, id, start: shots.length, views: [] }
    for (const v of views) {
      if (v.type === 'site' && lastSite === v.p.id + '/' + v.p.way && shots.at(-1)?.type === 'site')
        continue
      if (v.type === 'site') lastSite = v.p.id + '/' + v.p.way
      v.index = shots.length
      v.section = section.index
      shots.push(v)
      section.views.push(v)
    }
    if (section.views.length) sectors.push(section)
  }
  const depart = location(from, origin)
  add('起点', from, ...localViews(depart, 'from', {}, 'up'))
  let jumps = 0
  const flight = (a, b, span, role, compare = false) => {
    return shot('warp', a, {
      b,
      km: distance(relativeTo(a, b)),
      au: span.au,
      time: span.time,
      role,
      compare,
      caption: placeName(a.id, a.way) + ' → ' + placeName(b.id, b.way),
    })
  }
  for (const [i, row] of report.legs.entries()) {
    const { id, gate, back } = row
    if (row.from !== r || j !== row.origin || gateWay(r, id) !== gate || gateWay(id, r) !== back)
      throw Error('Discontinuous survey trace')
    const first = location(r, j),
      exit = location(r, gate),
      door = location(id, back)
    if (j !== gate) {
      add(
        i ? '门间折航' : '出发',
        r,
        flight(first, exit, row, 'out'),
        // The local system survey illustrates “only to the gate”. The
        // automatic route flies the last stretch under conventional power.
        ...localViews(exit, 'out', {
          drop: observation ? gateDrop : autoDrop,
          use: jumpRange,
          observation,
        }, 'down'),
      )
    } else {
      const previous = shots.findLast((p) => p.type === 'site')
      previous.use = jumpRange
    }
    const pairKm = distance(relativeTo(exit, door))
    const link = shot('link', exit, {
      b: door,
      km: row.d * KM_LY,
      ly: row.d,
      pairKm,
      kind: row.type,
      jump: i,
      caption: stars[r].name + ' → ' + stars[id].name,
    })
    add('过门', r, link)
    add('抵达', id, ...localViews(door, 'in', { drop: reception }, 'up'))
    jumps++
    j = back
    r = id
  }
  const comparison = report.landing == null && jumps > 0
  const end = report.landing?.way ?? (comparison ? 0 : j)
  if (j !== end) {
    const landing = report.landing ?? leg(r, j, end, hull)
    if (report.landing && (landing.id !== r || landing.origin !== j))
      throw Error('Wrong arrival system')
    const to = location(r, end)
    const l = flight(location(r, j), to, landing, 'land', comparison)
    const gate = gateDest(stars[r], end) != null
    const info = landing.stop
      ? {
          stop: true,
          drop: landing.rangeKm || (gate ? gateDrop : 0),
          use: gate ? jumpRange : undefined,
        }
      : {}
    const final = localViews(to, 'land', info, 'down')
    for (const shot of final) shot.compare = comparison
    add(comparison ? '到港参考' : landing.stop ? '终点航段' : '进港', r, l, ...final)
  }
  return { from, origin, end, destination: r, report, comparison, shots, sectors, jumps }
}
export function doorway(id, way, from = 0, hull = 0) {
  const to = gateDest(stars[id], way)
  if (to === null) throw Error('Expected a gate')
  return itinerary(id, from, courseReport(id, from, [to], hull), hull, true)
}

// An inspection layer, never inserted into the flight plan. The two
// endpoints measure the extent, not a fictitious gate or a centroid.
export function constellation(shot, target = null) {
  const root = shot.p
  const g = groups[stars[root.id].group]
  const selected = target !== null && target !== root.id && g.members.includes(target)
  const { a, b, ly } = selected
    ? { a: root.id, b: target, ly: edgeLength(stars[root.id], stars[target]) }
    : constellationExtent(g)
  const direct = stars[a].links.includes(b)
  return {
    type: 'cluster',
    p: root,
    a: location(a),
    b: location(b),
    members: g.members,
    section: shot.section,
    group: g.id,
    ly,
    km: ly * KM_LY,
    direct,
    selected,
    caption: g.name + ' · ' + g.members.length + ' 个星系',
  }
}
export const bearing = (p, q) => {
  const [x, y, z] = relativeTo(p, q)
  return { yaw: -Math.atan2(y, x), rise: Math.atan2(z, Math.hypot(x, y)) }
}
export function anglesFor(shot) {
  if (shot.type === 'site') {
    if (shot.gate) return observer(0.39, 0.95)
    return observer(-0.43, 0.872)
  }
  if (shot.type === 'orbit') {
    return orbitView(ephemeris(stars[shot.p.id]).sites[shot.p.way])
  }
  const p = shot.type === 'link' ? location(shot.p.id) : (shot.a ?? shot.p)
  const q = shot.type === 'link' ? location(shot.b.id) : shot.b
  const { yaw, rise } = bearing(p, q)
  return observer(yaw + 0.15, Math.min(1.13, 0.58 + Math.abs(rise) * 0.57))
}
export function displayName(shot) {
  const s = stars[shot.p.id],
    g = groups[s.group]
  const key = shot.type
  if (key === 'cluster') return '以' + s.name + '为参照'
  if (key === 'link')
    return (
      g.name +
      (g.id !== stars[shot.b.id].group ? ' → ' + groups[stars[shot.b.id].group].name : ' · 星座内')
    )
  if (key === 'site' && shot.gate) return s.name + ' · ' + gateSite(s, shot.p.way)
  if (key === 'warp') return s.name + ' · ' + separation(shot.au)
  return g.name + '　/　' + s.name
}
