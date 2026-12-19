// A real seller redeems one faction drive and sells it alongside ordinary
// components. Cancel an order underneath a buyer's confirmation dialog.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { portAt, portName } from '../web/galaxy.js'
const touch = process.env.SW_TOUCH === '1'
const start = 85000
const ship = starter({ catalog })
const initial = pack(ship)
ship.slots[8] = 81
ship.slots[16] = ship.slots[17] = 17
ship.slots[18] = 37
const code = pack(ship)
const home = portAt(256, 37)
const remote = portAt(256, 20)
const states = [37, 37, 20].map((Orbit, i) => ({
  Docked: true,
  Sector: 256,
  Orbit,
  Credits: start,
  Career: { equipment: { ships: [initial], order: 1, loyalty: [i === 0 ? 160 : 0, 0, 0, 0, 0, 0] } },
}))
await game(
  async (pilot, errors) => {
    const [seller, buyer, depot] = await Promise.all([
      pilot(1380, 908, 0),
      pilot(touch ? 390 : 1524, touch ? 844 : 930, 1),
      pilot(1370, 886, 2),
    ])
    const { click, p, wait, snapshot } = buyer
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const yes = () => hit('#checkAction [data-do=yes]')
    const gate = '#checkAction'
    const order = async (who, i, mode, n, price) => {
      const { p, click, wait, tab } = who
      if (!(await p.locator('.pm-hero').count())) {
        await p.keyboard.press('b')
        await tab('parts')
      }
      if (mode === 'cancel') {
        await click('.pm-tabs [data-key=history]')
        await click('.pm-body [data-mode=cancel]:enabled')
      } else {
        await click('.pm-tabs [data-key=data]')
        await click(`.pm-part[data-id="${i}"]`)
        await wait((k) => messages.parts?.item === k, i)
        await p.fill('#pm-count', String(n))
        if (price) await p.fill('#pm-limit', String(price))
        await click(`.pm-terminal [data-mode=${mode}]:enabled`)
      }
      const before = await p.evaluate(() => messages.parts.order)
      await click('#checkAction [data-do=yes]')
      await wait((k) => messages.parts.order === k && messages.brief.career.equipment.order === k, before + 1)
    }
    const offer = async (who, n, price) => {
      await order(who, 17, 'buy', n)
      await order(who, 17, 'ask', n, price)
    }
    const destination = async (k) => {
      if (touch) await hit('.pm-mobile [data-key=trade]')
      await hit(`[data-do=pmDelivery][data-port="${k}"]`)
    }
    const source = () => hit('.pm-cartfoot [data-mode=bulk]')
    const read = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.equipment.ships[0],
        messages.brief.career.equipment.order,
        messages.brief.parts?.[17] || 0,
        messages.brief.parts?.[37] || 0,
        messages.brief.parts?.[81] || 0,
      ])
    const auction = async () => {
      await order(seller, 81, 'redeem', 1)
      await order(seller, 81, 'ask', 1, 17200)
      await offer(seller, 1, 2200)
    }
    await Promise.all([auction(), offer(depot, 3, 1700)])
    await p.keyboard.press('Alt+f')
    await hit('.ft-footer [data-do=ftShare]')
    await p.locator('#ftPaste').fill(code)
    await hit('[data-do=ftImport]:visible')
    await hit('.ft-total[data-do=ftCart]')
    await wait(
      () =>
        messages.parts?.basket?.quotes?.[0].peer === 2 &&
        document.querySelector('.pm-cartfoot [data-mode=bulk]'),
    )
    assert.equal(await p.locator('.pm-cartfoot b').innerText(), '25,490 CR')
    await snapshot('sources')
    await destination(remote)
    await wait(() => document.querySelector('.pm-arrival.distant'))
    assert.equal(await p.locator('.pm-cartfoot b').innerText(), '5,890 CR')
    await snapshot('elsewhere')
    await source()
    const warning = await p.locator(gate).innerText()
    assert(
      warning.includes(portName(remote)) && warning.includes('自行提货') && warning.includes('尚缺 1 件'),
      warning,
    )
    await hit('#checkAction [data-do=no]')
    await destination(home)
    await source()
    const invoice = await p.locator(gate).innerText()
    for (const term of ['25,490 CR', '鹞风', '玩家 ×1', '供应处 ×1']) assert(invoice.includes(term), invoice)
    await snapshot('invoice')
    await order(seller, 17, 'cancel')
    await yes()
    await wait(() => messages.parts?.basket?.quotes?.[0]?.total === 26890)
    assert.deepEqual(await read(), [start, initial, 1, 0, 0, 0])
    await snapshot('newquote')
    await order(seller, 17, 'ask', 1, 1980)
    await wait(() => messages.parts?.basket?.quotes?.[0]?.total === 25270)
    await source()
    await yes()
    await wait(
      () => messages.self.credits === 59730 && messages.parts.order === 2 && messages.brief.parts?.[17] === 2,
    )
    assert.deepEqual(await read(), [59730, initial, 2, 2, 1, 1])
    await seller.wait(() => messages.parts.clearing === 19180 && !messages.parts.open?.length)
    assert.equal(await depot.p.evaluate(() => messages.parts.open[0].units), 3)
    await wait(() => document.querySelector('.pm-cartfoot')?.innerText.includes('已备齐'))
    await snapshot('stocked')
    await hit('.pm-cartfoot [data-do=pmBack]')
    await wait(() => document.querySelector('.ft-total b')?.textContent === '0 CR')
    assert(await p.locator('.ft-submit').isDisabled())
    assert.deepEqual(await read(), [59730, initial, 2, 2, 1, 1])
    assert.deepEqual(errors, [])
    console.log(
      'PASS live same-system quotes, faction + retail + player order, stale confirmation refused, no automatic training, no extra debit',
      { touch },
    )
  },
  { states, touch, gpu: !!process.env.SW_GPU },
)
