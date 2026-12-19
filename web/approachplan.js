import { interceptTime } from './propulsion.js'
import { bodyIndex } from './orbitaddress.js'
import { localLimitKM, maxArrivalKM } from './flightbounds.js'
// Installation coordinates are east, north and height in server km.
// The command contains only an integer range and an enum. The server
// derives the actual landing point independently from its fixed chart.
import { installation } from './installation.js'
import { wayAt, stars } from './galaxy.js'
import { linkAxis } from './gateaxis.js'
import { position3 } from './spatial.js'

export function pilotPhase(pilot) {
  let seed = 0
  for (const ch of pilot) seed = (Math.imul(seed, 31) + ch.codePointAt(0)) >>> 0
  return seed
}
export function incomingLane(pilot, hub) {
  const seed = pilotPhase(pilot)
  const lane = Math.atan2(hub.x, hub.y) + ((seed % 997) / 996 - 0.5) * 0.26
  const dx = -Math.sin(lane),
    dy = -Math.cos(lane)
  return { dx, dy }
}

// For ports, the reference is the physical parent, including moons.
function reference(a, to) {
  const w = wayAt(a, to)
  return a.bodies[bodyIndex(a, to)]
}

export function sideName(lane, gate) {
  return ['引航', '来向', '正上', '正下', gate ? '对门' : '向心'][lane]
}

function unitLane(a, to, from, lane, pilot, hub) {
  if (lane === 0) return { ...incomingLane(pilot, hub), dz: 0 }
  if (lane === 2 || lane === 3) return { dx: 0, dy: 0, dz: lane === 2 ? 1 : -1 }
  const w = wayAt(a, to),
    origin = wayAt(a, from)
  if (lane === 1 && (!origin || from === to)) return null
  if (lane === 4 && hub.kind === 'gate') {
    const { n } = linkAxis(a.id, to)
    return { dx: n[0], dy: -n[2], dz: n[1] }
  }
  const b = lane === 4 ? reference(a, to) : lane === 1 ? [origin[0], origin[1], origin[6]] : null
  if (!b) return null
  const x = b[0] - w[0],
    y = w[1] - b[1],
    z = b[2] - w[6]
  const d = Math.sqrt(x * x + y * y + z * z)
  if (!(d > 0)) return null
  return { dx: x * (1 / d), dy: y * (1 / d), dz: z * (1 / d) }
}

export function finalApproach(id, to, pilot, catalog, from = 0, lane = 0, vessel = 0) {
  const a = stars[id]
  if (!wayAt(a, to)) return null
  const hub = installation(a, to, catalog)
  const gate = hub.kind === 'gate'
  if (!gate && hub.kind !== 'station') return null
  const vector = unitLane(a, to, from, lane, pilot, hub)
  if (!vector) return null
  const { dx, dy, dz } = vector
  const run = Math.hypot(dx, dy)
  const angle = run ? Math.atan2(-dy, dx) : 0
  const bearing = run ? ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 : null
  const pitch = Math.atan2(dz, run)
  const datum=(hub.rimM || 0)/1000
  const rim=datum+vessel
  const point = (km) => {
    const r=km+rim
    return position3(hub.x + dx * r, hub.y + dy * r, dz * r)
  }
  // Stop at the last whole kilometre inside the flight volume. Never
  // clip individual axes, which would silently change the bearing.
  let max = maxArrivalKM
  while (
    max > 0 &&
    Math.max(Math.abs(hub.x + dx * (max+rim)), Math.abs(hub.y + dy * (max+rim)), Math.abs(dz * (max+rim))) > localLimitKM
  )
    max--
  return {
    id,
    to,
    from,
    lane,
    dx,
    dy,
    dz,
    run,
    pitch,
    side: sideName(lane, gate),
    hub,
    gate,
    datum,
    vessel,
    rim,
    angle,
    bearing,
    min: gate ? 2 : 1,
    max,
    limit: gate ? 2.5 : 1,
    target: gate ? '星门' : '停靠信标',
    command: gate ? '过门' : '停靠',
    point,
  }
}

// Immediate thrust at exit. This is time to enter the interaction sphere,
// not a promise that the station will accept a moving hull.
export function approachTime(plan, km, speed, drive, entering = 0) {
  const left = Math.max(0, km - plan.limit)
  const seconds = drive
    ? interceptTime(drive, 1000 * left, speed, entering)
    : Math.ceil((left * 5000) / Math.max(speed, 1)) / 5
  return { left, seconds }
}

export function landingFrame(plan, km, w, h) {
  const { gate, limit, min, max, rim = 0 } = plan
  const length = km + rim
  const radius = gate ? Math.max(2.2, rim + .35) : 6.4
  const sx = w < 440 ? 30 : 54
  const k = Math.min((w - sx - 22) / (length + radius), (h - 74) / (gate ? Math.max(4.6, radius * 2) : 6.5), gate ? 41 : 28)
  const x = (w - (length - radius) * k) / 2 - (sx - 22) / 2
  const edge = x + rim * k
  return { k, x, edge, y: h * 0.5, end: edge + km * k, reach: edge + limit * k, min, max }
}
