import { fittedReport } from './propulsion.js'
import { companionWay } from './orbitaddress.js'
import {
  stars,
  portName,
  systemOf,
  gridOf,
  portAt,
  high,
  gateDest,
  bodyCode,
  orbitalCode,
} from './galaxy.js'
import { orbitOf, underway, leg, separation } from './astrometry.js'
import { route, courseReport } from './graph.js'
import { fastest, flightCost, arrivalCost } from './fastest.js'

// The accepted manifest is immutable. Recalculate the next gate and the
// final berth from the ship's actual grid, including a wrong-port detour.
export const addressName = (port) => portName(port).split(' · ').at(-1)
export const receipt = (a) => a.ports?.ticket || a.until
export const receiver = (a, s) =>
  s.self.docked &&
  a.dest === s.scene.sector.id &&
  (!a.ports || a.ports.to === portAt(s.scene.sector.id, orbitOf(s)))
export const category = (a) =>
  a.event !== 'deliver' ? 'work' : a.ports && a.origin === a.dest ? 'local' : 'relay'
export function siblingMail(a) {
  const p = a?.ports
  return (
    !!p &&
    a.origin === a.dest &&
    p.from !== p.to &&
    companionWay(stars[a.origin], gridOf(p.from)) === gridOf(p.to)
  )
}
export function mailTitle(a) {
  if (!a.ports) return '港际快递'
  if (siblingMail(a)) return '邻港专递'
  if (a.origin === a.dest) return '站间配送'
  if (gridOf(a.ports.to)) return '外港急件'
  return a.units >= 100 ? '重载快运' : '港际快递'
}
export function shortAddress(port) {
  const a = stars[systemOf(port)],
    i = gridOf(port)
  return bodyCode(a.ways[i]) + ' ' + addressName(port)
}
export function rowAddress(a) {
  return a.ports
    ? a.origin === a.dest
      ? shortAddress(a.ports.to)
      : stars[a.dest].name + ' ' + bodyCode(stars[a.dest].ways[gridOf(a.ports.to)])
    : stars[a.dest].name
}
export function localDistance(a) {
  return separation(leg(a.origin, gridOf(a.ports.from), gridOf(a.ports.to)).au)
}
export function mailQuote(a, i, epoch) {
  return {
    op: 'contract',
    item: i,
    value: a.origin,
    ref: Math.floor(epoch / 1200),
    price: a.pay,
    mode: 'ports',
    origin: a.ports.from + 1,
    slot: a.ports.to + 1,
  }
}
export function describeSite(id, i, catalog) {
  const star = stars[id],
    w = star.ways[i]
  const exit = gateDest(star, i)
  if (exit != null) return stars[exit].name + '门 · ' + orbitalCode(star, i)
  if (w[5]) return shortAddress(portAt(id, i))
  if (i < 5) return catalog?.orbits?.[i]?.name || '测绘区'
  return bodyCode(w) + ' 巡天台'
}
const memo = new WeakMap()
export function mailPlan(a, s, owned) {
  const delivered = owned && receiver(a, s)
  const present = owned && !delivered
  const start = present ? s.scene.sector.id : a.origin
  const grid = present ? orbitOf(s) : gridOf(a.ports.from)
  const to = gridOf(a.ports.to),
    end = a.dest,
    hull = s.self.class || 0
  const prefs = s.route.rules(),
    avoid = prefs.avoid()
  const range = present ? s.entities.find((e) => e.kind === 'gate')?.distance : undefined
  const stationRange = present ? s.entities.find((e) => e.kind === 'station')?.distance : undefined
  const drive = s.brief?.stats?.drive
  const speed = s.self.maxSpeed || 1800
  // Only the number of approach ticks influences route choice.
  const approach = range == null ? null : arrivalCost(speed, range, undefined, drive)
  const stamp = [
    start,
    grid,
    end,
    to,
    hull,
    prefs.fast,
    prefs.safe,
    speed,
    approach,
    drive?.mass,
    drive?.inertia,
    delivered,
    ...avoid,
  ].join('/')
  let data = memo.get(s)
  if (data?.stamp !== stamp) {
    const safe = prefs.safe
    const allowed = delivered ? route(start, end) : route(start, end, safe, avoid)
    const direct = allowed || route(start, end)
    let path = direct,
      report = courseReport(start, grid, direct, hull, to)
    // A time-optimised route may bypass a long transfer. Compare with
    // the ordinary route even if the other system has a direct gate.
    if (!delivered && allowed?.length && prefs.fast) {
      const quick = fastest(start, grid, [end], {
        hull,
        speed,
        drive,
        safe,
        avoid,
        range,
        stationRange,
        arrival: to,
      })
      if (quick) {
        const alt = courseReport(start, grid, quick, hull, to)
        const seconds = (r) => flightCost(r, speed, range, stationRange, drive).seconds
        if (seconds(alt) < seconds(report)) {
          path = quick
          report = alt
        }
      }
    }
    report = fittedReport(report, drive)
    const risk = path.filter((id) => !high(id))
    data = {
      stamp,
      start,
      grid,
      path,
      report,
      risk,
      blocked: !allowed,
      low: !delivered && (!high(start) || risk.length > 0),
    }
    memo.set(s, data)
  }
  const time = flightCost(data.report, speed, range, stationRange, drive)
  return {
    ...data,
    time,
    delivered,
    inFlight: owned && underway(s),
    seconds: delivered ? 0 : time.seconds,
  }
}
