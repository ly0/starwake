// Compact layouts, two gates above a common body, and the three
// different facilities above the same planet.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { fieldAt } from '../web/parallax.js'
import { subpoints } from '../web/groundui.js'
import { leg, KM_AU } from '../web/astrometry.js'

const sample = [
  [17, 0, 6],
  [2, 0, 7],
  [5, 39, 13],
  [6, 28, 10],
]
const states = sample.map(([Sector, Orbit]) => ({ Sector, Orbit }))
await game(
  async (pilot) => {
    for (const [i, [id, way, host]] of sample.entries()) {
      const { p, click, wait, snapshot } = await pilot(1150, 620, i)
      await p.emulateMedia({ reducedMotion: 'reduce' })
      const field = fieldAt(id, way)
      const sites = subpoints(field, field.byKey.get('b' + host))
      assert(sites.length >= 2)
      const box = p.locator('#observatory')
      const right = box.locator('.ob-right')
      const expose = async () => {
        if (!(await right.isVisible())) await click('.ob-target [data-opt=readout]')
      }
      const key = (k) => p.keyboard.press(k)
      const check = async () => {
        const bad = await right.evaluate((e) =>
          [
            ...e.querySelectorAll(
              '.gt,.gt-select,.gt button,.gt-select span,.gt-pair,.gt-pair span,.gt-row, .gt-row>*',
            ),
          ]
            .filter((a) => a.clientWidth && a.scrollWidth > a.clientWidth + 1)
            .map((a) => [a.className, a.textContent.slice(0, 24), a.clientWidth, a.scrollWidth]),
        )
        assert.deepEqual(bad, [], id + ' clipped ' + JSON.stringify(bad))
      }
      await key('/')
      await wait(
        (key) => document.querySelector('#observatory')?.dataset.object === key,
        'b' + host,
      )
      const source = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
      ])
      assert.deepEqual(source, [id, way])
      for (const [width, height] of [
        [971, 516],
        [1280, 720],
        [320, 620],
        [390, 844],
        [1920, 1080],
      ]) {
        await p.setViewportSize({ width, height })
        await expose()
        await check()
        for (const spot of sites) {
          await expose()
          const link = box.locator('[data-subpoint="' + spot.site.way + '"]')
          await link.click()
          await expose()
          const panel = box.locator('.gt-open')
          assert.equal(await panel.getAttribute('data-subvisible'), String(spot.visible))
          const rest = sites.filter((q) => q !== spot)
          assert.equal(await panel.locator('.gt-pair').count(), rest.length)
          for (const [k, other] of rest.entries()) {
            const metres = Number(
              await panel.locator('.gt-pair').nth(k).getAttribute('data-direct'),
            )
            assert(Math.abs(metres - KM_AU * leg(id, spot.site.way, other.site.way).au) < 1e-4)
          }
          if (width === 971 && spot === sites[0]) await snapshot('cluster-' + id)
          await check()
        }
        await key('r')
        await wait(() => !document.querySelector('.gt-open'))
      }
      await key('/')
      await p.close()
      console.log('PASS multiple ground anchors', id, sites.length)
    }
  },
  { states, gpu: false },
)
