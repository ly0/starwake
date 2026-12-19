import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateDest } from '../web/galaxy.js'
import { daylightAt } from '../web/daybook.js'
const examples = [
  [0, 0, 'clear'],
  [0, 5, 'partial'],
  [0, 12, 'hidden'],
  [0, 34, 'clear'],
  [1718, 21, 'partial'],
  [31, 16, 'transit'],
  [2808, 17, 'clear'],
  [1244, 18, 'transit'],
  [64, 0, 'dark'],
]
const states = examples.map(([Sector, Orbit]) => ({ Sector, Orbit }))
await game(
  async (pilot) => {
    for (const [j, [id, way, kind]] of examples.entries()) {
      const { p, click, wait, snapshot, close } = await pilot(1620, 960, j)
      const key = (k) => p.keyboard.press(k)
      const snap = async (tag) => {
        await p.mouse.move(13, 125)
        await p.waitForTimeout(530)
        await snapshot('sunsite-' + id + '-' + way + '-' + tag)
      }
      const where = `${id}-${way}`
      const here = () =>
        p.evaluate(() => messages.scene.sector.id + '-' + (messages.scene.sector.orbit || 0))
      assert.equal(await here(), where)
      const data = daylightAt(id, way)
      assert.equal(data.kind, kind)
      p.on('pageerror', (err) => console.log(err.message))
      await p.waitForTimeout(1020)
      await key('h')
      await snap('bare')
      await key('h')
      await key('.')
      const tab =
        gateDest(stars[id], way) != null ? 'gates' : stars[id].ways[way][5] ? 'ports' : 'sights'
      await click(`.sky-filter [data-changes*="${tab}"]`)
      await click(`.orbital-row[data-way="${way}"]`)
      const view = p.locator('.orbit-target [data-sunview]')
      assert.equal(await view.getAttribute('data-station'), String(way))
      console.log(where, await view.getAttribute('title'))
      await snap('chart')
      await view.click()
      const check = async (n) => {
        await wait(
          ([id, way]) => {
            const d = document.querySelector('#observatory')
            return (
              d.open && +d.dataset.system === id && +d.dataset.way === way && d.dataset.object === 'sun'
            )
          },
          [id, n],
        )
        const f = daylightAt(id, n)
        const read = p.locator('#observatory [data-sunlit]')
        if (f.kind === 'dark') assert.equal(await read.count(), 0)
        else assert.ok(Math.abs(+(await read.getAttribute('data-sunlit')) - f.fraction) < 1e-8)
        const meter = p.locator('#observatory [data-radiance]')
        if (f.kind === 'dark') assert.equal(await meter.count(), 0)
        else {
          const w = stars[id].ways[n]
          const ratio = (f.fraction * 149597870.7 ** 2) / (w[0] ** 2 + w[1] ** 2 + w[6] ** 2)
          const value = Number(await meter.getAttribute('data-radiance'))
          assert(Math.abs(value - ratio) <= 1e-12 * Math.max(1, ratio))
          console.log('irradiance', id, n, value)
        }
        assert.equal(await here(), where)
      }
      await check(way)
      await snap('disk')
      if (!j) {
        for (const n of [5, 12, 34, 0]) {
          await click(`#observatory [data-switch-sun="${n}"]`)
          await check(n)
        }
      }
      if (j === 1) {
        for (const width of [920, 390, 320]) {
          await p.setViewportSize({ width, height: width === 390 ? 818 : 554 })
          await snap('width' + width)
          await check(way)
        }
      }
      await key('Escape')
      await close()
      await p.close()
    }
    console.log('PASS fixed viewpoints, partial, total, transit, clear and dark primary')
  },
  { states },
)
