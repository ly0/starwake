// A remote hop is a public leg, never a reading to a local ship or
// a private pin. Use the same distance-time curve as the pilot; only
// advance while new server frames arrive. Never assert an early landing.
import { capsuleClass } from './capspec.js'
import { stars, edgeLength, groups, regions, inDeep, gateDest } from './galaxy.js'
import { leg, separation, bearingName, manifest, distanceDuring, orbitOf } from './astrometry.js'
import { profile, crossingCurve } from './foldspeed.js'

// Headings already carry the system. Keep the body and satellite numbers,
// the name of a facility, and (at a gate) the far end of the link.
export function bearingLabel(s, id, way) {
  const name = stars[id]?.name
  if (!name) return '离线'
  const label = bearingName(s, way, id)
  return label.startsWith(name + ' ') ? label.slice(name.length + 1).replace(/^·\s*/, '') : label
}
export function rosterBeacon(id, way) {
  const star = stars[id],
    w = star?.ways[way]
  if (!w) return 'orbit'
  if (w[5]) return 'station'
  if (gateDest(star, way) != null) return 'gate'
  if (w[2]) return 'planet'
  return 'orbit'
}

export function formationLeg(s, member) {
  const trip = member?.moving && member.leg,
    id = member?.sector
  if (!trip) return null
  const { from, to, elapsed, frames } = trip
  const star = stars[id]
  if (
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    !Number.isInteger(trip.class) ||
    trip.class < 0 ||
    trip.class >= (s.catalog?.hulls?.length ?? capsuleClass) ||
    !star?.ways[from] ||
    !star.ways[to] ||
    from === to ||
    !Number.isInteger(elapsed) ||
    elapsed < 0 ||
    !Number.isSafeInteger(frames) ||
    frames <= 0 ||
    elapsed > frames
  )
    return null
  const pace = trip.pace ?? trip.class
  if (!Number.isInteger(pace) || pace < 0 || pace >= (s.catalog?.hulls?.length ?? capsuleClass)) return null
  const nominal = leg(id,from,to,pace)
  const {au} = nominal
  const inbound = trip.clock ? crossingCurve(au,trip.clock.rate,trip.clock.cruise) : nominal.inbound
  if (!inbound || inbound.ticks !== frames) return null
  const rate = inbound.rate
  const since = Math.max(0, (s.scene?.frame ?? 0) - (s.fleetFrame ?? 0))
  const at = Math.min(frames, elapsed + Math.min(8, since))
  const now = profile(au, frames * 0.2, rate, at / frames,inbound)
  const text = star.name + ' · ' + bearingLabel(s, id, from) + ' → ' + bearingLabel(s, id, to)
  const waiting = since > 9 || at >= frames
  return {
    id,
    from,
    to,
    at,
    frames,
    au,
    text,
    waiting,
    inbound,
    fraction: now.fraction,
    speed: now.speed,
    left: now.left,
    seconds: (frames - at) * 0.2,
    range: separation(au),
    remaining: separation(now.left),
    hull: trip.class,
    ...(trip.pace == null ? {} : { pace }),
  }
}

export function formationRange(s, member) {
  const from = stars[s.scene.sector.id],
    to = stars[member.sector]
  if (!from || !to) return { label: '暂时离线', value: '—' }
  if (from !== to) {
    const relation = from.region !== to.region ? '跨星域' : from.group !== to.group ? '跨星座' : '同星座'
    const group = groups[to.group].name
    return {
      label: relation + ' · 主星直距',
      value: edgeLength(from, to).toFixed(4) + ' 光年',
      tip: regions[to.region].name + ' / ' + group + ' · 两颗主星的空间直距。实际航线取决于所选星门。',
    }
  }
  const a = orbitOf(s),
    b = member.orbit ?? 0
  if (!to.ways[b]) return { label: '同一星系', value: '位置未公开' }
  const route = s.self?.action === 'cross' ? manifest(s) : null
  if (route)
    return {
      label: '本舰至航点',
      value: separation(distanceDuring(route, b)),
      tip: '本舰在途位置与队友所在航区的固定航标之间的直距。',
    }
  if (a === b) return { label: '同一星系', value: '更新中' }
  return {
    label: inDeep(a) ? '深空至航点' : '航点间距',
    value: separation(leg(from.id, a, b).au),
    tip: '两个航区的参考航标之间的直距。抵达同一航区后改用两舰之间的实际距离。',
  }
}
