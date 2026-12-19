// Lengths are km in optical axes [east, height, south]. The surface
// relief, plane normal and radial opacity match the rendered ring sheet.
import { dot, unit, cross } from './orbitalframe.js'
import { solarExposure, transmission } from './daylight.js'
import { dustBands } from './ringlight.js'
import { ringSeed, ringPole, ringDepth, ringInner, ringOuter } from './annuli.js'
const cache = new WeakMap()

export function planeAt(field, body) {
  const dust = dustBands(body, true)
  if (!dust) return null
  const id = body.host ?? field.id
  const pole = ringPole(id, body.way)
  const seed = ringSeed(id, body.way, body.terrain)
  const offset = field.origin.map((x, i) => x - body.xyz[i])
  const height = dot(offset, pole)
  const radial = Math.hypot(...offset.map((x, i) => x - pole[i] * height))
  const near = ringInner * body.radius
  const far = ringOuter * body.radius
  const gap = Math.max(0, near - radial, radial - far)
  const distance = Math.hypot(gap, height)
  const nd = dot(pole, body.light)
  return {
    id,
    body,
    dust,
    seed,
    pole,
    offset,
    height,
    radial,
    near,
    far,
    gap,
    distance,
    side: nd * height > 0 ? 'lit' : 'unlit',
    sunAngle: Math.asin(nd),
    elevation: Math.atan2(height, radial),
  }
}

export function pierce(p, n, maxDistance = Infinity) {
  const mu = dot(n, p.pole)
  if (Math.abs(mu) < 1e-10) return null
  const depth = -p.height / mu
  if (depth <= 0 || depth >= maxDistance) return null
  const span = Math.hypot(...p.offset.map((x, i) => x + depth * n[i]))
  const ratio = span / p.body.radius
  const tau = ringDepth(p.seed, p.dust, ratio)
  return { depth, span, ratio, mu, tau, through: Math.exp(-tau / Math.max(0.009, Math.abs(mu))) }
}

// Bound the motion of the plane intersection over the stellar cap
// before sampling. The chord bounds both dot products and tangential
// movement. A point source just outside a gap can still have a finite
// partially covered disk.
function candidate(p, sun) {
  const c = dot(sun.n, p.pole)
  const small = 2 * Math.sin(sun.half / 2)
  const den = Math.abs(c) - small
  if (den <= 1e-9) return true
  const t = -p.height / c
  if (t <= 0 || Math.abs(p.height) / (Math.abs(c) + small) >= sun.distance) return false
  const hit = pierce(p, sun.n)
  if (!hit) return false
  const drift = t * small * (1 + 1 / den)
  return hit.span - drift < p.far && hit.span + drift > p.near
}
export function activeBands(field) {
  const sun = field.light
  const items = []
  if (sun.spectral === 5) return items
  const chord = Math.sin(sun.half)
  for (const body of field.bodies) {
    if (!dustBands(body, true)) continue
    const extent = ringOuter * body.radius
    if (body.distance > sun.distance + extent) continue
    const c = dot(sun.n, body.n)
    if (body.distance > extent) {
      // Only a few foreground gas giants can ever intersect this cone.
      if (c < 0 && Math.cos(sun.half) > extent / body.distance) continue
      if (1 - c * c > (extent / body.distance + chord) ** 2 + 1e-14) continue
    }
    const p = planeAt(field, body)
    if (candidate(p, sun)) items.push(p)
  }
  return items
}
export function rayTransmission(p, n, limit) {
  const d = dot(n, p.pole)
  if (Math.abs(d) < 1e-10) return 1
  const t = -p.height / d
  if (t <= 0 || t >= limit) return 1
  const v = p.offset
  const span = Math.hypot(v[0] + t * n[0], v[1] + t * n[1], v[2] + t * n[2])
  if (span < p.near || span > p.far) return 1
  return Math.exp(-ringDepth(p.seed, p.dust, span / p.body.radius) / Math.max(0.009, Math.abs(d)))
}
// The thin radial lanes are especially sensitive to a spoke pattern.
// On a clear disk place the rays on a low-discrepancy equal-area
// lattice once, then reuse it for every fixed or moving observer.
let lattice
function clearDisk(sun, x, y, bands, hits, n) {
  const count = 16384
  if (!lattice) {
    lattice = new Float64Array(count * 3)
    for (let k = 0; k < count; k++) {
      const v = (k + 0.5) / count
      const a = (((k * 6323) % count) * 2 * Math.PI) / count
      lattice[3 * k] = Math.sqrt(v) * Math.cos(a)
      lattice[3 * k + 1] = Math.sqrt(v) * Math.sin(a)
      lattice[3 * k + 2] = v
    }
  }
  const s = Math.sin(sun.half)
  let total = 0
  for (let k = 0; k < 3 * count; k += 3) {
    const u = lattice[k] * s,
      v = lattice[k + 1] * s,
      w = Math.sqrt(1 - s * s * lattice[k + 2])
    for (let j = 0; j < 3; j++) n[j] = sun.n[j] * w + x[j] * u + y[j] * v
    let through = 1
    for (let j = 0; j < bands.length; j++) {
      const q = rayTransmission(bands[j], n, sun.distance)
      hits[j] += 1 - q
      through *= q
    }
    total += through
  }
  return total / count
}
// Keep solid-disk visibility and light transmitted through a translucent
// foreground separate. Integrate only the visible arcs of every annulus.
export function ringScreen(field) {
  const sun = field.light
  if (cache.has(sun)) return cache.get(sun)
  const { fraction, list } = solarExposure(field)
  let result = null
  const bands = fraction && activeBands(field)
  if (bands?.length) {
    const x = unit(cross(sun.n, Math.abs(sun.n[1]) > 0.97 ? [1, 0, 0] : [0, 1, 0]))
    const y = cross(sun.n, x)
    const n = [0, 0, 0]
    let total = 0,
      direct = 0
    const hits = bands.map(() => 0)
    if (!list.length) {
      total = 1
      direct = clearDisk(sun, x, y, bands, hits, n)
    } else
      transmission(sun.half, list, (theta, start, end, weight) => {
        const c = Math.cos(theta),
          d = Math.sin(theta)
        const count = Math.max(6, Math.ceil((256 * (end - start)) / (2 * Math.PI)))
        const span = (end - start) / count
        for (let i = 0; i < count; i++) {
          const a = start + span * (i + 0.5)
          const u = d * Math.cos(a),
            v = d * Math.sin(a)
          for (let k = 0; k < 3; k++) n[k] = c * sun.n[k] + u * x[k] + v * y[k]
          let through = 1
          for (let j = 0; j < bands.length; j++) {
            const q = rayTransmission(bands[j], n, sun.distance)
            hits[j] += ((1 - q) * weight) / count
            through *= q
          }
          direct += (through * weight) / count
        }
        total += weight
      })
    if (total > 0 && total - direct > 1e-7) {
      const i = hits.indexOf(Math.max(...hits)),
        plane = bands[i]
      const factor = Math.min(1, direct / total)
      result = {
        plane,
        factor,
        remaining: fraction * factor,
        hit: pierce(plane, sun.n, sun.distance),
        bands,
      }
    }
  }
  cache.set(sun, result)
  return result
}
