// Check the actual landing deck textures transferred to Chrome. ImageBitmap
// must be flipped at decode time. The local canvas is flipped by WebGL.
import assert from 'node:assert/strict'
import { fieldTest } from './approachlights.mjs'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, wait, click } = await pilot(1412, 794, 0)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart)
    const chart = await p.evaluate(() => messages.descentChart.chart)
    await click('#sw-landing [data-air=close]')
    const result = await p.evaluate(async (chart) => {
      const { Crust } = await import('./crust.js')
      const { padMarkings, apronWidth: w } = await import('./padmarkings.js')
      const { surveyPort, portMesh } = await import('./rangeport.js')
      const c = new Crust(chart)
      const at = (site) => ({ phase: 'air', at: site.at, height: site.h + 210 })
      const reference = document.createElement('canvas')
      const actual = document.createElement('canvas')
      for (const cv of [reference, actual]) cv.width = cv.height = w
      const a = reference.getContext('2d', { willReadFrequently: true })
      const b = actual.getContext('2d', { willReadFrequently: true })
      let ready,
        uploads = 0
      const port = surveyPort(c, await portMesh(), (t) => {
        ready = t
        uploads++
      })
      const plates = port.root.getObjectByName('Survey station plates')
      const tint = () => Array.from(plates.material.map.image.getContext('2d').getImageData(9, 10, 1, 1).data)
      let signsReleased = false
      plates.material.map.addEventListener('dispose', () => {
        signsReleased = true
      })
      const pads = []
      for (const [site, q] of chart.sites.entries()) {
        const state = at(q)
        await port.prime(state)
        port.update(state.at, state.height, 1, state)
        b.setTransform(1, 0, 0, -1, 0, w)
        b.drawImage(ready.image, 0, 0)
        a.reset()
        padMarkings(reference, { seed: c.seed, body: chart.body, site })
        const x = a.getImageData(0, 0, w, w).data,
          y = b.getImageData(0, 0, w, w).data
        let sum = 0,
          wrong = 0,
          flip = 0
        for (let i = 0; i < x.length; i += 4) {
          const j = (w - 1 - Math.floor(i / (w * 4))) * 4 * w + (i % (4 * w))
          let peak = 0
          for (let k = 0; k < 3; k++) {
            const v = Math.abs(x[i + k] - y[i + k])
            peak = Math.max(peak, v)
            sum += v
            flip += Math.abs(x[i + k] - y[j + k])
          }
          if (peak > 8) wrong++
        }
        pads.push({
          site,
          visible: port.root.visible,
          ink: tint(),
          bitmap: ready.image instanceof ImageBitmap && !ready.flipY,
          difference: sum / (3 * w * w),
          wrong: wrong / (w * w),
          inverted: flip / (3 * w * w),
        })
      }
      // The first two jobs must be cancelled when the selected site returns
      // to the currently displayed deck, even if all three promises are awaited.
      const [one, two, three] = chart.sites.map(at)
      await Promise.all([port.prime(one), port.prime(two), port.prime(three)])
      const switched = uploads
      const cancelling = tint()
      const last = ready.image
      port.update(one.at, one.height, 2, one, true)
      const fallback = ready.isCanvasTexture && ready.flipY && port.root.visible
      const released = last.width === 0
      const immediate = tint()
      const queued = port.prime(two)
      port.dispose()
      await queued
      return { pads, switched, uploads, fallback, released, immediate, cancelling, signsReleased }
    }, chart)
    console.log(result)
    assert.equal(result.pads.length, 3)
    for (const v of result.pads) {
      assert.ok(v.bitmap && v.visible)
      assert.ok(v.difference < 1.7 && v.wrong < 0.035 && v.inverted > 5)
    }
    assert.deepEqual(
      result.pads.map((v) => v.ink),
      [
        [255, 187, 89, 255],
        [117, 214, 216, 255],
        [255, 139, 98, 255],
      ],
    )
    assert.deepEqual(result.cancelling, result.pads[2].ink)
    assert.deepEqual(result.immediate, result.pads[0].ink)
    assert.ok(result.signsReleased)
    assert.equal(result.switched, 3)
    assert.equal(result.uploads, 4)
    assert.ok(result.fallback && result.released)
    const field = await p.evaluate(fieldTest, chart)
    console.log({ field })
    assert.ok(field.sun[0] > 50 && Math.abs(field.sun[1] + 2) < 1e-6 && field.sun[2] < -45)
    assert.ok(field.counts[0] > 300 && field.counts[1] >= 10)
    assert.deepEqual(field.modes, [
      'approach',
      'clear',
      'hold',
      'approach',
      'approach',
      'approach',
      'clear',
      'parked',
      'approach',
      'hold',
      'hold',
      'approach',
      'hold',
      'approach',
      'approach',
    ])
    assert.ok(field.green > 100 && field.orange > 200 && field.escaped === 0)
    assert.ok(field.farthest >= 18.2 && field.farthest <= 18.75)
    assert.ok(field.peak < 120 && field.cells < 16 && field.bright < 30)
  },
  { school: true, states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
