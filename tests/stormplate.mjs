import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
import { hasCloudSea } from '../web/cloudsea.js'
import { stormCentres, stormOrder, weatherWeight } from '../web/weatherplate.js'
import { projection } from '../web/planisphere.js'

for (let i = 0; i < 8; i++) {
  assert.equal(hasCloudSea({ terrain: i }), [1, 6].includes(i))
  assert.equal(hasCloudSea({ terrain: i, broken: true }), false)
}
function centre(at) {
  return at
    .map(
      (v, i) =>
        Math.abs((180 * v) / Math.PI).toFixed(3) + '°' + (i ? (v < 0 ? 'W' : 'E') : v < 0 ? 'S' : 'N'),
    )
    .join('　')
}
for (const [index, onlyOne] of [
  [4, false],
  [6, true],
]) {
  const orbit = orbitalAddress(0, index + 4)
  await game(
    async (pilot) => {
      const { p, wait, snapshot, click } = await pilot(1512, 944, 0)
      const key = (k) => p.keyboard.press(k)
      const button = (k) => click('#sw-landing [data-air="' + k + '"]:visible')
      await wait(
        (id) =>
          messages.scene?.sector.orbit === id && document.querySelector('#deep-card [data-act=landingDesk]'),
        orbit,
      )
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
      const chart = await p.evaluate(() => messages.descentChart.chart)
      assert.equal(chart.body, index)
      const storms = stormCentres(chart)
      assert.equal(storms.length, 4)
      const near = (slot) => stormOrder(storms, chart.signals[slot - 3].at, chart.radius)
      assert.equal(near(3)[0].id, 2)
      assert.equal(near(4)[0].id, 3)
      for (const q of storms) {
        assert.equal(
          weatherWeight(
            chart,
            projection('globe', 800, 550, q.at, chart.radius, chart.radius / (2.27 * q.span)),
          ),
          1,
        )
        assert.equal(weatherWeight(chart, projection('globe', 800, 550, q.at, chart.radius)), 0)
      }
      await button('manual')
      await wait(() => messages.self.descent?.phase === 'orbit', null, 17500)
      await p.evaluate((deny) => {
        const original = HTMLCanvasElement.prototype.getContext
        window.chartRequests = 0
        HTMLCanvasElement.prototype.getContext = function (kind, opt, ...args) {
          if (kind === 'webgl2' && opt?.depth === false && opt?.preserveDrawingBuffer) {
            chartRequests++
            if (deny) return null
          }
          return original.call(this, kind, opt, ...args)
        }
      }, onlyOne)
      await key('l')
      const map = p.locator('#sw-landing .da-map canvas')
      await map.waitFor()
      assert.equal(await p.locator('[data-air=proj-local]').count(), 0)
      const still = () =>
        p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
        )
      const photo = (k) => snapshot('planet-' + index + '-' + k)
      await still()
      await photo('globe')
      const sample = async () =>
        map.evaluate((node) => {
          const w = node.width,
            h = node.height
          const a = node.getContext('2d').getImageData(0, 0, w, h).data
          let high = 0,
            n = 0,
            edges = 0,
            s = 0,
            q = 0
          for (let y = Math.floor(h * 0.24); y < h * 0.76; y += 3) {
            for (let x = Math.floor(w * 0.18); x < w * 0.82; x += 3) {
              const i = (x + w * y) * 4
              const l = a[i + 1]
              high += l > 105
              s += l
              q += l * l
              edges += Math.abs(l - a[i - 8 + 1])
              n++
            }
          }
          return [high / n, Math.sqrt(q / n - (s / n) ** 2), edges / n]
        })
      await button('proj-flat')
      await still()
      await photo('flat')
      await button('proj-globe')
      await still()
      assert.equal(await p.evaluate(() => chartRequests), 1)
      const angles = []
      async function activate(eye, slot) {
        await button('proj-storm')
        await wait((q) => document.querySelector('.da-map span')?.textContent.includes(q), centre(eye.at))
        await still()
        assert.match(await p.locator('.da-caption').innerText(), new RegExp('气旋 0' + eye.id))
        assert.equal(await p.evaluate(() => messages.self.descent.target), slot)
        const [bright, spread, texture] = await sample()
        assert(bright > 0.025 && spread > 12 && texture > 1.4, JSON.stringify({ bright, spread, texture }))
        angles.push([eye.id, Math.round(eye.range), +texture.toFixed(2)])
        await photo('storm-' + eye.id)
      }
      for (const eye of near(3)) await activate(eye, 3)
      await activate(near(3)[0], 3)
      await button('plus')
      await still()
      await button('less')
      await still()
      await button('proj-globe')
      await click('.da-waylist [data-fix="4"]')
      await wait(() => messages.self.descent.target === 4)
      await activate(near(4)[0], 4)
      await button('aim')
      await wait(
        (q) => document.querySelector('.da-map span')?.textContent.includes(q),
        centre(chart.signals[1].at),
      )
      await button('locate')
      await wait((q) => document.querySelector('.da-map span')?.textContent.includes(q), centre(chart.home))
      await key('l')
      await map.waitFor({ state: 'hidden' })
      assert.equal(await p.evaluate(() => messages.self.descent.target), 4)
      await button('return')
      await wait(() => !messages.self.descent)
      console.log('PASS', chart.name, { onlyOne, angles })
    },
    { states: [{ Orbit: orbit, X: 0, Z: 3 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
