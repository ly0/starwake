import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { sectionFrame, sectionReading } from '../web/docksection.js'
import { serviceBay } from '../web/stationgauge.js'
import { shipModel } from '../web/shipkeys.js'
import { capsuleClass } from '../web/capspec.js'

const port = { site: { gate: false, yard: false } }
let accepted = 0,
  checked = 0
assert.equal(sectionReading(catalog, [port], 'yes'), undefined)
for (let i = 0; i <= capsuleClass; i++) {
  const ship = { index: shipModel(i) }
  for (const key of ['gate', 'yard']) {
    assert.equal(sectionReading(catalog, [ship, { site: { [key]: true } }], 'yes'), undefined)
  }
  const candidate = sectionReading(catalog, [port, ship], 'yes')
  const { fit } = candidate
  assert(Number.isFinite(fit.span) && fit.span > 0, String(i))
  assert(fit.beam > 0 && fit.height > 0 && Math.max(fit.length, fit.beam, fit.height) <= fit.span, String(i))
  const fits = fit.span + 2 * serviceBay.margin <= Math.min(serviceBay.depth, serviceBay.bore)
  assert.equal(candidate.go, fits, String(i))
  if (fits) accepted++
  for (const word of ['yes', 'no', '']) {
    const state = sectionReading(catalog, [ship, port], word)
    assert.equal(state.go, fits && word === 'yes')
    if (state.go) {
      assert.equal(state.end, serviceBay.depth / 2000)
      assert(state.end - state.swept >= serviceBay.margin / 1000)
      assert(state.swept + serviceBay.margin / 1000 <= serviceBay.bore / 2000)
    } else {
      assert(state.end + state.swept <= -serviceBay.margin / 1000 + 1e-10)
    }
    for (const [w, h] of [
      [320, 486],
      [360, 295],
      [420, 678],
      [1280, 650],
      [1920, 1080],
      [2560, 1080],
    ]) {
      let prev = -Infinity
      for (let n = 0; n <= 24; n++) {
        const step = n / 24
        const a = sectionFrame(state, w, h, step, false)
        const b = sectionFrame(state, w, h, step, true)
        assert.equal(a.x, b.x)
        assert.equal(a.status, b.status)
        assert(a.x >= prev - 1e-8 && a.x <= state.end + 1e-8)
        assert.equal(a.status === '停稳', state.go && n === 24)
        prev = a.x
        for (const f of [a, b]) {
          const center = f.cx + (f.axial ? 0 : f.x) * f.k
          assert(center - state.swept * f.k >= 0 && center + state.swept * f.k <= f.width)
          assert(f.cy - state.swept * f.k >= 0 && f.cy + state.swept * f.k <= f.height)
          checked++
        }
      }
    }
  }
}
assert.equal(accepted, 201)
console.log('PASS longitudinal and axial bay views', {
  accepted,
  denied: capsuleClass + 1 - accepted,
  checked,
})
