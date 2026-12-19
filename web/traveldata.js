import {
  wayAt,
  stars,
  surveyChart,
  gateDest,
  gateWay,
  systemOf,
  gridOf,
  portAt,
  gateType,
  edgeLength,
  portList,
  samePlanetGates,
  high,
} from './galaxy.js'
import { leg } from './astrometry.js'
import { route } from './graph.js'

// Indices are stable profile fields. Conditions use physical endpoint
// relationships, so a pilot can earn each first on any equivalent pair.
export const seals = [
  ['月港相连', '两站间折航，至少一座绕卫星运行', 'station'],
  ['高轨引航', '空间站与行星高轨星门之间折航', 'orbit'],
  ['深空引航', '空间站与深空星门之间折航', 'gate'],
  ['同星双门', '在同一行星的两座星门之间折航', 'gateArc'],
  ['星座之内', '过门前往同一星座的另一星系', 'planet'],
  ['跨越星座', '过门进入同一星域内的另一星座', 'map'],
  ['星域远征', '通过星域间的星门', 'location'],
]
export function decodeTravel({ from, to }) {
  return { a: stars[systemOf(from)], i: gridOf(from), b: stars[systemOf(to)], j: gridOf(to) }
}
// Suggestions have no arrival timestamp. A completed old passage keeps
// its measured chord, while the next navigation action uses live ports.
export function previousHub(row) {
  if (!row || row.currentHub || !Number.isFinite(row.at) || row.ly) return false
  const { a, i, b, j } = decodeTravel(row)
  return !!(a === b && a?.formerHub && (!i || !j))
}
export function previousGate(row) {
  if (!row || row.currentGate || !Number.isFinite(row.at)) return false
  const { a, i, b, j } = decodeTravel(row)
  return !!(a?.feederSurvey?.includes(i) || b?.feederSurvey?.includes(j))
}
export function travelEpoch(row) {
  const port = previousHub(row)
  return previousGate(row) ? (port ? 'beforeHub' : 'feeder') : port ? 'port' : false
}
export function travelKind(row) {
  const { a: live, i, b, j } = decodeTravel(row)
  if (live !== b) return 4 + gateType(live, b)
  const a = surveyChart(live.id, travelEpoch(row))
  const m = wayAt(a, i),
    n = wayAt(a, j)
  if (samePlanetGates(a, i, j)) return 3
  if (m[5] && n[5] && (m[3] || n[3])) return 0
  if (m[5] && gateDest(a, j) != null) return n[2] ? 1 : 2
  if (n[5] && gateDest(a, i) != null) return m[2] ? 1 : 2
  return -1
}

// Route to the *launch* beacon, separate from the featured passage.
// An unflown suggestion never enters the profile or an autopilot queue.
function localPair(a, i, j) {
  return { from: portAt(a.id, i), to: portAt(a.id, j), au: leg(a.id, i, j).au }
}
function candidates(a, k) {
  if (k >= 4)
    return a.links
      .filter((id) => gateType(a, stars[id]) === k - 4)
      .map((id) => ({
        from: portAt(a.id, gateWay(a.id, id)),
        to: portAt(id, gateWay(id, a.id)),
        ly: edgeLength(a, stars[id]),
      }))
  const ports = portList(a.id),
    list = []
  if (k === 3) {
    for (const i of a.gates)
      for (const j of a.gates) if (samePlanetGates(a, i, j)) list.push(localPair(a, i, j))
  } else if (k === 0) {
    for (const i of ports)
      for (const j of ports)
        if (i !== j && (wayAt(a, i)[3] || wayAt(a, j)[3])) list.push(localPair(a, i, j))
  } else {
    for (const j of a.gates)
      if (Boolean(wayAt(a, j)[2]) === (k === 1))
        for (const i of ports) list.push(localPair(a, i, j), localPair(a, j, i))
  }
  return list
}
export function accessTo(home, way, row) {
  const { a, i, b } = decodeTravel(row)
  const path = route(home, a.id)
  if (!path) return null
  const arrival = path.length ? gateWay(a.id, path.at(-2) ?? home) : way
  const approach = leg(a.id, arrival, i).au
  const risk = path.reduce((n, id) => n + Number(!high(id)), 0) + Number(a !== b && !high(b.id))
  return { path, arrival, approach, risk }
}
let origin = -1,
  position = -1
const cache = new Map()
// Breadth first by number of transfers, then prefer safer arrivals,
// fewer repositioning folds and the shortest in-system travel.
export function suggestTravel(home, way, k) {
  if (!Number.isInteger(k) || k < 0 || k >= seals.length) return null
  if (home !== origin || position !== way) {
    cache.clear()
    origin = home
    position = way
  }
  if (cache.has(k)) return cache.get(k)
  let layer = [home]
  const known = new Set(layer)
  while (layer.length) {
    const next = [],
      rows = []
    for (const id of layer) {
      const a = stars[id]
      const options = candidates(a, k)
      if (options.length) {
        const approach = accessTo(home, way, options[0])
        if (approach) {
          for (const row of options) {
            const { i, b } = decodeTravel(row)
            const access = leg(id, approach.arrival, i).au
            const risk =
              approach.risk -
              Number(k >= 4 && !high(systemOf(options[0].to))) +
              Number(k >= 4 && !high(b.id))
            rows.push({ row, risk, extra: Number(access > 0), distance: access + (row.au || 0) })
          }
        }
      }
      for (const link of a.links)
        if (!known.has(link)) {
          next.push(link)
          known.add(link)
        }
    }
    if (rows.length) {
      rows.sort(
        (a, b) =>
          a.risk - b.risk ||
          a.extra - b.extra ||
          a.distance - b.distance ||
          (a.row.ly || 0) - (b.row.ly || 0) ||
          a.row.from - b.row.from ||
          a.row.to - b.row.to,
      )
      cache.set(k, rows[0].row)
      return rows[0].row
    }
    layer = next
  }
  return null
}

export function travelKey(row) {
  return [row.at, row.from, row.to].join('-')
}
export function travelSelection(book, v, home, way) {
  const log = book?.legs || [],
    first = book?.first || []
  if (v.pinFirst >= 0 && seals[v.pinFirst]) {
    const k = Number(v.pinFirst)
    return { k, row: first[k] || suggestTravel(home, way, k), first: true, preview: !first[k] }
  }
  const record = v.record === 'au' ? book?.longFold : v.record === 'ly' ? book?.longJump : null
  const row = record || log.find((e) => travelKey(e) === v.logKey) || log[0]
  if (row) return { row, k: travelKind(row), record: record ? v.record : null }
  return { row: suggestTravel(home, way, 0), k: 0, preview: true, first: true }
}
