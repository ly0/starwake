// Recent arrivals are authoritative. The client never fills a gap from a
// preview, a rescue or an assumed visit to the nearest star.
import {
  KM_LY,
  KM_UNIT,
  edgeLength,
  wayAt,
  inDeep,
  gateWay,
  gateDest,
  stars,
  surveyChart,
  systemOf,
  gridOf,
} from './galaxy.js'
import { KM_AU } from './astrometry.js'
import { sum, delta, scale, waypoint, distance } from './orbitalframe.js'
import { travelKey, decodeTravel, travelEpoch } from './traveldata.js'
import { stopAt } from './destination.js'
import { maxStops } from './graph.js'

export function address(key, epoch = false) {
  if (!Number.isSafeInteger(key) || key < 0) return null
  const star = stars[systemOf(key)],
    way = gridOf(key)
  if (!star) return null
  const point = wayAt(surveyChart(star.id, epoch), way)
  return point ? { key, star, way, position: waypoint(point), old: point !== wayAt(star, way) } : null
}
// Subtract before conversion so offsets of a few km retain precision
// even when plotting an AU-scale trip in the outermost regions.
export const center = (s) => [s.x, s.y, s.z]
export const baselineKM = (a, b) =>
  sum(scale(delta(center(b.star), center(a.star)), KM_UNIT), delta(b.position, a.position))

function verified(row) {
  if (!row || !Number.isFinite(row.at) || row.at < 0 || row.from === row.to) return null
  const epoch = travelEpoch(row)
  const start = address(row.from, epoch),
    end = address(row.to, epoch)
  if (!start || !end) return null
  const { a, i, b, j } = decodeTravel(row)
  const jump = a !== b
  if (jump && (gateDest(a, i) !== b.id || gateWay(b.id, a.id) !== j)) return null
  const km = distance(baselineKM(start, end))
  const ly = row.ly ?? 0,
    au = row.au ?? 0
  const fits = (x, y) => Number.isFinite(x) && x > 0 && Math.abs(x - y) < 1e-8
  if (jump ? au !== 0 || !fits(ly, edgeLength(a, b)) : ly !== 0 || !fits(au, km / KM_AU)) return null
  return { row, key: travelKey(row), start, end, jump, km, ly, au }
}
// Keep indexes in chronological order locally. Keys, not indexes, survive
// further server arrivals while the log is open.
export function entries(book) {
  let segment = 0,
    prior = null
  const rows = []
  for (const row of [...(book?.legs || [])].reverse()) {
    const e = verified(row)
    if (e) {
      if (
        prior &&
        (prior.row.to !== e.row.from || prior.end.old !== e.start.old || prior.row.at > e.row.at)
      )
        segment++
      rows.push({ ...e, segment, index: rows.length })
    } else segment++
    prior = e
  }
  return rows
}

export function measureJourney(rows) {
  if (!rows?.length) return null
  const start = rows[0].start,
    end = rows.at(-1).end
  const systems = [start.star.id]
  let gateKm = 0,
    au = 0,
    stellar = 0,
    crossings = 0,
    borders = 0
  const all = new Set(systems)
  for (const [index, e] of rows.entries()) {
    if (
      index &&
      (rows[index - 1].end.key !== e.start.key ||
        rows[index - 1].end.old !== e.start.old ||
        rows[index - 1].segment !== e.segment)
    )
      return null
    if (e.jump) {
      systems.push(e.end.star.id)
      all.add(e.end.star.id)
      if (e.start.star.region !== e.end.star.region) borders++
      if (e.start.star.group !== e.end.star.group) crossings++
      gateKm += e.km
      stellar += e.ly
    } else au += e.au
  }
  const direct = distance(baselineKM(start, end))
  const straight = edgeLength(start.star, end.star)
  return {
    start,
    end,
    rows,
    systems,
    visited: all.size,
    gateKm,
    au,
    stellar,
    straight,
    direct,
    length: gateKm + au * KM_AU,
    jumps: systems.length - 1,
    folds: rows.length - systems.length + 1,
    crossings,
    borders,
  }
}
export function reviewState(book, v = {}) {
  const rows = entries(book)
  if (!rows.length) return null
  const lookup = (k) => rows.find((r) => r.key === k)
  const to = lookup(v.reviewEnd) || rows.at(-1)
  let from = lookup(v.reviewStart)
  const moved = Boolean((v.reviewStart && !from) || (v.reviewEnd && !lookup(v.reviewEnd)))
  if (!from || from.segment !== to.segment || from.index > to.index)
    from = rows.find((r) => r.segment === to.segment)
  const selected = rows.slice(from.index, to.index + 1)
  const active = selected.find((e) => e.key === v.reviewLeg) || to
  return { rows, from, to, active, moved, trip: measureJourney(selected) }
}
// Choosing either boundary in a disconnected interval resets the OTHER
// boundary to that interval, never joining disjoint points by an invented leg.
export function bracket(state, key, which) {
  const item = state.rows.find((r) => r.key === key)
  if (!item) return null
  let { from, to } = state
  if (which === 'start') {
    from = item
    if (item.segment !== to.segment || item.index > to.index)
      to = state.rows.findLast((r) => r.segment === item.segment)
  } else if (which === 'end') {
    to = item
    if (item.segment !== from.segment || item.index < from.index)
      from = state.rows.find((r) => r.segment === item.segment)
  } else {
    if (item.segment !== from.segment || item.index < from.index || item.index > to.index) {
      from = state.rows.find((r) => r.segment === item.segment)
      to = state.rows.findLast((r) => r.segment === item.segment)
    }
  }
  return { reviewStart: from.key, reviewEnd: to.key, reviewLeg: key }
}

// Local layovers are deliberately not injected as distant stops. Route
// preferences still apply in the ordinary planner, before any command flies.
export function homeward(trip, home, way) {
  const { start, end, systems } = trip
  if (home !== end.star.id) return { reason: '抵达' + end.star.name + '后可规划回程' }
  if (inDeep(start.way)) return { reason: '深空起点需要由个人航标导航' }
  if (start.star.id === home && start.way === way) return { reason: '已在起点航区' }
  const via = systems.slice(1, -1).reverse()
  if (via.length > maxStops) return { reason: '途经点超过 ' + maxStops + ' 个，请缩短选段' }
  const dock = !!wayAt(start.star, start.way)[5]
  return {
    tab: 'planner',
    item: start.star.id,
    arrival: dock ? start.way : stopAt(start.way),
    retrace: via,
  }
}
