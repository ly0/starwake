// All chart, flight and local-watch measurements use the same planetary
// chord. Work in planet-relative km, before applying any viewing transform.
import { companionWay, bodyIndex } from './orbitaddress.js'
import {
  stars,
  stationName,
  bodyCode,
  starNumber,
  groups,
  regions,
  companionGate,
  gateDest,
  samePlanetGates,
} from './galaxy.js'
import { cross, delta, distance, dot, observer, scale, unit, waypoint } from './orbitalframe.js'

export function pairedOrbit(star, from, to = companionGate(star, from)) {
  if (!samePlanetGates(star, from, to)) return null
  return chord(star, from, to, star.ways[from][2] - 1)
}
// Fit both installations and the true host to one linear camera. Two
// moon stations use their moon, not the planet behind the moon.
export function sharedOrbit(star, from, to) {
  if (to != null && companionWay(star, from) === to)
    return chord(star, from, to, bodyIndex(star, from))
  return pairedOrbit(star, from, to)
}
function chord(star, from, to, host) {
  const planet = star.ways[from][2]
  const [x, y, z, radius] = star.bodies[host]
  const center = [x, y, z]
  const a = delta(waypoint(star.ways[from]), center),
    b = delta(waypoint(star.ways[to]), center)
  const d = delta(b, a),
    km = distance(d),
    direction = unit(d)
  // Projection of the centre on the line from A to B. Clamp only
  // for the closest distance, not when drawing the triangle.
  const foot = -dot(a, direction)
  const offset = delta(a, scale(direction, -foot))
  const miss = distance(offset)
  const closest = Math.max(0, Math.min(km, foot))
  const clearance = Math.hypot(miss, closest - foot) - radius
  const normal = unit(cross(a, b))
  return {
    from,
    to,
    planet,
    code: bodyCode(star.ways[from]),
    host,
    center,
    radius,
    km,
    foot,
    miss,
    closest,
    clearance,
    normal,
    start: distance(a),
    end: distance(b),
  }
}

// Looking perpendicular to the plane of the three points preserves the
// lengths of both radii and the chord. Choose the north-facing hemisphere.
export function pairObserver({ normal }) {
  const [x, y, z] = normal[2] < 0 ? scale(normal, -1) : normal
  return observer(Math.atan2(x, y), Math.atan2(Math.hypot(x, y), z))
}

function hopCounts(home) {
  const hops = new Int16Array(stars.length).fill(-1)
  const pending = [home]
  hops[home] = 0
  for (const id of pending)
    for (const i of stars[id].links)
      if (hops[i] < 0) {
        hops[i] = hops[id] + 1
        pending.push(i)
      }
  return hops
}
let places
export function pairSearch(query, home = 0, limit = 18) {
  const term = query.replace(/\s+/g, '')
  const type = term.match(/双门|同星换门|高轨换门/)?.[0]
  if (!type) return null
  const suffix = term.replace(type, '').toUpperCase()
  places ??= stars.flatMap((s) =>
    s.gates.flatMap((origin) => {
      const way = companionGate(s, origin)
      if (way <= origin) return []
      const { km, code } = pairedOrbit(s, origin, way)
      const left = stars[gateDest(s, origin)].name,
        right = stars[gateDest(s, way)].name
      const tags = [
        s.name,
        '#' + s.id,
        groups[s.group].name,
        regions[s.region].name,
        left,
        right,
        code,
      ]
      return [
        {
          id: s.id,
          origin,
          way,
          km,
          label: '双门',
          site: code + ' · ' + left + ' ↔ ' + right,
          tags,
        },
      ]
    }),
  )
  const hops = hopCounts(home)
  return places
    .filter(
      (p) => !suffix || p.tags.some((n) => n.toUpperCase().replace(/\s/g, '').includes(suffix)),
    )
    .sort(
      (a, b) =>
        hops[a.id] - hops[b.id] ||
        stars[b.id].security - stars[a.id].security ||
        a.km - b.km ||
        a.id - b.id,
    )
    .slice(0, limit)
}

let harbours
export function harbourSearch(query, home = 0, limit = 18) {
  const match = query.match(/邻港|双港|同月港|同行星港/)
  if (!match) return null
  const terms = query.replace(match[0], '').toUpperCase().trim().split(/\s+/)
  const moons = match[0] === '同月港'
  const planets = match[0] === '同行星港'
  harbours ??= stars.flatMap((s) => {
    const pairs = []
    for (const [origin, w] of s.ways.entries()) {
      if (!w[5]) continue
      const way = companionWay(s, origin)
      if (way == null || way < origin) continue
      const { code, km } = sharedOrbit(s, origin, way)
      const left = stationName(s.id, origin).split(' · ').at(-1),
        right = stationName(s.id, way).split(' · ').at(-1)
      const site = code + ' · ' + left + ' ↔ ' + right
      const tags = [
        s.name,
        '#' + s.id,
        '#' + starNumber(s.id),
        groups[s.group].name,
        regions[s.region].name,
        site,
      ]
        .join(' ')
        .toUpperCase()
      pairs.push({ id: s.id, origin, way, km, site, tags, moon: !!w[3], label: '邻港' })
    }
    return pairs
  })
  const hops = hopCounts(home)
  return harbours
    .filter(
      (p) =>
        (!moons || p.moon) &&
        (!planets || !p.moon) &&
        terms.every((q) => (q.startsWith('#') ? p.id === Number(q.slice(1)) : p.tags.includes(q))),
    )
    .sort(
      (a, b) =>
        hops[a.id] - hops[b.id] ||
        stars[b.id].security - stars[a.id].security ||
        a.km - b.km ||
        a.id - b.id,
    )
    .slice(0, limit)
}
