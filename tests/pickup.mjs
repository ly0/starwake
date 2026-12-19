// A physical ship may be in a crate, in contract custody or assembled.
// Reach it again from the station after the purchase window has gone away.
import { game } from './harness.mjs'
import { btn, screen } from './parcelpilot.mjs'
import assert from 'node:assert/strict'
const wallet = { Docked: true, Credits: 500000 }
await game(
  async (pilot, errors) => {
    const a = await screen(pilot, 0)
    const { p, wait, snapshot, close, hit } = a
    await a.enter()
    await a.trade('dealer', 2, 0, '.pq-retail ' + btn('dealer'))
    await wait(() => messages.brief.deliveries?.[1]?.here === 2)
    await close()
    const desk = '#services [data-page=ship][data-tab=fleet][data-item="1"]'
    await wait((sel) => document.querySelector(sel)?.textContent.includes('待提'), desk)
    await snapshot('dock')
    await hit(desk)
    await wait(() => document.querySelector('.hull-pickup')?.textContent.includes('包装'))
    assert.equal(await p.locator('.fitcard [data-do=purchase]').count(), 0)
    await snapshot('stored')
    await hit('.hull-pickup .pickup-open')
    await wait(
      () => messages.parcel.request?.action === 'use' && document.querySelector('.pq-confirm:enabled'),
    )
    await snapshot('verify')
    await a.sign('use')
    await wait(() => messages.brief.career.owned & 2)
    await hit('.pq-flash [data-go=ship]')
    await hit('.fitcard [data-do=board]')
    await wait(() => messages.brief.career.active === 1)
    assert.equal(await p.locator('.hull-pickup .pickup-open').count(), 0)
    const bill = await p.evaluate(() => [messages.self.credits, messages.brief.deliveries[1].here])
    assert.deepEqual(bill, [500000 - 23800 * 2, 1])
    await snapshot('active')
    await close()
    await p.keyboard.press('d')
    await wait(() => !messages.self.docked && messages.brief.career.active === 1)
    await snapshot('out')
    assert.equal(errors.length, 0)
    console.log('PASS purchase to reopened hangar, assembly, boarding and departure')
  },
  { gpu: process.env.SW_GPU === '1', states: [wallet] },
)

// Accept a particular fitted ship and request the corresponding ticket
// after leaving the exchange. A current listing must never be boardable.
await game(
  async (pilot, errors) => {
    const shipwright = await screen(pilot, 0)
    await shipwright.enter()
    await shipwright.trade('dealer', 1, 0, '.pq-retail ' + btn('dealer'))
    await shipwright.trade('use')
    await shipwright.trade('offer', 1, 27800)
    await shipwright.wait(() => !messages.brief.deliveries?.[1] && !(messages.brief.career.owned & 2))
    const a = await screen(pilot, 1)
    await a.enter()
    await a.hit('.pq-tabs [data-id=deeds]')
    await a.wait(() => messages.parcel?.offers?.length === 1)
    await a.trade('accept', 1, 0, '.pq-main ' + btn('accept'))
    await a.wait(() => messages.brief.deliveries?.[1]?.fitted === 1)
    await a.close()
    await a.p.keyboard.press('i')
    await a.tab('fleet')
    await a.hit('.shelf-track .shelf-item:has-text("整装寄存")')
    await a.hit('.hull-pickup .pickup-open')
    await a.wait(
      () =>
        messages.parcel?.request?.action === 'launch' &&
        messages.parcel.request.ticket === messages.brief.deliveries?.[1]?.contract &&
        document.querySelector('.pq-confirm:enabled'),
    )
    await a.snapshot('specific')
    await a.sign('launch')
    await a.wait(() => !messages.brief.deliveries?.[1] && messages.brief.career.owned & 2)
    await a.hit('.pq-flash [data-go=ship]')
    await a.hit('.fitcard [data-do=board]')
    await a.wait(() => messages.brief.career.active === 1)
    assert.equal(errors.length, 0)
    console.log('PASS contract custody, re-open shipyard and board')
  },
  { gpu: false, states: [wallet, wallet] },
)
