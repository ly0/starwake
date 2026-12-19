import { inDeep, warpSpeed } from './galaxy.js'
import { flightEnvelope, KM_AU, profile, referenceCruise, timeAt } from './foldspeed.js'
import { tau, thresholdTime } from './propulsion.js'
// Draw the true local volume around a saved point, preserving the change
// from server north to chart south. No subtraction at galactic magnitudes.
import { oblique, slant } from './pilotspace.js'
import { installedYaw } from './proportions.js'
import { linkAxis } from './gateaxis.js'
import { facility } from './voyageframe.js'
import { location, relativeTo } from './lightyear.js'
import { structure } from './dimensions.js'
import { observer, distance, sum, delta } from './orbitalframe.js'
import { markWay } from './mooring.js'
import { transmitted } from './arrivalview.js'
import { liftOf } from './spatial.js'

const half = Math.PI * 0.5
export function localPin(fix, catalog) {
  const id = fix.id,
    way = markWay(fix)
  const spot = location(id, way)
  const { e: hub, offset } = facility(spot, catalog)
  const gate = hub.kind === 'gate',
    port = hub.kind === 'station'
  const halo = gate ? 2.5+(hub.rimM||0)/1000 : port ? 1 : 0
  const axis = gate ? linkAxis(id, way) : null
  const yaw = axis ? -axis.yaw : installedYaw(hub, id, way)
  const azimuth = -oblique({ gate, axis, yaw }, hub, fix)
  const tilt = axis ? half - slant({ axis }) : 1.12
  // Draw with the same 10 m published reference as the exterior view.
  const vector = (p) => [
    transmitted(p.x) - transmitted(hub.x),
    transmitted(hub.y) - transmitted(p.y),
    transmitted(liftOf(p)) - transmitted(liftOf(hub)),
  ]
  const n = vector(fix)
  const km = distance(n),
    run = Math.hypot(n[0], n[1])
  return {
    id,
    way,
    hub,
    offset,
    gate,
    port,
    halo,
    azimuth,
    tilt,
    n,
    km,
    run,
    vector,
    spot,
    fix,
    here: location(id, way, n),
    baseYaw: run ? -Math.atan2(n[1], n[0]) : 0,
    pitch: (Math.atan2(n[2], run) * 180) / Math.PI,
    bearing: run ? ((Math.atan2(n[0], -n[1]) * 180) / Math.PI + 360) % 360 : null,
  }
}
// Predict a straight launch from rest. During calibration the vessel moves
// under sublight thrust. Only the remaining chord is covered by the warp.
// A fly-by of a service sphere cannot schedule a docking or jump command.
export function flyby(from, to, s) {
  const delta = to.map((v, i) => v - from[i])
  const length = Math.hypot(...delta)
  if (length < 1e-8) return null
  const dot = from.reduce((n, v, i) => n + v * delta[i], 0)
  const u = Math.min(1, Math.max(0, -dot / (length * length)))
  const at = (q) => from.map((v, i) => v + q * delta[i])
  const point = at(u)
  const drive = s?.brief?.stats?.drive
  const hull = s?.self?.class ?? 0
  const cruise = drive?.cruise || referenceCruise[hull] || referenceCruise[0]
  const rate = drive?.warp || warpSpeed[hull] || warpSpeed[0]
  const align = thresholdTime(drive)
  const k = drive ? tau(drive) : 1.8
  const run = (t) => cruise * (t + k * Math.expm1(-t / k)) / 1000
  const entry = run(align)
  const km = length - entry
  const flight = flightEnvelope(km * 1000, rate, cruise)
  const duration = (flight?.ticks ?? 0) / 5
  const total = align + duration
  const phase = flight ? timeAt(km / KM_AU, duration, rate, (u * length - entry) / km, flight) / duration : 0
  let t = align + duration * phase
  if (u * length <= entry) {
    let lo = 0, hi = align
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2
      if (run(mid) < u * length) lo = mid
      else hi = mid
    }
    t = hi
  }
  return {
    length, u, phase, point, align, duration, total, t, flight,
    km: Math.hypot(...point),
    path: (seconds) => {
      if (seconds <= 0) return [...from]
      if (seconds >= total) return [...to]
      if (seconds <= align) return at(Math.min(1, run(seconds) / length))
      const part = profile(km / KM_AU, duration, rate, (seconds - align) / duration, flight)
      return at((entry + km * part.fraction) / length)
    },
  }
}
export function pinSeparation(a, b) {
  if (a.id === b.id && a.way === b.way) return distance(delta(a.n, b.n))
  if (a.id === b.id && (inDeep(a.way) || inDeep(b.way)) &&
      distance(delta(b.here.base, a.here.base)) < 1024) {
    // Compare private XYZ before rounding them for the chart. A position
    // one metre short of the minimum must not be offered as a legal warp.
    const offset = ({ fix, hub }) => [
      fix.x - hub.x, hub.y - fix.y, liftOf(fix) - liftOf(hub),
    ]
    const d = delta(b.here.base, a.here.base)
    return distance(sum(delta(d, offset(a)), offset(b)))
  }
  return distance(relativeTo(a.here, b.here))
}
export function silhouetteOf(site, catalog) {
  const body = structure(site.id, site.way, catalog)
  return body?.points.map((p) => sum(p, site.offset)) || []
}
export function angleOf(site, view) {
  if (view.mode === 'section') return observer(site.baseYaw, half)
  if (view.mode === 'top') return observer(0, 0)
  return observer(view.yaw ?? site.azimuth, view.tilt ?? site.tilt)
}
export function siteFrame(site, view, w, h, profile, others = []) {
  const frame = angleOf(site, view)
  const points = profile.map((p) => frame.project(p))
  const v = frame.project(site.n)
  const r = Math.max(site.halo, site.port ? 3 : site.gate ? 2.4 : 1.5)
  let l = -r,
    a = r,
    t = -r,
    b = r
  function keep([x, y]) {
    l = Math.min(l, x)
    a = Math.max(a, x)
    t = Math.min(t, y)
    b = Math.max(b, y)
  }
  for (const p of points) keep(p)
  keep(v)
  for (const p of others) keep(frame.project(p))
  const margin = w < 430 ? 24 : 52
  const k = Math.min((w - 2 * margin) / (a - l), (h - 118) / (b - t)) * (view.zoom ?? 1)
  const x = w * 0.5 - (l + a) * k * 0.5,
    y = h * 0.5 - (b + t) * k * 0.5
  function position(m) {
    const [i, j, q] = frame.project(m)
    return { x: x + k * i, y: y + k * j, z: k * q }
  }
  return {
    x,
    y,
    frame,
    points,
    k,
    box: { w, h },
    inspection: true,
    section: true,
    project: (p) => position(p.offset),
    position,
    pin: position(site.n),
    zero: position([site.n[0], site.n[1], 0]),
  }
}
