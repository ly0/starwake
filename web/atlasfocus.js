// Orthographic camera shared by the stellar chart and the system under
// the cursor. Keep km offsets relative to one primary until projection.
// A 1 m step must still be resolvable on the far side of the galaxy.
import {
  inDeep,
  wayAt,
  stars,
  gateDest,
  gateType,
  gateWay,
  bodyCode,
  portList,
  stationName,
  orbitalCode,
} from './galaxy.js'
import { leg, KM_UNIT, KM_AU, KM_LY } from './astrometry.js'
import { ephemeris, waypoint, sum, distance, delta } from './orbitalframe.js'
import { facility } from './voyageframe.js'
import { location, placeName, formatLength } from './lightyear.js'
import { objectScale } from './proportions.js'
import { arrivalWay } from './destination.js'

export const outerLimit = 116
export const firstDetail = 86
export const atlasLevels = {
  disc: '星系',
  family: '行星系',
  local: '近轨',
  site: '航区',
  model: '设施',
}
export function solarGuide(id, from, origin, route, arrival) {
  const a = stars[id]
  const i = route.indexOf(id)
  // On an out-and-back route the current system occurs twice. Only
  // calculate from an inbound gate at a later stage of the same plan.
  const anchor = id === from ? origin : i < 0 ? 0 : gateWay(id, i === 0 ? from : route[i - 1])
  const outbound = id === from ? route[0] : i < 0 ? null : route[i + 1]
  const direct = outbound != null ? gateWay(id, outbound) : undefined
  const dock = arrivalWay(arrival)
  const end = (route.length ? route.at(-1) : from) === id && wayAt(a, dock) ? dock : undefined
  const choices = gateDest(a, anchor) == null ? a.gates : portList(id)
  const nearest = choices.reduce((u, v) => (leg(id, anchor, u).au <= leg(id, anchor, v).au ? u : v))
  return {
    anchor,
    way: direct ?? end ?? nearest,
    planned: direct != null || end != null,
    known: id === from || i >= 0,
  }
}

export const atlasName = (a, i) => {
  if (inDeep(i)) return '深空坐标'
  const w = a.ways[i],
    exit = gateDest(a, i)
  if (exit != null) return stars[exit].name + '门'
  if (w[5]) return bodyCode(w) + ' ' + stationName(a.id, i).split(' · ').at(-1)
  if (i < 5) return orbitalCode(a, i)
  return placeName(a.id, i)
}
export function solarModel(a) {
  const orbits = ephemeris(a)
  const points = a.ways.map(waypoint)
  const family = Array.from({ length: a.planets }, (_, j) => {
    const members = a.ways.flatMap((p, i) => (p[2] === j + 1 ? [i] : []))
    const r = Math.max(
      a.bodies[j][3],
      ...members.map((i) => distance(delta(orbits.bodies[j], points[i]))),
    )
    return { members, center: orbits.bodies[j], radius: r }
  })
  const order = [...a.gates, ...portList(a.id)]
  for (const set of family) for (const i of set.members) if (!order.includes(i)) order.push(i)
  for (let i = 0; i < a.ways.length; i++) if (!order.includes(i)) order.push(i)
  const radius = Math.max(...points.map(distance), ...orbits.bodies.map(distance))
  return { star: a, orbits, points, family, order, radius }
}

export function solarPoint(system, i) {
  return inDeep(i) ? waypoint(wayAt(system.star, i)) : system.points[i]
}

export function framesFor(system, i, catalog) {
  const { star: a, radius, family, orbits } = system
  const p = solarPoint(system, i),
    ref = orbits.sites[i],
    w = a.ways[i],
    peer = gateDest(a, i)
  const frames = [{ kind: 'disc', center: [0, 0, 0], span: radius * 2.28 }]
  if (inDeep(i)) return [...frames, { kind: 'site', center: p, span: 100 }]
  const { focus, e } = facility(location(a.id, i), catalog)
  const model = sum(focus.base, focus.offset)
  const size = objectScale(e, peer == null ? e.style : gateType(a, stars[peer]))
  if (ref) {
    const parent = family[w[2] - 1],
      r = a.bodies[ref.host][3]
    const span = Math.max(r * 2.65, ref.radius * 2.57)
    if (parent.radius * 2.35 > span * 1.48)
      frames.push({ kind: 'family', center: parent.center, span: parent.radius * 2.35 })
    // Orbiting sub-stations can be attached to a moon. Always use the
    // local body from the ephemeris instead of re-using the planet.
    frames.push({ kind: 'local', center: ref.center, span })
  }
  // A free-floating gate has no planet. Skip fictitious orbital shells.
  frames.push({ kind: 'site', center: p, span: Math.max(37, size * 13.6) })
  frames.push({
    kind: 'model',
    center: model,
    span: size * (e.kind === 'landmark' ? (e.variant === 1 ? 11.2 : 6.1) : 3.7),
  })
  return frames
}
export function chooseFrame(frames, span) {
  let best = 0
  for (let i = 1; i < frames.length; i++) {
    if (span > Math.sqrt(frames[i - 1].span * frames[i].span)) break
    best = i
  }
  return best
}

export function safeFrame(w, h) {
  const slim = w < 540
  const top = h < 300 ? 30 : slim ? 42 : 54
  const bottom = h < 300 ? 54 : slim ? 82 : 80
  const right = w < 440 ? 29 : 41
  const width = Math.max(90, w - right - (slim ? 26 : 52)),
    height = Math.max(86, h - top - bottom)
  return {
    w,
    h,
    min: Math.min(width, height),
    cx: (w - right) * 0.5,
    cy: (h + top - bottom) * 0.5,
    top,
    bottom,
    right,
    width,
    height,
  }
}
export function atlasView(box, frame, shot) {
  const [x, y] = frame.project(shot.center)
  const k = (box.min * KM_UNIT) / shot.span
  return [
    x / KM_UNIT + (box.w * 0.5 - box.cx) / k,
    y / KM_UNIT + (box.h * 0.5 - (shot.cy ?? box.cy)) / k,
    k,
  ]
}

export function solarScreen(view, frame, origin) {
  const { width: w, height: h, k: zoom } = view
  const k = zoom / KM_UNIT,
    box = safeFrame(w, h)
  const [ox, oy] = view.project(...origin)
  const local = (p) => {
    const [u, v, z] = frame.project(p)
    return { x: ox + u * k, y: oy + v * k, z: z * k }
  }
  return {
    k,
    box,
    frame,
    ox,
    oy,
    span: box.min / k,
    local,
    project: (q) => local(sum(q.base, q.offset)),
  }
}

// Keep the chosen 3D pivot on the same pixel when changing the camera
// orientation. Offsets remain small even on a sub-kilometre detail view.
export function rotatedCamera(view, pivot, old, next) {
  const [dx, dy] = delta(next.project(pivot), old.project(pivot))
  return [view.x + dx / KM_UNIT, view.y + dy / KM_UNIT, view.k]
}
export function scaleRule(px, w) {
  const span = Math.max(40, Math.min(107, w * 0.17)) / px
  const unit = span >= KM_LY * 0.02 ? KM_LY : span > KM_AU * 0.02 ? KM_AU : span < 1 ? 0.001 : 1
  const u = span / unit
  const digit = 10 ** Math.floor(Math.log10(u))
  const size = digit * (u >= 5 * digit ? 5 : u >= 2 * digit ? 2 : 1) * unit
  return { length: px * size, text: formatLength(size), km: size }
}

// The distance between two endpoints remains three-dimensional. Fit the
// projected chord to the free rectangle. Retain some context even when
// a near-radial transfer foreshortens to one point.
export function chartCeiling(box) {
  if (box.h <= 300) return box.w <= 504 ? 86 : 98
  return box.w <= 504 ? 91 : box.w <= 650 ? 131 : 140
}
export function atlasChord(system, from, to, frame, box) {
  const a = solarPoint(system, from),
    b = solarPoint(system, to)
  const v = delta(b, a),
    km = distance(v)
  if (!km) return null
  const [u, w] = frame.project(v)
  const center = sum(a, b).map((n) => n * 0.5)
  // Leave actual room for the top-left distance readout and the bottom
  // helm. With a shallow chord, translate the midpoint rather than
  // shrinking the line or displacing either endpoint independently.
  const small = box.w <= 504
  const short = box.h <= 300
  // Leave room for the curved approach above the chord at peak zoom.
  const ceiling = chartCeiling(box)+2
  const floor =
    box.h - (short ? (small ? 88 : 69) : small ? 97 : Math.min(140, Math.max(80, box.h * 0.18)))
  const room = Math.max(14, floor - ceiling)
  const field = Math.max(
    54,
    Math.min(box.width / (small ? 1.45 : 1.39), box.w - (small ? 97 : 134)),
  )
  const span = Math.max((Math.abs(u) * box.min) / field, (Math.abs(w) * box.min) / room, km * 0.09)
  const dy = (Math.abs(w) * box.min) / (2 * span)
  const cy = Math.max(ceiling + dy, Math.min(box.cy, floor - dy))
  return {
    kind: 'chord',
    center,
    cy,
    span,
    km,
    visible: Math.hypot(u, w),
  }
}
