import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { cycloneField } from '../web/cloudsea.js'
import { unitPoint, offsetPoint, flightLevel } from '../web/geodesy.js'

// Check the pressure centres in planet coordinates. Longitudes on both
// sides of the same cut, including a pole crossing, must agree.
function fronts(chart) {
  const original = cycloneField(chart)
  assert.deepEqual(cycloneField(structuredClone(chart)), original)
  const shift = ([lat, lon]) => [lat, lon + 2 * Math.PI]
  const rewrap = (a) => a.map((q) => ({ ...q, at: shift(q.at) }))
  const other = cycloneField({
    ...chart,
    home: shift(chart.home),
    sites: rewrap(chart.sites),
    samples: rewrap(chart.samples),
    signals: chart.signals && rewrap(chart.signals),
  })
  const cores = original.jetCores.value
  const home = unitPoint(chart.home)
  for (let i = 0; i < 16; i++) {
    const q = cores[i]
    assert.ok(Number.isFinite(q) && Math.abs(q - other.jetCores.value[i]) < 1e-6)
    if (i % 4 !== 3) continue
    assert.ok(Math.abs(Math.hypot(...cores.slice(i - 3, i)) - 1) < 2e-7)
    assert.ok(Math.abs(q) >= 73 && Math.abs(q) < 500)
  }
  const chord = (i) => chart.radius * Math.hypot(...home.map((v, k) => cores[4 * i + k] - v))
  assert.ok(chord(0) > 829000 && chord(0) < 1161000)
  assert.ok(chord(1) > 213000 && chord(1) < 377000)
  assert.ok(cores[3] * cores[7] < 0)
  assert.notDeepEqual(cycloneField({ ...chart, seed: chart.seed + 1 }), original)
}

for (const sign of [-1, 1])
  for (let i = 0; i < 32; i++) {
    const radius = 30000000 + 1400000 * i
    const home = [sign * (Math.PI / 2 - i * 0.033), Math.PI - i * 0.036]
    const sites = [0, 1, 2].map((q) => ({ at: offsetPoint(home, 256000 * q, 450000 * q, radius) }))
    const samples = [{ at: offsetPoint(home, 20000, 12000, radius) }]
    fronts({ seed: i, radius, home, sites, samples })
  }

for (const [index, kind, label] of [
  [4, 1, 'amber'],
  [6, 6, 'blue'],
]) {
  const orbit = orbitalAddress(0, index + 4)
  await game(
    async (pilot) => {
      const { p, click, wait, snapshot } = await pilot(1512, 944, 0)
      let cells = 0
      p.on('response', (r) => {
        if (r.ok() && new URL(r.url()).pathname.endsWith('/cells.bin')) cells++
      })
      await wait(() => messages.self.action === 'idle' && messages.scene.sector.orbit)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), orbit)
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
      const chart = await p.evaluate(() => messages.descentChart.chart)
      assert.equal(chart.terrain, kind)
      assert.equal(chart.body, index)
      fronts(chart)
      await click('#sw-landing [data-air=manual]')
      await wait(() => messages.self.descent?.phase === 'orbit', null, 17500)
      const q = await p.evaluate(() => messages.self.descent)
      assert.equal(q.height, flightLevel)
      assert.equal(q.way, orbit)
      assert.equal(q.target, 3)
      assert.equal(q.candidate, 3)
      assert.equal(await p.locator('#sw-landing [data-air=gear]').count(), 0)
      await p.waitForTimeout(850)
      assert.ok(cells > 0)
      const key = (k) => p.keyboard.press(k)
      await snapshot(label + '-sensors')
      const box = await p.locator('#sw-landing canvas.da-sky').boundingBox()
      async function drag(yaw, pitch) {
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2
        const unit = Math.max(431, box.height) / 3.2
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x - yaw * unit, y + pitch * unit, { steps: 14 })
        await p.mouse.up()
        await p.waitForTimeout(520)
      }
      await key('u')
      await p.waitForTimeout(650)
      await snapshot(label + '-bow')
      await drag(-0.56, 0.047)
      await snapshot(label + '-eye')
      await drag(1.7, 0.36)
      await snapshot(label + '-curl')
      await drag(0.92, -0.397)
      await snapshot(label + '-rings')
      await key('u')
      await key('h')
      await wait(() => messages.self.descent.message?.includes('没有连续固体地表'))
      await key('c')
      await wait(() => messages.self.descent.log.seen === 1)
      await click('#sw-landing [data-air=return]')
      await wait(() => !messages.self.descent && messages.self.footprint?.seen === 1)
      const receipt = await p.evaluate(() => messages.self.footprint)
      assert.equal(receipt.way, orbit)
      assert.equal(receipt.handed, 1)
      assert.equal(receipt.ports || 0, 0)
      assert.equal(receipt.visits || 0, 0)
      console.log('PASS', chart.name, chart.radius, kind, q.height, cells, receipt)
    },
    { states: [{ Orbit: orbit, X: 0, Z: 3 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
