// Rebuild with node tools/ship/waterbow.mjs --write. These are angular
// phase functions for water spray. They contain no scene or sky pixels.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { PI, asin, sin, cos, exp, sqrt, min, max, floor, round } = Math
const width = 1024,
  levels = 8,
  low = 0.48,
  high = 0.85
const step = (high - low) / width

// Sellmeier terms for liquid water at 20 C. Wavelengths in micrometres.
// Daimon & Masumura (2007), doi:10.1364/AO.46.003811
const liquid = [
  [0.5684027565, 0.005101829712],
  [0.1726177391, 0.01821153936],
  [0.02086189578, 0.02620722293],
  [0.1130748688, 10.69792721],
]
export function dispersion(nm) {
  const w = (nm / 1000) ** 2
  return sqrt(liquid.reduce((n, [a, b]) => n + (a * w) / (w - b), 1))
}
// Smooth fits to the 1931 observer from Wyman, Sloan & Shirley,
// JCGT 2(2), Table 1. https://jcgt.org/published/0002/02/01/
const bands = [
  [
    [0.362, 442, 0.0624, 0.0374],
    [1.056, 599.8, 0.0264, 0.0323],
    [-0.065, 501.1, 0.049, 0.0382],
  ],
  [
    [0.821, 568.8, 0.0213, 0.0247],
    [0.286, 530.9, 0.0613, 0.0322],
  ],
  [
    [1.217, 437, 0.0845, 0.0278],
    [0.681, 459, 0.0385, 0.0725],
  ],
]
function observer(wave) {
  const [x, y, z] = bands.map((curve) =>
    curve.reduce((sum, [h, mid, left, right]) => {
      const k = (wave - mid) * (wave < mid ? left : right)
      return sum + h * exp(-0.5 * k * k)
    }, 0),
  )
  return [
    3.24045 * x - 1.53714 * y - 0.49853 * z,
    -0.96927 * x + 1.87601 * y + 0.04156 * z,
    0.05564 * x - 0.20403 * y + 1.05723 * z,
  ]
}

export function deflection(i, n, order) {
  const r = asin(sin(i) / n)
  return order === 1 ? 4 * r - 2 * i : PI + 2 * i - 6 * r
}

// Equal-area rings of a sphere intercept equal flux. Split the two
// polarisations on entry, retain the same polarisation on each internal
// bounce, and transmit the ray back out. Use one cell of solid angle
// per column (d cos theta) so the caustic is integrable at the turn.
function rays(wave) {
  const n = dispersion(wave)
  const knots = 65536
  const totals = new Float64Array(width)
  for (let k = 0; k < knots; k++) {
    const q = (k + 0.5) / knots
    const i = asin(sqrt(q))
    const u = sqrt(1 - q)
    const v = sqrt(1 - q / (n * n))
    const s = ((u - n * v) / (u + n * v)) ** 2
    const p = ((v - n * u) / (v + n * u)) ** 2
    for (let j = 1; j <= 2; j++) {
      const theta = deflection(i, n, j)
      const x = (cos(theta) - low) / step - 0.5
      if (x < 0 || x >= width - 1) continue
      const a = floor(x)
      const energy = ((s ** j * (1 - s) ** 2 + p ** j * (1 - p) ** 2) * 0.5) / knots
      totals[a] += energy * (1 - (x - a))
      totals[a + 1] += energy * (x - a)
    }
  }
  return totals
}

function spectrum() {
  const sum = new Float64Array(3 * width),
    white = [0, 0, 0]
  for (let w = 380; w <= 740; w += 5) {
    const light = observer(w),
      intensity = rays(w)
    for (let i = 0; i < 3; i++) {
      white[i] += light[i]
      for (let k = 0; k < width; k++) sum[3 * k + i] += intensity[k] * light[i]
    }
  }
  return sum.map((a, i) => a / white[i % 3])
}

function profile(source, sigma) {
  // Convolve the projected solar disc with a tunable width representing
  // the mix of drop sizes. This approximates finite-width features.
  // No coherent interference terms are included.
  const blur = (sigma * PI) / 180 / step
  const disc = (0.2666 * PI) / 180 / step
  const extent = Math.ceil(4 * blur + disc)
  const kernel = new Float64Array(2 * extent + 1)
  const result = new Float64Array(source.length)
  for (let i = 0; i < width; i++) {
    const axis = low + (i + 0.5) * step
    const scale = sqrt(1 - axis * axis)
    const half = disc * scale,
      s = blur * scale
    const range = Math.ceil(4 * s + half)
    // Solar disc projected onto the radial axis.
    let total = 0
    for (let k = -range; k <= range; k++) {
      let mix = 0
      for (let j = -10; j <= 10; j++) {
        const u = j / 10.5
        const a = (k + u * half) / s
        mix += sqrt(1 - u * u) * exp(-0.5 * a * a)
      }
      kernel[k + extent] = mix
      total += mix
    }
    for (let k = max(0, i - range); k <= min(width - 1, i + range); k++) {
      const weight = kernel[k - i + extent] / total
      for (let a = 0; a < 3; a++) result[3 * k + a] += weight * source[3 * i + a]
    }
  }
  return result
}

export function table() {
  const radiance = spectrum()
  const rows = Array.from({ length: levels }, (_, i) => profile(radiance, 0.12 * 1.53 ** i))
  const peak = Math.max(...rows[0])
  // Keep a common exposure for both bows and all rows. Store linear RGB.
  const buffer = Buffer.alloc(width * levels * 4)
  for (const [y, data] of rows.entries())
    for (let x = 0; x < width; x++) {
      const k = 4 * (y * width + x)
      for (let i = 0; i < 3; i++) buffer[k + i] = round(255 * min(1, max(0, data[3 * x + i] / peak)))
      buffer[k + 3] = 255
    }
  return buffer
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const image = table()
  const file = 'web/prismtable.js'
  const str =
    '// Generated by tools/ship/waterbow.mjs\nexport const bins = ' +
    width +
    '\nexport const levels = ' +
    levels +
    '\nexport const bounds = [' +
    low +
    ', ' +
    high +
    ']\nexport const angles =\n' +
    image
      .toString('base64')
      .match(/.{1,94}/g)
      .map((line) => "  '" + line + "'")
      .join(' +\n') +
    '\n'
  if (process.argv.includes('--write')) writeFileSync(file, str)
  else if (str !== readFileSync(file, 'utf8')) throw Error('Regenerate ' + file + ' with --write')
  console.log('Water spray', width, levels, low, high, image.length)
}
