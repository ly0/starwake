// Test the shore selection and arrival through the same socket and
// flight controls used by a player. No changes to the world or clock.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { Crust, rangeBearing } from '../web/crust.js'
import { coastFix } from '../web/coastfix.js'
import { pressureCheck } from './pressure.mjs'
import { geography, waveCheck } from './seaoptics.mjs'
geography()
const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1512, 944, 0)
    const press = (k) => p.keyboard.press(k)
    const act = (k) => click('#sw-landing [data-air="' + k + '"]:visible')
    const anchor = p.locator('#sw-landing .da-sights button[data-air=shore]')
    const fix = p.locator('#sw-landing [data-fix="20"][aria-current=true]')
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    const waves = await p.evaluate(waveCheck)
    if (process.argv.includes('--require-device')) assert.ok(waves, 'A WebGPU adapter is required')
    if (waves) {
      assert.ok(waves.count === 224 && waves.movement > 0.15)
      console.log('Ocean spectrum versus direct summation', waves)
      const wash = await p.evaluate(pressureCheck)
      assert.deepEqual(wash.errors, [])
      const { steady, scrolled, late, idle, cleared } = wash
      for (const i of [0, 1, 3]) {
        assert.ok(steady.h[i] < -0.07 && steady.h[i] > -0.4 && steady.f[i] > 0.4)
        assert.ok(Math.abs(steady.h[i] - scrolled.h[i]) < 0.018)
        assert.ok(Math.abs(steady.f[i] - scrolled.f[i]) < 0.048)
      }
      assert.ok(Math.abs(steady.h[2]) < 0.005 && steady.f[2] < 0.001 && steady.tail > 0.001)
      assert.ok(steady.rim < 0.001 && late.foam < 0.055 && late.peak < 0.01 && late.lowest > -0.01)
      assert.ok(idle > 2000 && cleared.rim < 0.001 && cleared.foam < 0.175 && cleared.foam > 0.005)
      const { shared, oneLeft } = wash
      assert.ok(shared.h[0] < -0.06 && shared.h[3] < -0.06 && shared.f[0] > 0.4 && shared.f[3] > 0.4)
      assert.ok(shared.f[1] < 0.001 && shared.f[2] < 0.001)
      assert.ok(
        oneLeft.h[0] < -0.06 && oneLeft.f[0] > 0.4 && oneLeft.f[3] < 0.055 && Math.abs(oneLeft.h[3]) < 0.01,
      )
      console.log('Rotor wash, shoreline, schools, shared water, decay and teleport', wash)
      assert(wash.surfacing.peak > 0.033 && wash.surfacing.lowest < -0.021 && wash.surfacing.foam > 0.161)
      assert(wash.calm.peak < 0.01 && wash.calm.lowest > -0.01 && wash.calm.foam < 0.05)
      await p.evaluate(() => {
        const copy = GPUQueue.prototype.copyExternalImageToTexture
        const apply = GPUComputePassEncoder.prototype.setPipeline
        window.surfaces = 0
        window.rows = window.pressureSteps = 0
        GPUQueue.prototype.copyExternalImageToTexture = function (src, dst, ...args) {
          if (dst.texture.label === 'Water before emissions') window.surfaces++
          return copy.call(this, src, dst, ...args)
        }
        GPUComputePassEncoder.prototype.setPipeline = function (pipeline) {
          if (pipeline.label === 'columns') window.rows++
          if (pipeline.label === 'Downwash and trailing wakes') window.pressureSteps++
          return apply.call(this, pipeline)
        }
      })
    }
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const crust = new Crust(await p.evaluate(() => messages.descentChart.chart))
    await act('launch')
    await wait(() => messages.self.descent?.phase === 'air', null, 60000)
    await press('x')
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 0.5)
    await press('l')
    await anchor.waitFor()
    const start = await p.evaluate(() => messages.self.descent.at)
    const bay = coastFix(crust, start)
    assert.ok(bay && bay.range < 2600 && bay.range > 140 && bay.depth > 2.4)
    await anchor.click()
    await wait(() => messages.self.descent.target === 20)
    assert.match(await fix.textContent(), /近岸水域/)
    assert.match(await p.locator('#sw-landing .da-sights output').textContent(), /水深约.*R 引导/)
    const mark = await p.evaluate(() => messages.self.descent.mark)
    assert.ok(rangeBearing(mark, bay.at, crust.R).range < 0.02)
    assert.ok(crust.at(mark) < -2.4)
    assert.equal(crust.level(mark), 0)
    for (const [width, height] of [
      [390, 844],
      [1110, 660],
      [1512, 944],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(310)
      assert.ok(
        await anchor.evaluate((n) => {
          const a = n.getBoundingClientRect()
          const b = n.closest('.da-map').getBoundingClientRect()
          return (
            a.top >= b.top && a.left >= b.left && a.right <= b.right && a.bottom <= b.bottom && a.height >= 25
          )
        }),
      )
      await snapshot('nearshore-' + width)
    }
    await press('l')
    await anchor.waitFor({ state: 'hidden' })
    await press('l')
    await fix.waitFor()
    assert.match(await fix.textContent(), /近岸水域/)
    await press('r')
    await anchor.waitFor({ state: 'hidden' })
    await wait(() => messages.self.descent.auto)
    await wait(() => messages.self.descent.distance < 260, null, 48000)
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 2, null, 50000)
    const receipt = await p.evaluate(() => {
      const { distance, phase, surface, target, focus } = messages.self.descent
      return { distance, phase, level: surface.level, block: surface.block, target, h: focus.h }
    })
    console.log('Inshore arrival', receipt)
    assert.equal(receipt.target, 20)
    assert.ok(receipt.distance < 16 && receipt.phase === 'air')
    assert.match(receipt.block, /水面/)
    assert.equal(receipt.level, 0)
    await p.keyboard.down('k')
    try {
      await wait(() => messages.self.descent.skids < 57, null, 18000)
    } finally {
      await p.keyboard.up('k')
    }
    await press('x')
    await wait(() => Math.abs(messages.self.descent.vs) < 2)
    await snapshot('shoal')
    if (waves) {
      await press('F1')
      const select = p.locator('#sw-landing .da-manual select[data-land-light]')
      const before = await p.evaluate(() => [window.rows, window.surfaces])
      await select.selectOption('high')
      await p.waitForSelector('[data-light-status][data-mode=high]')
      await wait(([a, b]) => window.rows > a + 1 && window.surfaces > b + 1, before)
      await press('Escape')
      await p.keyboard.down('k')
      try {
        await wait(() => messages.self.descent.skids < 13, null, 12000)
      } finally {
        await p.keyboard.up('k')
      }
      await press('x')
      await wait(() => Math.abs(messages.self.descent.vs) < 1)
      const initial = await p.evaluate(() => window.pressureSteps)
      await wait((n) => window.pressureSteps > n + 16, initial)
      await snapshot('fans')
      await press('F1')
      await select.waitFor()
      await select.selectOption('compat')
      await p.waitForSelector('[data-light-status][data-mode=compat]')
      assert.equal(await p.locator('#sw-landing .da-uplight').count(), 0)
      await press('F1')
      await select.waitFor({ state: 'hidden' })
      await snapshot('inshore-webgl')
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
