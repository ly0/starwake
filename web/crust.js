// Shared physical model with downrange.go. Positions use metres in a
// right-handed planet frame, plus geodetic lat/lon angles in radians.
// Chunks use an orthonormal tangent at their origin, never flat chart km.
const { sin, cos, atan2, abs, sqrt, floor, PI, imul, min, max } = Math
const desertBasinStart = 117
export const tau = PI * 2
export const flightLevel = 240000
export const deckRise = 4.4,
  padRadius = 37,
  skidHeight = 2.071 * 3.2,
  flightSpan = 18.5
export const saturate = (x) => max(0, min(1, x))
export const mix = (a, b, u) => a + (b - a) * u
export function smooth(x) {
  x = saturate(x)
  return x * x * (3 - 2 * x)
}
// Direct entry descends along the local vertical. A previously selected
// waypoint is still available for a subsequent guided course.
export function entryFix(state, at = state?.at) {
  return state?.phase === 'entry' && !state.auto ? at : state?.focus?.at
}
export function basis([lat, lon]) {
  const s = sin(lat),
    c = cos(lat),
    a = sin(lon),
    b = cos(lon)
  return { e: [b, 0, -a], n: [-s * a, c, -s * b], u: [c * a, s, c * b] }
}
export function polar([x, y, z]) {
  return [atan2(y, Math.hypot(x, z)), atan2(x, z)]
}
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unitPoint = (p, r = 1) => [cos(p[0]) * sin(p[1]) * r, sin(p[0]) * r, cos(p[0]) * cos(p[1]) * r]
export const nearSquared = (b, x, y, z) => (x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2
export function offsetPoint(pos, x, n, radius) {
  const { e, n: north, u } = basis(pos)
  const d = Math.hypot(x, n)
  if (d < 1e-9) return pos.slice()
  const s = sin(d / radius) / d,
    c = cos(d / radius)
  return polar(u.map((v, i) => v * c + (e[i] * x + north[i] * n) * s))
}
export function rangeBearing(pos, to, radius) {
  const { e, n, u } = basis(pos),
    q = unitPoint(to)
  const x = dot3(q, e),
    y = dot3(q, n)
  return { range: radius * atan2(Math.hypot(x, y), dot3(q, u)), az: atan2(x, y) }
}
export const headingDelta = (a, b) => atan2(sin(a - b), cos(a - b))
export function interpolatePoint(a, b, t) {
  const { range, az } = rangeBearing(a, b, 1)
  return offsetPoint(a, range * t * sin(az), range * t * cos(az), 1)
}

const X = 0x9e3779b9,
  Y = 0x68e31da4,
  Z = 0x85ebca6b
export function jitter(k) {
  k = imul(k ^ (k >>> 16), 0x7feb352d)
  k = imul(k ^ (k >>> 15), 0x846ca68b)
  return ((k ^ (k >>> 16)) >>> 0) / 2147483648 - 1
}
function band(i, u, w) {
  const a = mix(jitter(i), jitter(i + X), u)
  const b = mix(jitter(i + Y), jitter(i + Y + X), u)
  return mix(a, b, w)
}
export function rockNoise(s, x, y, z, r) {
  x /= r
  y /= r
  z /= r
  const a = floor(x),
    b = floor(y),
    c = floor(z)
  const k = (s + imul(a, X) + imul(b, Y) + imul(c, Z)) | 0
  const u = smooth(x - a),
    w = smooth(y - b),
    t = smooth(z - c)
  return mix(band(k, u, w), band(k + Z, u, w), t)
}
export function impactRim(s, x, y, z, scale) {
  x *= 1 / scale
  y *= 1 / scale
  z *= 1 / scale
  const a = floor(x),
    b = floor(y),
    c = floor(z)
  const k = (s + imul(a, X) + imul(b, Y) + imul(c, Z)) | 0
  const dx = x - a - 0.5 - 0.1 * jitter(k),
    dy = y - b - 0.5 - 0.1 * jitter(k + 1),
    dz = z - c - 0.5 - 0.1 * jitter(k + 2)
  const r = 0.312 + 0.081 * jitter(k + 3)
  const t = (dx * dx + dy * dy + dz * dz) / (r * r)
  if (t >= 1) return 0
  return (
    scale *
    r *
    (0.132 * smooth((t - 0.39) / 0.27) -
      0.132 * smooth((t - 0.66) / 0.34) -
      0.41 * (1 - smooth((t - 0.075) / 0.55)))
  )
}
export function rockDepth(s, t, x, y, z, radius = Math.hypot(x, y, z), footprint = 0) {
  // A 20 km orbital texel contains thousands of individual gullies.
  // Suppress subpixel octaves here, leaving the exact flight mesh at zero.
  const weight = (span) => (footprint ? 1 - smooth((footprint / span - 0.28) * 0.68) : 1)
  const plate = rockNoise(s + 82, x, y, z, radius * 0.229) + 0.47 * rockNoise(s + 83, x, y, z, radius * 0.061)
  const base = weight(27940) * rockNoise(s, x, y, z, 27940)
  const hill = weight(4160) * rockNoise(s + 1, x, y, z, 4160)
  const ridge = mix(0.606, 1 - abs(rockNoise(s + 2, x, y, z, 1780)), weight(1780))
  const cliff = ridge * ridge
  const ledge = weight(582) * rockNoise(s + 3, x, y, z, 582)
  const fine = footprint
    ? 0
    : rockNoise(s + 4, x, y, z, 131) * 9.6 +
      rockNoise(s + 5, x, y, z, 37) * 1.56 +
      rockNoise(s + 6, x, y, z, 13) * 0.27
  const m = smooth(0.48 + hill * 0.97 + 0.21 * base)
  const rough = (cliff * 494 + ledge * 86 + fine) * m
  switch (t) {
    case 0:
      return 887 * plate - 325 + base * 394 + hill * 365 + rough + fine * 0.55
    case 2:
      return 337 * plate + 98 + base * 197 + hill * 215 + rough + fine - 268 * smooth((ridge - 0.817) * 7.6)
    case 3: {
      let h = 19 + base * 180 + hill * 141 + rough * 1.97 + fine * 0.55
      if (h < 4) h = 3.1 + h * 0.006 + fine * 0.16
      return h + smooth(plate * 0.9 + 0.074) * 560
    }
    case 4: {
      const f = weight(4270) * abs(rockNoise(s + 9, x, y, z, 4270))
      return (
        weight(5240) * impactRim(s + 11, x, y, z, 5240) +
        weight(1492) * impactRim(s + 15, x, y, z, 1492) +
        weight(317) * impactRim(s + 17, x, y, z, 317) +
        328 +
        base * 216 +
        hill * 141 +
        rough * 0.65 +
        fine +
        151 * smooth((f - 0.47) * 9) -
        234 * smooth((f - 0.627) * 7)
      )
    }
    case 5: {
      const q = base * 333 + hill * 464 + ledge * 62
      return (
        plate * 367 +
        254 +
        q * 0.46 +
        floor(q / 67) * 29 +
        29 * smooth((q / 67 - floor(q / 67) - 0.75) * 4) +
        rough * 0.47 +
        fine * 0.78
      )
    }
    case 7:
      return 983 * plate + 54 + base * 327 + hill * 242 + rough + fine * 0.62
    default:
      return 0
  }
}
export class Crust {
  constructor(chart) {
    this.chart = chart
    this.R = chart.radius
    this.seed = chart.seed
    this.terrain = chart.terrain
    this.liquid = [0, 2, 7].includes(this.terrain)
    this.solid = ![1, 6].includes(this.terrain) && !chart.broken
    this.pads = chart.sites.map((b) => unitPoint(b.at, this.R))
    this.cores = chart.samples.map((b) => unitPoint(b.at, this.R))
  }
  faults(h, d, x, y, z) {
    const s = this.seed
    const region = rockNoise(s + 41, x, y, z, 1871)
    const coast = rockNoise(s + 42, x, y, z, 827)
    const small = rockNoise(s + 43, x, y, z, 365)
    const fine = rockNoise(s + 44, x, y, z, 123)
    const crack = abs(region + 0.34 * coast + 0.123 * small + 0.033 * fine)
    const wall = 1 - smooth((crack - 0.018) / 0.467)
    const core = 1 - smooth(crack / 0.195)
    const peak = smooth((0.9 + coast) * 0.81)
    const relief = (0.54 * wall + 0.38 * core + 0.07 * small + 0.038 * fine) * (0.23 + peak * 0.93)
    let rise = smooth((d - 705) / 1378) * (1 - smooth((d - 7050) / 4387))
    if (this.terrain === 0) {
      const bay = smooth((d - 348) / 503) * (1 - smooth((d - 1778) / 1855))
      h = mix(h, -54 + 52 * coast + 32 * small + 14 * fine, bay)
      h -= smooth((d - 1413) / 727) * (1 - smooth((d - 4529) / 3932)) * 93
    } else if (this.terrain === 7) h += rise * (small * 147 + fine * 40 - 157)
    else if (this.terrain === 5) {
      h -= smooth((d - desertBasinStart) / 638) * (1 - smooth((d - 2245) / 1463)) * 74
      rise *= 0.35 + 0.84 * smooth((wall - 0.33) / 0.2)
    }
    const scale = [971, 0, 1270, 1270, 620, 923, 0, 1577][this.terrain]
    return min(2690, h + scale * rise * relief)
  }
  height(x, y, z, footprint = 0) {
    let h = rockDepth(this.seed, this.terrain, x, y, z, this.R, footprint)
    for (let i = 0; i < 3; i++) {
      const f = nearSquared(this.pads[i], x, y, z)
      if (f > 11500 * 11500) continue
      const d = sqrt(f),
        around = this.chart.sites[i].h
      if (d > 2650) {
        h = this.faults(h, d, x, y, z)
        continue
      }
      if (this.terrain === 0) h = mix(h, -95 + min(51, h * 0.32), 1 - smooth((d - 1320) / 1330))
      const corrugation =
        rockNoise(this.seed + 21, x, y, z, 333) * 84 + rockNoise(this.seed + 22, x, y, z, 73) * 9
      h = mix(h, around + corrugation * smooth((d - 122) / 374), 1 - smooth((d - 209) / 1190))
      h = mix(h, around, 1 - smooth((d - 104) / 106))
      // The dry basin starts inside the 348 m shoreline used by islands.
      if (d > 348 || (this.terrain === 5 && d > desertBasinStart)) h = this.faults(h, d, x, y, z)
    }
    for (let i = 0; i < 5; i++) {
      const f = nearSquared(this.cores[i], x, y, z)
      if (f > 485 * 485) continue
      const d = sqrt(f)
      h = mix(h, this.chart.samples[i].h, 1 - smooth((d - 31) / (i === 0 ? 196 : 454)))
    }
    if (nearSquared(this.pads[0], x, y, z) < 550 * 550) {
      const a = this.pads[0],
        b = this.cores[0]
      const dx = x - a[0],
        dy = y - a[1],
        dz = z - a[2]
      const ex = b[0] - a[0],
        ey = b[1] - a[1],
        ez = b[2] - a[2]
      const u = saturate((dx * ex + dy * ey + dz * ez) / (ex * ex + ey * ey + ez * ez))
      const d = sqrt((dx - u * ex) ** 2 + (dy - u * ey) ** 2 + (dz - u * ez) ** 2)
      if (d < 112)
        h = mix(h, this.chart.sites[0].h + 18 * smooth((u - 0.33) / 0.55), 1 - smooth((d - 16) / 96))
    }
    return h
  }
  at(p) {
    return this.height(...unitPoint(p, this.R))
  }
  level(p) {
    return this.levelXYZ(...unitPoint(p, this.R))
  }
  levelXYZ(x, y, z) {
    for (let i = 0; i < 3; i++)
      if (nearSquared(this.pads[i], x, y, z) <= padRadius * padRadius) return this.chart.sites[i].h + deckRise
    const h = this.height(x, y, z)
    return this.liquid ? max(h, 0) : h
  }
}

const stepMetres = 31
function feature(c, p, k) {
  const v = unitPoint(p, c.R)
  for (const u of c.pads) if (nearSquared(u, ...v) < 123 ** 2) return
  for (const u of c.cores) if (nearSquared(u, ...v) < 52 ** 2) return
  const a = 0.5 + jitter(k + 2) * 0.5,
    b = 0.5 + jitter(k + 3) * 0.5
  let kind = 0,
    rise = 2.1 + 8.6 * b * b,
    width = rise * 0.79
  if (c.terrain === 7 || c.terrain === 0) {
    if (rockNoise(c.seed + 28, ...v, 349) > -0.31 && a < 0.87) {
      kind = 1
      rise = 18 + b * 31
      width = 8.8 + 5.1 * b
    } else if (a > 0.19) return
  } else if (c.terrain === 3 && a > 0.762) {
    kind = 2
    rise = 10.4 + b * b * 51
    width = 5.8 + 7.4 * b
  } else if ((c.terrain === 5 || c.terrain === 2) && a > 0.918) {
    kind = 3
    rise = 7.8 + b * 32
    width = 6.6 + b * 4.1
  } else if (a > 0.235) return
  const h = c.height(...v)
  if ((c.liquid && h < 2.5) || (kind === 1 && h > 640)) return
  return { at: p, kind, h, rise, width, salt: k }
}
export function scatter(c, pos, r, visit) {
  const R = c.R,
    center = unitPoint(pos, R)
  const inside = (v) => nearSquared(center, ...v) <= r * r
  const { sites, samples } = c.chart
  for (const [i, q] of c.cores.entries()) {
    if (inside(q)) visit({ ...samples[i], kind: 4, rise: 21, width: 13, salt: (c.seed + i) >>> 0 })
  }
  for (const [i, q] of c.pads.entries()) {
    if (nearSquared(center, ...q) > (r + 128) ** 2) continue
    const spec = [
      [-76, 38, 55, 18],
      [74, 42, 26, 19],
      [83, -29, 18, 17],
      [-68, -47, 14, 17],
      [0, 91, 28, 19],
    ]
    for (const [salt, [x, n, rise, width]] of spec.entries()) {
      const at = offsetPoint(sites[i].at, x, n, R)
      if (inside(unitPoint(at, R))) visit({ at, kind: 5, h: sites[i].h, rise, width, salt })
    }
  }
  const rows = Math.ceil((PI * R) / stepMetres),
    h = PI / rows
  const near = floor((pos[0] + PI * 0.5) / h),
    half = 2 + Math.ceil(r / (R * h))
  for (let row = max(0, near - half); row <= min(rows - 1, near + half); row++) {
    const count = max(1, Math.round((tau * R * sin((row + 0.5) * h)) / stepMetres))
    const step = tau / count
    const k = min(count - 1, floor((pos[1] + PI) / step))
    let extra = half + 2
    if (abs(pos[0]) + (2 * r) / R > 1.45) extra = half * 4 + 3
    if (abs(pos[0]) + (2 * r) / R >= PI * 0.5) extra = count
    for (let j = 0; j < min(2 * extra + 1, count); j++) {
      const col = (((k + j - extra) % count) + count) % count
      const salt = (c.seed + imul(row, 0x2c1b3c6d) + imul(col, 0x297a2d39)) >>> 0
      const at = [
        (row + 0.5 + 0.39 * jitter(salt)) * h - PI * 0.5,
        (col + 0.5 + 0.39 * jitter(salt + 1)) * step - PI,
      ]
      if (!inside(unitPoint(at, R))) continue
      const f = feature(c, at, salt)
      if (f) visit(f)
    }
  }
}
