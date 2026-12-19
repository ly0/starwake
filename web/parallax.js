import {night,seaAtlas,seaAddress,seaName,reachKind,lunarHost} from './reach.js'
import { hostWay } from './orbitaddress.js'
// Local optical bearings. Chart positions are km at a fixed epoch. In the
// camera frame, chart +X is east, -Y is north and +Z is the zenith.
import {
  wayAt,
  surveyChart,
  bodyName,
  starKinds,
  gateDest,
  gateName,
  stationName,
  pigments,
  starTints,
  surfaces,
} from './galaxy.js'
export const radians = Math.PI / 180
// Effective radii of our central emitters. A binary is unresolved. For
// a dark primary we draw the central shadow at an adopted scale.
export const stellarRadius = [695700, 1120000, 3100000, 7300, 670000, 50, 18]
export const maxCone = 167 * radians,
  minCone = 8e-11,
  standardCone = Math.PI / 3
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const size = (a) => Math.hypot(a[0], a[1], a[2])
const unit = (a) => {
  const d = size(a)
  return a.map((x) => x / d)
}
const clamp = (a, b, x) => Math.max(a, Math.min(b, x))
const point = (w) => [w[0], w[6], w[1]]
const place = (b) => [b[0], b[2], b[1]]
export const offset = (a, b) => Math.atan2(size(cross(a, b)), dot(a, b))
export function angles(n) {
  return { yaw: Math.atan2(n[0], -n[2]), pitch: Math.atan2(n[1], Math.hypot(n[0], n[2])) }
}
export function heading(yaw) {
  return ((((Math.round((yaw / radians) * 100) % 36000) + 36000) % 36000) / 100).toFixed(2) + '°'
}
export function angle(angle) {
  const d = Math.abs(angle / radians)
  if (d >= 1) return d.toFixed(2) + '°'
  if (d >= 1 / 60) return (d * 60).toFixed(2) + '′'
  if (d >= 1 / 3600) return (d * 3600).toFixed(2) + '″'
  if (d >= 1 / 3600000) return (d * 3600000).toFixed(2) + ' mas'
  if (d > 0 && d < 0.1 / 3600000000) return (d * 3600000000000).toFixed(1) + ' nas'
  return (d * 3600000000).toFixed(1) + ' μas'
}
// A dot/cos comparison rounds to 1 on both sides for distant small
// spheres. The chord remains measurable even at nanoradian separations.
// q is a unit camera ray, d is a disk in the same basis.
export function coversRay(d, q) {
  const x = q.x - d.n[0],
    y = q.y - d.n[1],
    z = q.z - d.n[2]
  return x * x + y * y + z * z < 4 * Math.sin(d.half / 2) ** 2
}
// Determine true centre-line interception separately from the silhouettes.
// Even a small transit across a disk can hide the centroid while leaving a rim.
export function eclipse(target, discs) {
  let block = null,
    partial = null,
    closest = Infinity
  for (const b of discs) {
    if (b === target || b.distance >= target.distance) continue
    if (dot(b.n, target.n) <= 0 && b.half + target.half < Math.PI / 2) continue
    const gap = offset(b.n, target.n)
    if (gap >= b.half + target.half) continue
    if (gap >= b.half) {
      partial ??= b
      continue
    }
    const m = Math.sin(gap) * b.distance
    const front = b.distance * Math.cos(gap) - Math.sqrt(Math.max(0, b.radius * b.radius - m * m))
    if (front >= target.distance - target.radius || front >= closest) continue
    closest = front
    block = { disc: b, full: gap + target.half <= b.half, center: true }
  }
  return block || (partial ? { disc: partial, full: false, center: false } : null)
}
function relative(origin, xyz, radius, record) {
  const v = sub(xyz, origin),
    distance = size(v)
  if (distance <= radius) throw Error('观测位置位于天体内部')
  const n = v.map((x) => x / distance)
  return { ...record, xyz, n, ...angles(n), distance, radius, half: Math.asin(radius / distance) }
}
// Disk area in a centred, rectilinear camera under parallel illumination.
// Each annulus spans equal sensor area; the visible normal rotates through
// asin(sin(gamma)/sin(half)) - gamma, not the orthographic approximation.
export function illuminated(half, cosine) {
  const c = clamp(-1, 1, cosine),
    s = Math.sqrt(Math.max(0, 1 - c * c))
  if (half < 0.00005) return 0.5 * (1 + c)
  if (c >= Math.cos(half)) return 1
  if (c <= -Math.cos(half)) return 0
  const rings = 512,
    tan = Math.tan(half),
    scale = 1 / Math.sin(half)
  let total = 0
  for (let i = 0; i < rings; i++) {
    const gamma = Math.atan(tan * Math.sqrt((i + 0.5) / rings))
    const normal = Math.asin(Math.min(1, Math.sin(gamma) * scale)) - gamma
    total += Math.acos(clamp(-1, 1, -c / (s * Math.tan(normal))))
  }
  return total / (rings * Math.PI)
}
export function fieldAt(id, way, viewpoint, historical = false) {
  const a = surveyChart(id, historical),
    origin = viewpoint || point(wayAt(a, way))
  const under=seaAtlas(id,way)
  const light = relative(origin, [0, 0, 0], stellarRadius[a.star], {
    key: 'sun',
    way: 4,
    name: (under?seaName(under.realm):a.name) + '主星',
    kind: starKinds[a.star],
    type: 'star',
    tint: starTints[a.star],
    spectral: a.star,
  })
  const bodies = (under?under.atlas:a.bodies).map((entry, index) => {
    const b=under?entry.center:entry
    const i = under?entry.way:index + 5,
      w = wayAt(a, i),
      terrain = w[4],
      xyz = place(b)
    const disc = relative(origin, xyz, b[3], {
      key: 'b' + i,
      way: i,
      name: bodyName(id, i),
      kind: (under&&entry.kind===9?'破碎':surfaces[terrain]) + (w[3] ? '卫星' : '行星'),
      type: w[3] ? 'moon' : 'planet',
      tint: pigments[terrain],
      terrain,
      parent: w[3] ? 'b' + (under?seaAddress(w[2]):w[2] + 4) : 'sun',
      fractured:!!under&&entry.kind===9,
      light: unit(xyz).map((x) => -x),
    })
    disc.phase = clamp(-1, 1, -dot(disc.light, disc.n))
    return disc
  })
  const discs = [light, ...bodies]
  const markers = []
  if(!night(way))a.ways.forEach((w, i) => {
    if (i === way || (viewpoint && w[0] === origin[0] && w[1] === origin[2] && w[6] === origin[1]))
      return
    const gate = gateDest(a, i) != null
    if (!gate && !w[5]) return
    markers.push(
      relative(origin, point(w), 0, {
        key: 'w' + i,
        way: i,
        name: gate ? gateName(a, i) : stationName(id, i),
        kind: gate ? '星门' : '空间站',
        type: gate ? 'gate' : 'port',
        tint: gate ? '#5edfc5' : '#ffcd7d',
        parent: w[2] ? 'b' + hostWay(a, i) : null,
      }),
    )
  })
  const all = [...discs, ...markers]
  for (const object of all) object.shadow = eclipse(object, discs)
  const byKey = new Map(all.map((q) => [q.key, q]))
  const w = wayAt(a, way)
  let home = w[2] ? 'b' + (under?(reachKind(way)===21?seaAddress(w[2]):way):hostWay(a,way)) : 'sun'
  if(reachKind(way)===12&&bodies.length)home=bodies.reduce((a,b)=>a.half>b.half?a:b).key
  if (reachKind(way) === 20 && !under) home = 'b' + lunarHost(a, way)
  if(!byKey.has(home))home='sun'
  return { id, way, origin, light, bodies, discs, markers, all, byKey, home, historical }
}
export function framing(field, target, anchor = null) {
  // An unresolved instrument marker can share the view with its host.
  // When an intervening body covers it, fitting that body explains why.
  const pair = anchor && anchor !== target
  const ref = pair ? anchor : target.shadow?.disc || field.byKey.get(target.parent)
  let aim = target.n
  let r = target.half
  if ((pair || r === 0 || target.shadow?.full) && ref) {
    const d = offset(ref.n, target.n)
    if (d <= ref.half - r || (!pair && target.shadow?.full)) {
      aim = ref.n
      r = ref.half
    } else if (d > r - ref.half && d + ref.half + r < maxCone) {
      const lead = 0.5 * (d + ref.half - r)
      aim = unit(target.n.map((v, i) => v * Math.sin(d - lead) + ref.n[i] * Math.sin(lead)))
      r = (d + ref.half + r) / 2
    }
  }
  return {
    ...angles(aim),
    cone: r > 0 ? clamp(minCone, maxCone, 2 * Math.atan(Math.tan(r) / 0.63)) : standardCone,
  }
}
export function lens(yaw, pitch, cone, width, height) {
  const c = Math.cos(pitch),
    t = Math.sin(pitch),
    a = Math.cos(yaw),
    b = Math.sin(yaw)
  const f = [b * c, t, -a * c],
    r = [a, 0, b],
    u = [-b * t, c, a * t]
  const focal = Math.min(width, height) / (2 * Math.tan(cone * 0.5))
  const local = (n) => [dot(r, n), dot(u, n), dot(f, n)]
  function project(n) {
    const [x, y, z] = local(n)
    return z > 1e-13
      ? { x: width * 0.5 + (focal * x) / z, y: height * 0.5 - (focal * y) / z }
      : null
  }
  function unproject(x, y) {
    return unit(
      f.map((q, k) => q + ((x - width * 0.5) / focal) * r[k] + ((height * 0.5 - y) / focal) * u[k]),
    )
  }
  return { f, r, u, yaw, pitch, cone, width, height, focal, local, project, unproject }
}
