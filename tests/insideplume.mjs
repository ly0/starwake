// Compare the browser-generated 360 degree field with a CPU ray integral.
// No game shader, web texture coordinates or frame matrices on this side.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { lattice, emissivity, grains } from '../web/dustbake.js'
import { stars } from '../web/galaxy.js'
import { scenery } from '../web/regions.js'
const fog = emissivity(stars, scenery),
  noise = grains()
const clamp = (v, hi = 1) => Math.min(hi, Math.max(0, v))
const smooth = (lo, hi, v) => {
  const u = clamp((v - lo) / (hi - lo))
  return u * u * (3 - 2 * u)
}
function sample(field, xyz, dims, tile) {
  const lo = xyz.map((x) => Math.floor(x - 0.5))
  const out = [0, 0, 0, 0]
  for (let j = 0; j < 8; j++) {
    let weight = 1 / 255,
      p = 0
    for (let k = 2; k >= 0; k--) {
      const v = lo[k] + ((j >> k) & 1)
      weight *= 1 - Math.abs(xyz[k] - 0.5 - v)
      p = p * dims[k] + (tile ? v & 63 : clamp(v, dims[k] - 1))
    }
    for (let c = 0; c < 4; c++) out[c] += weight * field[p * 4 + c]
  }
  return out
}
function emission(p, flux) {
  const wind = (k, off) =>
    sample(
      noise,
      p.map((x, i) => 64 * (k * x + (off?.[i] || 0))),
      [64, 64, 64],
      true,
    ).map((x) => x - 0.5)
  const a = wind(0.00078),
    b = wind(0.00213, [a[2] * 0.052, a[1] * 0.052, a[3] * 0.052])
  const c = wind(0.0056, [
    b[1] * 0.044 + a[2] * 0.06,
    b[3] * 0.044 + a[0] * 0.06,
    b[0] * 0.044 + a[1] * 0.06,
  ])
  const d = wind(0.0184, [c[2] * 0.032, c[0] * 0.032, c[1] * 0.032])
  const f = a[3] * 0.86 + b[0] * 0.52 + c[1] * 0.37 + d[2] * 0.21
  const gap = Math.abs(a[1] + 0.72 * b[2] + 0.41 * c[3] + 0.26 * d[0] + 0.12)
  const density = flux[3] * (0.48 + 0.91 * smooth(-0.31, 0.3, f))
  const dark = 1 - smooth(0.002, 0.12, gap),
    ridge = 1 - smooth(0.01, 0.12, Math.abs(gap - 0.15))
  const flame = smooth(0.02, 0.39, b[3] + 0.68 * c[0] + 0.32 * d[1])
  const heat =
    (0.102 + 0.38 * ridge + 0.16 * smooth(-0.017, 0.26, f) + density * 0.47) * (0.78 + 0.79 * flame)
  const col = [0.055, 0.22, 0.63].map((k, i) => {
    const x = k + ([0.36, 0.61, 0.91][i] - k) * smooth(-0.16, 0.18, f)
    const q = 0.58 * x + 0.42 * clamp(flux[i] / Math.max(0.01, flux[3])) ** 2.18
    return (
      (q + [0.41, 0.18, 0.028][i] * smooth(0.05, 0.26, f) * flame) *
      heat *
      density *
      (1 - 0.91 * dark)
    )
  })
  return { col, depth: density * (0.33 + 0.77 * dark) }
}
function reference(star, x, y, w, h) {
  const azimuth = 2 * Math.PI * ((x + 0.5) / w - 0.5),
    elevation = Math.PI * (0.5 - (y + 0.5) / h)
  const r = Math.cos(elevation)
  const ray = [r * Math.sin(azimuth), -r * Math.cos(azimuth), Math.sin(elevation)]
  const sum = [0, 0, 0],
    eye = [star.x, star.y, star.z]
  let trans = 1
  for (let i = 0; i < 160 && trans > 0.045; i++) {
    const ds = 2.5 + 0.066 * i
    const d = 2.5 * i + 0.033 * i * (i - 1) + 0.5 * ds
    const p = ray.map((n, k) => eye[k] + n * d)
    const xyz = p.map((v, k) => (v - lattice.origin[k]) / lattice.cell)
    if (xyz.some((v, k) => v < 0 || v >= lattice.size[k])) break
    const val = sample(fog, xyz, lattice.size, false).map((t) => t * smooth(3, 31, d))
    if (val[3] <= 0.004) continue
    const { col, depth } = emission(p, val)
    for (let j = 0; j < 3; j++) sum[j] += trans * ds * col[j]
    trans *= Math.exp(-0.11 * depth * ds)
  }
  return sum.map((v) => 255 * (1 - Math.exp(-0.086 * v)))
}
const probes = [0, 16, 80, 1523, 2300, 4095, 0]
await game(async (pilot) => {
  const { p } = await pilot(1080, 720)
  const data = await p.evaluate(async (probes) => {
    const { skyPlume } = await import('/stardust.js')
    const { dropLight, sightLight } = await import('/dustlight.js')
    const slot = { galaxyLight: { value: null }, galaxyGain: { value: 0 } }
    const cases = []
    function sample(id) {
      return new Promise((resolve, reject) => {
        const clock = setTimeout(() => reject(Error('missing panorama ' + id)), 7600)
        skyPlume(id, (surface) => {
          clearTimeout(clock)
          resolve(surface)
        })
      })
    }
    for (const id of probes) {
      const sheet = await sample(id)
      const { width: w, height: h } = sheet
      const data = sheet.getContext('2d').getImageData(0, 0, w, h).data
      const checks = []
      const read = (x, y) => Array.from(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3))
      for (let i = 0; i < 180; i++) {
        const x = i < 5 ? [0, w - 1, w * 0.25, w * 0.75, w * 0.5][i] : (i * 443) % w
        const y = i < 5 ? h * 0.5 : (i * 37) % h
        checks.push([x, y, ...read(x, y)])
      }
      sightLight(slot, id)
      if (slot.galaxyLight.value?.image !== sheet) throw Error('stale cache')
      cases.push({ id, w, h, checks })
    }
    let cancelled = false
    const stop = skyPlume(1866, () => {
      cancelled = true
    })
    stop?.()
    sightLight(slot, 1867)
    sightLight(slot, 80)
    const current = await sample(80)
    if (cancelled || slot.galaxyLight.value?.image !== current) throw Error('late bind')
    localStorage.swSaver = 'true'
    sightLight(slot, 16)
    if (slot.galaxyLight.value || slot.galaxyGain.value) throw Error('saver')
    localStorage.swSaver = 'false'
    sightLight(slot, 80)
    if (!slot.galaxyLight.value) throw Error('restore')
    dropLight(slot)
    return cases
  }, probes)
  const means = []
  for (const { id, w, h, checks } of data) {
    const error = [],
      flipped = []
    for (const [x, y, ...rgb] of checks) {
      const predicted = reference(stars[id], x, y, w, h)
      const wrong = reference(stars[id], w - 1 - x, h - 1 - y, w, h)
      for (let j = 0; j < 3; j++) {
        error.push(Math.abs(predicted[j] - rgb[j]))
        flipped.push(Math.abs(wrong[j] - rgb[j]))
      }
    }
    const mean = (t) => t.reduce((v, k) => v + k, 0) / t.length
    console.log(
      id,
      'mean',
      mean(error).toFixed(3),
      'peak',
      Math.max(...error).toFixed(2),
      'opposite',
      mean(flipped).toFixed(2),
    )
    means.push(mean(error))
    assert.ok(mean(error) < 3 && mean(error) * 4 < mean(flipped))
  }
  assert.deepEqual(data[0].checks, data.at(-1).checks)
  assert.notDeepEqual(data[0].checks, data[1].checks)
  console.log(
    'PASS',
    probes.length * 180,
    'independent rays, same field after return jump, cancellation and saver. Worst mean channel error',
    Math.max(...means),
  )
})
