// Independent integration over the planet's physical surface, rather than
// the projected annuli in the instrument. Coordinates in planet radii.
import { strict as assert } from 'node:assert'
import { lambertDisk, transmittance, irradiance, planetshine } from '../web/planetshine.js'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { sunlightOn, systemShadows } from '../web/penumbra.js'

function reference(k, c) {
  const n = 2480,
    m = 1600,
    side = Math.sqrt(1 - c * c)
  const xs = Array.from({ length: m }, (_, i) => Math.cos(((i + 0.5) * Math.PI) / m))
  let power = 0,
    east = 0
  for (let j = 0; j < n; j++) {
    const w = (j + 0.5) / n,
      t = 1 - (1 - k) * w * w
    // In the observer's frame the centre is at (0,0,d). A unit normal
    // has z=-t. The cosine of emission is (t-k) / relative distance.
    const a = Math.sqrt(1 - t * t)
    const sep2 = (1 - k) ** 2 + 2 * k * (1 - t)
    const radiance = ((t - k) * 2 * (1 - k) * w) / (sep2 * sep2)
    let y = 0,
      x = 0
    for (let i = 0; i < m; i++) {
      const dx = a * xs[i],
        lit = Math.max(0, c * t + side * dx)
      y += lit
      x += dx * lit
    }
    power += (1 - k * t) * y * radiance
    east += k * x * radiance
  }
  const gain = (k * k * 2) / (n * m)
  return [power * gain, east * gain]
}
let count = 0,
  worst = 0,
  far = 0,
  shadows = 0,
  shadeError = 0
for (const c of [-1, -0.99, -0.87, -0.74, -0.33, -0.008, 0, 0.19, 0.56, 0.91, 1]) {
  for (const k of [0.00002, 0.005, 0.19, 0.31, 0.49, 0.68, 0.86, 0.95, 0.989]) {
    const q = lambertDisk(k, c),
      r = reference(k, c)
    assert(q[0] >= 0 && q[1] >= 0 && q[0] <= k * k)
    const error = Math.hypot(q[0] - r[0], q[1] - r[1]) / k ** 2
    if (error > worst && error > 1e-5) console.log({ k, c, q, r, error })
    worst = Math.max(worst, error)
    count++
  }
  const k = 1e-8,
    alpha = Math.acos(c)
  const limit = (2 * (Math.sin(alpha) + (Math.PI - alpha) * Math.cos(alpha))) / (3 * Math.PI)
  far = Math.max(far, Math.abs(lambertDisk(k, c)[0] / k ** 2 - limit))
}
console.log({ count, worst, far })
assert(far < 1e-7)
assert(worst < 0.00002)
let total = 0
for (const a of stars) {
  for (const list of systemShadows(a.id).values()) {
    assert.equal(list.length, 1)
    const q = list[0]
    for (let i = 0; i < 256; i++) {
      const z = (i + 0.5) / 128 - 1,
        m = Math.sqrt(1 - z * z),
        t = i * 2.39996322973
      const n = [m * Math.sin(t), m * Math.cos(t), z]
      const test = transmittance(q, n)
      const base = sunlightOn(q, n).fraction
      if (Math.abs(test - base) > shadeError && Math.abs(test - base) > 1e-8)
        console.log(a.id, q.way, i, test, base)
      shadeError = Math.max(shadeError, Math.abs(test - base))
      if (test < 0.9999) shadows++
      total++
    }
  }
}
console.log({ shadows, total, shadeError })
assert(total === 64256 && shadows > 500)
assert(shadeError < 1e-8)
const station = fieldAt(0, 0)
const body = station.bodies[2]
const dilute = planetshine(station)
assert(dilute.flux > 0)
assert(!irradiance(station, { ...body, shadow: { full: true } }))
assert(!irradiance({ ...station, light: { ...station.light, spectral: 5 } }, body))
// Artificial foreground covers exactly one half in the symmetric limit
// (and removes the luminous centre). The centroid must move away from it.
const c = {
  ...body,
  n: [0, 0, 1],
  phase: 1,
  light: [0, 0, -1],
  half: Math.asin(0.004),
  distance: body.radius / 0.004,
}
const obs = { n: [Math.sin(0.35), 0, Math.cos(0.35)], distance: c.distance * 0.5, half: 0.35 }
const f = { ...station, discs: [c, obs] }
let full = irradiance(f, c)
c.shadow = { disc: obs, full: false }
const part = irradiance(f, c)
assert(Math.abs(part.flux / full.flux - 0.5) < 0.006)
assert(part.vector[0] < 0)
console.log('PASS near hemisphere, far field, lit crescents, disk masks and finite penumbra')
