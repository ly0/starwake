import { calibration, fittedReport, interceptTime } from './propulsion.js'
import { markTime } from './mooring.js'
import { gradualBerth, jumpRange } from './flightbounds.js'
import { dockingTicks } from './berthtime.js'
// Shortest planned flight time. Arrival state is (system, incoming gate,
// next required stop). Collapsing states to system ID loses the last
// gate-to-gate transfer, which can dominate a run across a large disc.
import { wayAt, stars, high, sector, warpSpeed } from './galaxy.js'
import { maxStops, via, courseReport } from './graph.js'
import { leg } from './astrometry.js'
import { arrivalWay, validArrival } from './destination.js'
import { berthPosition } from './installation.js'
export { berthPosition } from './installation.js'

const steps = 5
const dockingRange = 1
// On a handover, the first snapshot from the new system is visible the next tick.
const handover = 1
export { jumpRange }
export const gateDrop = 7.8 // Traffic / observation point, no automatic transit
export const autoDrop = 10
export const reception = 12
export const arrivalCost = (speed, distance, radius = jumpRange, drive, entering = 0) =>
  Math.max(
    1,
    drive
      ? Math.round(5 * interceptTime(drive, (distance - radius - 1e-8) * 1000, speed, entering))
      : Math.ceil(((distance - radius - 1e-7) * 5000) / speed),
  )

const offset = []
const system = [],
  way = []
for (const a of stars) {
  offset[a.id] = system.length
  for (const i of a.gates) {
    system.push(a.id)
    way.push(i)
  }
}
const stride = system.length
const contacts = stars.map((a) => a.links.map((n) => offset[n] + stars[n].links.indexOf(a.id)))
// Entry and exit velocities also affect the clock. Bound the map cache
// when a pilot compares many hulls without leaving the same session.
const travel = new Map()
function timesFor(hull, drive) {
  const key = [hull, drive?.warp, drive?.cruise].join('/')
  if (travel.has(key)) return travel.get(key)
  const table = system.map((id, i) =>
    stars[id].gates.map((g) => Math.round(steps * leg(id, way[i], g, hull, null, drive).time)),
  )
  if (travel.size >= 4) travel.delete(travel.keys().next().value)
  travel.set(key, table)
  return table
}

// A standard min-heap with indexed decrease-key keeps allocations bounded
// even if the optimal sequence crosses the same system several times.
function heap(size, less) {
  const data = new Uint32Array(size),
    pos = new Int32Array(size).fill(-1)
  let length = 0
  const set = (i, key) => {
    data[i] = key
    pos[key] = i
  }
  function push(key) {
    let i = pos[key]
    if (i < 0) i = length++
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!less(key, data[parent])) break
      set(i, data[parent])
      i = parent
    }
    set(i, key)
  }
  function pop() {
    if (!length) return -1
    const first = data[0],
      last = data[--length]
    pos[first] = -1
    if (length) {
      let i = 0
      for (;;) {
        let child = i * 2 + 1
        if (child >= length) break
        if (child + 1 < length && less(data[child + 1], data[child])) child++
        if (!less(data[child], last)) break
        set(i, data[child])
        i = child
      }
      set(i, last)
    }
    return first
  }
  return { push, pop }
}

export function fastest(from, origin, stops, settings = {}) {
  const { hull = 0, speed = 1800, drive, safe = false, avoid, arrival = null, range = reception } = settings
  if (
    !Number.isInteger(origin) ||
    !wayAt(sector(from), origin) ||
    !Number.isInteger(hull) ||
    !warpSpeed[hull] ||
    !Array.isArray(stops) ||
    stops.length > maxStops + 1 ||
    !Array.from(stops).every(sector) ||
    !Number.isFinite(speed) ||
    !(speed > 0) ||
    !Number.isFinite(range) ||
    range < 0
  )
    return null
  const target = stops.at(-1) ?? from
  if (!validArrival(target, arrival)) return null
  const terminal = arrivalWay(arrival)
  let initial = 0
  while (stops[initial] === from) initial++
  if (initial === stops.length) return []
  const costs = timesFor(hull, drive)
  // The positive weights are whole 200ms steps. An exact tie prefers
  // fewer low-security visits, then fewer transfers.
  const size = (stops.length + 1) * stride + 1,
    root = size - 1
  const duration = new Int32Array(size).fill(2147483647)
  const risk = new Int32Array(size)
  const hops = new Int32Array(size)
  const prev = new Int32Array(size)
  const extra = calibration(drive) - 13
  const penalty = arrivalCost(speed, autoDrop, jumpRange, drive, drive ? Math.min(100, drive.cruise / 2) : 0),
    back = arrivalCost(speed, reception, jumpRange, drive),
    local = arrivalCost(speed, range, jumpRange, drive)
  const queue = heap(size, (a, b) =>
    duration[a] !== duration[b]
      ? duration[a] < duration[b]
      : risk[a] !== risk[b]
        ? risk[a] < risk[b]
        : hops[a] < hops[b],
  )
  duration[root] = 0
  queue.push(root)
  for (;;) {
    const v = queue.pop()
    if (v < 0) return null
    const start = v === root,
      stage = start ? initial : Math.floor(v / stride)
    if (stage === stops.length) {
      const path = []
      for (let i = v; i !== root; i = prev[i]) path.push(system[i % stride])
      return path.reverse()
    }
    const i = v % stride,
      id = start ? from : system[i],
      a = stars[id]
    const grid = start ? origin : way[i]
    const options = contacts[id]
    for (let j = 0; j < options.length; j++) {
      const next = a.links[j]
      if ((safe && !high(next)) || avoid?.has(next)) continue
      let k = stage
      while (next === stops[k]) k++
      const enter = options[j],
        key = k * stride + enter
      const time = start ? Math.round(steps * leg(from, origin, a.gates[j], hull, null, drive).time) : costs[i][j]
      const forward = grid !== a.gates[j] ? penalty + extra : start ? local : back
      const tail =
        k === stops.length && terminal !== null
          ? Math.round(
              steps *
                (arrival?.fix && way[enter] === terminal
                  ? markTime(arrival.entryKm || 0, speed, drive)
                  : leg(next, way[enter], terminal, hull, null, drive).time + (way[enter] === terminal ? 0 : extra / 5)),
            )
          : 0
      const d = duration[v] + time + forward + handover + tail
      const hazard = risk[v] + Number(!high(next)),
        count = hops[v] + 1
      if (
        d > duration[key] ||
        (d === duration[key] && (hazard > risk[key] || (hazard === risk[key] && count >= hops[key])))
      )
        continue
      duration[key] = d
      risk[key] = hazard
      hops[key] = count
      prev[key] = v
      queue.push(key)
    }
  }
}
export function flightCost(report, speed = 1800, range = reception, stationRange = 0, drive) {
  report = fittedReport(report, drive)
  const approaches = report.legs.map(({ time, inbound }, i) =>
    arrivalCost(speed, time ? autoDrop : i === 0 ? range : reception, jumpRange, drive, inbound?.exit),
  )
  const transfers = report.legs.length * handover
  let docking = 0
  if (report.landing && !report.landing.stop) {
    const { time, id, way } = report.landing
    const [x, y] = berthPosition(id, way)
    const d = time ? Math.hypot(x - Math.cos(2.399963), y - Math.sin(2.399963)) : stationRange
    const berth = drive && gradualBerth ? dockingTicks(drive, d * 1000) : null
    docking = berth ?? arrivalCost(speed, d, dockingRange, drive)
  }
  const drift = report.landing?.localKm ? markTime(report.landing.localKm, speed, drive) : 0
  const ticks = approaches.reduce(
    (a, b) => a + b,
    Math.round((report.delay + drift) * steps) + transfers + docking,
  )
  return {
    seconds: ticks / steps,
    docking: docking / steps,
    ...(drift ? { drift } : {}),
    approaches: approaches.map((n) => (n + handover) / steps),
  }
}

// Both policies use the same mandatory waypoints and exclusion list.
// If time and gate count tie, prefer the familiar min-hop itinerary unless
// the alternative also avoids a low-security visit.
export function compareFlights(from, origin, stops, settings = {}) {
  const { hull, speed, safe, avoid, arrival, range, stationRange, drive } = settings
  if (!validArrival(stops.at(-1) ?? from, arrival)) return null
  const baseline = via(from, stops, safe, avoid)
  if (!baseline) return null
  const assess = (path) => {
    const report = fittedReport(courseReport(from, origin, path, hull, arrival), drive)
    const time = flightCost(report, speed, range, stationRange, drive)
    return { path, report, time, risk: path.filter((id) => !high(id)).length }
  }
  const short = assess(baseline)
  if (!baseline.length) return { short, quick: short }
  const path = fastest(from, origin, stops, settings)
  if (!path) return null
  const best = assess(path)
  const quick = best.time.seconds < short.time.seconds || best.risk < short.risk ? best : short
  return { short, quick }
}

export function journeyTime(seconds) {
  const s = Math.round(seconds),
    h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60
  const two = (n) => String(n).padStart(2, '0')
  return (h ? h + ':' : '') + two(m) + ':' + two(s % 60)
}
