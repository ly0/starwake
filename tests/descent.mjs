import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'

const home = orbitalAddress(0, 11)
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1536, 900)
    const act = (key) => click('#sw-landing [data-air="' + key + '"]:visible')
    const press = (key) => p.keyboard.press(key)
    const pick = (k) => click('#sw-landing [data-fix="' + k + '"]:visible')
    const phase = (v, time = 26000) => wait((key) => messages.self?.descent?.phase === key, v, time)
    const sleep = (ms) => p.waitForTimeout(ms)
    const shot = async (name, ms = 460) => {
      await sleep(ms)
      await snapshot(name)
    }
    const measure = () =>
      p.locator('#sw-landing').evaluate((d) => {
        const areas = ['.da-place', '.da-actions', '.da-bearing', '.da-ranging', '.da-tele', '.da-focus']
        const boxes = areas
          .map((a) => d.querySelector(a))
          .filter((a) => a && a.offsetHeight)
          .map((a) => a.getBoundingClientRect())
        const rows = []
        for (const [k, a] of boxes.entries()) {
          if (a.left < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5 || a.top < -0.5)
            rows.push(['bounds', k])
          for (const [l, b] of boxes.entries()) {
            if (l <= k) continue
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
              rows.push(['overlap', k, l])
          }
        }
        if (d.clientWidth < d.scrollWidth - 1 || d.clientHeight < d.scrollHeight - 1) rows.push(['overflow'])
        return rows
      })
    p.on('console', (e) => {
      if (e.type() === 'warning' && e.text().includes('行星')) console.log(e.text())
    })
    await wait(() => messages.self && messages.scene && document.querySelector('[data-entity=port]'))
    await press('Shift+l')
    await click('#planet-desk [data-sphere="11"]')
    await click('#planet-desk [data-globe="travel"]')
    await wait(
      (way) =>
        messages.scene.sector.orbit === way && messages.self.action === 'idle' && !messages.self.docked,
      home,
      46000,
    )
    await sleep(1680)
    await click('#planet-call')
    await shot('landing-site')
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
    await shot('prepare', 1380)
    await pick(1)
    await act('signals')
    await pick(3)
    await act('manual')
    await phase('orbit')
    await shot('orbit')
    console.log(
      'Orbit',
      await measure(),
      await p.evaluate(() => [
        messages.self.descent.candidate,
        messages.self.descent.range,
        messages.self.descent.err,
      ]),
    )
    await press('c')
    await wait(() => messages.self.descent?.reading)
    await shot('acquire')
    await wait(() => messages.self.descent.log.seen & 1)
    await press('l')
    await shot('world', 900)
    await act('proj-flat')
    await shot('atlas')
    await pick(0)
    await wait(() => messages.self.descent.target === 0)
    await act('plot')
    await phase('entry', 29000)
    await shot('reentry', 3300)
    await shot('overflight', 3770)
    await phase('air')
    await shot('hover', 2400)
    const flight = await p.evaluate(() => messages.self.descent)
    assert.equal(flight.surface.site, 0)
    assert.ok(!flight.risk && flight.skids < 100 && flight.skids > 20)
    await press('f')
    await phase('settle')
    await phase('ground')
    await shot('landed', 2150)
    console.log(
      'Deck',
      await measure(),
      await p.evaluate(() => [
        messages.self.descent.candidate,
        messages.self.descent.range,
        messages.self.descent.err,
      ]),
    )
    await press('l')
    await pick(8)
    await wait(() => messages.self.descent.target === 8)
    await press('l')
    await press('c')
    await wait(() => messages.self.descent.log.seen & 32)
    await press('j')
    await wait(() => messages.fieldDirectory?.count >= 1)
    await shot('log')
    await press('j')
    await press('p')
    await shot('local', 760)
    await press('Escape')
    await press('o')
    await wait(() => document.querySelector('.da-watching .da-sample'))
    await shot('specimen', 1280)
    await press('Escape')
    await press('y')
    await wait(() => messages.self.descent.target >= 13 && messages.self.descent.target < 19)
    await press('o')
    await wait(() => document.querySelector('.da-watching .da-bio:not(.da-sample)'))
    await shot('wild', 840)
    await press('Escape')
    // Hold the land workers while reconnecting. A sky-only image must
    // not flash behind the instruments before the terrain is ready.
    let release
    const hold = new Promise((resolve) => {
      release = resolve
    })
    await p.route('**/landworker.js', async (route) => {
      await hold
      await route.continue()
    })
    const sky = p.locator('#sw-landing .da-sky')
    try {
      await p.reload()
      await phase('ground')
      await p.locator('#sw-landing.da-flight .da-link').waitFor()
      await sky.waitFor({ state: 'attached' })
      assert.equal(await sky.isVisible(), false)
      assert.ok(await p.locator('#sw-landing .da-instruments').isVisible())
    } finally {
      release()
    }
    await wait(() => document.querySelector('#sw-landing.da-ready[data-phase=ground]'))
    assert.ok(await sky.isVisible())
    await shot('resume', 1360)
    assert.equal(await p.evaluate(() => messages.self.descent.log.visits), 1)
    for (const [width, height] of [
      [1280, 720],
      [1024, 768],
      [873, 656],
      [390, 774],
    ]) {
      await p.setViewportSize({ width, height })
      await shot('width-' + width)
      assert.deepEqual(await measure(), [], 'overlap at width ' + width)
    }
    await press('l')
    await shot('map-small', 880)
    await press('l')
    await p.setViewportSize({ width: 1536, height: 900 })
    await press('F1')
    await shot('help')
    await press('Escape')
    await press('f')
    await phase('air')
    await p.keyboard.down('w')
    await wait(() => messages.self.descent.speed > 27)
    await p.keyboard.up('w')
    await press('x')
    await wait(() => messages.self.descent.groundSpeed < 6)
    await act('return')
    await phase('board', 49000)
    await wait(() => !messages.self.descent && !document.querySelector('#sw-landing[open]'))
    await shot('handed', 300)
    console.log('PASS chrome approach, sensors, departure, landing, journal, resume, return')
  },
  { school: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
