// Live chart positions come from sensors, public crew reports and scheduled
// services. No chart marker grants a target or changes the selected route.
import { crewReports } from './crewplot.js'
import { wayAt, stars, gateDest, portList } from './galaxy.js'
import { manifest, orbitOf, leg, scheduledLeg, separation, KM_AU } from './astrometry.js'
import { location, relativeTo } from './lightyear.js'
import { delta, distance, scale, sum } from './orbitalframe.js'
import { installation } from './installation.js'
import { craft, serverTick, shipCode, path } from './timetable.js'
import { publicFix } from './broadcast.js'
import { profile } from './foldspeed.js'
import { nearestSite } from './atlasprofile.js'
import { offsetAt, alongArc } from './endpoints.js'
export { offsetAt }
// The server follows the chart chord between the tick that clears the
// departure volume and the one that admits an object at the other end.
export function foldPosition(a, b, d) {
  const near = d.fraction <= 0.5
  const from = near ? a : b,
    to = near ? b : a
  return { ...from, offset: scale(relativeTo(from, to), near ? d.fraction : 1 - d.fraction) }
}
export function atDistance(row, i, offset) {
  return distance(relativeTo(row.point, location(row.id, i, offset)))
}
function setShip(row, spot, u, v) {
  const id = spot.id,
    way = spot.way
  const near = atDistance({ ...row, id, point: spot }, way)
  const left = atDistance({ ...row, id, point: spot }, v)
  return {
    ...row,
    id,
    way,
    point: spot,
    from: u,
    to: v,
    near,
    left,
    km: u === v ? 0 : leg(id, u, v).au * KM_AU,
  }
}
function localContact(s, id, i, entity, kind) {
  if (!entity || s.scene.sector.id !== id || orbitOf(s) !== i) return null
  // These are already server samples. The private helm can supply the
  // pilot's position to the millimetre. Only synthetic chart positions
  // require offsetAt's public 10 m rounding.
  const hub = kind==='fix' ? {x:0,y:0} : s.entities.find((e) => e.kind === kind)
  return hub ? [entity.x-hub.x, hub.y-entity.y, (entity.z??0)-(hub.z??0)] : null
}
const projected = (s, id, i, entity, contact) => {
  const hub = installation(stars[id], i, s.catalog)
  const actual = localContact(s, id, i, contact, hub.kind)
  return { point: location(id, i, actual ?? offsetAt(entity ?? hub, hub)), actual: !!actual }
}
export function ownShip(s, next, delay = 0) {
  const id = s.scene.sector.id,
    a = stars[id],
    i = orbitOf(s)
  const trip = manifest(s)
  const { point, actual } = projected(s, id, i, s.me, s.me)
  const row = {
    key: 'me',
    name: '本舰',
    hull: s.self.class ?? 0,
    pace: trip?.pace,
    inbound: trip?.inbound,
    fit: s.self.fit || 0,
    livery: s.me.livery || 0,
    entity: s.me,
    own: true,
    stage: s.self.action,
    origin: '本舰回报',
    docked: !!s.self.docked,
    speed: s.self.speed || 0,
    flow: false,
    progress: null,
  }
  if (trip) {
    const { from, to, au, rate, time, aligning } = trip
    const seconds = time - 2.6
    const now = aligning ? 0 : Math.max(0, trip.phase - delay / seconds)
    const d = profile(au, seconds, rate, aligning ? 0 : now, trip.inbound)
    const spot = aligning
      ? point
      : trip.path
        ? alongArc(trip.path, d.fraction)
        : foldPosition(location(id, from), location(id, to), d)
    return setShip(
      {
        ...row,
        flow: !aligning,
        aligning,
        status: aligning ? '校准' : '折航',
        origin: aligning ? '本舰回报' : '航段推算',
        speedAU: d.speed,
        eta: trip.remaining,
        progress: d.fraction,
        phase: trip.phase,
        clock: aligning ? 0 : now,
        path: trip.path,
        scheduled: d.left * KM_AU * (trip.path ? trip.path.km / (au * KM_AU) : 1),
      },
      spot,
      from,
      to,
    )
  }
  const v =
    Number.isInteger(next) && wayAt(a, next) && next !== i
      ? next
      : nearestSite(a, i, gateDest(a, i) != null ? portList(id) : a.gates)
  const status = s.self.docked
    ? '停靠'
    : {
        jump: '过门',
        dock: '靠泊',
        mine: '采集',
        idle: '待命',
        move: '移动',
        approach: '接近',
        align: '校准',
        slip: '跃迁',
      }[s.self.action] || '航行'
  return setShip({ ...row, status, actual, reference: next !== v }, point, i, v)
}

export function ferryShip(s, line, tick = serverTick(s)) {
  const f = publicFix(line, tick),
    p = f.trace
  const { id } = f
  const k = p.stage < 4 || !p.cross ? 0 : 2
  const from = p.nodes[k].way,
    to = p.nodes[k + 1].way
  const flow = f.way < 0
  const contact =
    s.scene.sector.id === id && orbitOf(s) === f.way
      ? s.entities.find((e) => e.id === shipCode(line))
      : null
  const row = {
    key: line.code,
    name: craft(line),
    hull: 10,
    line,
    remote: p.cross,
    schedule: p,
    stage: p.stage,
    origin: '班轮时刻表',
    status: p.status,
    entity: null,
    own: false,
    flow,
    progress: null,
    eta: (line.duration - p.elapsed) / 5,
  }
  if (!flow) {
    const fix = location(id, f.way)
    let point = { ...fix, offset: f.offset }
    if (contact) {
      const kind = gateDest(stars[id], f.way) != null ? 'gate' : 'station'
      const seen = localContact(s, id, f.way, contact, kind)
      if (seen) {
        point = location(id, f.way, seen)
        Object.assign(row, { origin: '本地回报', actual: true, entity: contact })
      }
    }
    return setShip(row, point, from, to)
  }
  const spot = f.fix
  return setShip(
    {
      ...row,
      speedAU: p.speed,
      progress: f.progress,
      clock: p.ratio,
      path: f.path,
      scheduled: (1 - f.progress) * f.path.km,
    },
    spot,
    from,
    to,
  )
}
// Projection changes with the camera. The length in physical space does not.
export function crewProjection(r, frame) {
  if (!r.crew || !(r.flow || r.duo) || !(r.km > 0)) return null
  const axis = relativeTo(location(r.id, r.from), location(r.id, r.to))
  const [x, y, z] = frame.project(axis)
  return { flat: Math.hypot(x, y), depth: Math.abs(z) }
}
export function crewPosition(s, r) {
  const { id } = r,
    a = stars[id]
  if (r.flow) {
    const { from, to, left } = r.leg
    const spot = foldPosition(location(id, from), location(id, to), r.leg)
    return setShip({ ...r, inbound: r.leg.inbound, scheduled: left * KM_AU }, spot, from, to)
  }
  const i = r.way
  const v = nearestSite(a, i, gateDest(a, i) != null ? portList(id) : a.gates)
  const spot = r.actual ? projected(s, id, i, r.entity, r.entity).point : location(id, i)
  const home = orbitOf(s)
  const duo =
    r.source === 'beacon' &&
    !r.waiting &&
    s.scene.sector.id === id &&
    home !== i &&
    !!a.ways[home] &&
    s.self?.action !== 'cross'
  const supply = v != null ? { way: v, distance: separation(leg(id, i, v).au) } : null
  return duo
    ? setShip({ ...r, duo: true, reference: true, supply }, spot, home, i)
    : setShip({ ...r, reference: true }, spot, i, v)
}
export function shipList(s, next, tick = serverTick(s)) {
  return [
    ownShip(s, next),
    ...crewReports(s).map((q) => crewPosition(s, q)),
    ...(s.scene.lines || []).map((line) => ferryShip(s, line, tick)),
  ]
}

// Optical time is shared by the pilot's instruments. A returning
// frame from a previous flight or one more than one tick ahead cannot
// supply a live position, even for a second visit to the same system.
export function bridgeSample(row, sample) {
  if (
    !row.own ||
    !row.flow ||
    !row.path ||
    !sample?.place ||
    row.id !== sample.place.id ||
    sample.path.from !== row.from ||
    sample.path.to !== row.to
  )
    return null
  const seconds = leg(row.id, row.from, row.to, row.pace ?? row.hull, row.inbound).time - 2.6
  const dt = sample.elapsed - row.phase * seconds
  if (dt < -0.24 || dt > 0.201) return null
  return setShip(
    {
      ...row,
      clock: sample.elapsed / seconds,
      progress: sample.fraction,
      scheduled: (sample.remaining * row.path.km) / row.km,
      eta: Math.max(0, seconds - sample.elapsed),
      speedAU: sample.speed,
    },
    sample.place,
    row.from,
    row.to,
  )
}

// Render just behind the latest update. Interpolate a flight only if
// both snapshots are on this exact leg, never across a jump or reload.
export function interpolated(row, prev, elapsed) {
  if (
    !prev ||
    row.key !== prev.key ||
    row.source !== prev.source ||
    row.waiting ||
    prev.waiting ||
    row.stage !== prev.stage ||
    prev.id !== row.id ||
    prev.docked !== row.docked ||
    prev.from !== row.from ||
    prev.to !== row.to ||
    prev.flow !== row.flow ||
    elapsed >= 1
  )
    return row
  const u = Math.max(0, elapsed)
  if (Number.isFinite(prev.eta) && Number.isFinite(row.eta))
    row = { ...row, eta: prev.eta * (1 - u) + row.eta * u }
  if (!row.flow) {
    if (prev.way !== row.way) return row
    const point = location(
      row.id,
      row.way,
      sum(scale(prev.point.offset, 1 - u), scale(row.point.offset, u)),
    )
    return setShip(row, point, row.from, row.to)
  }
  const measured = row.own || row.crew
    ? leg(row.id, row.from, row.to, row.pace ?? row.hull, row.inbound)
    : scheduledLeg(row.id, row.from, row.to, 2)
  const ratio = (v) => (v.own || v.crew ? v.phase : v.schedule.ratio)
  if (ratio(prev) > ratio(row)) return row
  const clock = ratio(prev) * (1 - u) + ratio(row) * u
  const d = profile(measured.au, measured.time - 2.6, measured.rate, clock, measured.inbound)
  const point = row.path
    ? alongArc(row.path, d.fraction)
    : foldPosition(location(row.id, row.from), location(row.id, row.to), d)
  return setShip(
    {
      ...row,
      progress: d.fraction,
      clock,
      scheduled: d.left * KM_AU * (row.path ? row.path.km / row.km : 1),
      speedAU: d.speed,
    },
    point,
    row.from,
    row.to,
  )
}

// A bill of lading belongs to one sailing. While the ship is plying
// its return run, the goods remain at their original or receiving port.
export function parcelFix(row, ticket, tick) {
  if (!ticket || !row?.line || row.key !== ticket.code) return null
  const l = row.line
  const outbound = ticket.origin === l.a && ticket.port === l.b
  const inbound = ticket.origin === l.b && ticket.port === l.a
  if (!(outbound || inbound) || ticket.due - ticket.depart !== l.duration - l.span[0]) return null
  const departWindow = l.epoch + l.span[0] + (inbound ? l.duration : 0)
  if ((ticket.depart - departWindow) % (2 * l.duration) !== 0) return null
  const name = '运单 ' + ticket.id
  if (tick >= ticket.depart && tick < ticket.due) {
    if (row.schedule.from !== ticket.origin || row.schedule.to !== ticket.port) return null
    return { ...row, ticket, name, eta: (ticket.due - tick) / 5 }
  }
  const pending = tick < ticket.depart
  const { nodes } = path(ticket.origin, ticket.port)
  const [start, end] = pending ? nodes : nodes.slice(-2)
  const berth = pending ? start : end
  return setShip(
    {
      key: l.code,
      name,
      hull: row.hull,
      own: false,
      line: l,
      ticket,
      status: pending ? '待发' : '可提货',
      stage: pending ? 'waiting' : 'delivered',
      docked: true,
      flow: false,
      origin: pending ? '寄件港' : '收件港',
      eta: pending ? (ticket.depart - tick) / 5 : null,
      progress: pending ? 0 : 1,
    },
    location(berth.id, berth.way),
    start.way,
    end.way,
  )
}
