// Read-only comparison, followed by an explicit redemption and a sale.
// Two other ports have better prices on opposite sides. Keep the remote
// buy and sell orders separate so they cannot immediately match.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { portAt } from '../web/galaxy.js'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const ship = pack(starter({ catalog })),
  touch = process.argv.includes('--touch'),
  gpu = !process.argv.includes('--flat')
const states = [37, 37, 37, 20, 22].map((Orbit, i) => ({
  Sector: 256,
  Orbit,
  Docked: true,
  Credits: 65000,
  Career: {
    equipment: { ships: [ship], order: 1, loyalty: i === 0 ? [320, 150, 0, 85, 0, 0] : [160, 0, 0, 0, 0, 0] },
  },
}))
const sent = []
const prepare = (p) =>
  p.on('websocket', (s) =>
    s.on('framesent', ({ payload }) => {
      const cmd = JSON.parse(payload)
      if (cmd.op === 'partTrade') sent.push([cmd.mode, cmd.item, cmd.price, cmd.value])
    }),
  )
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot, close } = await pilot(touch ? 390 : 1512, touch ? 844 : 960, 0)
    const hit = (sel) => (touch ? p.locator(sel).first().tap() : click(sel))
    const yes = () => hit('#checkAction [data-do=yes]')
    const link = (label) => hit('.lp-links button:text-is("' + label + '")')
    const pane = (k) => (touch ? hit('.pm-mobile [data-key=' + k + ']') : undefined)
    const place = async (i, sell, price) => {
      const peer = await companion(i)
      const origin = portAt(256, states[i].Orbit) + 1
      const lot = { origin, item: 81, value: 1 }
      if (sell) peer.send('partTrade', { ...lot, mode: 'redeem', price: 15800, slot: 160, ref: 2 })
      peer.send('partTrade', { ...lot, mode: sell ? 'ask' : 'bid', price, ref: sell ? 3 : 2 })
      return peer
    }
    await place(1, true, 20600)
    const buyer = await place(2, false, 19600)
    await place(3, true, 15500)
    await place(4, false, 25300)
    if (touch) await p.keyboard.press('Alt+w')
    else await hit('#services .slip-loyalty')
    await p.locator('.lp-board').waitFor()
    await wait(() => messages.parts?.asks?.[81] === 20600 && messages.parts?.bids?.[81] === 19600)
    const article = '.lp-inspect',
      row = '[data-lp-item="81"]'
    await hit(row)
    const price = () => p.locator(row).innerText()
    const note = () => p.locator(article).innerText()
    await wait(() => document.querySelector('.lp-deal')?.textContent.includes('20,600'))
    for (const k of ['20,600', '+30.00', '喷注调校 II']) assert.ok((await price()).includes(k), await price())
    for (const k of ['4,800 CR', '余额可兑 2 件', '未满足', '星潮领航局'])
      assert.ok((await note()).includes(k), await note())
    await snapshot('personal')
    await hit('.lp-mode:text-is("转卖")')
    assert.match(await price(), /19,600/)
    assert.match(await price(), /\+23\.75/)
    assert.match(await note(), /\+3,800 CR/)
    await hit('.lp-filter:text-is("有收购单")')
    assert.equal(await p.locator('.lp-row').count(), 1)
    await hit('.lp-filter:text-is("技能满足")')
    assert.equal(await p.locator('.lp-row').count(), 0)
    await hit('.lp-empty .lp-control')
    await hit('[data-issuer="1"]')
    await hit(row)
    await snapshot('resale')
    await link('忠诚商店')
    await wait(() => document.querySelector('.lp-snippet') && messages.parts?.item === 81)
    await pane('details')
    await snapshot('issuer')
    assert.match(await p.locator('.lp-snippet').innerText(), /20,600/)
    assert.deepEqual(sent, [])
    await pane('trade')
    await hit('.pm-terminal [data-mode=redeem]')
    assert.match(await p.locator('#checkAction').innerText(), /喷注调校 II/)
    await yes()
    await wait(
      () =>
        messages.self.credits === 49200 &&
        messages.brief.parts?.[81] === 1 &&
        messages.brief.career.equipment.loyalty[0] === 160,
    )
    await pane('details')
    await hit('.lp-head .lp-visit')
    await wait(() => document.querySelector('.lp-inspect')?.dataset.lpItemId === '81')
    await wait(() => document.querySelector('.lp-budget')?.textContent.includes('余额可兑 1 件'))
    await hit('.lp-mode:text-is("转卖")')
    await link('查看收购')
    await pane('details')
    await wait(() => messages.parts?.book?.length === 4 && !!document.querySelector('.pm-bookrow'))
    assert.deepEqual(
      await p.evaluate(() => messages.parts.book.map((o) => o.price).sort((a, b) => a - b)),
      [15500, 19600, 20600, 25300],
    )
    await snapshot('book')
    const sell = '.pm-bookrow:has-text("19,600") button[data-mode=takeBid]:enabled'
    await hit(sell)
    assert.match(await p.locator('#checkAction').innerText(), /19,600/)
    await yes()
    await wait(() => !messages.brief.parts?.[81] && messages.parts?.clearing === 19600)
    assert.deepEqual(sent, [
      ['redeem', 81, 15800, 1],
      ['takeBid', 81, 19600, 1],
    ])
    assert.equal(await p.evaluate(() => messages.self.credits), 49200)
    assert.equal(await p.evaluate(() => messages.brief.career.equipment.ships[0]), ship)
    await close()
    await p.keyboard.press('Alt+w')
    await wait(() => messages.parts.bids?.[81] === 0 && !!document.querySelector('.lp-row'))
    await hit('.lp-mode:text-is("转卖")')
    await hit(row)
    assert.match(await note(), /暂无玩家收购单/)
    assert.ok(!(await price()).includes('23.75'))
    await snapshot('sold')
    await close()
    await p.reload()
    await wait(
      () => messages.brief?.career?.equipment?.loyalty?.[0] === 160 && messages.self?.credits === 49200,
    )
    await p.keyboard.press('y')
    await hit('.paneTabs [data-tab=loyalty]')
    await wait(() => messages.parts?.clearing === 19600 && messages.parts.bids?.[81] === 0)
    assert.equal(await p.evaluate(() => messages.brief.career.equipment.ships[0]), ship)
    assert.deepEqual(errors, [])
    assert.ok(buyer)
    console.log(
      'PASS 5 pilots and 3 docks, 20600 ask / 19600 bid, 30.00 saved vs 23.75 gross per LP, confirmed redemption, sale, escrow and reload',
      { touch, gpu },
    )
  },
  { states, gpu, touch, prepare },
)
