// node tools/ship/plunge.mjs --write
// A shallow, depth-averaged circulation model for the hanging valley.
// Project on a staggered grid; the cliff is closed, the lake is open.
// Only mean transport is baked. The spray and folds continue to move.
import { readFile, writeFile } from 'node:fs/promises'
import { chartworld } from '../../tests/chartworld.mjs'
import { Crust, offsetPoint } from '../../web/crust.js'
import { springCenter } from '../../web/overfall.js'
import { jets } from '../../web/cascadejets.js'
const { sqrt, min, max, abs, exp, sin, cos, round, floor } = Math
const n = 128,
  size = 112,
  step = size / n,
  cells = n * n
const grid = () => new Float64Array(cells)
const x = (i) => ((i % n) + 0.5) * step - size / 2
const z = (i) => (floor(i / n) + 0.5) * step - size / 2
const [chart] = await chartworld('overfallProof')
const c = new Crust(chart),
  s = c.spring
const [a, b] = s.axis,
  fall = sqrt((2 * s.rise) / chart.gravity),
  reach = fall * s.speed
const depth = grid(),
  air = grid(),
  source = grid(),
  stirred = grid()
const wet = []
for (let i = 0; i < cells; i++) {
  const d = s.lip - reach - z(i),
    w = x(i) + springCenter(0)
  const at = offsetPoint(chart.sites[s.site].at, s.mouth[0] + a * d + b * w, s.mouth[1] + b * d - a * w, c.R)
  const h = -c.at(at)
  if (h <= 0.06) continue
  depth[i] = min(1, h / 3)
  wet.push(i)
}
// Integrate the individual stream ribbons over the launch interval.
// Downward entrainment in the narrow jet. Air rises through a broader
// region around it. The return width is derived from impact speed.
const lanes = 48
for (let j = 0; j < jets.length; j += 4) {
  const [middle, radius, speed, transmission] = jets.slice(j, j + 4)
  for (let lane = 0; lane < lanes; lane++) {
    const p = ((lane + 0.5) * 2) / lanes - 1,
      h = middle + p * radius
    const tx = h * 1.671 + 1.822 * sin(h * 0.454) + 0.61 * cos(2.43 * h)
    const tz = reach * (speed - 1 + 0.042 * (0.69 * sin(h * 1.17) + 0.46 * cos(h * 0.57)))
    const strength = (transmission * radius * (1 - p * p) * speed) / lanes
    const widen = chart.gravity * fall * 0.094
    for (const i of wet) {
      const dx = x(i) - tx,
        dz = z(i) - tz
      if (abs(dx) > 26 || abs(dz) > 32) continue
      const jet = exp(-0.5 * ((dx / 2.15) ** 2 + (dz / 2.86) ** 2))
      const up = exp(-0.5 * ((dx / widen) ** 2 + ((dz - speed * 2.36) / (widen * 1.23)) ** 2))
      source[i] += strength * (up - 0.795 * jet)
      air[i] += strength * (0.69 * up + 0.83 * jet)
      stirred[i] += strength * jet
    }
  }
}
const sum = (f) => wet.reduce((v, i) => v + f[i], 0)
const high = (f) => wet.reduce((v, i) => max(v, abs(f[i])), 0)
const endflow = 2 * s.speed * 11.6,
  norm = endflow / (step * step * sum(source))
const maxAir = high(air),
  maxJet = high(stirred)
for (const i of wet) {
  source[i] *= norm * step * step
  air[i] /= maxAir
  stirred[i] /= maxJet
}

// Each edge transports the same volume on both sides. Zero transport
// through dry faces. The outer lake has zero reference pressure.
const east = grid(),
  south = grid(),
  west = grid(),
  north = grid(),
  diag = grid()
const cross = (i, j) => min(depth[i], depth[j])
for (const i of wet) {
  east[i] = i % n === n - 1 ? depth[i] : cross(i, i + 1)
  west[i] = i % n === 0 ? depth[i] : cross(i, i - 1)
  north[i] = i < n ? depth[i] : cross(i, i - n)
  south[i] = i >= cells - n ? depth[i] : cross(i, i + n)
  diag[i] = east[i] + west[i] + north[i] + south[i]
}
const pressure = grid(),
  r = source.slice(),
  p = source.slice(),
  Ap = grid()
let iter = 0,
  rr = wet.reduce((v, i) => v + r[i] * r[i], 0)
while (rr > 1e-13 && iter++ < 900) {
  let pAp = 0
  for (const i of wet) {
    const q =
      diag[i] * p[i] -
      (east[i] && i % n !== n - 1 ? east[i] * p[i + 1] : 0) -
      (west[i] && i % n !== 0 ? west[i] * p[i - 1] : 0) -
      (north[i] && i >= n ? north[i] * p[i - n] : 0) -
      (south[i] && i < cells - n ? south[i] * p[i + n] : 0)
    Ap[i] = q
    pAp += p[i] * q
  }
  const a = rr / pAp
  let next = 0
  for (const i of wet) {
    pressure[i] += a * p[i]
    r[i] -= a * Ap[i]
    next += r[i] * r[i]
  }
  for (const i of wet) p[i] = r[i] + (next / rr) * p[i]
  rr = next
}

// Return rollers on either shoulder of the jet, and the counterflows
// below the buttresses. Prescribe circulation at *corners* so adding
// their curl has no effect on the volume balance in any cell.
const curl = new Float64Array((n + 1) ** 2)
const rolls = [
  [-20, -15, 6.2, 7.8, -22.7],
  [17.2, -12.7, 5.4, 6.62, 20.5],
  [-16.3, 10.4, 5.2, 6.8, 15.3],
  [20.2, 9.8, 6.7, 8.7, -22.6],
  [-30.1, 2.7, 4.1, 5.8, -9.1],
  [4, 17, 5.96, 6.07, 14.3],
  [-5.7, -21.93, 4.2, 5.13, 9.8],
  [30.6, -5.41, 5.17, 4.15, 10.2],
]
for (let row = 1; row < n; row++)
  for (let col = 1; col < n; col++) {
    const i = row * n + col
    const edge = min(depth[i], depth[i - 1], depth[i - n], depth[i - n - 1])
    if (!edge) continue
    const tx = x(i) - 0.5 * step,
      tz = z(i) - 0.5 * step
    let spin = 0
    for (const [u, v, w, h, speed] of rolls)
      spin += speed * exp(-0.5 * (((tx - u) / w) ** 2 + ((tz - v) / h) ** 2))
    curl[row * (n + 1) + col] = spin * edge * edge
  }
const ux = grid(),
  uz = grid()
let budget = 0,
  residue = 0,
  wall = 0,
  outflow = 0,
  faces = 0,
  returns = 0
for (const i of wet) {
  const at = i + floor(i / n)
  const l = curl[at],
    m = curl[at + 1],
    u = curl[at + n + 1],
    v = curl[at + n + 2]
  const d = pressure[i]
  const e = east[i] * (d - (i % n === n - 1 ? 0 : pressure[i + 1])) + v - m
  const w = west[i] * (d - (i % n === 0 ? 0 : pressure[i - 1])) + l - u
  const s = south[i] * (d - (i >= cells - n ? 0 : pressure[i + n])) + u - v
  const t = north[i] * (d - (i < n ? 0 : pressure[i - n])) + m - l
  for (const [flow, opening, outer] of [
    [e, east[i], i % n === n - 1],
    [w, west[i], i % n === 0],
    [s, south[i], i >= cells - n],
    [t, north[i], i < n],
  ]) {
    if (!opening) {
      wall = max(wall, abs(flow))
      faces++
    }
    if (outer) outflow += flow
  }
  residue = max(residue, abs(e + w + s + t - source[i]))
  budget += e + w + s + t
  ux[i] = (e - w) / max(1.05, 2 * depth[i]) / step
  uz[i] = (s - t) / max(1.05, 2 * depth[i]) / step
  if (x(i) * ux[i] + z(i) * uz[i] < -3) returns++
}
// Solve a steady source / transport / loss equation for bubbles.
// Track rapid gas escape and slower dissolution independently.
function aerate(life, inject) {
  let old = grid(),
    dst = grid()
  for (let tick = 0; tick < 180; tick++) {
    for (const i of wet) {
      const xx = (i % n) - (0.24 * ux[i]) / step,
        zz = floor(i / n) - (0.24 * uz[i]) / step
      const l = floor(xx),
        h = floor(zz),
        f = xx - l,
        g = zz - h,
        o = h * n + l
      const prev =
        l < 0 || h < 0 || l >= n - 1 || h >= n - 1
          ? 0
          : (1 - g) * ((1 - f) * old[o] + f * old[o + 1]) + g * ((1 - f) * old[o + n] + f * old[o + n + 1])
      dst[i] = 1 - (1 - prev * exp(-0.24 / life)) * exp(-0.24 * inject(i))
    }
    ;[old, dst] = [dst, old]
  }
  return old
}
const plume = aerate(3.48, (i) => 2.42 * air[i] + 1.16 * stirred[i])
const streak = aerate(8.3, (i) => 0.69 * stirred[i] + 0.064 * air[i])
const bytes = Buffer.alloc(4 * cells)
const clip = (x) => min(255, max(0, round(x)))
for (let i = 0; i < cells; i++) {
  bytes[4 * i] = clip(128 + ux[i] * 16)
  bytes[4 * i + 1] = clip(128 + uz[i] * 16)
  bytes[4 * i + 2] = clip(255 * plume[i])
  bytes[4 * i + 3] = clip(255 * streak[i])
}
const base64 = bytes.toString('base64')
const output = `// Generated by tools/ship/plunge.mjs from the hanging valley's wet cells.
export const resolution = ${n}, width = ${size}
export const field = '${base64}'
`
const target = new URL('../../web/poolflow.js', import.meta.url)
const stats = {
  fall,
  reach,
  iter,
  wet: wet.length,
  faces,
  returns,
  residue,
  wall,
  budget,
  outflow,
  peak: [high(ux), high(uz)],
  mix: [sum(plume), sum(streak)],
}
console.log(stats)
if (
  wall !== 0 ||
  !(residue < 1e-6) ||
  !(abs(budget - endflow) < 1e-4 && abs(outflow - endflow) < 1e-4) ||
  !(max(high(ux), high(uz)) < 7.94) ||
  returns < 50 ||
  faces < 50
)
  throw Error('unbalanced basin')
if (process.argv.includes('--write')) await writeFile(target, output)
else if ((await readFile(target, 'utf8')) !== output) throw Error('please rebuild the current atlas')
export { stats }
