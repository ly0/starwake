import assert from 'node:assert/strict'
import { fieldAt } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { game } from './harness.mjs'
import { finalApproach } from '../web/approachplan.js'
const sites = [
  [403, 19, 33, 23],
  [3435, 20, 31, 14],
  [1571, 12, 18, 29],
  [1533, 12, 25, 24],
  [19, 17, 29, 29],
  [209, 12, 29, 30],
  [2977, 11, 16, 29],
  [3243, 18, 29, 20],
]
const tag = 'relief'
await game(
  async (pilot) => {
    for (const [i, [system, way, to]] of sites.entries()) {
      const { p, click, snapshot, wait } = await pilot(1640, 910, i)
      const actual = await p.evaluate(() => {
        const s = messages.scene,
          e = s.entities
        const ship = e.find((q) => q.id === messages.self.id),
          hub = e.find((q) => q.kind === 'station')
        return [s.sector.id, s.sector.orbit, ship.x - hub.x, hub.y - ship.y]
      })
      assert.deepEqual(actual.slice(0, 2), [system, way])
      const b = fieldAt(system, way),
        f = localFix(b, actual[2], actual[3]).eye
      const blocked = !!f.byKey.get('w' + to).shadow?.full
      console.log(system, way, to, blocked ? 'dark' : 'clear')
      await p.keyboard.press('/')
      await click('.ob-specimens [data-object=w' + to + ']')
      await p.keyboard.press('p')
      await p.keyboard.press('l')
      await wait(
        () => document.querySelector('[data-opt=limb]').getAttribute('aria-pressed') === 'true',
      )
      await p.mouse.move(1, 2)
      await p.waitForTimeout(700)
      assert.equal(await p.locator('.ob-status').textContent(), blocked ? '完全遮挡' : '视线通畅')
      const name = await p.locator('.ob-limb strong').textContent()
      assert.equal(name, b.byKey.get('b' + way).name)
      await snapshot(tag + '-' + system)
      await p.keyboard.press('p')
      assert.equal(await p.locator('.ob-limb strong').textContent(), name)
      assert.equal(
        await p.locator('.ob-status').textContent(),
        b.byKey.get('w' + to).shadow?.full ? '完全遮挡' : '视线通畅',
      )
      await p.keyboard.press('r')
      await wait(
        () => document.querySelector('[data-opt=limb]').getAttribute('aria-pressed') === 'false',
      )
      await p.close()
    }
  },
  {
    states: sites.map(([id, way, _to, km]) => {
      const p = finalApproach(id, way, 'p1', { sectors: [{ portClass: 0 }] }).point(km)
      return { Sector: id, Orbit: way, X: p.x, Y: p.y }
    }),
  },
)
