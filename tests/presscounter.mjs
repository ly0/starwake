// Compare opportunity cost to today's actual peer and station supply.
// A buyer with inputs already on hand must see both a lower cash debit
// and the full cost of replacing that inventory.
import { game } from './harness.mjs'
import { bench } from './pressdesk.mjs'
import assert from 'node:assert/strict'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
const ship = pack(starter({ catalog }))
const states = [true, false].map((mine) => ({
  Credits: 59000,
  Docked: true,
  Cargo: mine ? 20 : 0,
  Career: {
    items: mine ? [0, 4, 2] : [],
    equipment: { ships: [ship], order: 1, loyalty: [320, 0, 0, 0, 0, 0] },
  },
}))
const pause = async (p, fn) => {
  const end = Date.now() + 8000
  while (!fn()) {
    if (Date.now() > end) throw Error('waiting for seller station receipt')
    await p.waitForTimeout(52)
  }
}
await game(
  async (pilot, errors, companion) => {
    const seller = await companion(1)
    const offer = { item: 77, value: 1, origin: 1 }
    seller.send('partTrade', { ...offer, mode: 'buy', price: 2650, ref: 2 })
    seller.send('partTrade', { ...offer, mode: 'ask', price: 1800, ref: 3 })
    const seat = await pilot(...(touch ? [360, 780] : [1536, 904]), 0)
    const { p, wait, snapshot, close } = seat
    const { act, enabled, submit, state, open, point } = bench(seat, touch)
    const stock = () =>
      p.evaluate(() => [
        messages.self.cargo,
        messages.brief.career.items[1],
        messages.brief.career.items[2],
        messages.brief.career.equipment.loyalty[0],
        messages.brief.career.equipment.ships[0],
      ])
    await open()
    await submit('buy')
    await state('make')
    await act('more')
    await wait(() => messages.press.request.count === 2 && messages.press.quote?.key)
    const quote = await enabled('make')
    assert.equal(quote.quote.cost, 260)
    assert.equal(quote.compare.inputs, 4460)
    assert.equal(quote.compare.finished.total, 4450)
    assert.match(await p.locator('.pb-compare').innerText(), /直购可省\s+270 CR/)
    await snapshot('press-estimate')
    await point('.pb-compare [data-go=market]')
    const order = '.pm-match [data-mode=counter]:enabled'
    await p.locator(order).waitFor()
    assert.equal(await p.locator('#pm-count').inputValue(), '2')
    assert.match(await p.locator('.pm-match').innerText(), /玩家 1 件.*供应处 1 件/)
    assert.deepEqual(await stock(), [20, 4, 2, 320, ship])
    await p.locator('#pm-count').fill('1')
    await wait(() => messages.parts.counter?.total === 1800)
    await point('[data-do=pmStep][data-dir="1"]')
    await wait(() => messages.parts.counter?.total === 4450)
    await snapshot('press-compare')
    await point(order)
    assert.match(await p.locator('#checkAction').innerText(), /4,450 CR/)
    // Replace the order while the displayed invoice is deliberately held.
    seller.send('brief', { mode: 'parts', item: 77 })
    await pause(p, () => seller.parts?.open?.length === 1)
    const id = seller.parts.open[0].id
    seller.send('partTrade', { ...offer, mode: 'cancel', price: 1800, ref: 4, trade: id })
    seller.send('partTrade', { ...offer, mode: 'ask', price: 1800, ref: 5 })
    seller.send('brief', { mode: 'parts', item: 77 })
    await pause(p, () => seller.parts?.open?.[0]?.id > id)
    await point('#checkAction [data-do=yes]')
    await wait(
      (key) => messages.parts.counter?.key !== key && messages.parts.counter?.total === 4450,
      quote.compare.finished.key,
    )
    assert.equal(await p.evaluate(() => messages.self.credits), 55500)
    assert.deepEqual(await stock(), [20, 4, 2, 320, ship])
    await point(order)
    await snapshot('press-locked')
    await point('#checkAction [data-do=yes]')
    await wait(() => messages.self.credits === 51050 && messages.brief.parts?.[77] === 2)
    assert.deepEqual(await stock(), [20, 4, 2, 320, ship])
    seller.send('brief', { mode: 'parts', item: 77 })
    await pause(p, () => seller.parts?.clearing === 1800)
    await close()
    await open()
    const after = await enabled('make')
    assert.equal(after.ledger.blueprints.length, 1)
    assert.ok(!after.ledger.jobs)
    assert.equal(after.compare.finished.total, 2650)
    await act('variant', 81)
    await wait(
      () => messages.press?.request?.action === 'redeem' && messages.press?.compare?.finished?.missing === 1,
    )
    assert.match(await p.locator('.pb-compare').innerText(), /缺 1 件/)
    assert.deepEqual(errors, [])
    console.log(
      'PASS full-batch 4,450 CR market order, 1 player and 1 dealer. 4,720 replacement, 260 cash, stale same-price offer, clear proceeds. No LP conversion',
    )
  },
  { gpu, touch, states },
)
