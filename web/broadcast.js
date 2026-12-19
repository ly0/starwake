// Public shipping schedules can be projected using their own sampling
// time. Individual pilot coordinates are never accepted by this module.
import { stars, gateDest, systemOf, gridOf } from './galaxy.js'
import { tracing } from './timetable.js'
import { profile } from './astrometry.js'
import { freightLane, expected } from './fairway.js'
import { waypoint, delta, scale, sum } from './orbitalframe.js'
import { berthPosition } from './installation.js'

import { arc, alongArc, offsetAt } from './endpoints.js'
const volumes = new WeakMap()
function berth(line, id, way) {
  let memo = volumes.get(line)
  if (!memo) {
    memo = new Map()
    volumes.set(line, memo)
  }
  const code = id + '-' + way
  if (memo.has(code)) return memo.get(code)
  const [x, y] = gateDest(stars[id], way) != null ? [-7.8, 10.4] : berthPosition(id, way)
  const lane = freightLane(id, way, line, { x, y })
  const site = { lane, x, y }
  memo.set(code, site)
  return site
}
// Cast-off and gate departure use the limiting position at ratio 1.
// The other end uses the first published arrival tick.
function handover(line, trace, node, departing) {
  const base = berth(line, node.id, node.way)
  const gate = node.icon === 'gate'
  const stage = departing ? (gate ? 4 : 1) : gate ? 3 : 6
  const q = expected(base.lane, { stage, ratio: departing ? 1 : 0, at: 0, span: trace.span })
  return offsetAt(q, base)
}
export function publicFix(line, tick) {
  const trace = tracing(line, tick)
  const { stage, grid, span, nodes, legs, ratio } = trace
  if (grid != null) {
    const id = systemOf(grid),
      way = gridOf(grid),
      { lane, x, y } = berth(line, id, way)
    const p = expected(lane, trace)
    const offset = offsetAt(p, { x, y })
    const point = sum(waypoint(stars[id].ways[way]), offset)
    return { id, way, point, offset, line, trace }
  }
  const i = stage === 2 ? 0 : 2
  const a = nodes[i],
    b = nodes[i + 1],
    id = a.id
  const path = arc(
    id,
    a.way,
    b.way,
    handover(line, trace, a, true),
    handover(line, trace, b, false),
  )
  const progress = profile(legs[i].au, span[stage] * 0.2, legs[i].rate, ratio).fraction
  const fix = alongArc(path, progress)
  // The public long-range return is heliocentric. Apply the two lane
  // offsets before interpolating, in the same order as foldTrack.at.
  // The local chart keeps fix separate to retain sub-metre precision.
  const departure = sum(path.start, path.a),
    arrival = sum(path.end, path.b)
  const chord = delta(arrival, departure)
  const point =
    progress <= 0.5
      ? sum(departure, scale(chord, progress))
      : sum(arrival, scale(chord, progress - 1))
  return {
    id,
    way: -1,
    point,
    line,
    trace,
    from: a,
    to: b,
    start: path.start,
    finish: path.end,
    progress,
    path,
    fix,
  }
}
export function routeEchoes(lines, sample) {
  const heard = new Set(sample.traffic)
  return lines
    .filter((l) => heard.has(l.code))
    .map((l) => publicFix(l, Math.floor(sample.sampled / 200)))
    .filter((f) => f.id === sample.system)
}
