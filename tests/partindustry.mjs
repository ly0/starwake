// Manufacture two physical units through the actual blueprint screen.
// One goes onto a ship. The second can be offered to another player.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = process.env.SW_TOUCH === '1'
const slow = process.argv.includes('--wait')
const plan = starter({ catalog }),
  original = pack(plan)
const items = catalog.goods.map((_, i) => 2 * (catalog.recipes[9].inputs[i] || 0))
const states = [{ Docked: true, Career: { items, equipment: { ships: [original], order: 1 } } }]
await game(
  async (pilot, errors) => {
    const { p, tab, click, close, snapshot, wait } = await pilot(touch ? 390 : 1520, touch ? 844 : 925, 0)
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const action = (k) => hit(`#content [data-do=${k}]:visible`)
    const yes = () => hit('#checkAction [data-do=yes]')
    const market = async () => {
      await p.keyboard.press('b')
      await tab('parts')
      if (touch) await hit('.pm-mobile [data-key=catalog]')
      await hit('.pm-part[data-id="14"]')
      await wait(() => messages.parts?.item === 14)
    }
    await market()
    await hit('.pm-body [data-do=pmCraft]')
    await p.locator('#batch').fill('2')
    await wait(
      () =>
        document.querySelector('#content [data-do=produce]:enabled') &&
        document.querySelector('.batch')?.innerText.includes('8,400'),
    )
    await snapshot('materials')
    await action('produce')
    await wait(() => messages.brief.career.jobs?.[0]?.count === 2 && messages.self.credits === 20100)
    const job = await p.evaluate(() => messages.brief.career.jobs[0])
    assert.equal(job.recipe, 9)
    assert(job.physical)
    assert(await p.evaluate(() => !messages.brief.career.items.some((n) => n > 0)))
    await snapshot('running')
    if (slow) {
      console.log('Waiting for industrial delivery', job.end - job.start)
      await p.reload()
      await wait(() => messages.self?.docked && messages.brief?.career.jobs?.[0]?.physical)
      await p.keyboard.press('b')
      await tab('parts')
      if (touch) await hit('.pm-mobile [data-key=catalog]')
      await hit('.pm-part[data-id="14"]')
      await hit('.pm-body [data-do=pmCraft]')
      await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 138000)
      await action('collect')
      await wait(() => messages.brief.parts?.[14] === 2 && !messages.brief.career.jobs?.length)
      await close()
      await market()
      await wait(() => messages.parts.stock[14] === 2)
      await hit('.pm-tabs [data-key=history]')
      await snapshot('built')
      assert.match(await p.locator('.pm-body').innerText(), /制造/)
      await hit('.pm-bottom [data-do=pmFit]:visible,.pm-terminal [data-do=pmFit]:visible')
      if (touch) await action('ftDismiss')
      assert.equal(await p.locator('.ft-total b').innerText(), '0 CR')
      await action('ftApply')
      await yes()
      plan.slots[17] = 14
      await wait(
        (h) => messages.brief.career.equipment.ships[0] === h && messages.brief.parts[14] === 1,
        pack(plan),
      )
      await close()
      await market()
      if (touch) await hit('.pm-mobile [data-key=trade]')
      await p.fill('#pm-limit', '23200')
      await hit('.pm-terminal [data-mode=ask]')
      await yes()
      await wait(() => messages.parts.open?.[0]?.item === 14 && messages.parts.stock[14] === 0)
      assert.equal(await p.evaluate(() => messages.self.credits), 20100)
      assert.equal(await p.evaluate(() => !!(messages.brief.career.devices & (1 << 14))), false)
      await snapshot('listed')
    }
    assert.deepEqual(errors, [])
    console.log('PASS market → industrial blueprint → two batches', { touch, slow })
  },
  { touch, states, gpu: slow },
)
