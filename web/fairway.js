// Local scheduled traffic, in km. The course belongs to the two
// installations in this system, never to the distant star beyond a gate.
import { stars, gridOf, systemOf, gateWay, gateDest, portName, gateName, portAt } from './galaxy.js'
import { berthPosition, chartRim } from './installation.js'
import { installedYaw } from './proportions.js'
import { phase, shipCode } from './timetable.js'
import { gateDrop, jumpRange, reception } from './fastest.js'
import { aimAt } from './sightline.js'
import { add, times, toWorld, toLocal, lerp } from './pilotspace.js'

export function localEnd(id, line) {
  const a = systemOf(line.a),
    b = systemOf(line.b)
  if (id !== a && id !== b) return null
  return a === b ? gridOf(line.b) : gateWay(id, id === a ? b : a)
}

export function course(id, way, line) {
  const far = localEnd(id, line)
  const near = systemOf(line.a) === systemOf(line.b) ? gridOf(line.a) : 0
  if (far == null || (way !== near && way !== far)) return null
  const other = way === near ? far : near
  const v = aimAt(id, way, other)
  if (!v) return null
  return { n: v.n, km: v.km, other }
}

// The plotted length of each chord is the survey distance, not the
// cumulative length of a decorative trail. This mirrors packetLine.project.
export function freightLane(id, way, line, anchor) {
  const v = course(id, way, line)
  if (!v) return null
  const isGate = gateDest(stars[id], way) != null
  const base = toWorld(anchor)
  const { n, other } = v
  const [dx, dy, dz] = n
  const port = !isGate
  let quay = base
  if (port) {
    const [x, y] = berthPosition(id, way)
    const d = Math.hypot(dx, dz)
    const sideways = d > 1e-9 ? [dz / d, 0, -dx / d] : [1, 0, 0]
    const serial = Number.parseInt(line.code.slice(1), 16)
    const offset = 5.84 + 0.63 * Math.cos(serial * 2.3999632297)
    const sign = x * sideways[0] - y * sideways[2] > 0 ? -1 : 1
    const yaw = installedYaw({ kind: 'station', x, y })
    const outward = [Math.sin(yaw), 0, Math.cos(yaw)]
    const along = (a) => outward[0] * a[0] + outward[2] * a[2]
    const at = times(sideways, sign * offset)
    const shift = Math.max(0, 1.67 - along(at) - Math.min(0, along(n) * 6.7))
    quay = add(add([x, base[1], -y], at), times(outward, shift))
  }
  const rim=port ? 0 : chartRim(stars[id],way)
  const local = (km) => add(quay, times(n, km+rim))
  const near = local(port ? 0 : jumpRange),
    far = local(port ? 6.7 : gateDrop)
  // At tick span[4] the service is already in inter-orbit flight.
  // End the solid trace at the last position the server can publish.
  const finalTick = 1 - 1 / (line.span[4] || 1)
  const reverse = port ? null : [local(reception), local(reception + 6.7 * finalTick ** 2)]
  const edge = port ? null : local(reception + 6.7)
  const end =
    gateDest(stars[id], other) != null ? gateName(stars[id], other) : portName(portAt(id, other))
  const pitch = Math.atan2(dy, Math.hypot(dx, dz))
  return { ...v, port, quay, near, far, reverse, edge, end, pitch, line, ship: shipCode(line) }
}

export function expected(lane, schedule) {
  const { near, far, reverse, port } = lane
  const q = schedule
  const direction = q.stage !== 3 && q.stage !== 6
  switch (q.stage) {
    case 0:
      return port ? toLocal(near) : null
    case 1:
    case 6:
      return port ? toLocal(lerp(near, far, (direction ? q.ratio : 1 - q.ratio) ** 2)) : null
    case 3:
      return port ? null : toLocal(lerp(far, near, q.at / (q.span[3] - 1)))
    case 4:
      return port ? null : toLocal(lerp(reverse[0], lane.edge, q.ratio ** 2))
    default:
      return null
  }
}

export function nextTraffic(id, way, line, tick) {
  // All intervals start from absolute timetable epochs. On later visits
  // the same ship can be followed without replaying missed departures.
  const cross = systemOf(line.a) !== systemOf(line.b)
  const here = portAt(id, way)
  const q = phase(line, tick)
  const base = tick - q.elapsed - (q.from === line.a ? 0 : line.duration)
  let first = null
  for (const flip of [false, true]) {
    const stamp = base + (flip ? line.duration : 0)
    const spec = phase(line, stamp)
    const from = systemOf(spec.from),
      to = systemOf(spec.to)
    let t = stamp
    for (const [stage, n] of spec.span.entries()) {
      const gateStage =
        cross &&
        ((stage === 3 && id === from) || (stage === 4 && id === to)) &&
        way === localEnd(id, line)
      const quayStage = (stage <= 1 && here === spec.from) || (stage === 6 && here === spec.to)
      if (n > 0 && (gateStage || quayStage)) {
        const start = t + (t + n <= tick ? 2 * line.duration : 0)
        if (!first || start < first.start)
          first = { start, stop: start + n, stage, left: start - tick }
      }
      t += n
    }
  }
  return first
}
