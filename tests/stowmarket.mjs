// Two real clients. The buyer edits an unrelated order while a fill changes
// local stock. No test commands, balances or DOM edits after joining.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const ice = 2
const fixture = [0, 15, 10, 2, 7, 1, 0, 0, 0, 0, 0, 0, 9, 2, 0, 0, 1, 1]
const states = [0, 1].map(() => ({ Docked: true, Cargo: 16, Career: { items: fixture } }))
const q = '#holdWindow'
const bin = (side, id) => q + ' [data-bin=' + side + '] [data-item="' + id + '"]'
const order = async (who, item, price, n, side) => {
  await who.p.locator('.broker .shelf-item').nth(item).click()
  await who.wait((i) => messages.exchange?.item === i, item)
  await who.tab('book')
  await who.p.locator('.broker .shelf-item').nth(item).click()
  await who.wait((i) => messages.exchange?.item === i, item)
  if (side === 'sell') await who.p.locator('.polarity button').nth(1).click()
  await who.p.fill('#orderQty', String(n))
  await who.p.fill('#orderPrice', String(price))
  await who.action('order')
}
await game(
  async (pilot, errors) => {
    const [a, b] = await Promise.all([pilot(1640, 938, 0), pilot(1366, 820, 1)])
    const { p, open, click, wait, snapshot } = a
    const key = (s) => p.keyboard.press(s)
    await open('market')
    await a.action('inventory')
    await wait(() => messages.stores?.ship[2] === 10)
    await click(bin('ship', ice))
    await p.fill('#moveQty', '3')
    await click(q + ' [data-store=move]')
    await wait(() => messages.stores?.vault[2] === 3 && messages.brief.career.items[2] === 7)
    await order(a, ice, 400, 6, 'buy')
    await wait(() => messages.exchange?.open?.[0]?.units === 6 && messages.exchange.item === 2)
    await p.locator('.broker .shelf-item').nth(3).click()
    await wait(() => messages.exchange?.item === 3)
    await click(bin('vault', ice))
    await p.fill('#moveQty', '2')
    await p.fill('#orderPrice', '1043')
    await p.fill('#orderQty', '19')
    await snapshot('hold-market')
    const last = await p.evaluate(() => messages.stores.time)
    await b.open('market')
    await order(b, ice, 380, 2, 'sell')
    await b.wait(() => messages.exchange?.clearing === 800)
    await wait((t) => messages.stores?.time > t && messages.stores.vault[2] === 5, last)
    await wait(() => messages.exchange?.item === 3 && messages.exchange.vault[2] === 5)
    assert.equal(await p.inputValue('#orderQty'), '19')
    assert.equal(await p.inputValue('#orderPrice'), '1043')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'orderQty')
    assert.equal(await p.inputValue('#moveQty'), '2')
    assert.equal(await p.locator('#moveQty').getAttribute('max'), '5')
    await p.locator(bin('vault', ice)).focus()
    await key('Shift+Enter')
    await p.fill('#splitUnits', '4')
    const modal = '#holdConfirm'
    assert.ok(await p.locator(modal + ' [type=submit]').isEnabled())
    await b.p.fill('#orderQty', '1')
    await b.action('order')
    await b.wait(() => messages.exchange?.clearing === 1200)
    await wait(() => messages.stores?.vault[2] === 6)
    assert.ok(await p.locator(modal + ' [type=submit]').isDisabled())
    assert.match(await p.innerText('.hold-warning'), /变化/)
    await snapshot('hold-stale')
    await key('Escape')
    await click(bin('vault', ice))
    await p.fill('#moveQty', '4')
    await click(q + ' [data-store=move]')
    await wait(
      () =>
        messages.stores?.ship[2] === 11 &&
        messages.exchange?.vault[2] === 2 &&
        messages.brief.career.items[2] === 11,
    )
    assert.equal(await p.evaluate(() => messages.exchange.item), 3)
    assert.equal(await p.inputValue('#orderQty'), '19')
    assert.equal(await p.inputValue('#orderPrice'), '1043')
    assert.equal(await b.p.evaluate(() => messages.exchange.vault[2]), 0)
    assert.equal(await b.p.evaluate(() => messages.brief.career.items[2]), 7)
    await snapshot('hold-reconciled')
    await a.close()
    await click(q + ' [data-frame=close]')
    await key('Alt+Shift+c')
    await p.locator(q + '[open]').waitFor()
    await click(q + ' [data-frame=expand]')
    await wait(
      () =>
        document.querySelector('#dialog[open][data-page=cargo] .hold-board') &&
        !document.querySelector('#holdWindow[open]'),
    )
    assert.equal(await p.locator('#moveQty').count(), 1)
    assert.deepEqual(errors, [])
    console.log(
      'PASS independent market, two real fills, active text field, stale split disabled, fresh load, private locker, shortcut and expansion',
    )
  },
  { states, gpu: !process.argv.includes('--flat') },
)
