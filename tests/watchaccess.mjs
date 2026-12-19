import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'

const start = gateWay(0, 16)
const states = [
  { Sector: 0, Orbit: start, X: -6.678, Y: 8.904 },
  { Sector: 0, Orbit: start, X: 2, Y: 4 },
  { Sector: 0 },
]
await game(
  async (pilot) => {
    const [passing, waiting, port] = await Promise.all([
      pilot(1340, 792, 0),
      pilot(1280, 790, 1),
      pilot(1440, 868, 2),
    ])
    const { p, wait, click, snapshot } = waiting
    const watch = (q) => q.p.keyboard.press('Alt+g')
    const logs = '.gw-event[data-kind=pilot]'
    await watch(port)
    await port.wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55 AU'))
    await port.snapshot('monitor-local-map')
    await port.close()
    assert(await port.p.locator('#gateWatch').isHidden())
    await watch(waiting)
    // The plan of the receiving sphere is available in the tactical
    // renderer. Orbit-camera controls still require WebGL.
    assert.deepEqual(
      await p
        .locator('.gw-angles button:visible')
        .evaluateAll((list) => list.map((b) => b.dataset.gwAngle)),
      ['berths'],
    )
    await click('[data-gw-angle=berths]')
    await wait(() => document.querySelector('#gateWatch.gw-berth-mode'))
    await click('[data-gw-angle=berths]')
    await wait(() => !document.querySelector('#gateWatch.gw-berth-mode'))
    await click('[data-gw-angle=berths]')
    await watch(waiting)
    await wait(()=>document.querySelector('#gateWatch').hidden)
    await watch(waiting)
    await wait(()=>!document.querySelector('#gateWatch.gw-berth-mode'))
    assert(await p.locator('.gw-timing').isVisible())
    await passing.click('#rows [data-select="' + gateKey(0, 16) + '"]')
    await passing.p.keyboard.press('d')
    await wait((v) => document.querySelector(v), logs)
    assert.match(await p.locator(logs).innerText(), /0\.54 km/)
    assert.equal(await p.locator('#world').getAttribute('data-traffic-pulse'), null)
    await p.reload()
    await wait(() => messages.self && document.querySelector('#dossier button'))
    await watch(waiting)
    assert.equal(await p.locator(logs).count(), 0)
    for (const [width, height] of [
      [1280, 800],
      [990, 682],
      [844, 390],
      [390, 844],
      [320, 568],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(106)
      const [clip, edge, top] = await p.evaluate(() => {
        const w = document.querySelector('#gateWatch')
        return [
          w.scrollWidth - w.clientWidth,
          w.getBoundingClientRect().right,
          w.getBoundingClientRect().top,
        ]
      })
      console.log(width, height, clip, edge, top)
      assert(clip <= 1 && edge <= width && top >= 0)
      await snapshot('monitor-access-' + width)
      await click('[data-gw-fold]')
      const folded = await p.locator('#gateWatch').boundingBox()
      assert(folded.height <= 101)
      assert(await p.locator('.gw-timing').isVisible())
      if (width === 320) await snapshot('monitor-compact')
      await click('[data-gw-fold]')
      await click('.gw-heading button[data-act=gateWatch]')
      assert(await p.locator('#gateWatch').isHidden())
      await watch(waiting)
    }
    await p.setViewportSize({ width: 1460, height: 865 })
    await click('.gw-near')
    await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('9.50 AU'))
    assert.equal(await port.p.evaluate(() => !!messages.scene.pulses), false)
    console.log(
      'PASS local map shortcut, 0.54 km actual departure, tactical narrow layout and no replay on reload',
    )
  },
  { states, gpu: false },
)
