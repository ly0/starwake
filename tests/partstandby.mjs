// The same real unit is bought, parked and then enabled after training.
// Run with --wait to verify the entire 80-second clock and reconnect.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const long = process.argv.includes('--wait')
const ship = starter({ catalog })
await game(
  async (pilot, errors) => {
    const { p, click, action, tab, wait, close, snapshot, dock } = await pilot(1500, 936)
    const ok = () => click('#checkAction [data-do=yes]')
    const paper = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.parts?.[30] || 0,
        messages.brief.career.ranks[8],
        messages.brief.career.equipment.ships[0],
      ])
    const ref = async () => await wait((k) => messages.brief.career.equipment.ships[0] === k, pack(ship))
    const seat = p.locator('.ft-socket[data-pos="2"]')
    const wake = async () => {
      await seat.click({ button: 'right' })
      await click('.ft-pop [data-do=ftSwitch][data-mode=online]')
    }
    const store = async () => {
      await p.keyboard.press('b')
      await tab('parts')
      await click('.pm-part[data-id="30"]')
      await wait(() => messages.parts?.item === 30)
    }
    try {
      await dock()
      const credits = (await paper())[0]
      await store()
      await click('.pm-terminal [data-mode=buy]')
      await ok()
      // Inventory (brief) and wallet (self, from the scene) are independent
      // frames. Read the receipt only after both views reflect this order.
      await wait((before) => messages.brief.parts?.[30] === 1 && messages.self.credits !== before, credits)
      assert.deepEqual(await paper(), [credits - 4100, 1, 0, pack(ship)])
      console.log('purchased, unqualified')
      await close()
      await p.keyboard.press('Alt+f')
      await click('.ft-products [data-do=ftAdd][data-id="30"]')
      assert(await p.locator('.ft-submit').isDisabled())
      await seat.click()
      await snapshot('standby')
      assert(await p.locator('.ft-submit').isEnabled())
      await click('.ft-submit')
      await ok()
      ship.slots[2] = 30 + 128
      await ref()
      assert.deepEqual(await paper(), [credits - 4100, 0, 0, pack(ship)])
      console.log('mounted offline')
      await wake()
      await wait(() => document.querySelector('#panelNotice')?.textContent.includes('谱线解码'))
      const why = await p.locator('#panelNotice').innerText()
      await snapshot('blocked')
      assert.match(why, /谱线解码 1 级/)
      assert.deepEqual(await paper(), [credits - 4100, 0, 0, pack(ship)])
      console.log(why)
      await close()
      await store()
      await click('.pm-hero [data-do=pmSkill]')
      await action('spApply')
      await ok()
      await wait(
        (afterTrade) => messages.brief.career.study?.[0]?.skill === 8 && messages.self.credits !== afterTrade,
        credits - 4100,
      )
      const bookCost = credits - 4100 - (await paper())[0]
      assert.equal(bookCost, 754)
      if (!long) {
        assert.deepEqual(await paper(), [credits - 4854, 0, 0, pack(ship)])
        assert.deepEqual(errors, [])
        console.log(
          'PASS purchase and offline installation, rejected activation, charged book once and awaiting grade',
        )
        return
      }
      console.log('training real 80 s, charged', bookCost)
      await close()
      await p.keyboard.press('Alt+f')
      await wait(() => messages.brief.career.ranks[8] === 1, null, 110000)
      assert.deepEqual(await paper(), [credits - 4854, 0, 1, pack(ship)])
      await wake()
      ship.slots[2] = 30
      await ref()
      assert.deepEqual(await paper(), [credits - 4854, 0, 1, pack(ship)])
      await snapshot('qualified')
      await p.reload()
      await wait(
        (k) => !!window.messages?.self && window.messages?.brief?.career?.equipment?.ships?.[0] === k,
        pack(ship),
      )
      assert.deepEqual(await paper(), [credits - 4854, 0, 1, pack(ship)])
      assert.deepEqual(errors, [])
      console.log(
        'PASS module purchase, offline installation, authoritative requirement, course, explicit online and persisted unit. No further charge',
      )
    } catch (e) {
      await snapshot('failed').catch(() => {})
      console.log(await paper().catch(() => null))
      throw e
    }
  },
  { gpu: long || process.env.SW_GPU === '1' },
)
