import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const states = [
  { Docked: true, Cargo: 20, Sector: 0 },
  { Docked: true, Cargo: 0, Sector: 16 },
]
await game(
  async (pilot, errors) => {
    const a = await pilot(1280, 860, 0),
      b = await pilot(1260, 840, 1)
    const pick = async (x, text) =>
      x.p.locator('#content button').filter({ hasText: text, visible: true }).first().click()
    const sell = async (x, n, price) => {
      await x.p.fill('#orderQty', String(n))
      await x.p.fill('#orderPrice', String(price))
      await x.action('order')
    }
    await a.open('market')
    await a.tab('book')
    await a.p.locator('.polarity button').nth(1).click()
    await sell(a, 14, 170)
    await a.wait(() => messages.exchange.open?.[0]?.units === 14 && messages.self.cargo === 6)
    await b.open('market')
    await b.tab('book')
    await b.wait(() => messages.exchange?.regional?.length === 1 && document.querySelector('.port-offers'))
    const asset1 = () => messages.exchange.assets?.find((x) => x.id === 0)?.items[0]
    assert.equal(await b.p.evaluate(() => messages.exchange.sector), 16)
    assert.equal(await b.p.evaluate(() => messages.exchange.regional[0].price), 170)
    await b.p.locator('.port-offers input').fill('8')
    await b.snapshot('regional')
    await b.action('buyRemote')
    await b.snapshot('confirm')
    await b.p.locator('#checkAction [data-do=yes]').click()
    await b.wait(
      () =>
        messages.exchange.assets?.find((x) => x.id === 0)?.items[0] === 8 &&
        messages.self.credits === 28500 - 8 * 170,
    )
    assert.equal(await b.p.evaluate(() => messages.exchange.vault[0]), 0)
    assert.equal(await b.p.evaluate(asset1), 8)
    await a.p.bringToFront()
    await a.tab('open')
    await a.wait(() => messages.exchange.open?.[0]?.units === 6)
    await a.action('cancel')
    await a.wait(() => messages.exchange.vault[0] === 6 && !messages.exchange.open)
    await a.tab('book')
    await a.p.locator('.polarity button').nth(1).click()
    await pick(a, '本港仓库')
    await a.wait(() => document.querySelector('#orderPreview')?.innerText.includes('本港仓库可售 6'))
    // A fast switch from My Orders can still be showing the previous
    // exchange response. Until the exact sequence arrives we must not
    // present a clickable order that will be dropped.
    assert.ok(
      await a.p.evaluate(
        () =>
          Number.isSafeInteger(messages.exchange.dealRef) ||
          document.querySelector('[data-do=order]').disabled,
      ),
    )
    await a.snapshot('vault')
    await sell(a, 4, 145)
    await a.wait(
      () =>
        messages.exchange.open?.[0]?.units === 4 &&
        messages.exchange.vault[0] === 2 &&
        messages.self.cargo === 6,
    )
    await b.p.bringToFront()
    await b.tab('desk')
    await b.p.locator('.pq-quick button').first().click()
    await b.wait(() => messages.parcel?.index?.some((x) => x.item === 0 && x.ask === 145 && x.from === 0))
    await b.click('[data-act=toggle][data-id=quoted]')
    await b.wait(() => document.querySelectorAll('.pi-results .pi-row').length === 1)
    assert.match(await b.p.locator('.pi-results .pi-row').innerText(), /星砂矿/)
    await b.snapshot('cross')
    await b.click('.pi-results .pi-row')
    await b.wait(() => messages.exchange?.regional?.[0]?.price === 145)
    await b.p.locator('.port-offers input').fill('4')
    await b.action('buyRemote')
    await b.p.locator('#checkAction [data-do=yes]').click()
    await b.wait(
      () =>
        messages.exchange.assets?.find((x) => x.id === 0)?.items[0] === 12 &&
        !messages.exchange.regional?.length &&
        messages.self.credits === 28500 - 8 * 170 - 4 * 145,
    )
    assert.equal(await b.p.evaluate(() => messages.self.credits), 28500 - 8 * 170 - 4 * 145)
    await a.p.bringToFront()
    await a.tab('open')
    await a.wait(() => messages.exchange.clearing === 8 * 170 + 4 * 145 && !messages.exchange.open)
    assert.equal(errors.length, 0)
    console.log(
      'PASS two systems, regional index, remote delivery at seller station, vault-only resale, no cargo consumed, funds conserved',
    )
  },
  { states, gpu: false },
)
