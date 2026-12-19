// Follow all six issuer links, including a courier, on both pointer layouts.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = process.argv.includes('--touch'),
  gpu = !process.argv.includes('--flat')
const ship = pack(starter({ catalog })),
  balances = [16, 151, 143, 0, 200, 110]
const state = {
  Credits: 17000,
  Docked: true,
  Career: {
    ranks: catalog.skills.map((_, i) => Number(i === 13)),
    equipment: { order: 1, ships: [ship], loyalty: balances },
  },
}
const sent = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const cmd = JSON.parse(payload)
      if (!['ping', 'brief', 'join', 'roster'].includes(cmd.op)) sent.push(cmd.op)
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, snapshot } = await pilot(touch ? 390 : 1480, touch ? 844 : 952, 0)
    const hit = (sel) => (touch ? p.locator(sel).first().tap() : click(sel))
    const press = () => p.keyboard.press('Alt+w')
    const back = () => hit('#window [data-do=back]')
    const row = (id) => hit('[data-lp-item="' + id + '"]')
    const go = (n) => hit('.lp-links [data-go=market]:text-is("' + n + '")')
    const wallet = async () => {
      await wait(() => document.querySelector('#dialog[open]')?.dataset.tab === 'loyalty')
      await p.locator('.lp-board').waitFor()
    }
    const contact = async (id) => {
      await hit('[data-issuer="' + id + '"]')
      const member = catalog.workshops[id - 1].name
      await wait((name) => document.querySelector('.lp-brand')?.textContent.includes(name), member)
      const agent = await p.evaluate(() => document.querySelector('.lp-job b')?.firstChild?.textContent)
      assert.equal(catalog.agents.find((a) => a.name === agent).network, member)
      await hit('.lp-job .lp-visit')
      await wait(
        () =>
          document.querySelector('#dialog[open]')?.dataset.tab === 'offers' &&
          document.querySelector('[data-mail-row].chosen'),
      )
      const idx = Number(await p.locator('[data-mail-row].chosen').getAttribute('data-mail-row'))
      const selected = await p.evaluate((n) => messages.brief.offers[n].agent, idx)
      assert.equal(catalog.agents[selected].network, member)
      await back()
      await wallet()
      assert.ok((await p.locator('.lp-brand').innerText()).includes(member))
    }
    await press()
    await wallet()
    await wait(() => messages.parts?.bids)
    await snapshot('first')
    assert.equal(await p.locator('.lp-member').count(), 6)
    assert.equal(await p.locator('.lp-row').count(), 16)
    assert.equal(await p.locator('.lp-inspect').getAttribute('data-lp-item-id'), '82')
    await press()
    await wait(() => !document.querySelector('#dialog').open)
    await press()
    await wallet()
    await hit('.lp-sort:has-text("余额")')
    const issuers = () =>
      p.locator('[data-issuer]').evaluateAll((ns) => ns.map((el) => Number(el.dataset.issuer)))
    assert.deepEqual(await issuers(), [5, 2, 3, 6, 1, 4])
    await hit('.lp-sort:has-text("余额")')
    assert.deepEqual(await issuers(), [4, 1, 6, 3, 2, 5])
    await hit('.lp-filter:has-text("余额足够")')
    assert.equal(await p.locator('.lp-row').count(), 1)
    await hit('.lp-filter:has-text("技能满足")')
    assert.equal(await p.locator('.lp-row').count(), 1)
    await hit('.lp-filter:has-text("有卖单")')
    await hit('.lp-empty .lp-control')
    await hit('.lp-head-sort:has-text("另付")')
    const ids = () =>
      p.locator('[data-lp-item]').evaluateAll((ns) => ns.map((el) => Number(el.dataset.lpItem)))
    const costs = (await ids()).map((id) => catalog.hardware[id].cost)
    assert.deepEqual(
      costs,
      costs.slice().sort((a, b) => a - b),
    )
    for (const org of [1, 6, 2, 3, 5, 4]) await contact(org)
    await hit('.lp-every')
    await row(81)
    await hit('.lp-eligibility .lp-visit')
    await wait(() => document.querySelector('#dialog[open]')?.dataset.tab === 'plans')
    await back()
    await wallet()
    await go('属性比较')
    await wait(() => document.querySelector('.mc-panel tr.chosen')?.dataset.part === '81')
    await back()
    await wallet()
    await row(82)
    await go('忠诚商店')
    await wait(
      () =>
        messages.parts?.item === 82 && document.querySelector('.pm-hero h2')?.textContent.includes('白帆'),
    )
    await snapshot('store')
    await close()
    assert.deepEqual(sent, [])
    await hit('#services [data-act=undock]')
    await wait(() => !messages.self.docked)
    await press()
    await wallet()
    assert.match(await p.locator('.lp-port').innerText(), /航行中/)
    assert.match(await p.locator('.lp-deal').innerText(), /停靠后/)
    assert.deepEqual(
      await p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.equipment.ships[0],
        messages.brief.career.equipment.loyalty,
      ]),
      [17000, ship, balances],
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS six issuer routes, balances, skill, price, offer and cash filters, comparison, store and in-flight constraints',
      { touch, gpu },
    )
  },
  { states: [state], gpu, touch, prepare },
)
