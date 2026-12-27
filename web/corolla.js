// Detail level for one selected flowering tuft. Work in the local frame
// of each blossom so the original stem, seed sequence and wind stay shared.
// Smooth normals are accumulated from these indexed surfaces in sprigs.
const { cos, sin, PI, sqrt, abs } = Math
const turn = 2 * PI
const green = [0.083, 0.193, 0.036]
const yellow = [0.962, 0.452, 0.009]
const honey = [0.654, 0.221, 0.004]
const cream = [1, 0.782, 0.241]
const ivory = [0.914, 0.917, 0.859]
const vein = [0.19, 0.323, 0.047]
const paper = [0.737, 0.57, 0.961]
const white = [0.932, 0.922, 0.849]

export function join(indices, a, b, count, loop = true) {
  const end = loop ? count : count - 1
  for (let j = 0; j < end; j++) {
    const next = (j + 1) % count
    indices.push(a + j, a + next, b + j, b + j, a + next, b + next)
  }
}

// Smooth ribs run along both the stalk leaves and the folded rays. Each
// pair of neighbouring strips shares its vertices, right to the cut edge.
function strip(indices, rows, halfWidth, emit, sites, kind) {
  const count = 2 * halfWidth + 1
  for (let i = 0; i <= rows; i++) {
    for (let j = -halfWidth; j <= halfWidth; j++) {
      const k = emit(i / rows, j / halfWidth)
      if (sites && !i && j === -halfWidth) sites.push({ start: k, columns: count, rows, kind })
      if (i && j === -halfWidth) join(indices, k - count, k, count, false)
    }
  }
}

export function closeLeaf(point, indices, [x, y, z], azimuth, reach, level, sites) {
  const c = cos(azimuth),
    s = sin(azimuth)
  const width = 0.021 - level * 0.0016
  const twist = 0.38 * sin(azimuth + 0.42)
  const tilt = 0.23 + 0.084 * level
  strip(
    indices,
    16,
    4,
    (t, n) => {
      const r = reach * t
      const lateral = abs(n)
      const side = cos(10 * PI * (t - lateral * 0.12))
      const edge = width * (0.043 + 0.98 * sin(3.1 * t) ** 0.83)
      const d = n * edge * (1 + (lateral === 1 ? 0.039 * side : 0))
      const h = y + r * (tilt + 1.13 * (1 - t)) + d * (twist * t - 0.145 * n)
      const rib = edge * (0.04 * (1 - lateral) ** 5 + 0.022 * side * lateral)
      return point(
        x + c * r - s * d,
        h + rib,
        z + s * r + c * d,
        0,
        1,
        0,
        n ? green : vein,
        (0.61 + 0.49 * t) * (0.92 + 0.14 * side * lateral + 0.13 * sin(3 * azimuth + n)),
      )
    },
    sites,
    'leaf',
  )
}

function sepals(put, indices, size, curl) {
  for (let j = 0; j < 6; j++) {
    const a = (turn * j) / 6,
      c = cos(a),
      s = sin(a)
    strip(indices, 8, 2, (t, n) => {
      const d = -n * (0.001 + 0.0051 * sin(PI * t))
      const y = -0.003 + 0.0015 * sin(PI * t) - 0.001 * n * n + curl * t * t
      return put(size * t * c - s * d, y, size * t * s + c * d, c, -1, s, n ? green : vein, 0.63 + 0.55 * t)
    })
  }
}

// Join successive circles into a turned surface. Going from the bottom
// towards the tip reverses the order for an outward-facing skin.
function ring(put, indices, previous, sides, y, r, tint, power, up = false) {
  let first
  for (let i = 0; i < sides; i++) {
    const a = (turn * i) / sides
    const k = put(r * cos(a), y, r * sin(a), cos(a), 0, sin(a), tint, power)
    if (!i) first = k
  }
  if (previous != null) join(indices, up ? first : previous, up ? previous : first, sides)
  return first
}

// A fluted mouth and a recessed centre catch different levels of light
// even when viewed nearly straight down the stalk.
function floret(put, indices, x, y, z, r, h, heading, gain) {
  const p = put(x, y + h * 0.63, z, 0, 1, 0, honey, gain * 0.64)
  for (const [j, [w, t, tint]] of [
    [0.33, 0.78, yellow],
    [0.73, 0.97, cream],
    [1, 0.6, yellow],
    [0.8, -0.64, honey],
  ].entries()) {
    for (let k = 0; k < 10; k++) {
      const a = heading + (turn * k) / 10
      const step = k & 1
      const reach = r * w * (1 - 0.112 * step)
      const i = put(
        x + reach * cos(a),
        y + h * (t - (j === 1 ? 0.215 * step : 0)),
        z + reach * sin(a),
        cos(a),
        1,
        sin(a),
        tint,
        gain * (1 - 0.16 * step),
      )
      if (!j) indices.push(p, p + 1 + ((k + 1) % 10), i)
      else if (!k) join(indices, i - 10, i, 10)
    }
  }
}

export function closeDisc(put, indices, rays, sites) {
  sepals(put, indices, 0.026, -0.001)
  for (const [i, [length, lift]] of rays.entries()) {
    const a = ((i + 0.16 * (lift - 0.5)) * turn) / rays.length
    const c = cos(a),
      s = sin(a),
      slope = 0.31 * lift - 0.185
    const reach = 0.048 + length * 0.011
    strip(
      indices,
      16,
      6,
      (t, n) => {
        const end = t ** 7
        const w = (0.0039 + 0.0088 * sin(2.73 * t) ** 0.91) * (0.91 + 0.18 * lift)
        const scallop = end * (0.00226 * n * n + 0.00058 * cos(3 * PI * n + lift))
        const r = 0.008 + reach * t - scallop
        const f = n * w + sin(PI * t) * 0.004 * (2 * length - 1)
        const ridge = cos(n * 3 * PI + 0.31 * sin(4 * t + length))
        const crease = 0.00042 * ridge * sin(2.9 * t) + 0.0011 * end * (0.4 + lift)
        const bend = 0.0064 * sin(PI * 0.96 * t) + t * slope * reach
        const h = 0.0015 + bend + n * w * (0.115 * n + (lift - 0.5) * t) + crease
        const light = (0.603 + 0.427 * t + 0.079 * lift) * (1 + 0.061 * ridge - 0.068 * n * n)
        return put(c * r - s * f, h, s * r + c * f, 0, 1, 0, t < 0.12 ? cream : ivory, light)
      },
      sites,
      'ray',
    )
  }
  const cap = put(0, 0.017, 0, 0, 1, 0, yellow)
  let prev
  for (const [y, r, tint, gain] of [
    [0.0164, 0.006, yellow, 0.99],
    [0.014, 0.0121, yellow, 0.94],
    [0.0104, 0.0162, yellow, 0.84],
    [0.006, 0.0183, honey, 0.97],
    [0.001, 0.016, green, 0.74],
    [-0.003, 0.0122, green, 0.58],
    [-0.004, 0.002, green, 0.55],
  ]) {
    prev = ring(put, indices, prev, 39, y, r, tint, gain)
  }
  for (let k = 0; k < 39; k++) indices.push(cap, cap + 1 + ((k + 1) % 39), cap + 1 + k)
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.35) / 24,
      r = 0.016 * sqrt(t),
      a = 2.39996 * i
    floret(put, indices, r * cos(a), 0.0164 - 0.006 * t, r * sin(a), 0.00279, 0.0039, a, 0.76 + 0.37 * t)
  }
  for (let i = 0; i < 28; i++) {
    const a = (turn * i) / 28
    floret(
      put,
      indices,
      0.0172 * cos(a),
      0.0077,
      0.0172 * sin(a),
      0.00186,
      0.0036,
      a,
      0.88 + 0.18 * sin(a * 11),
    )
  }
}

function stamen(put, indices, angle, h) {
  const c = cos(angle),
    s = sin(angle)
  let prev
  const offset =
    (r, d) =>
    (x, y, z, ...args) =>
      put(x + c * r - s * d, y, z + s * r + c * d, ...args)
  for (let j = 0; j <= 7; j++) {
    const t = j / 7
    const r = 0.0034 + 0.0086 * t * t
    prev = ring(offset(r, 0), indices, prev, 8, t * h, 0.00164 - 0.00076 * t, white, 0.75 + 0.41 * t, true)
  }
  // Two pollen sacs straddle the curved filament.
  for (const sign of [-1, 1]) {
    const local = offset(0.012, sign * 0.00132)
    const base = local(0, h - 0.0024, 0, 0, -1, 0, honey)
    let row
    for (let j = 1; j <= 5; j++) {
      const a = (j * PI) / 6
      row = ring(
        local,
        indices,
        row,
        8,
        h + 0.0021 - 0.0045 * cos(a),
        0.00176 * sin(a),
        j > 3 ? cream : yellow,
        0.81 + 0.061 * j,
        true,
      )
    }
    const top = local(0, h + 0.0066, 0, 0, 1, 0, cream)
    for (let j = 0; j < 8; j++) {
      const next = (j + 1) % 8
      indices.push(base, base + 1 + j, base + 1 + next, top, row + next, row + j)
    }
  }
}

export function closeBell(put, indices, reach, spread, iris, sites) {
  sepals(put, indices, 0.022, 0.012)
  const throat = put(0, -0.0033, 0, 0, -1, 0, cream, 0.63)
  const sides = 80
  for (let j = 0; j <= 20; j++) {
    const t = j / 20
    const flare = t ** 5
    const width = 0.31 + 0.383 * (1 - (1 - t) ** 9) + 0.307 * t ** 3
    const cut = 0.188 * flare
    for (let i = 0; i < sides; i++) {
      const a = (turn * i) / sides,
        phase = a * 5
      const lobe = 0.5 + 0.5 * cos(phase)
      const rib = cos(phase * 3)
      const r = spread * width * (0.91 + (0.14 + 0.15 * flare) * lobe + 0.018 * rib)
      const h = reach * (t - cut * (1 - lobe)) - 0.0023 * lobe * t ** 14
      const f = a + 0.21 * t
      const tint = j >= 19 ? paper : iris
      const veins = 1 + 0.073 * rib + 0.05 * cos(phase * 6)
      const value = (0.664 + 0.53 * t) * (0.81 + 0.45 * lobe) * veins
      const index = put(r * cos(f), h, r * sin(f), cos(f), 0, sin(f), tint, value)
      if (sites && !j && !i) sites.push({ start: index, columns: sides, rows: 20, kind: 'bell' })
      if (!j) indices.push(throat, index, throat + 1 + ((i + 1) % sides))
      else if (!i) join(indices, index, index - sides, sides)
    }
  }
  for (let i = 0; i < 5; i++)
    stamen(put, indices, (turn * (i + 0.5)) / 5, reach * (0.75 + 0.084 * sin(2.2 * i)))
}
