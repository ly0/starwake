import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { sunlight, cameraLight, fluxLabel } from '../web/solarflux.js'
import { fieldAt } from '../web/parallax.js'
import { solarExposure } from '../web/daylight.js'
import { transferAt, flightField } from '../web/sightline.js'

const au = 149597870.7
let maxError = 0,
  min = Infinity,
  max = 0,
  gates = 0,
  sites = 0,
  stops = 0
const count = {}
for (const a of stars) {
  for (const [n, w] of a.ways.entries()) {
    const field = fieldAt(a.id, n)
    const observed = sunlight(field)
    const { kind, fraction } = solarExposure(field)
    count[kind] = (count[kind] || 0) + 1
    if (a.gates.includes(n)) gates++
    if (w[5]) stops++
    sites++
    if (a.star === 5) {
      assert.equal(observed, null)
      continue
    }
    const d2 = w[0] ** 2 + w[1] ** 2 + w[6] ** 2
    const physical = ((au * au) / d2) * fraction
    const error = physical === 0 ? observed.direct : Math.abs(observed.direct / physical - 1)
    maxError = Math.max(maxError, error)
    assert(error < 2e-14)
    assert(observed.direct >= 0 && observed.direct <= observed.open)
    const label = fluxLabel(observed.direct)
    assert(!/NaN|Infinity/.test(label))
    const light = cameraLight(observed)
    assert(light.halo > 0 && light.halo <= 2)
    assert(light.direct > 0 && light.direct <= 2)
    assert.equal(light.veil === 0, fraction === 0)
    if (kind === 'clear' && (w[5] || a.gates.includes(n))) {
      min = Math.min(min, physical)
      max = Math.max(max, physical)
    }
  }
}
assert.equal(sites, 115712)
assert.equal(gates, 11088)
assert.equal(stops, 15206)
const sample = (n) => sunlight(fieldAt(0, n))
const home = sample(0),
  far = sample(35),
  primary = sample(5),
  dark = sample(12)
assert(Math.abs(home.direct / far.direct - 1179) < 1)
assert(primary.range < home.range && primary.direct < home.direct)
assert.equal(dark.direct, 0)
assert.equal(cameraLight(dark).veil, 0)
assert(cameraLight(far).direct < cameraLight(home).direct)
for (let j = 1; j <= 8; j++) {
  const x = sunlight(fieldAt(0, 0, [au * j, 250, 62]))
  const y = sunlight(fieldAt(0, 0, [au * j * 2, 500, 124]))
  assert(Math.abs(x.open / y.open - 4) < 1e-12)
}
console.log('PASS sky, direct flux, eclipse and camera exposure', {
  sites,
  stops,
  gates,
  count,
  min,
  max,
  maxError,
  ratio: home.direct / far.direct,
})

// A trajectory is sampled by distance, never by interpolating endpoint
// irradiances. When the eye is inside the folded region the sky is suppressed.
let stopsInShadow = 0
for (const [from, to] of [
  [0, 34],
  [0, 35],
  [12, 34],
  [0, 18],
  [35, 0],
]) {
  const eye = flightField()
  for (let tick = 0; tick <= 500; tick++) {
    const trip = transferAt(0, from, to, 0, tick / 500)
    const { chart, fade } = eye(0, from, trip)
    if (!fade) {
      stopsInShadow++
      continue
    }
    const light = sunlight(chart)
    const d2 = trip.observer.reduce((a, k) => a + k * k, 0)
    assert(Math.abs(light.open / ((au * au) / d2) - 1) < 1e-12)
    assert.equal(solarExposure(chart).fraction * light.open, light.direct)
  }
}
assert(stopsInShadow > 0)
console.log('PASS moving observer including', stopsInShadow, 'hidden exposures')
