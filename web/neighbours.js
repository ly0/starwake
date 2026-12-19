// A gate belongs to one local chart. The star it points to is independently
// positioned in the galactic catalogue. Subtract the chart coordinates
// before converting to km, then subtract the observing point in double.
import {
  stars,
  gateWay,
  starTints,
  starKinds,
  groups,
  regions,
  portList,
  gateType,
  passages,
} from './galaxy.js'
import { KM_LY, KM_UNIT, KM_AU, separation } from './astrometry.js'
import { signedLength } from './sensors.js'
import { direction } from './firmament.js'
import {
  offset,
  eclipse,
  fieldAt,
  stellarRadius,
  maxCone,
  radians,
  angles,
  framing,
} from './parallax.js'

// This independent angular floor is only used when tracking remote stars.
// A narrower field would lose subpixel accuracy in a camera rotation.
export const primaryFloor = 6e-13
const ray = (d) => [d.x, d.y, d.z]
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const lightYears = (n, digits = 3) => (n / KM_LY).toFixed(digits) + ' ly'
export function primary(field, to) {
  const { id, origin } = field
  const a = stars[id],
    b = stars[to]
  const d = direction(id, to, origin)
  if (!d) return null
  const central = direction(id, to),
    n = ray(d)
  const base = ray(central)
  const xyz = [(b.x - a.x) * KM_UNIT, (b.z - a.z) * KM_UNIT, (b.y - a.y) * KM_UNIT]
  const distance = d.distance * KM_LY
  const radius = stellarRadius[b.star],
    half = Math.asin(radius / distance)
  const span = Math.hypot(...origin),
    stellar = central.distance * KM_LY
  const dot = base[0] * origin[0] + base[1] * origin[1] + base[2] * origin[2]
  // Rationalise the difference for short baselines at interstellar distances.
  const change = (span * span - 2 * dot * stellar) / (distance + stellar)
  const exit = gateWay(id, to)
  const direct = exit != null
  const gate = direct ? field.byKey.get('w' + exit) : null
  const grade = direct ? passages[gateType(a, b)] : '需中转'
  const key = 'r' + to
  const q = {
    key,
    type: 'stellar',
    remote: to,
    way: exit,
    xyz,
    n,
    yaw: d.yaw,
    pitch: d.latitude,
    name: b.name + '主星',
    kind: starKinds[b.star],
    tint: starTints[b.star],
    spectral: b.star,
    region: regions[b.region].name,
    group: groups[b.group].name,
    radius,
    half,
    distance,
    stellar,
    span,
    base,
    change,
    turn: offset(base, n),
    gate,
    direct,
    grade,
    gap: gate ? offset(n, gate.n) : null,
    fit: {
      yaw: d.yaw,
      pitch: d.latitude,
      cone: clamp(
        2 * Math.atan(Math.tan(half) / (b.star === 5 ? 0.205 : b.star === 6 ? 0.17 : 0.54)),
        primaryFloor,
        maxCone,
      ),
    },
  }
  q.shadow = eclipse(q, field.discs)
  q.dark = q.shadow?.full ? q.shadow.disc : null
  return q
}

export function neighbourField(field, extra) {
  const a = stars[field.id]
  const list =
    extra != null && extra !== field.id && stars[extra] && !a.links.includes(extra)
      ? [extra, ...a.links]
      : a.links
  const far = list.map((n) => primary(field, n))
  const byKey = new Map(field.byKey)
  const suns = new Map()
  for (const q of far) {
    byKey.set(q.key, q)
    suns.set(q.remote, q)
  }
  return {
    ...field,
    far,
    suns,
    byKey,
    all: [...field.all, ...far],
    discs: [...field.discs, ...far],
  }
}

export function alternative(field, remote) {
  const a = stars[field.id]
  const candidates = new Set([...portList(a.id), ...a.gates, ...a.ways.map((_, i) => i)])
  for (const i of candidates) {
    if (i === field.way) continue
    const q = primary(fieldAt(a.id, i), remote)
    if (!q.shadow) return i
  }
}

export function primaryView(field, q, anchor) {
  if (anchor && anchor !== q) return framing(field, q, anchor)
  if (q.dark) return framing(field, q)
  if (q.gate && q.gap < 110 * radians) {
    const pose = framing(field, q, q.gate)
    if (pose.cone > 0 && pose.cone < maxCone) return pose
  }
  // A remote primary is normally sub-pixel. Show its position on the sky
  // before tracking the true angular disk in the magnifier.
  return { yaw: q.yaw, pitch: q.pitch, cone: 38 * radians }
}
export function stellarPair(field, q, compare) {
  if (!compare)
    return {
      base: q.base,
      span: q.span,
      change: q.change,
      turn: q.turn,
      half: Math.asin(q.radius / q.stellar),
      shadow: false,
      along: q.stellar,
    }
  const other = primary(compare, q.remote)
  const [x, y, z] = field.origin.map((v, i) => v - compare.origin[i])
  const [a, b, c] = other.n
  const span = Math.hypot(x, y, z)
  const longitudinal = x * a + y * b + z * c
  const transverse = Math.hypot(y * c - z * b, z * a - x * c, x * b - y * a)
  const change = (span * span - 2 * other.distance * longitudinal) / (q.distance + other.distance)
  const turn = Math.atan2(transverse, other.distance - longitudinal)
  return {
    base: other.n,
    span,
    turn,
    change,
    half: other.half,
    shadow: other.shadow?.full,
    along: other.distance,
  }
}
export function parallaxView(q, pair = q) {
  const n = q.n.map((v, i) => v + pair.base[i])
  const cone = clamp(Math.max(q.half * 6, pair.turn * 1.91), primaryFloor, maxCone)
  return { ...angles(n), cone }
}
export function baselineReadout(q) {
  const d = Math.abs(q.change)
  const delta =
    d < 1000
      ? signedLength(q.change)
      : (q.change < 0 ? '−' : '+') +
        (d > 0.01 * KM_AU ? (d / KM_AU).toFixed(4) + ' AU' : separation(d / KM_AU))
  const span = q.span < 1000 ? signedLength(q.span).replace(/^\+/, '') : separation(q.span / KM_AU)
  return { span, delta }
}
