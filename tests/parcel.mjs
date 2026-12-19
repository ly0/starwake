import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { game } from './harness.mjs'

import { btn, screen } from './parcelpilot.mjs'
const touch = process.env.SW_TOUCH === '1'
const gpu = process.env.SW_GPU === '1'
const start = 500000
const wallet = { Docked: true, Credits: start }
const section = (id) => '.pq-tabs [data-id=' + id + ']'
const pause = () => new Promise((resolve) => setTimeout(resolve, 280))
await game(
  async (pilot, errors) => {
    const a = await screen(pilot, 0)
    await a.enter()
    await pause()
    await a.snapshot('catalog')
    assert.equal(await a.p.locator('.pq-choice').count(), catalog.hulls.length - 1)
    assert.match(await a.p.locator('.pq-main').innerText(), /暂无玩家出售/)
    await a.trade('dealer', 2, 0, '.pq-retail ' + btn('dealer'), 'invoice')
    assert.equal(await a.stock(1), 2)
    await a.quote('ask', 2, 17300)
    await a.snapshot('sell')
    await a.sign('ask')
    assert.equal(await a.stock(1), 0)
    console.log('station escrow')
    const z = await screen(pilot, 1)
    await z.enter()
    await z.wait(() => messages.parcel.book?.[0]?.units === 2)
    await z.snapshot('orders')
    await z.trade('takeAsk', 1, 0, '.pq-main ' + btn('takeAsk'), 'buy')
    assert.equal(await z.stock(1), 1)
    assert.equal(await z.p.evaluate(() => messages.parcel.credits), start - 17300)
    await z.trade('use')
    await z.wait(() => messages.brief.career.owned & 2)
    await z.snapshot('use')
    await z.quote('offer', 1, 27900)
    await z.snapshot('contract')
    await z.sign('offer')
    await a.p.bringToFront()
    await a.pane('book')
    await a.hit(section('deeds'))
    await a.wait(() => messages.parcel.offers?.length === 1)
    await a.snapshot('contracts')
    await a.trade('accept', 1, 0, '.pq-main ' + btn('accept'))
    assert.equal(await a.p.evaluate(() => messages.parcel.deeds?.length), 1)
    await a.pane('book')
    await a.trade('launch', 1, 0, '.pq-main ' + btn('launch'))
    await a.wait(() => messages.brief.career.owned & 2)
    await a.pane('book')
    await a.hit(section('open'))
    await a.wait(() => messages.parcel.open?.[0].units === 1)
    await a.trade('cancel')
    await a.trade('settle')
    assert.equal(await a.stock(1), 1)
    assert.equal(await a.p.evaluate(() => messages.parcel.credits), start - 47600 + 17300 - 27900)
    assert.equal(errors.length, 0)
    console.log(
      'PASS packaged retail, listing, partial sale, assembly, fitted offer, purchase, handover, cancellation, wallet',
      touch,
      gpu,
    )
  },
  { gpu, touch, states: [wallet, wallet], pilotNames: ['远航制造', '寒港行商'] },
)
