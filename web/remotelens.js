// A fixed-epoch optical projection made at the observer's real position.
// Keep all subtractions local to their own system until the last addition.
// Planets and moons have physical radii. A station or gate has a reticle
// only. Its geometry cannot be resolved at the instrument's normal scale.
import { stars, gateWay, bodyCode, gateSite } from './galaxy.js'
import { KM_LY, KM_UNIT, KM_AU } from './astrometry.js'
import { delta, sum, distance, unit, ephemeris, pointOn, dot } from './orbitalframe.js'
import { angles, fieldAt, offset, eclipse, maxCone } from './parallax.js'
import { primaryFloor } from './neighbours.js'

const catalogues = new Map()
const world = ([x, y, z]) => [x, z, y]
function registry(star) {
  if (!catalogues.has(star.id)) {
    // The corona is never a station or gate. No far markers omitted.
    if (catalogues.size >= 12) catalogues.clear()
    const f = fieldAt(star.id, 4)
    catalogues.set(star.id, { sheet: ephemeris(star), objects: f.bodies.concat(f.markers) })
  }
  return catalogues.get(star.id)
}
export function remoteField(field, primary) {
  if (!primary?.direct || !stars[primary.remote]) return null
  const a = stars[field.id],
    b = stars[primary.remote]
  const back = gateWay(b.id, a.id)
  if (back == null) return null
  const { sheet, objects } = registry(b)
  const base = [(b.x - a.x) * KM_UNIT, (b.z - a.z) * KM_UNIT, (b.y - a.y) * KM_UNIT]
  const ray = (local) => sum(base, delta(local, field.origin))
  const sun = {
    ...primary,
    key: 'sun',
    type: 'stellar',
    way: 4,
    local: [0, 0, 0],
    host: b.id,
    alias: b.name + '主星',
  }
  const items = objects.map((q) => {
    const v = ray(q.xyz),
      r = distance(v),
      n = unit(v)
    const w = b.ways[q.way],
      code = bodyCode(w)
    const name =
      q.type === 'port'
        ? q.name.split(' · ').at(-1)
        : q.type === 'gate'
          ? q.way === back
            ? '接收门'
            : q.name
          : code
    return {
      ...q,
      host: b.id,
      local: q.xyz,
      n,
      xyz: sum(base, q.xyz),
      ...angles(n),
      radius: q.radius,
      half: Math.asin(q.radius / r),
      distance: r,
      ...(q.light ? { phase: -dot(q.light, n) } : {}),
      path: q.radius ? sheet.paths[q.way - 5] : sheet.sites[q.way],
      alias: name,
      code,
    }
  })
  const byKey = new Map([sun, ...items].map((q) => [q.key, q]))
  const gate = byKey.get('w' + back)
  const discs = [
    ...field.discs.filter((q) => q.remote !== primary.remote),
    sun,
    ...items.filter((q) => q.radius),
  ]
  const all = [sun, ...items]
  for (const q of all) {
    q.shadow = eclipse(q, discs)
    q.gap = offset(q.n, sun.n)
    q.fromGate = distance(delta(q.local, gate.local))
    q.fromStar = distance(q.local)
    q.screenGap = offset(q.n, gate.n)
  }
  const ports = items.filter((q) => q.type === 'port').sort((a, b) => a.fromGate - b.fromGate)
  const bodies = items.filter((q) => q.radius)
  const gates = items.filter((q) => q.type === 'gate').sort((a, b) => a.fromGate - b.fromGate)
  const planets = bodies.filter((q) => q.type === 'planet')
  const km = gate.distance
  const site = gateSite(b, back)
  const ly = km / KM_LY
  return {
    id: b.id,
    star: b,
    back,
    byKey,
    all,
    sun,
    gate,
    ray,
    site,
    km,
    ly,
    ports,
    planets,
    bodies,
    gates,
    field: { ...field, discs },
  }
}
// The charted orbits are geometric guides on a fixed ephemeris. Project
// each sample as an independent ray, retaining perspective over the orbit.
// At t=phase the circular guide lies farthest behind its centre,
// measured along the centre sightline. This also works for lunar orbits.
export function orbitalPhase(chart, body) {
  const n = unit(chart.ray(world(body.path.center)))
  return Math.atan2(dot(n, world(body.path.b)), dot(n, world(body.path.a)))
}
export function orbitalRay(chart, body, t) {
  return unit(chart.ray(world(pointOn(body.path, t))))
}
function pair(a, b, margin) {
  const n = unit(sum(a.n, b.n))
  const half = Math.max(offset(n, a.n) + a.half, offset(n, b.n) + b.half)
  return {
    ...angles(n),
    cone: Math.min(maxCone, Math.max(primaryFloor, 2 * Math.atan(Math.tan(half) / margin))),
  }
}
export function focusPoints(chart, key, mode) {
  const target = chart.byKey.get(key) || chart.gate
  // A moon can occult a gate orbiting its primary. A section then
  // follows the actual foreground disc, without reassigning the orbit.
  // Local-system foregrounds are outside this remote coordinate frame.
  const occultor = !target.radius && target.shadow?.disc
  const parent =
    occultor && chart.byKey.get(occultor.key) === occultor
      ? occultor
      : chart.byKey.get(target.parent)
  if (mode === 'pair') return [chart.sun, chart.gate]
  if (mode === 'region') return [chart.sun, target === chart.sun ? chart.gate : target]
  if (mode === 'disc') return [target.radius ? target : parent || chart.sun]
  if (mode === 'host')
    return [parent || (target === chart.gate ? chart.ports[0] : chart.gate), target]
  if (mode === 'local') return [chart.gate, target === chart.gate ? chart.ports[0] : target]
  return [target]
}
export function remotePose(chart, key, mode = 'pair') {
  const [a, b] = focusPoints(chart, key, mode)
  if (mode === 'region') {
    const radius = Math.max(...chart.all.map((q) => q.gap + q.half))
    return { yaw: a.yaw, pitch: a.pitch, cone: 2 * Math.atan(Math.tan(radius) / 0.708) }
  }
  if (mode === 'disc') {
    const sphere = a.radius ? a : chart.byKey.get(a.parent)
    if (sphere?.radius)
      return {
        yaw: sphere.yaw,
        pitch: sphere.pitch,
        cone: Math.max(primaryFloor, 2 * Math.atan(Math.tan(sphere.half) / 0.59)),
      }
    return pair(chart.gate, chart.sun, 0.58)
  }
  return pair(a, b, 0.56)
}
// Optical separation in the tangent plane and depth are different from
// the geocentric distance. The invariant 3-D measurement uses local km.
export function baseline(chart, a, b) {
  const deltaKm = delta(b.local, a.local),
    km = distance(deltaKm)
  const depth = dot(a.n, deltaKm)
  const transverse = distance(deltaKm.map((x, i) => x - depth * a.n[i]))
  const gap = Math.atan2(transverse, a.distance + depth)
  return { km, depth, transverse, gap, au: km / KM_AU, fromGate: a === chart.gate }
}
