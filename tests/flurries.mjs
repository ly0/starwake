import assert from 'node:assert/strict'
import { localOutlook, localWeather, atAltitude, rainfallLabel, snowLine } from '../web/rainfield.js'

const chart = { radius: 5580000, seed: 4133870234, air: 0.75, terrain: 7 }
let levels = 0,
  steps = 0,
  peak = 0,
  low = Infinity,
  high = -Infinity
for (const terrain of [7, 0]) {
  const site = { ...chart, terrain }
  const forecast = localWeather(site)
  for (const lat of [0, 0.4123, -0.4123, 1.54321, -Math.PI / 2, Math.PI / 2]) {
    const at = [lat, 0.392]
    for (const seconds of [0, 1151293.212, 1826501205, 1826501205.25, 1826503642.333]) {
      const ice = snowLine(site, lat, seconds)
      low = Math.min(low, ice)
      high = Math.max(high, ice)
      assert.ok(ice > 490 && ice < 870)
      assert.equal(ice, snowLine(site, -lat, seconds))
      assert.ok(Math.abs(ice - snowLine(site, lat, seconds + 1)) < 0.116)
      const base = forecast(at, ice, { seconds, preset: 'squall' })
      assert.equal(base.cold, 0.5)
      assert.equal(base.snow, base.rain)
      assert.equal(rainfallLabel(base.falling, base.dim, base.cold), '雨夹雪')
      const copy = { ...base }
      let prior
      for (let h = -100; h <= 6020; h += 3) {
        const w = atAltitude(base, h)
        assert.ok(w.rain >= 0 && w.snow >= 0 && Math.abs(w.rain + w.snow - w.falling) < 1e-12)
        if (prior) {
          assert.ok(w.cold >= prior.cold && w.falling <= prior.falling)
          assert.ok(Math.abs(w.snow - prior.snow) < 0.017 && Math.abs(w.rain - prior.rain) < 0.017)
        }
        if (h < ice - 136) assert.equal(w.snow, 0)
        if (h > ice + 136) assert.equal(w.rain, 0)
        if (h >= 3910) assert.equal(w.falling, 0)
        prior = w
        levels++
      }
      assert.deepEqual(base, copy)
      assert.match(localOutlook(prior), /高空无降水/)
    }
  }
}
const at = [0.302, -1.133]
for (const h of [62, 482, 598, 740, 960, 2651, 4140]) {
  const flight = localWeather(chart)
  let prior
  for (const [i, preset] of ['clear', 'squall', 'flurry', 'drizzle', 'flurry', 'auto', 'clear'].entries()) {
    for (let j = 0; j < 241; j++) {
      const weather = flight(at, h, { preset, seconds: 1563040 + (240 * i + j) / 60 })
      if (prior)
        for (const k of ['wet', 'dim', 'snow', 'rain', 'front']) {
          const diff = Math.abs(weather[k] - prior[k])
          peak = Math.max(peak, diff)
          if (j === 0) assert.equal(diff, 0)
        }
      prior = weather
      steps++
    }
    if (preset === 'flurry' && h < 2360) {
      assert.match(localOutlook(prior), /^大雪 · 地表积雪/)
      assert.equal(prior.rain, 0)
    }
  }
}
assert.ok(peak < 0.052)
assert.equal(atAltitude(null, 121), null)
console.log({ levels, steps, peak, low, high })

import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { decode } from '../web/keel.js'
import { submesh } from '../web/rotors.js'
import { markSnowAccess } from '../web/sandpiper.js'

// The same mesh is reused by parked and flying pilots. Check the
// cockpit on the actual hull and every drive, without rendering a page.
const rig = JSON.parse(
  await readFile(new URL('../web/media/descent/sandpiper.json', import.meta.url), 'utf8'),
)
const bytes = await readFile(new URL('../web/media/descent/sandpiper.bin', import.meta.url))
const { layers } = decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), null)
const pieces = rig.parts
  .filter((p) => p.steel)
  .map(({ group, steel }) => ({
    name: group,
    geometry: submesh(layers[0], ...steel, new Vector3(...rig.groups[group].pivot)),
  }))
markSnowAccess(pieces, rig.groups)
let covered = 0,
  bare = 0,
  rotor = 0,
  exposed = 0
for (const { geometry, name } of pieces) {
  const { position: p, snowAccess: a } = geometry.attributes
  if (name === 'windscreen') {
    assert.equal(a, undefined)
    continue
  }
  assert.equal(p.count, a.count)
  for (let i = 0; i < a.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const value = a.getX(i)
    if (rig.groups[name].motion === 'rotor') {
      rotor++
      assert.equal(value, 0)
    }
    if (name !== 'pressureHull') continue
    if (Math.abs(x) < 0.62 && y > 0 && y < 0.84 && z > -3.51 && z < -1.96) {
      covered++
      if (value) bare++
    }
    if (Math.abs(x) > 1.21 && y > 0.336 && z < 2.8) {
      assert.equal(value, 1)
      exposed++
    }
  }
  geometry.dispose()
}
for (const g of layers) g.dispose()
console.log({ covered, bare, rotor, exposed })
assert.equal(bare, 0)
assert.ok(covered > 50 && exposed > 1000 && rotor > 200)
