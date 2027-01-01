// Compare the browser-generated 360 degree field with a CPU ray integral.
// No game shader, web texture coordinates or frame matrices on this side.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { lattice, emissivity, irradiation, grains } from '../web/dustbake.js'
import { stars } from '../web/galaxy.js'
import { scenery } from '../web/regions.js'
const fog = emissivity(stars, scenery),
  starlight = irradiation(stars),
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
function emission(p, flux, xyz) {
  const source = sample(starlight, xyz, lattice.size, false)
  const twist = 1.33 * Math.log1p(0.012 * Math.hypot(p[0], p[1]))
  const s = Math.sin(twist),
    r = Math.cos(twist)
  const u = [0.73 * (r * p[0] - s * p[1]), r * p[1] + s * p[0], p[2] * 1.18]
  function roll(k, offsets = [], field = u) {
    const g = field.map((x, i) => 64 * (k * x + (offsets[i] || 0)))
    return sample(noise, g, [64, 64, 64], true).map((q) => q - 0.5)
  }
  const a = roll(0.00034)
  const b = roll(0.00088, [a[2] * 0.016, a[1] * 0.016, a[3] * 0.016])
  const c = roll(0.00237, [
    0.039 * a[3] + 0.021 * b[1],
    0.039 * a[2] + 0.021 * b[3],
    0.039 * a[0] + 0.021 * b[0],
  ])
  const d = roll(0.00574, [
    0.014 * c[2] + 0.027 * b[3],
    0.014 * c[0] + 0.027 * b[1],
    0.014 * c[1] + 0.027 * b[2],
  ])
  const e = roll(
    0.0107,
    [0.017 * d[1] + 0.026 * c[3], 0.017 * d[3] + 0.026 * c[2], 0.017 * d[0] + 0.026 * c[0]],
    p,
  )
  const m = smooth(-0.32, 0.45, 0.76 * a[3] + 0.61 * b[0] + 0.4 * c[1] + 0.2 * d[1] + 0.104 * e[1])
  const edge = Math.abs(a[1] + 0.47 * b[2] + 0.243 * c[3] + 0.112 * d[0] + 0.09 * e[2] + 0.041)
  const dust = 1 - smooth(0.02, 0.135, edge)
  const front = 1 - smooth(0, 0.053, Math.abs(edge - 0.15))
  const band = smooth(-0.17, 0.37, b[3] + 0.54 * c[0] + 0.39 * d[3] + 0.21 * e[3])
  const amount = flux[3] * (0.19 + 1.49 * m * m + 0.44 * band)
  const glow = (0.11 + 1.04 * front + 0.32 * m + 0.78 * source[3]) * (0.53 + 1.54 * band)
  const blue = smooth(0.09, 0.67, source[2] + 0.34 * m - 0.43 * source[0])
  const light = Math.max(...source.slice(0, 3)) + 0.029
  const col = [0, 1, 2].map((i) => {
    const scatter = (1 - m) * [0.086, 0.22, 0.66][i] + m * [0.36, 0.76, 0.92][i]
    const stars = 0.45 * scatter + 0.55 * (source[i] / light) ** 2
    const rim = (1 - blue) * [1, 0.41, 0.15][i] + blue * [0.064, 0.62, 1][i]
    return (
      (stars + (rim - stars) * (0.37 + 0.34 * front)) *
      (glow * amount * (1 - 0.985 * dust) + 2.05 * source[3] ** 2)
    )
  })
  return { col, depth: amount * (0.39 + 2.22 * dust) }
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
    const { col, depth } = emission(p, val, xyz)
    const k = 0.11 * depth
    const length = k > 0 ? -Math.expm1(-k * ds) / k : ds
    for (let j = 0; j < 3; j++) sum[j] += trans * length * col[j]
    trans *= Math.exp(-k * ds)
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
