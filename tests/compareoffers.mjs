// Four independently connected pilots. The buyer can see their neighbours'
// public offers without seeing stock or the neighbour's LP balance.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { portAt } from '../web/galaxy.js'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const ship = pack(starter({ catalog }))
const states = [37, 37, 20, 37].map((Orbit, i) => ({
  Sector: 256,
  Orbit,
  Docked: true,
  Credits: 65000,
  Career: {
    equipment: { order: 1, ships: [ship], loyalty: [i === 1 ? 160 : 0, 0, 0, 0, 0, 0] },
  },
}))
const orders = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const c = JSON.parse(payload)
      if (c.op === 'partTrade') orders.push([c.mode, c.item, c.price, c.value])
    }),
  )
await game(
  async (pilot, errors, companion) => {
    const { p, click, wait, snapshot } = await pilot(1512, 948, 0)
    const visit = async (i) => {
      const player = await companion(i)
      const origin = portAt(256, states[i].Orbit) + 1
      let ref = 1
      const list = (item, price) => {
        const g = catalog.hardware[item]
        player.send('partTrade', {
          mode: g.corp ? 'redeem' : 'buy',
          item,
          price: g.cost,
          value: 1,
          origin,
          ref: ++ref,
          slot: g.lp || 0,
        })
        player.send('partTrade', { mode: 'ask', item, price, value: 1, origin, ref: ++ref })
      }
      return { player, list }
    }
    const near = await visit(1),
      far = await visit(2),
      second = await visit(3)
    near.list(77, 2250)
    near.list(81, 20600)
    far.list(77, 1000)
    second.list(77, 2300)
    const tap = (key, option) =>
      click(`.mc-panel [data-key="${key}"]` + (option != null ? `[data-option="${option}"]` : ''))
    await p.keyboard.press('b')
    await click('.paneTabs [data-tab=parts]')
    await click('.pm-tabs [data-key=compare]')
    await click('[data-do=pmCompare][data-key=open]')
    await tap('tab', 'supply')
    await wait(
      () =>
        messages.parts?.asks?.[77] === 2250 &&
        messages.parts?.asks?.[81] === 20600 &&
        document.querySelector('.mc-panel [data-part="81"] td[data-col=ask]')?.firstChild.textContent ===
          '20,600',
    )
    const read = (id, k) =>
      p.locator(`.mc-panel [data-part="${id}"] td[data-col="${k}"]`).evaluate((q) => q.firstChild.textContent)
    assert.equal(await read(77, 'ask'), '2,250')
    assert.equal(await read(77, 'dealer'), '2,650')
    assert.equal(await read(81, 'ownedLP'), '0')
    assert.equal(await read(81, 'stock'), '0')
    await tap('focus', 81)
    await tap('sort', 'ask')
    const top = () => p.locator('.mc-panel tbody tr').first().getAttribute('data-part')
    assert.equal(await top(), '77')
    await tap('sort', 'ask')
    assert.equal(await top(), '81')
    await snapshot('live-asks')
    assert.deepEqual(orders, [])
    // A second local buyer takes the cheapest offer while comparison
    // remains open. Refresh should update the quote, not the pinned part.
    const where = portAt(256, 37)
    const own = await p.evaluate(
      (where) => messages.parts.book.find((r) => r.sector === where && r.price === 2250),
      where,
    )
    second.player.send('partTrade', {
      mode: 'bid',
      item: 77,
      value: 1,
      origin: where + 1,
      ref: 4,
      price: 2250,
    })
    await wait(() => messages.parts.asks?.[77] === 2300, null, 12000)
    assert.equal(own.units, 1)
    await wait(
      () =>
        document.querySelector('.mc-panel [data-part="77"] td[data-col=ask]')?.firstChild.textContent ===
        '2,300',
    )
    assert.equal(await top(), '81')
    assert.deepEqual(orders, [])
    await tap('market')
    await wait(() => messages.parts.item === 81 && messages.parts.book?.[0]?.price === 20600)
    assert.equal(await p.locator('.pm-terminal [data-mode=redeem]').isDisabled(), true)
    await click('.pm-body [data-mode=takeAsk]:enabled')
    assert.match(await p.locator('#checkAction').innerText(), /20,600/)
    assert.deepEqual(orders, [])
    await click('#checkAction [data-do=yes]')
    await wait(() => messages.parts.stock[81] === 1 && messages.self.credits === 44400)
    assert.deepEqual(orders, [['takeAsk', 81, 20600, 1]])
    await click('.pm-tabs [data-key=compare]')
    await click('[data-do=pmCompare][data-key=open]')
    await tap('tab', 'supply')
    await wait(() => messages.parts.asks?.[81] === 0)
    assert.equal(await read(81, 'stock'), '1')
    assert.equal(await read(81, 'ask'), '—')
    assert.equal(await read(81, 'ownedLP'), '0')
    await tap('tab', 'skills')
    assert.equal(await read(81, 'fit'), '缺技能')
    await snapshot('purchased')
    await p.reload()
    await wait(() => messages.brief?.parts?.[81] === 1 && messages.self?.credits === 44400)
    assert.equal(await p.evaluate(() => messages.brief.career.equipment.ships[0]), ship)
    assert.deepEqual(errors, [])
    console.log(
      'PASS four connected pilots, two ports, updated live ask, no LP transfer, acquired without skills, retained item and unchanged hull',
    )
  },
  { states, gpu: false, prepare },
)
