// Three real pilots, two different stations in one system. No privileged
// commands after login. A market order never teleports the merchandise.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { portAt, portName } from '../web/galaxy.js'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const ship = pack(starter({ catalog }))
const start = 65000
const from = portAt(256, 37)
const states = [37, 37, 20].map((Orbit) => ({
  Sector: 256,
  Orbit,
  Docked: true,
  Credits: start,
  Career: { equipment: { ships: [ship], order: 1 } },
}))
const touch = process.env.SW_TOUCH === '1'
await game(
  async (pilot, errors) => {
    const clients = await Promise.all(
      states.map((x, i) => pilot(touch ? 390 : i ? 1376 : 1554, touch ? 844 : 930, i)),
    )
    const helpers = ({ p, click, wait, action, open, close, snapshot, tab }) => {
      const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
      const pane = (k) => (touch ? hit(`.pm-mobile [data-key=${k}]`) : undefined)
      const sub = async (key) => {
        await pane('details')
        await hit(`.pm-tabs [data-key=${key}]`)
      }
      const order = async (mode, n, price) => {
        if (n != null) {
          await pane('trade')
          await p.fill('#pm-count', String(n))
          if (price != null) await p.fill('#pm-limit', String(price))
        }
        const listed = ['takeBid', 'takeAsk', 'cancel'].includes(mode)
        await pane(listed ? 'details' : 'trade')
        await hit((listed ? '.pm-body' : '.pm-terminal') + ` [data-do=pmOrder][data-mode=${mode}]:enabled`)
        const text = await p.locator('#checkAction').innerText()
        await hit('#checkAction [data-do=yes]')
        return text
      }
      const buy = async (search) => {
        await p.keyboard.press('b')
        if (search) {
          await p.fill('#findGoods', '导流加力燃烧器 I')
          await hit('.broker .gear-item')
        } else await tab('parts')
        await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
      }
      const settle = async (credits) => {
        await pane('trade')
        await hit('[data-do=pmSettle]:enabled')
        await wait((v) => messages.self.credits === v && messages.parts.clearing === 0, credits)
      }
      return { p, hit, wait, order, sub, buy, settle, pane, snapshot, close, open }
    }
    const [a, b, c] = clients.map(helpers)
    await Promise.all([a.buy(!touch), b.buy(), c.buy()])
    assert.equal(await a.p.evaluate(() => messages.parts.sector), from)
    await a.order('buy', 5)
    await a.wait(() => messages.parts.stock[77] === 5)
    await a.order('ask', 4, 2100)
    await a.wait(() => messages.parts.open?.[0]?.units === 4 && messages.parts.stock[77] === 1)
    await b.wait(() => messages.parts.book?.[0]?.units === 4)
    await b.pane('details')
    await b.snapshot('orders')
    assert.match(await b.order('takeAsk', 2), /4,200 CR/)
    await b.wait((v) => messages.self.credits === v && messages.parts.stock[77] === 2, start - 4200)
    await c.wait(() => messages.parts.book?.[0]?.units === 2)
    await c.pane('details')
    await c.hit('[data-do=pmScope]')
    assert.equal(await c.p.locator('[data-mode=takeAsk]').count(), 0)
    await c.hit('[data-do=pmScope]')
    await c.snapshot('remote')
    const notice = await c.order('takeAsk', 1)
    assert(notice.includes('异地订单') && notice.includes(portName(from)), notice)
    await c.wait(
      ([v, k]) =>
        messages.self.credits === v &&
        messages.parts.stock[77] === 0 &&
        messages.parts.assets?.some((t) => t.port === k && t.units === 1 && t.item === 77),
      [start - 2100, from],
    )
    await c.sub('assets')
    await c.snapshot('delivery')
    assert((await c.p.locator('.pm-body').innerText()).includes(portName(from)))
    await c.pane('trade')
    assert(await c.p.locator('.pm-terminal [data-mode=pack]').isDisabled())
    await a.wait(() => messages.parts.open?.[0]?.units === 1 && messages.parts.clearing === 6300)
    await a.sub('history')
    await a.snapshot('partial')
    await a.order('cancel')
    await a.wait(() => !messages.parts.open?.length && messages.parts.stock[77] === 2)
    await a.settle(start - 5 * 2650 + 6300)
    await b.order('bid', 2, 2123)
    await b.wait(
      (v) => messages.parts.open?.[0]?.units === 2 && messages.self.credits === v,
      start - 4200 - 4246,
    )
    await a.sub('data')
    await a.wait(() => messages.parts.book?.some((r) => r.side === 'buy' && r.units === 2))
    await a.order('takeBid', 1)
    await a.wait(() => messages.parts.clearing === 2123 && messages.parts.stock[77] === 1)
    await a.settle(start - 5 * 2650 + 6300 + 2123)
    await b.wait(() => messages.parts.open?.[0]?.units === 1 && messages.parts.stock[77] === 3)
    await b.sub('history')
    await b.order('cancel')
    await b.wait(() => !messages.parts.open?.length && messages.parts.clearing === 2123)
    await b.settle(start - 4200 - 2123)
    await b.order('pack', 1)
    await b.wait(() => messages.parts.stock[77] === 2 && messages.self.freight === 5)
    await b.close()
    await b.p.keyboard.press('Alt+c')
    await b.wait(() => messages.stores?.parts?.[77] === 2)
    const gear = '.hold-bin [data-store=gear][data-gear="77"]'
    await b.p
      .locator(gear + ':visible')
      .first()
      .waitFor()
    await b.snapshot('storage')
    if (!touch) assert.equal(await b.p.locator(gear).count(), 2)
    await b.hit(gear + ':visible')
    await b.wait(() => document.querySelector('.pm-tabs .active')?.dataset.key === 'assets')
    await b.pane('details')
    await b.snapshot('drilldown')
    const credits = await Promise.all(clients.map(({ p }) => p.evaluate(() => messages.self.credits)))
    assert.equal(
      credits.reduce((a, b) => a + b, 0),
      3 * start - 5 * 2650,
    )
    await c.p.reload()
    await c.wait(() => messages.self?.docked && messages.brief?.career?.equipment)
    await c.buy()
    await c.wait((k) => messages.parts.assets?.[0]?.port === k && messages.parts.assets[0].units === 1, from)
    assert.deepEqual(errors, [])
    console.log(
      'PASS 3 market clients, port-specific delivery, escrow, book, partial fill, withdrawal, sale, refunds, five items, conservation, hold and reload',
      credits,
    )
  },
  { states, touch, gpu: false },
)
