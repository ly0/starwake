// An offline seller hands over a researched, limited copy. Carry it,
// put it back into storage, consume one run and settle with the seller.
import { game } from './harness.mjs'
import { bench, ctl } from './pressdesk.mjs'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const states = [0, 1].map((i) => ({
  Docked: true,
  Credits: 43000,
  Career: { ranks: catalog.skills.map((_, k) => (k === 8 && !i ? 5 : 0)) },
}))
await game(
  async (pilot) => {
    const sell = await pilot(1460, 920, 0)
    const maker = bench(sell)
    await maker.open()
    await maker.submit('buy')
    await maker.state('make')
    await maker.act('activity', 'me')
    await maker.submit('me', (s) => assert.match(s, /ME 1%/))
    assert.match(await maker.finish(), /材料效率已提升/)
    await maker.act('continue')
    await maker.act('activity', 'copy')
    await maker.act('more')
    const copyBill = await maker.enabled('copy')
    assert.equal(copyBill.quote.runs, 2)
    assert.equal(copyBill.quote.me, 1)
    assert.equal(copyBill.quote.seconds, 16)
    await maker.submit('copy')
    assert.match(await maker.finish(), /复制完成/)
    const m = await maker.desk()
    const copy = m.ledger.blueprints.find((b) => b.runs)
    assert.deepEqual([copy.me, copy.te, copy.runs], [1, 0, 2])
    await maker.act('continue')
    await maker.act('activity', 'list')
    const ask = sell.p.locator('[data-pb=ask]')
    for (const price of ['0', '1000001', '2.5']) {
      await ask.fill(price)
      assert.ok(await sell.p.locator(ctl('sign')).isDisabled())
    }
    await ask.fill('840')
    await maker.submit('list', (s) => assert.match(s, /840 CR/))
    const listed = await maker.state('cancel')
    assert.equal(listed.offers[0].id, copy.id)
    assert.equal(listed.offers[0].ask, 840)
    await sell.snapshot('press-listing')
    await sell.p.close()
    const buy = await pilot(1456, 894, 1)
    const b = bench(buy)
    await b.open()
    await b.act('shelf', 'offers')
    await b.act('entry', 77)
    const sale = await b.enabled('acquire')
    assert.deepEqual([sale.quote.cost, sale.quote.runs, sale.quote.me], [840, 2, 1])
    await buy.snapshot('press-contract')
    await b.submit('acquire')
    const transferred = await b.state('make')
    assert.equal(transferred.ledger.blueprints[0].id, copy.id)
    assert.equal(transferred.offers?.length || 0, 0)
    await b.act('activity', 'pack')
    await b.submit('pack')
    await buy.wait(() => messages.brief.printCargo === 1 && messages.self.freight === 1)
    await buy.close()
    await buy.p.keyboard.press('Alt+c')
    await buy.p.locator('[data-store=drawings]').waitFor()
    await buy.snapshot('press-hold')
    await buy.click('[data-store=drawings]')
    await b.act('entry', 77)
    await b.state('store')
    await b.submit('store')
    await buy.wait(() => !messages.brief.printCargo && !messages.self.freight)
    await b.state('make')
    await b.act('buyMissing')
    await b.submit('make')
    const seller = await pilot(1100, 745, 0)
    const returned = bench(seller)
    await returned.open()
    await seller.wait(() => messages.press?.proceeds === 840)
    const paid = await seller.p.evaluate(() => messages.self.credits)
    const history = await returned.desk()
    assert.equal(history.ledger.blueprints.length, 1)
    assert.equal(history.ledger.log.at(-1).mode, 'sold')
    assert.equal(history.ledger.log.at(-1).amount, 840)
    await returned.act('settle')
    await seller.click('#checkAction [data-do=yes]')
    await seller.wait((n) => messages.self.credits === n, paid + 840)
    assert.match(await b.finish(), /成品已入库/)
    const final = await b.desk()
    assert.deepEqual(
      final.ledger.blueprints.map((p) => [p.id, p.me, p.runs]),
      [[copy.id, 1, 1]],
    )
    assert.equal(final.ledger.jobs?.length || 0, 0)
    await buy.wait(() => messages.brief.parts?.[77] === 1)
    await buy.snapshot('press-remaining')
    console.log(
      'PASS researched print copied twice, transferred to a second pilot, packed, stored, consumed once. Offline seller paid 840 CR',
    )
  },
  { states, gpu: false },
)
