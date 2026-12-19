// Board through the same private hangar as a player and move one item
// through each physical hatch. Seeking the viewer must never spend cargo.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { shipModel } from '../web/shipkeys.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { cradle } from '../web/pier.js'
const d = await chartworld('pioneer')
for (const st of d.states) st.Cargo = 9
await game(async (pilot, errors) => {
  for (const [k, ids] of [
    [0, [8, 55, 100]],
    [1, [162, 189, 199]],
  ]) {
    const { p, wait, open, close, tab, click, action, snapshot } = await pilot(1440, 900, k)
    for (const [j, id] of ids.entries()) {
      const spec = catalog.hulls[id],
        berth = cradle(id, catalog)
      await open('ship')
      await tab('fleet')
      await p.locator('[data-hull-filter=hullText]').fill(spec.name)
      await click(`[data-berth="${id}"]`)
      await action('board')
      await wait((n) => messages.self.class === n && messages.brief.career.active === n, id)
      await close()
      await wait((m) => document.querySelector('canvas[data-hull="' + m + '"]'), shipModel(id))
      assert.equal(
        (await p.locator('.slipShip .bay-fit').textContent()).replace(/\s+/g, ' '),
        `全长 ${spec.length} m 泊位 ${berth.capacity} m`,
      )
      await p.locator('#services [data-act=bay-lift]').click()
      await p.locator('#liftDesk[data-phase=idle]').waitFor()
      assert((await p.innerText('#liftDesk')).includes(spec.name))
      await click('[data-hoist=store]')
      await wait((n) => messages.stores?.class === n, id)
      const count = await p.evaluate(() => messages.stores.ship[0])
      assert.equal(count, 9 - j)
      await p.locator('#moveQty').fill('1')
      await click('[data-store=move]')
      await wait((total) => messages.self.cargo === total && messages.stores?.ship[0] === total, count - 1)
      await p.locator('#liftDesk input').waitFor()
      await click('[data-hoist=store]')
      for (const [t, label] of [
        [1.2, 'hatch'],
        [-7.28, 'track'],
        [-7.89, 'wide'],
      ]) {
        if (label === 'wide') await click('[data-hoist=wide]')
        await p.locator('#liftDesk input').evaluate((el, t) => {
          el.value = t < 0 ? +el.max + t : t
          el.dispatchEvent(new Event('input', { bubbles: true }))
        }, t)
        await p.waitForTimeout(400)
        await snapshot(label + '-' + id)
        assert.equal(
          await p.evaluate(() => document.querySelector('#world').getContext('webgl2').getError()),
          0,
        )
      }
      await p.keyboard.press('Escape')
      await p.locator('body:not(.lift-view)').waitFor()
      assert.equal(await p.evaluate(() => messages.self.cargo), count - 1)
      assert.deepEqual(errors, [])
      console.log('PASS dock scale and private freight viewer', id, spec.name, berth.length)
    }
    await p.close()
  }
}, d)
