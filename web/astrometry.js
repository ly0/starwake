import { coolingBerth, portWarning } from './berthwatch.js'
import { stationIssue } from './stationpass.js'
import {reachLabel, isolated,night,seaAtlas,seaAddress,observation,reachKind} from './reach.js'
import { bodyIndex } from './orbitaddress.js'
import { foldCost, needsCharge } from './drivepower.js'
export { foldCost, needsCharge }
import { profile, KM_AU, crossingCurve, referenceCruise } from './foldspeed.js'
import { pilotTrack, alongArc, flightSeat } from './endpoints.js'
import {
  inDeep,
  wayAt,
  stars,
  stationName,
  bodyName,
  sector,
  warpSpeed,
  samePlanetGates,
  KM_LY,
  KM_UNIT,
  gateName,
  gateDest,
  gateWay,
} from './galaxy.js'
export const orbitOf = (s) => s.scene?.sector.orbit || 0
export { KM_AU, profile }
export { KM_LY, KM_UNIT }
export function orbitPoint(id, i) {
  const w = wayAt(stars[id], i)
  return [w[0] / KM_AU, w[1] / KM_AU, w[6] / KM_AU]
}
export function separation(au) {
  if (au === 0) return '本地'
  if (au < 0.01) return Math.round(au * KM_AU).toLocaleString('en-US') + ' km'
  return au.toFixed(au < 1 ? 3 : 2) + ' AU'
}
export function orbitalAltitude(a, i) {
  const w = wayAt(a, i)
  if (!w[2]) return null
  const centerOf=night(i)?seaAtlas(a.id,i)?.byWay.get(seaAddress(w[2], w[3]))?.center:a.bodies[bodyIndex(a,i)]
  if(!centerOf)return null
  const [x,y,z,r]=centerOf
  const center = Math.hypot(x - w[0], y - w[1], z - w[6])
  return { center, radius: r, altitude: center - r }
}
export function solarRange(a, i) {
  const w = wayAt(a, i)
  return Math.hypot(w[0], w[1], w[6]) / KM_AU
}
export function leg(id, a, b, hull = 0, inbound, drive) {
  const [x, y, z] = orbitPoint(id, a),
    [u, v, w] = orbitPoint(id, b)
  const au = inbound?.metres > 0 ? inbound.metres / (KM_AU * 1000) : Math.hypot(x - u, y - v, z - w)
  if (inbound) return { au, time: 2.6 + inbound.ticks / 5, rate: inbound.rate, inbound }
  return legAtDistance(au, hull, drive, a === b)
}
// Deep bookmarks may be in different grids with the same map origin.
// A zero-length chart chord alone cannot determine their flight time.
export function legAtDistance(au, hull = 0, drive, local = false) {
  const rate = drive?.warp ?? warpSpeed[hull] ?? warpSpeed[0]
  if (local) return { au, time: 0, rate, inbound: undefined }
  const cruise = drive?.cruise ?? referenceCruise[hull] ?? referenceCruise[0]
  const clock = crossingCurve(au, rate, cruise)
  // Include the nominal alignment allowance once. The route planner,
  // standby and capacitor forecast replace it with the actual turn time.
  if (!clock) return { au, time: 0, rate, tooClose: true }
  return { au, time: (13 + clock.ticks) / 5, rate, inbound: clock }
}
// Public freighters have a published timetable. Their route and old
// observations still use the symmetric curve, including linked gates.
export function scheduledLeg(id,a,b,hull=2,localKM=0) {
  const [x,y,z] = orbitPoint(id,a), [u,v,w] = orbitPoint(id,b)
  const au = a === b ? localKM / KM_AU : Math.hypot(x-u,y-v,z-w)
  const rate = warpSpeed[hull] ?? warpSpeed[0]
  const time = a === b && !localKM ? 0 : (28 + Math.ceil(5 * (Math.min(1.8, Math.sqrt(au)) + au / rate))) / 5
  // Spend at least 1.92 s at the equivalent mean speed on a shared
  // planetary approach. Its duration still uses the published hull speed.
  const limit = samePlanetGates(stars[id], a, b) ? Math.min(rate, au / 1.92) : rate
  return { au, time, rate: limit }
}
export const distribution = (s) =>
  s.scene.traffic || [
    (s.scene.entities || s.entities).filter((e) => e.kind === 'player').length,
    0,
    0,
    0,
    0,
  ]
export const population = (s) => distribution(s).reduce((a, b) => a + b, 0)
export function flag(s, id = s.scene.sector.id) {
  const collection = s.brief?.career.charts || []
  let a = 0,
    b = collection.length
  while (a < b) {
    const m = (a + b) >> 1
    if (collection[m] >> 5 < id) a = m + 1
    else b = m
  }
  return a < collection.length && collection[a] >> 5 === id ? collection[a] & 31 : 0
}
export const stations = (f) => [1, 2, 3, 4].filter((i) => f & (1 << (i - 1)))
export function bearingName(s, i = orbitOf(s), id = s.scene.sector.id) {
  const star = sector(id)
  if (i === -1) return '深空'
  if (!wayAt(star, i)) return '—'
  if (inDeep(i)) return reachLabel(star,i)
  if (wayAt(star, i)[5]) return stationName(id, i)
  if (gateDest(star, i) != null) return gateName(star, i)
  if (i === 4 && star.star === 5) return '吸积盘内缘'
  if (i < 5) return s.catalog?.orbits?.[i]?.name || '星港锚地'
  return bodyName(id, i)
}
export const underway = (s) => ['slip', 'cross'].includes(s.self.action)
export function nearest(s) {
  if (gateDest(stars[s.scene.sector.id], orbitOf(s)) != null)
    return s.entities.find((e) => e.kind === 'gate')
  const type = s.catalog?.orbits?.[orbitOf(s)]?.subject || 'station'
  return (
    s.entities.filter((e) => e.kind === type).sort((a, b) => a.distance - b.distance)[0] ||
    s.entities.find((e) => e.kind === 'landmark')
  )
}
export function destination(s) {
  const i = orbitOf(s),
    f = flag(s)
  if (i > 0 && i < 5 && ((1 << (i - 1)) & f) === 0) return i
  if (f === 15) return 0
  return [1, 2, 3, 4].find((n) => ((1 << (n - 1)) & f) === 0) ?? (i ? 0 : 2)
}
export function travelTo(s, send, route, toast, to, dock = false, rangeKm = 0, lane = 0) {
  const here = orbitOf(s)
  if (underway(s)) return toast('抵达后再选择新航点')
  const orbit = observation(to) && night(here)===night(to) && reachKind(here)!==11
  if(isolated(here) && !orbit)return toast('当前没有常规航道，请打开深空探测查看出口')
  const star=stars[s.scene.sector.id]
  const w = orbit && !lane ? wayAt(star,to) : star.ways[to]
  if (!w || (dock && !w[5]) || (here === to && (!dock || s.self.docked)))
    return toast('当前位置或航点已改变')
  if (dock) {
    const issue = stationIssue(s, to)
    if (issue) return toast(issue)
  }
  if (here !== to && needsCharge(s, to)) return toast('请等待电容恢复至 ' + foldCost(s, to) + ' 点')
  route.interrupt()
  if (s.self.docked && coolingBerth(s)) return toast(portWarning(s))
  if (s.self.docked && !send('undock')) return
  send(dock ? 'dock' : rangeKm ? 'arrivalOrbit' : 'transferOrbit', {
    ...(rangeKm ? { rangeKm } : {}),
    ...(rangeKm && lane ? { lane } : {}),
    mode: dock ? 'port' : '',
    origin: s.scene.sector.id + 1,
    item: here,
    value: to,
  })
}
export function shielded(s) {
  return (
    !!s.self.barrier ||
    s.entities.some(
      (e) => (e.kind === 'landmark' && e.distance <= 5) || (e.kind === 'ferry' && e.distance <= 3),
    )
  )
}

export function activity(s, i = orbitOf(s), id = s.scene.sector.id) {
  const spec = s.catalog?.orbits?.[i]
  if (i !== 4 || !spec) return spec
  const k = stars[id].star
  const danger = s.catalog.radiation[k]
  const special =
    k === 5
      ? {
          name: '吸积盘内缘',
          tag: '引力异常',
          objective: '从采能浮标采集一次喷流',
          task: '采集喷流',
        }
      : k === 6
        ? { tag: '磁极射电区', objective: '从采能浮标采集一次脉冲', task: '采集脉冲' }
        : {}
  const drain = danger.drain ? '、消耗 ' + danger.drain + ' 电容' : ''
  const body =
    '每次可获 ' +
    danger.cells +
    ' 枚晶格电池，多舰同时采集速度翻倍。' +
    danger.hazard +
    '每 ' +
    danger.period / 5 +
    ' 秒造成 ' +
    danger.damage +
    ' 损伤' +
    drain +
    '。靠近阵列 5 km、信标 3 km 或启动屏障可免伤。'
  return { ...spec, ...danger, ...special, body }
}

// These are flight orders, not an indication that a nearby object has
// accepted a docking request. The pilot can still queue a gate in flight.
// The simulation measures this clearance between the two hulls. The
// forecast is conditional on the final access check at the citadel.
export const outsideEdge = (v) => v?.kind === 'citadel' && v.gap === 1000 && !!v.edgeOutside
export function citadelRunIn(f) {
  if (outsideEdge(f)) return null
  if (!(f?.kind === 'citadel' && f.dock && Number.isFinite(f.gap))) return null
  return Math.max(0, f.gap - 1000)
}
export function arrivalPlan(flight) {
  const v = flight?.inbound
  if (!v) return ''
  if (citadelRunIn(v) === 0) return '停靠圈内 · 自动入港'
  if (v.kind === 'citadel' && v.stand > 0 && !v.dock) return '站外 ' + v.stand + ' km · 仅折航'
  if (v.kind === 'citadel' || v.port?.id) return v.dock ? '自动停靠' : '仅折航 · 留在站外'
  if (v.kind === 'station') return v.dock ? '申请停靠' : '仅折航 · 留在站外'
  if (v.kind === 'gate') return flight.gateMode ? '抵达后过门' : '留在门外'
  return ''
}
export function arrivalRange(flight) {
  const v = flight?.inbound
  if (!v || !arrivalPlan(flight)) return ''
  if (outsideEdge(v)) return '略超 1 km'
  if (v.stand && v.gap >= 10000) return (v.gap / 1000).toFixed(2) + ' km'
  return v.gap >= 10000 && v.gap % 100 === 0 ? v.gap / 1000 + ' km' : v.gap + ' m'
}

export function manifest(s) {
  const m = s.self
  if (m.action !== 'spool' && m.action !== 'cross') return null
  const a = stars[s.scene.sector.id],
    from = orbitOf(s),
    to = Number(m.target.slice(4))
  if (!wayAt(a, to) || from === to) return null
  const { au, time, rate, inbound } = leg(a.id, from, to, m.wing?.pace ?? m.class, m.inbound, m.wing ? null : s.brief?.stats?.drive)
  const phase = m.phase || 0,
    aligning = m.action === 'spool'
  const alignment = m.alignment
  const calibration = alignment && alignment.left >= 0 ? Math.max(1, alignment.left) / 5 : 2.6 * (1 - phase)
  const remaining = (time - 2.6) * (aligning ? 1 : 1 - phase) + (aligning ? calibration : 0)
  const next = s.route?.next()
  const exit = Number.isInteger(next) && gateWay(a.id, next) === to ? stars[next] : null
  const name = m.fix ? m.fix.name : bearingName(s, to)
  const { at, speed, left, fraction } = profile(au, time - 2.6, rate, aligning ? 0 : phase, inbound)
  const path = pilotTrack(s, from, to)
  const shiftM = flightSeat(m, s.id || m.id)?.shiftM
  return {
    a,
    from,
    to,
    exit,
    au,
    time,
    rate,
    phase,
    remaining,
    aligning,
    ...(path ? { path, fixAt: alongArc(path, fraction) } : {}),
    name,
    at,
    left,
    speed,
    ...(shiftM ? { shiftM } : {}),
    ...(m.wing ? { pace: m.wing.pace, group: m.wing.seats.length, rangeKm: m.inbound?.gap != null ? m.inbound.gap / 1000 : 7.8 } : {}),
    ...(m.orbitKm ? { rangeKm: m.orbitKm } : {}),
    ...(m.lane ? { lane: m.lane } : {}),
    ...(m.fix ? { fix: m.fix } : {}),
    ...(inbound ? {inbound} : {}),
    gateMode: m.gateMode,
  }
}
// Physical distance from a pilot in flight to any waypoint. Route
// measurement stays anchored to the two selected chart locations.
export function distanceDuring(route, way) {
  if (route.fixAt) {
    const { base, offset } = route.fixAt
    const w = wayAt(route.a, way)
    return (
      Math.hypot(base[0] - w[0] + offset[0], base[1] - w[1] + offset[1], base[2] - w[6] + offset[2]) /
      KM_AU
    )
  }
  if (route.to === way) return Math.max(0, route.au - route.at)
  if (route.from === way) return route.at
  const a = wayAt(route.a, route.from),
    b = wayAt(route.a, route.to),
    q = wayAt(route.a, way)
  const r = route.at / route.au
  const diff = (n) => (a[n] - q[n]) * (1 - r) + (b[n] - q[n]) * r
  return Math.hypot(diff(0), diff(1), diff(6)) / KM_AU
}
