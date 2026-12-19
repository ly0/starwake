import { hostWay } from './orbitaddress.js'
// Relate a point on the visible surface to its actual family of
// waypoints. A gate is listed only for its catalogued host. Never use
// the nearest planet to invent a connection to a deep-space gate.
import { wayAt, stars, gateDest, bodyCode } from './galaxy.js'
import { leg, KM_AU, separation } from './astrometry.js'

export const kilometre = (km) => Math.round(km).toLocaleString('en-US') + ' km'
export const span = (km) => (km > KM_AU * 0.1 ? separation(km / KM_AU) : kilometre(km))

export function family(id, from, body, hull = 0) {
  const a = stars[id],
    home = wayAt(a, body)
  if (!home || body < 5 || body >= a.gates[0] || !wayAt(a, from)) return []
  const rows = []
  for (const [way, w] of a.ways.entries()) {
    if (w[2] !== home[2]) continue
    const exit = gateDest(a, way)
    const kind = exit != null ? 'gate' : w[5] ? 'station' : way < 5 ? 'beacon' : 'landmark'
    const site = hostWay(a, way)
    const here = from === way
    const { au, time } = leg(id, from, way, hull)
    const direct = site === body
    const grade =
      Number(!direct) * 10 + Number(!here) * 3 + Number(!['gate', 'station'].includes(kind))
    rows.push({
      way,
      site,
      kind,
      exit,
      code: bodyCode(w),
      here,
      direct,
      grade,
      distance: au * KM_AU,
      time,
    })
  }
  return rows.sort((a, b) => a.grade - b.grade || a.distance - b.distance || a.way - b.way)
}

// Prefer the opposite side when the cursor is near an edge.
export function attach(x, y, w, h, width, height, gap) {
  let left = x + gap
  if (left + w + 8 > width) left = x - gap - w
  const top = y - Math.min(44, h * 0.32)
  return [Math.max(6, Math.min(width - w - 6, left)), Math.max(6, Math.min(height - h - 6, top))]
}
