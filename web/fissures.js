// A fissure is a fixed patch of open melt. Only the blast phase evolves.
// Each client samples the same bed, gravity and chart clock.
import { basis, dot3, offsetPoint, unitPoint } from './geodesy.js'
import { calderaAzimuth } from './crust.js'

export const branches = 8
const tau = Math.PI * 2
function rand(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function mouths(c, site) {
  if (!c.solid || c.terrain !== 2) return []
  const at = c.chart.sites[site].at
  const angle = calderaAzimuth(c.seed, site)
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  const result = []
  // Leave a clear apron, the rock islands and the surveyed material
  // patches alone. Test the whole footprint, not just its centre.
  for (let band = 0; band < 13; band++) {
    const seed = c.seed + site * 613 + band * 2221
    for (let k = 0; k < 7; k++) {
      const length = 517 + band * 255 + rand(seed + k + 3) * 114
      const across = -75 + (rand(seed + 171 + k) - 0.5) * 437
      const x = sin * length + cos * across
      const n = cos * length - sin * across
      const main = band === 3 || band === 6 || band === 10
      const pos = offsetPoint(at, x, n, c.R)
      const safe = main ? 34 : 27
      if (c.at(pos) > -24) continue
      let wet = true
      for (let i = 0; i < 12; i++) {
        const phase = (i * tau) / 12
        if (c.at(offsetPoint(pos, safe * Math.sin(phase), safe * Math.cos(phase), c.R)) > -12) {
          wet = false
          break
        }
      }
      if (!wet) continue
      const g = c.chart.gravity
      const size = (main ? 1.33 : 0.74) * (0.88 + 0.22 * rand(seed + 31))
      const speed = Math.min((11.8 + 5.4 * rand(seed + 13)) * size, Math.sqrt(2 * g * (main ? 48 : 24)))
      const time = (2 * speed) / g
      const period = Math.max(main ? 6.3 : 7.8, time * 1.26 + 1.7) + rand(seed + 48) * 3.53
      result.push({
        site,
        band,
        x,
        n,
        at: pos,
        p: unitPoint(pos, c.R),
        speed,
        size,
        period,
        phase: period * rand(seed + 304),
        key: rand(seed + 11) * tau,
        gravity: g,
        main,
      })
      break
    }
  }
  return result
}
export function blast(v, seconds) {
  const elapsed = seconds + v.phase
  const cycle = Math.floor(elapsed / v.period)
  const age = elapsed - cycle * v.period
  const pressure = 0.71 + 0.29 * rand(cycle + Math.floor(v.key * 2463))
  const speed = v.speed * pressure
  const flight = (2 * speed) / v.gravity
  const apex = (0.5 * speed * speed) / v.gravity
  const heading = v.key + tau * rand(7130 + cycle)
  const pulse = Math.max(0, Math.min(1, age / 0.43)) * Math.max(0, Math.min(1, (flight + 1.7 - age) / 1.6))
  return { age, pressure, speed, flight, apex, heading, pulse }
}

// Keep a stable set of source patches even when another district is
// nearby. The visible envelope is much smaller than the search radius.
export function sources(c) {
  const cache = []
  return (at, h, seconds) => {
    if (h > 2700) return []
    const a = unitPoint(at, c.R)
    const frame = basis(at)
    let site = -1,
      nearest = 5900 * 5900
    for (const [i, b] of c.pads.entries()) {
      const d = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2
      if (d < nearest) {
        nearest = d
        site = i
      }
    }
    if (site < 0) return []
    const lines = (cache[site] ??= mouths(c, site))
    const nearby = []
    for (const v of lines) {
      const x = dot3(frame.e, v.p),
        y = dot3(frame.u, v.p) - c.R - h,
        z = -dot3(frame.n, v.p)
      const distance = Math.hypot(x, y, z)
      if (distance > 2490) continue
      nearby.push({ v, x, y, z, distance, ...blast(v, seconds) })
    }
    return nearby.sort((a, b) => a.distance - b.distance).slice(0, branches)
  }
}
