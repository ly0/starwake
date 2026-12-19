import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { portDistances } from '../web/portdistances.js'

const states = [
  { Sector: 79 },
  { Sector: 2, Orbit: 11 },
  { Sector: 871, Orbit: 14 },
  { Sector: 3000, Orbit: 16 },
  { Sector: 0, Orbit: 1 },
]
await game(
  async (pilot) => {
    for (let i = 0; i < states.length; i++) {
      const { Sector: id, Orbit: way = 0 } = states[i],
        a = stars[id]
      const d = portDistances({ a, i: way, here: way, anchor: -1 }, {})
      const { p, wait, click, open, tab, snapshot } = await pilot(1590, 920, i)
      await p.keyboard.press('m')
      await tab('orbits')
      await click('.pg-open')
      await wait(() => document.querySelector('.pg-ops'))
      const pick = [d.short, d.long, d.long, d.short, d.short][i]
      await click(`[data-pair="${pick.port}-${pick.gate}"]`)
      const name = await p.locator('.pg-title b').innerText()
      assert.equal(name, a.name)
      assert.equal(await p.locator('[data-pair]').count(), d.pairs.length)
      assert.equal(
        (await p.locator('.pg-info strong small').innerText()).replace(/[^0-9]/g, ''),
        String(Math.round(pick.km)),
      )
      if (i === 0) {
        assert.equal(await p.locator('.pg-km:visible').count(), 2)
        assert.match(await p.locator('.pg-diff').innerText(), /51,020 km/)
      }
      for (const width of [1590, 980, 375]) {
        await p.setViewportSize({ width, height: width > 1200 ? 920 : 810 })
        await p.mouse.move(3, 3)
        await p.waitForTimeout(230)
        const issues = await p.evaluate(() =>
          [
            ...document.querySelectorAll(
              '#content,.pg-summary,.port-board,.pg-info,.pg-peer,.pg-lines,.pg-ops,.pg-actions,.pg-base>div,.pg-scroll th,.pg-scroll td button',
            ),
          ]
            .filter(
              (e) =>
                e.scrollWidth > e.clientWidth + 2 ||
                (e.matches('button') && e.scrollHeight > e.clientHeight + 2),
            )
            .map((e) => [
              e.className || e.tagName,
              e.scrollWidth - e.clientWidth,
              e.scrollHeight - e.clientHeight,
            ]),
        )
        await snapshot('pg-' + id + '-' + width)
        console.log(name, d.pairs.length, Math.round(pick.km), width, issues)
        assert.deepEqual(issues, [])
      }
      if (i === 4) {
        await click('.pg-start')
        await wait(() => !!document.querySelector('.local-sky'))
        assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 1)
      }
      await p.close()
    }
    console.log('PASS sparse, 54 routes, >175 AU, closest pair, field origin, no flight')
  },
  { states, gpu: false },
)
