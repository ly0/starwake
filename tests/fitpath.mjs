// A new pilot, no injected prerequisites, no artificial research bonus.
// --wait follows the entire route on the ordinary server clock.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const slow = process.argv.includes('--wait')
const touch = !!process.env.SW_TOUCH
await game(
  async (pilot) => {
    const { p, click, action, close, wait, snapshot, dock } = await pilot(
      touch ? 390 : 1520,
      touch ? 844 : 928,
    )
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const ft = (z) => (touch ? hit('.ft-mobile [data-name="' + z + '"]') : undefined)
    const ed = (z) => (touch ? hit('.ed-mobile [data-name="' + z + '"]') : undefined)
    const add = async (id) => {
      await ft('browser')
      await hit('.ft-products [data-do=ftAdd][data-id="' + id + '"]')
    }
    const yes = () => hit('#checkAction [data-do=yes]')
    const summary = () => p.locator('.sp-forecast').innerText()
    const state = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.study?.length || 0,
        messages.brief.career.equipment.ships[0],
      ])
    await dock()
    const initial = await state()
    assert.equal(initial[1], 0)
    await p.keyboard.press('Alt+f')
    await add(30)
    await add(42)
    await ft('report')
    assert.match(await p.locator('.ft-needs').innerText(), /能量栅格不足 5 MW/)
    await snapshot('entry')
    await action('ftMissing')
    await ed('queue')
    assert.match(await summary(), /51.4 \/ 55 MW/)
    assert.equal(await p.locator('.sp-job').count(), 4)
    await snapshot('options')
    await hit('[data-do=spRoute][data-i="1"]')
    assert.equal(await p.locator('.sp-job').count(), 5)
    assert.match(await summary(), /51.4 \/ 52.8 MW/)
    await snapshot('saving')
    await action('spApply')
    assert.match(await p.locator('#checkAction').innerText(), /1,859 CR/)
    await hit('#checkAction [data-do=no]')
    assert.deepEqual(await state(), initial)
    await hit('[data-do=spRoute][data-i="0"]')
    await action('spApply')
    assert.match(await p.locator('#checkAction').innerText(), /3,094 CR/)
    await snapshot('invoice')
    await yes()
    await wait(() => messages.brief.career.study?.length === 4)
    assert.deepEqual(await state(), [initial[0] - 3094, 4, initial[2]])
    assert.deepEqual(await p.evaluate(() => messages.brief.career.study.map((j) => j.skill)), [8, 2, 16, 9])
    await action('back')
    await ft('report')
    await p.locator('.ft-schedule time').waitFor()
    await snapshot('wait')
    assert.ok(await p.locator('.ft-submit').isDisabled())
    await action('ftRanks')
    await ft('desk')
    await snapshot('after')
    assert.ok(await p.locator('.ft-submit').isDisabled())
    if (slow) {
      console.log('Waiting for 333 s of real training time')
      await wait(() => !messages.brief.career.study?.length, null, 385000)
      await wait(() => !document.querySelector('.ft-submit').disabled)
      await snapshot('ready')
      await action('ftApply')
      await yes()
      const expected = starter({ catalog })
      expected.slots[2] = 30
      expected.slots[9] = 42
      await wait((h) => messages.brief.career.equipment.ships[0] === h, pack(expected))
      assert.deepEqual(await state(), [initial[0] - 3094 - 11700, 0, pack(expected)])
      await snapshot('complete')
    }
    await close()
    console.log(
      'PASS dock, starter fit, grid shortfall, faster or lower cost training, queue preview and no early installation',
      { touch, slow },
    )
  },
  { touch, gpu: slow || !!process.env.SW_GPU },
)
