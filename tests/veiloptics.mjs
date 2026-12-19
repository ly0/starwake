// Join into real saved receptions at both poles, a near conjunction
// and a shallow landing. No camera override or mock owner sample.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateWay, gateKey } from '../web/galaxy.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { shipModel } from '../web/shipkeys.js'
const remote = process.argv.includes('--capitals')
const home = remote ? 1 : 0
const samples = remote
  ? [
      [2817, 1, 195, 320, 745],
      [33, 702, 199, 1920, 1080],
      [2817, 119, 189, 900, 661],
      [33, 1187, 162, 390, 844],
      [2817, 719, 100, 1440, 900],
    ]
  : [
      [1, 1122, 1, 768, 1024],
      [16, 719, 7, 1740, 984],
      [64, 702, 0, 390, 844],
      [16, 1, 0, 1920, 1080],
      [1, 261, 6, 320, 740],
      [64, 33, 4, 1240, 862],
      [1, 471, 2, 900, 661],
      [64, 119, 3, 1024, 768],
      [16, 1372, 5, 1366, 768],
    ]
const states = samples.map(([dest, pad, hull]) => {
  const i = pad - 1
  const u = 1 - ((i + 0.5) * 2) / 1392,
    phi = Math.PI * (3 - Math.sqrt(5)) * i,
    l = Math.sqrt(1 - u * u)
  const v = l * Math.cos(phi),
    w = l * Math.sin(phi)
  const rimM = { 16: 1333, 64: 2085, 1: 2287, 33: 1333, 2817: 2085 }[dest]
  const r = 12 + (rimM + Math.ceil((catalog.hulls[hull].radiusMM || 0) / 1000)) / 1000
  const fleet = Array(6).fill(0)
  if (hull >= 8) fleet[(hull - 8) >> 5] = 2 ** ((hull - 8) % 32)
  return {
    Sector: home,
    Orbit: gateWay(home, dest),
    X: -7.8 + r * (0.6 * u - 0.8 * v),
    Y: 10.4 + r * (-0.8 * u - 0.6 * v),
    Z: r * w,
    Entry: { steps: 300, until: Math.floor(Date.now() / 1000) + 60, rimM, pad },
    Career: { chapter: 3, owned: 254, active: hull, fleet },
  }
})
await game(
  async (pilot, errors) => {
    for (const [i, [dest, pad, hull, w, h]] of samples.entries()) {
      const { p, click, wait, snapshot } = await pilot(w, h, i)
      await wait(() => document.querySelector('#world').dataset.gateVeil === 'hidden')
      const row = `#rows [data-select="${gateKey(home, dest)}"]`
      if (w >= 900) {
        await click(row)
        await p.locator('#subject > div small span').first().waitFor()
        const readout = await p
          .locator('#subject > div small')
          .evaluate((e) => [e.clientWidth, e.scrollWidth, e.textContent])
        assert(readout[0] >= readout[1] - 1 && /距门缘 12.00 km/.test(readout[2]), w + 'px ' + readout)
      }
      if (w < 900 && !(await p.locator('#overview.collapsed').count())) await click('[data-act=collapseList]')
      await p.mouse.move(3, 2)
      await p.waitForTimeout(1650)
      const m = await p.evaluate(() => {
        const c = document.querySelector('#world')
        const { scene, self } = messages
        return {
          q: scene.entities.find((e) => e.id === self.id),
          err: c.getContext('webgl2')?.getError(),
          hull: +c.dataset.hull,
          ticks: scene.reception?.[self.id],
          count: scene.entities.filter((e) => e.kind === 'player').length,
        }
      })
      assert(m.ticks > 0)
      assert.equal(m.err, 0)
      assert.equal(m.hull, shipModel(hull))
      assert.equal(m.count, 1)
      for (const k of ['x', 'y', 'z']) assert(Math.abs((m.q[k] || 0) - states[i][k.toUpperCase()]) < 0.000002)
      assert.equal(await p.locator('#veil-open').isVisible(), true)
      const overlap = await p.evaluate(() => {
        const intersects = (a, b) => {
          const s = a.getBoundingClientRect(),
            t = b.getBoundingClientRect()
          return (
            Math.min(s.right, t.right) - Math.max(s.left, t.left) > 1 &&
            Math.min(s.bottom, t.bottom) - Math.max(s.top, t.top) > 1
          )
        }
        return [
          ...document.querySelectorAll(
            '#near-route,#call-launch,#security,#mission,#radio,#overview,.vitals,#safety-button',
          ),
        ]
          .filter((e) => intersects(document.querySelector('#veil-open'), e))
          .map((e) => e.id || e.className)
      })
      await snapshot('frame-' + pad)
      assert.deepEqual(overlap, [], 'clock covers navigation at ' + w + ' ' + overlap)
      if (pad === 719 || pad === 1) {
        await p.keyboard.press('Control+F9')
        await p.waitForTimeout(420)
        await snapshot('clear-' + pad)
      }
      await p.close()
      console.log('framed', w, h, dest, pad, hull)
    }
    assert.deepEqual(errors, [])
    console.log('PASS', samples.length, 'saved receiver views, polar, oblique, equatorial and narrow screens')
  },
  { states },
)
