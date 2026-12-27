// Positions here are in the stem's own coordinates. All the small parts
// share its instance and bend in the same colour and shadow passes.
import { join, closeDisc, closeBell, closeLeaf } from './corolla.js'
const { cos, sin, PI, sqrt } = Math
const circle = 2 * PI
const leaf = [0.109, 0.218, 0.038]
const gold = [0.95, 0.488, 0.021]
const cream = [0.965, 0.737, 0.334]
const white = [0.945, 0.946, 0.886]
const leafEdge = [0.084, 0.228, 0.038]
const midrib = [0.17, 0.306, 0.07]
const rayWidths = [0.0039, 0.009, 0.0118, 0.0122, 0.0076]
const rim = [0.668, 0.42, 0.982]
// Axial position, width, length of the cut between lobes and normal slope.
const bellProfile = [
  [0, 0.31, 0, 1],
  [0.17, 0.65, 0, 0.42],
  [0.43, 0.72, 0, 0.04],
  [0.71, 0.79, 0, 0.14],
  [0.88, 0.92, 0.088, 0.54],
  [1, 1, 0.188, 0.81],
]

// Local Y follows the flower. A shared frame keeps the disk, rays and
// underside together, including a bell tilted below the horizon.
function base(point, [x, y, z], azimuth, angle) {
  const u = cos(azimuth),
    v = sin(azimuth)
  const c = cos(angle),
    s = sin(angle)
  return (a, b, d, i, j, k, tint, power = 1) => {
    const f = a * c + b * s
    const n = i * c + j * s
    return point(
      x + f * u - d * v,
      y + b * c - a * s,
      z + f * v + d * u,
      n * u - k * v,
      j * c - i * s,
      n * v + k * u,
      tint,
      power,
    )
  }
}

function sepals(put, indices, size, shade) {
  for (let j = 0; j < 6; j++) {
    const a = (circle * j) / 6
    const c = cos(a),
      s = sin(a)
    const p = put(0, -0.003, 0, c, -1, s, shade, 0.57)
    put(0.012 * c - 0.006 * s, 0, 0.012 * s + 0.006 * c, c, -1, s, shade, 0.85)
    put(size * c, -0.004, size * s, c, -0.45, s, shade, 1.26)
    put(0.012 * c + 0.006 * s, 0, 0.012 * s - 0.006 * c, c, -1, s, shade, 0.86)
    indices.push(p, p + 2, p + 1, p, p + 3, p + 2)
  }
}

function pollen(put, indices, x, y, z, width, height, light) {
  const p = put(x, y + height, z, 0, 1, 0, cream, light)
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2
    const c = cos(a),
      s = sin(a)
    put(x + c * width, y, z + s * width, c, 0.38, s, gold, light)
    indices.push(p, p + ((i + 1) % 4) + 1, p + i + 1)
  }
}

export function stemLeaf(point, indices, [x, y, z], azimuth, reach, level, detail, sites) {
  if (detail) return closeLeaf(point, indices, [x, y, z], azimuth, reach, level, sites)
  const c = cos(azimuth),
    s = sin(azimuth)
  const width = 0.021 - level * 0.0016
  const tilt = 0.23 + 0.084 * level
  const twist = 0.38 * sin(azimuth + 0.42)
  for (let j = 0; j <= 5; j++) {
    const t = j / 5
    const r = reach * t
    const h = y + r * (tilt + 1.13 * (1 - t))
    const lean = 2.26 * t - 1.13 - tilt
    const w = width * (0.043 + 0.98 * sin(3.1 * t) ** 0.83)
    for (let n = -1; n <= 1; n++) {
      const d = n * w
      const roll = twist * t - n * 0.31
      const index = point(
        x + c * r - s * d,
        h + d * (twist * t - n * 0.145),
        z + s * r + c * d,
        c * lean + s * roll,
        1,
        s * lean - c * roll,
        n ? leafEdge : midrib,
        (0.61 + 0.49 * t) * (0.92 + 0.11 * sin(3 * azimuth + n)),
      )
      if (j && n === -1) join(indices, index - 3, index, 3, false)
    }
  }
}

function disk(put, indices, rays) {
  sepals(put, indices, 0.026, leaf)
  for (const [i, [length, lift]] of rays.entries()) {
    const a = ((i + 0.16 * (lift - 0.5)) * circle) / rays.length
    const c = cos(a),
      s = sin(a)
    const slope = 0.31 * lift - 0.185
    const reach = 0.048 + length * 0.011
    for (let j = 0; j <= 4; j++) {
      const t = j / 4
      const width = rayWidths[j] * (0.91 + 0.18 * lift)
      for (let n = -1; n <= 1; n++) {
        const r = 0.008 + reach * t - (j === 4 && n ? 0.0022 : 0)
        const f = n * width + sin(PI * t) * 0.004 * (2 * length - 1)
        const bend = 0.0064 * sin(PI * 0.96 * t) + t * slope * reach
        const y = 0.0015 + bend + n * width * (0.115 * n + (lift - 0.5) * t)
        const lean = -slope - (0.0193 * cos(PI * 0.96 * t)) / reach
        const roll = 0.23 * n + (lift - 0.5) * t
        const colour = j ? white : cream
        const index = put(
          c * r - s * f,
          y,
          s * r + c * f,
          c * lean + s * roll,
          1,
          s * lean - c * roll,
          colour,
          (0.6 + 0.472 * t + 0.087 * lift) * (n ? 0.91 : 1.078),
        )
        if (j && n === -1) join(indices, index - 3, index, 3, false)
      }
    }
  }
  const p = put(0, 0.017, 0, 0, 1, 0, gold)
  for (let j = 0; j < 3; j++) {
    const r = [0.0121, 0.0183, 0.0122][j]
    const y = [0.014, 0.006, -0.003][j]
    for (let k = 0; k < 13; k++) {
      const a = (circle * k) / 13
      const c = cos(a),
        s = sin(a)
      const index = put(r * c, y, r * s, c, 1.5 - j, s, j === 2 ? leaf : gold, 1 - j * 0.21)
      if (!j) indices.push(p, p + 1 + ((k + 1) % 13), index)
      if (j && !k) join(indices, index - 13, index, 13)
    }
  }
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.35) / 24
    const r = 0.016 * sqrt(t)
    const a = 2.39996 * i
    pollen(put, indices, r * cos(a), 0.016 - 0.007 * t, r * sin(a), 0.0031, 0.0039, 0.81 + 0.36 * t)
  }
}

export function oxeye(point, indices, centre, turn, rand, detail, sites) {
  // Keep two random samples per ray and seven per bell so the next stem stays rooted.
  const rays = Array.from({ length: 13 }, () => [rand(), rand()])
  const tilt = 0.15 + 0.51 * rays[0][0]
  const put = base(point, centre, turn, tilt)
  if (detail) closeDisc(put, indices, rays, sites)
  else disk(put, indices, rays)
  const [x, y, z] = centre
  return [x + 0.014 * sin(tilt) * cos(turn), y + 0.014 * cos(tilt), z + 0.014 * sin(tilt) * sin(turn)]
}

function bell(put, indices, reach, spread, iris) {
  sepals(put, indices, 0.021, leaf)
  const throat = put(0, -0.0033, 0, 0, -1, 0, cream, 0.63)
  for (const [j, [t, width, cut, slope]] of bellProfile.entries()) {
    for (let i = 0; i < 20; i++) {
      const a = (circle * i) / 20 + 0.21 * t
      const lobe = 0.5 + 0.5 * cos((i * PI) / 2)
      const c = cos(a),
        s = sin(a)
      const r = spread * width * (0.91 + 0.14 * lobe + (t === 1 ? 0.15 * lobe : 0))
      const h = reach * (t - cut * (1 - lobe))
      const twist = 0.29 * sin((i * PI) / 2)
      const colour = t === 1 ? rim : iris
      const index = put(
        r * c,
        h,
        r * s,
        c - twist * s,
        -slope,
        s + twist * c,
        colour,
        (0.673 + 0.53 * t) * (0.8 + 0.46 * lobe),
      )
      if (!j) indices.push(throat, index, throat + 1 + ((i + 1) % 20))
      if (j && !i) join(indices, index, index - 20, 20)
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (circle * (i + 0.5)) / 5
    const c = cos(a),
      s = sin(a)
    const h = reach * (0.75 + 0.084 * sin(2.2 * i))
    const first = put(-0.004 * s, 0, 0.004 * c, c, 0.35, s, cream)
    put(0.004 * s, 0, -0.004 * c, c, 0.35, s, cream)
    put(0.012 * c - 0.0015 * s, h, 0.012 * s + 0.0015 * c, c, 0.16, s, cream)
    put(0.012 * c + 0.0015 * s, h, 0.012 * s - 0.0015 * c, c, 0.16, s, cream)
    join(indices, first, first + 2, 2, false)
    pollen(put, indices, 0.012 * c, h, 0.012 * s, 0.0036, 0.0065, 1.22)
  }
}

export function harebell(point, indices, centre, turn, rand, collar, order, detail, sites) {
  const [tilt, yaw, bend, light, size, lip, flakes] = Array.from({ length: 7 }, rand)
  const angle = [0.81, 1.43, 1.91][order] + 0.52 * tilt
  const heading = turn + (yaw - 0.5) * 1.17
  const u = cos(heading),
    v = sin(heading)
  const radius = 0.036 + bend * 0.014
  const [x, y, z] = centre
  // Fit the neck to the stalk. The ordinary mesh doubles its side
  // count at the first ring, the detailed stalk continues at full width.
  const steps = detail ? 16 : 8
  const sides = detail ? 9 : 6
  let place
  for (let j = 1; j <= steps; j++) {
    const a = (angle * j) / steps
    const d = radius * (1 - cos(a))
    place = [x + u * d, y + radius * sin(a), z + v * d]
    const tip = base(point, place, heading, a)
    const r = 0.0031 + 0.0012 * cos((j * circle) / steps)
    for (let i = 0; i < sides; i++) {
      const c = cos((i * circle) / sides - heading),
        s = sin((i * circle) / sides - heading)
      const index = tip(c * r, 0, s * r, c, 0, s, leaf, 0.93 + 0.1 * c)
      if (i) continue
      if (j > 1 || detail) join(indices, index, j === 1 ? collar : index - sides, sides)
      else {
        for (let k = 0; k < 3; k++) {
          const start = collar + k,
            end = collar + ((k + 1) % 3)
          const q = index + 2 * k,
            next = index + ((2 * k + 2) % 6)
          indices.push(start, q, q + 1, start, q + 1, end, end, q + 1, next)
        }
      }
    }
  }
  const put = base(point, place, heading, angle)
  const reach = 0.054 + 0.02 * size
  const spread = 0.031 + 0.011 * lip
  const iris = [0.344 + 0.137 * light, 0.141 + 0.071 * flakes, 0.785 + 0.124 * light]
  if (detail) closeBell(put, indices, reach, spread, iris, sites)
  else bell(put, indices, reach, spread, iris)
  const mid = 0.63 * reach
  return [place[0] + u * mid * sin(angle), place[1] + mid * cos(angle), place[2] + v * mid * sin(angle)]
}
