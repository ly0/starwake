// One laboratory develops an advanced copy, another exchanges LP without
// the skill to manufacture it. Neither path grants free equipment or ranks.
import { game } from './harness.mjs'
import { bench, ctl } from './pressdesk.mjs'
import assert from 'node:assert/strict'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const states = [true, false].map((skilled) => ({
  Docked: true,
  Credits: 125000,
  Career: {
    items: catalog.goods.map((_, i) => Number(skilled && i === 5)),
    ranks: catalog.skills.map((_, i) => (skilled && (i === 7 || i === 8) ? 5 : 0)),
    equipment: { ships: [pack(starter({ catalog }))], order: 1, loyalty: [320, 0, 0, 0, 0, 0] },
  },
}))
const gpu = !process.argv.includes('--flat')
const touch = process.argv.includes('--touch')
await game(
  async (pilot) => {
    const seat = await pilot(...(touch ? [375, 824] : [1536, 924]), 0)
    const { p, snapshot, wait } = seat
    const { point, state, submit, act, desk, enabled, open, finish } = bench(seat, touch)
    await open()
    await act('variant', 80)
    const issue = await state('invent', 80)
    assert.ok(issue.quote.blocked)
    await act('base', 77)
    await submit('buy')
    await state('copy', 77)
    await submit('copy')
    await submit('deliver')
    await state('invent', 80)
    await wait(() => messages.press?.quote?.chance === 87)
    await act('buyMissing')
    const quoted = await enabled('invent')
    assert.equal(quoted.quote.chance, 87)
    const first = quoted.request.plate
    assert.ok(first > 0)
    await act('stabilize')
    await wait(() => messages.press?.quote?.chance === 100)
    const secured = await enabled('invent')
    assert.deepEqual(
      secured.quote.lines.map((r) => [r.item, r.held, r.local]),
      [
        [9, 0, 1],
        [5, 1, 0],
      ],
    )
    await snapshot('press-invent')
    await submit('invent', (text) => {
      assert.match(text, /100%/)
      assert.match(text, /副本/)
      assert.match(text, /导流加力燃烧器 I/)
    })
    const research = await state('deliver', 80)
    const j = research.ledger.jobs[0]
    assert.equal(j.chance, 100)
    assert.ok(!('won' in j))
    assert.deepEqual(j.inputs, secured.quote.lines)
    await wait(() => !messages.brief.career.items[5])
    assert.equal(await p.locator('.pb-ingredient').count(), 2)
    await snapshot('press-in-progress')
    const novice = await pilot(1200, 800, 1)
    const f = bench(novice)
    await novice.p.keyboard.press('Alt+w')
    await f.point('[data-lp-item="81"]')
    await f.point('.lp-print')
    const pledge = await f.enabled('redeem')
    assert.deepEqual([pledge.request.item, pledge.quote.lp, pledge.quote.cost], [81, 320, 19000])
    await novice.snapshot('press-loyalty')
    await f.submit('redeem', (s) => assert.match(s, /320 LP/))
    await f.state('make', 81)
    await f.act('buyMissing')
    await novice.wait(
      () =>
        messages.press?.request?.purchase &&
        messages.press.quote?.blocked &&
        (messages.brief.career.equipment.loyalty?.[0] || 0) === 0 &&
        messages.self.credits === 106000,
    )
    const blocked = await f.desk()
    assert.equal(blocked.ledger.blueprints[0].runs, 3)
    assert.match(blocked.quote.blocked, /生产技能/)
    assert.equal(blocked.quote.lines.at(-1).item, 1077)
    assert.ok(await novice.p.locator(ctl('sign')).isDisabled())
    await f.point('.pb-required.short button')
    await novice.p.locator('[data-do=spApply]').waitFor()
    assert.match(await novice.p.locator('#content').innerText(), /装配工艺/)
    await novice.snapshot('press-plan')
    const name = await finish()
    assert.match(name, /发明成功/)
    const result = await desk()
    assert.ok(!result.ledger.blueprints.some((b) => b.id === first))
    const advanced = result.ledger.blueprints.find((b) => b.item === 80)
    assert.deepEqual([advanced.runs, advanced.me, advanced.te], [10, 2, 4])
    await act('continue')
    await act('buyMissing')
    const start = await enabled('make')
    assert.equal(start.request.plate, advanced.id)
    assert.equal(start.quote.lines.at(-1).item, 1077)
    assert.match(await p.locator('.pb-detail').innerText(), /喷注调校 IV/)
    await submit('make')
    await finish(48000)
    await wait(() => messages.brief.parts?.[80] === 1)
    assert.equal(await p.evaluate(() => messages.brief.career.ranks[13]), 0)
    assert.equal((await desk()).ledger.blueprints.find((b) => b.item === 80).runs, 9)
    await snapshot('press-advanced')
    console.log(
      'PASS source copy, stabilizer and circuit debited, 100% advanced invention, 1 T2 unit, 9 runs left, LP copy distinct production and ship requirements',
    )
  },
  { gpu, touch, states },
)
