// Diffuse planetshine, evaluated at the actual observer. The integral is
// over projected solid angle, independent of display size, zoom, aperture
// and any orbit diagram. Local stellar irradiance outside eclipse is 1.
import { annuli } from './daylight.js'
import { dot, cross, unit } from './orbitalframe.js'
import { footprints, sunlightOn } from './penumbra.js'
import { offset } from './parallax.js'

const clamp = (x) => Math.max(-1, Math.min(1, x))
const pi = Math.PI
// Fictional terrain parameters, indexed by galaxy.surfaces. These are
// diffuse hemispherical reflectances, not measured planetary albedos.
export const reflectance = [0.29, 0.52, 0.13, 0.72, 0.17, 0.34, 0.58, 0.37]

// The apparent stellar direction on the sky defines +x, the planet centre
// defines +z. For s = R / d, an annulus at projected fractional radius r
// has sin(theta)=s*r. Its surface normal subtends an angle beta from the
// sub-observer point, beta=asin(r)-theta. Sunlight on that ring is
// max(0, A+B cos(phi)). Integrate the visible arc and its first moment
// analytically. Across the ring, d(sin^2(theta)) is the projected measure.
export function lambertDisk(s, c) {
  c = clamp(c)
  const s2 = s * s
  if (!(s > 0 && s < 1) || c <= -Math.sqrt(1 - s2)) return [0, 0]
  const radial = Math.sqrt(Math.max(0, 1 - c * c))
  let centre = 0,
    rim = 0
  const ring = (from, to) => {
    if (to <= from) return
    for (const [at, w] of annuli) {
      const area = from + (to - from) * at
      const l = Math.sqrt(1 - area),
        m = Math.sqrt(1 - s2 * area),
        r = Math.sqrt(area)
      const along = l * m + s * area
      const across = (r * (1 - s2)) / (m + s * l)
      const a = c * along,
        b = radial * across
      if (a <= -b) continue
      const k = (to - from) * w
      if (a >= b) {
        centre += a * k
        rim += (0.5 * b * k * s * r) / m
      } else {
        const x = -a / b,
          y = Math.sqrt(Math.max(0, 1 - x * x)),
          arc = Math.acos(clamp(x))
        centre += (k * (a * arc + b * y)) / pi
        rim += (((k * (a * y + b * (arc + x * y) * 0.5)) / pi) * s * r) / m
      }
    }
  }
  // Split at the first partly sunlit circle, avoiding a derivative
  // singularity at the terminator even for a very thin crescent.
  const cut = radial > s ? (c * c) / (c * c + (radial - s) * (radial - s)) : 1
  if (c > 0) ring(0, cut)
  ring(cut, 1)
  return [Math.max(0, centre) * s2, Math.max(0, rim) * s2]
}

function tangent(disc) {
  const { n, phase, light } = disc
  return Math.abs(phase) < 1 - 1e-13
    ? unit(light.map((v, i) => v + n[i] * phase))
    : unit(cross(n, Math.abs(n[1]) < 0.88 ? [0, 1, 0] : [1, 0, 0]))
}

// Reject the two common cases analytically before evaluating the finite
// penumbra. Scale all distances by the actual radius of the lit body.
export function transmittance(mask, n) {
  const { impact, axis, radius, r, source, h } = mask
  const z = dot(n, axis),
    u = mask.u + z
  if (u <= 0) return 1
  const px = impact[0] + n[0] - axis[0] * z,
    py = impact[1] + n[1] - axis[1] * z,
    pz = impact[2] + n[2] - axis[2] * z
  const p = Math.sqrt(px * px + py * py + pz * pz)
  const dx = radius / h
  const far = Math.sqrt((1 + dx * u) ** 2 + (dx * p) ** 2)
  const near = Math.sqrt(u * u + p * p)
  const a = source / h / far,
    b = r / radius / near
  const d = p / far / near
  if (d > a + b) return 1
  const edge = b * Math.sqrt(1 - a * a) - a * Math.sqrt(Math.max(0, 1 - b * b))
  if (d <= edge) return 0
  if (d <= -edge) return 1 - (b / a) ** 2 * Math.sqrt(Math.max(0, 1 - d * d))
  return sunlightOn(mask, n).fraction
}

const radialCount = 28,
  around = 48
const cells = Array.from({ length: radialCount }, (_, i) => {
  const radius = Math.sqrt((i + 0.5) / radialCount)
  const shift = (i * 0.6180339887498949) % 1
  return {
    radius,
    angles: Array.from({ length: around }, (_, j) => {
      const a = ((j + shift) * 2 * pi) / around
      return [Math.cos(a), Math.sin(a)]
    }),
  }
})

// A foreground limb or a surface shadow breaks the symmetry used in the
// analytic integral. Sample these disks in equal projected area cells.
// The same footprint and angular radii are used by the optical shader.
function obscured(body, x, y, s, mask, front) {
  const n = body.n,
    c = body.phase
  const radial = Math.sqrt(Math.max(0, 1 - c * c))
  let main = 0,
    east = 0,
    north = 0
  const normal = [0, 0, 0]
  for (const row of cells) {
    const r = row.radius,
      l = Math.sqrt(1 - r * r),
      m = Math.sqrt(1 - s * s * r * r)
    const along = l * m + s * r * r,
      across = (r * (1 - s * s)) / (m + s * l)
    const a = c * along,
      b = radial * across
    if (a + b <= 0) continue
    angles: for (const [u, v] of row.angles) {
      let flux = a + b * u
      if (flux <= 0) continue
      const t0 = u * x[0] + v * y[0],
        t1 = u * x[1] + v * y[1],
        t2 = u * x[2] + v * y[2]
      for (const q of front) {
        const dx = m * n[0] - q.n[0] + s * r * t0,
          dy = m * n[1] - q.n[1] + s * r * t1,
          dz = m * n[2] - q.n[2] + s * r * t2
        if (dx * dx + dy * dy + dz * dz < q.chord) continue angles
      }
      if (mask) {
        normal[0] = t0 * across - n[0] * along
        normal[1] = t1 * across - n[1] * along
        normal[2] = t2 * across - n[2] * along
        flux *= transmittance(mask, normal)
      }
      main += flux
      const lateral = (flux * r * s) / m
      east += lateral * u
      north += lateral * v
    }
  }
  const k = (s * s) / (around * radialCount)
  return [main * k, east * k, north * k]
}

export function irradiance(field, body, mask) {
  const albedo = reflectance[body.terrain]
  if (!albedo || body.shadow?.full || field.light.spectral === 5) return null
  const s = body.radius / body.distance
  if (!(s > 0 && s < 1) || body.phase <= -Math.sqrt(1 - s * s)) return null
  const basis = tangent(body)
  const x = basis,
    y = cross(body.n, x)
  const front = []
  if (body.shadow) {
    for (const q of field.discs) {
      if (q === body || q.distance >= body.distance || offset(q.n, body.n) >= q.half + body.half)
        continue
      front.push({ n: q.n, chord: 4 * Math.sin(q.half * 0.5) ** 2 })
    }
  }
  const [main, east, north = 0] =
    mask || front.length ? obscured(body, x, y, s, mask, front) : lambertDisk(s, body.phase)
  if (!(main > 0)) return null
  // The star may be nearer the reflector than the observing ship.
  const gain = (albedo * field.light.distance ** 2) / dot(body.xyz, body.xyz)
  const vector = body.n.map((v, i) => gain * (main * v + east * x[i] + north * y[i]))
  return { body, albedo, flux: main * gain, vector, masked: !!(mask || front.length) }
}

const cache = new WeakMap()
// The physical reference plane faces each disk. A single broad fill
// in the renderer uses the vector sum. These are unrelated to solar
// power, sighting contracts and the observer's own direct-sun fraction.
export function planetshine(field) {
  if (cache.has(field)) return cache.get(field)
  const sources = []
  const vector = [0, 0, 0]
  for (const body of field.bodies) {
    if (!body.radius || body.terrain == null) continue
    const mask = footprints(body.host ?? field.id, body.way)[0]
    const item = irradiance(field, body, mask)
    if (!item) continue
    sources.push(item)
    for (let i = 0; i < 3; i++) vector[i] += item.vector[i]
  }
  sources.sort((a, b) => b.flux - a.flux)
  const flux = Math.hypot(...vector)
  const n = flux > 0 ? vector.map((k) => k / flux) : [0, 1, 0]
  const result = { sources, n, flux }
  cache.set(field, result)
  return result
}
