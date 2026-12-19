// Intersections along a ray from a docked telescope. All positions are
// relative to the station. Resolve the front surface in km, never the
// centre of the parent or the near-wall coordinate of the launch tunnel.
import { companionWay } from './orbitaddress.js'
import { angles, heading, offset, radians, eclipse } from './parallax.js'
import { direction } from './firmament.js'
import { ringPole, ringSeed, ringDepth } from './annuli.js'
import { dustBands } from './ringlight.js'
import { stars, groups, KM_LY } from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
// There is no distance to an empty patch of sky. Rings are thin, so
// report the first material band crossed even if the disk shows through.
export function intercept(ray, discs, id) {
  let first = null
  for (const q of discs) {
    const cosine = dot(ray, q.n)
    const bands = dustBands(q, true)
    if (cosine <= 0 && !bands) continue
    const along = q.distance * cosine
    const foot = ray.map((v, i) => v * along - q.n[i] * q.distance)
    const rr = dot(foot, foot)
    const r = q.radius
    if (along > 0 && rr <= r * r) {
      const km = along - Math.sqrt(r * r - rr)
      if (km > 0 && (!first || km < first.km)) first = { q, km, ring: false }
    }
    if (!bands) continue
    const system = q.host ?? id
    const pole = ringPole(system, q.way)
    const den = dot(pole, ray)
    if (Math.abs(den) < 1e-6) continue
    const t = -dot(foot, pole) / den
    const km = along + t
    if (km <= 0 || (first && km >= first.km)) continue
    const ratio = Math.sqrt(rr + t * t) / r
    const tau = ringDepth(ringSeed(system, q.way, q.terrain), bands, ratio)
    if (tau > 0.0001)
      first = { q, km, ring: true, through: Math.exp(-tau / Math.max(0.009, Math.abs(den))) }
  }
  return first
}

export function measureGlass(site, field, discs, ray) {
  const { id, way, nearest } = site
  const { exit } = nearest
  const { yaw, pitch } = angles(ray)
  const hit = intercept(ray, discs, id)
  const portal = field.byKey.get('w' + nearest.way)
  const second = companionWay(stars[id], way)
  const neighbour = second == null ? null : field.byKey.get('w' + second)
  const other = direction(id, exit, field.origin)
  const remote = {
    n: [other.x, other.y, other.z],
    distance: other.distance * KM_LY,
    radius: 0,
    half: 0,
  }
  const cover = eclipse(remote, field.discs)
  function delta(n) {
    return (offset(ray, n) / radians).toFixed(1) + '°'
  }
  const q = hit?.q
  const primary = q?.type === 'star'
  const tag = !hit
    ? '空域'
    : hit.ring
      ? '星环'
      : primary
        ? q.spectral === 5
          ? '暗影边界'
          : '光球'
        : [1, 6].includes(q.terrain)
          ? '云顶'
          : '表面'
  const target = stars[exit]
  return {
    id,
    way,
    ray,
    station: site.station,
    exit,
    group: groups[target.group].name,
    heading: heading(yaw),
    elevation: (pitch / radians).toFixed(2) + '°',
    target: q?.name,
    tag,
    hit,
    range: hit ? separation(hit.km / KM_AU) : null,
    neighbour: neighbour && {
      key: neighbour.key,
      way: second,
      name: neighbour.name.split(' · ').at(-1),
      range: separation(neighbour.distance / KM_AU),
      angle: delta(neighbour.n),
      blocked: neighbour.shadow?.disc.name,
    },
    gate: {
      key: portal.key,
      way: portal.way,
      name: nearest.name + '门',
      range: separation(portal.distance / KM_AU),
      angle: delta(portal.n),
      blocked: portal.shadow?.disc.name,
    },
    star: {
      name: target.name + '主星',
      range: other.distance.toFixed(4) + ' 光年',
      angle: delta(remote.n),
      blocked: cover?.disc.name,
    },
  }
}
