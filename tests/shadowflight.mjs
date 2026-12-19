import assert from 'node:assert/strict'
import { fieldAt } from '../web/parallax.js'
import { targetSpot } from '../web/shadowguide.js'
import { game } from './harness.mjs'
const examples = [
  [647, 37, 13],
  [270, 30, 13],
  [880, 33, 12],
  [3082, 35, 13],
  [984, 34, 13],
]
// The high-orbit survey moved the viewpoint at gate 29 to the
// far side of the planet. Keep both sides of the visibility boundary.
const hidden = fieldAt(270, 29)
assert.equal(targetSpot(hidden, hidden.byKey.get('b13')), null)
const visible = fieldAt(270, 30)
assert.equal(targetSpot(visible, visible.byKey.get('b13')).fraction, 0)
await game(
  async (pilot) => {
    for (const [j, [id, from, way]] of examples.entries()) {
      const { p, snapshot, click } = await pilot(1700, 975, j)
      const key = (k) => p.keyboard.press(k)
      p.on('pageerror', (e) => console.log(e.message))
      const snap = async (tag) => {
        await p.mouse.move(19, 92)
        await p.waitForTimeout(710)
        await p.locator('#observatory[data-focusing]').waitFor({ state: 'hidden' })
        await snapshot('satview-' + id + '-' + tag)
      }
      await p.waitForTimeout(1350)
      await key('h')
      await snap('exterior')
      await key('h')
      await key('/')
      const panel = p.locator('#observatory')
      await click('.ob-specimens [data-object="b' + way + '"]')
      assert.equal(+(await panel.getAttribute('data-system')), id)
      assert.equal(+(await panel.getAttribute('data-way')), from)
      assert.equal(await panel.locator('[data-aim-shadow]').count(), 1)
      await snap('view')
      const rings = panel.locator('[data-opt=rings]')
      if (await rings.count()) {
        await rings.click()
        await snap('annulus')
        assert.equal(await rings.getAttribute('aria-pressed'), 'true')
      }
      async function checkIllum() {
        const field = fieldAt(id, +(await panel.getAttribute('data-way')))
        const spot = targetSpot(field, field.byKey.get('b' + way))
        const onTarget = +(await panel.locator('[data-illum]').getAttribute('data-illum'))
        assert.ok(Math.abs(onTarget - spot.fraction) < 1e-6)
      }
      await click('#observatory [data-aim-shadow]')
      await snap('detail')
      await checkIllum()
      console.log(id, await panel.locator('.ob-prompt').innerText())
      const station = panel.locator('[data-from-shadow]').filter({ hasText: '空间站' })
      if (await station.count()) {
        await station.click()
        await snap('station')
        await click('#observatory [data-aim-shadow]')
        await snap('stationdetail')
        await checkIllum()
        if (await rings.count()) {
          await rings.click()
          await snap('station-no-ring')
        }
      }
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), from)
      await key('Escape')
      await p.close()
    }
  },
  { states: examples.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
