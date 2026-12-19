import { game } from './harness.mjs'
import { holdKey, patterns } from '../web/watchplan.js'
import { gateKey, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const from = 0,
  to = 16
const gate = gateKey(from, to),
  reverse = gateKey(to, from)
const approach = gateWay(from, to),
  receive = gateWay(to, from)
const plan = {
  ...patterns[3],
  name: '引航',
  types: ['player', 'station', 'gate', 'trader', 'guard'],
  fields: ['radial', 'height', 'passTime', 'passRange'],
  sort: 'passTime',
}
const plans = [patterns[0], plan, patterns[1]]
const small = process.argv.includes('--small')
const tag = 'watch-crossing-' + (small ? 'touch' : 'desktop')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(small ? 390 : 1480, small ? 844 : 925, 0)
    const hit = async (q) => (small ? p.locator(q).first().tap() : p.locator(q).first().click())
    const press = (k) => p.keyboard.press(k)
    const open = async () => {
      if (await p.locator('#overview.collapsed').count()) await hit('[data-act=collapseList]')
    }
    const check = async (label) => {
      await open()
      await wait(() =>
        document.querySelector('#overview.custom-watch #watch-tabs [data-plan="1"][aria-pressed=true]'),
      )
      assert.equal(await p.locator('#watch-fields [data-order=passTime]').getAttribute('aria-pressed'), 'true')
      const actual = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), holdKey)
      assert.deepEqual(actual.plans[1], plan)
      assert.equal(actual.active, 1)
      assert(!(await p.locator('#passing').isVisible()))
      const { id, orbit } = await p.evaluate(() => messages.scene.sector)
      console.log(label, 'system', id, 'site', orbit ?? 0)
      await snapshot(tag + '-' + label)
    }
    const here = (key) => '#rows [data-select="' + key + '"]'
    const far = (key) => '#rows [data-hop="' + key + '"]'
    await check('start')
    await hit(here('g1'))
    await hit('.meet-link')
    await wait(() => document.querySelector('#passing').dataset.focus === 'g1')
    await press('Alt+1')
    await wait(() => document.querySelector('#passing').hidden)
    await press('Alt+2')
    await open()
    assert.equal(await p.locator(here(gate)).count(), 0)
    assert.equal(await p.locator(far(gate) + ' .range').textContent(), '11.55 AU')
    await hit(far(gate))
    assert.equal(await p.locator('.meet-link').count(), 0)
    await hit('#commands [data-flyto=warp]')
    await wait(() => ['align', 'cross'].includes(messages.self.action), null, 12000)
    await wait((i) => messages.scene.sector.orbit === i && messages.self.action === 'idle', approach, 32000)
    await check('inbound')
    assert.equal(await p.locator(far(gate)).count(), 0)
    assert.equal(await p.locator(far('port') + ' .range').textContent(), '11.55 AU')
    await hit(here(gate))
    if (small) await hit('#commands [data-act=useGate]')
    else await press('d')
    await wait((i) => messages.scene.sector.id === i, to, 42000)
    await wait(() => messages.self.action === 'idle')
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), receive)
    await check('outbound')
    assert.equal(await p.locator(here(reverse)).count(), 1)
    assert.equal(await p.locator(here(gate)).count(), 0)
    assert.equal(await p.locator('#locks [data-locked]').count(), 0)
    await p.reload()
    await wait((i) => messages.scene?.sector?.id === i && document.querySelector('#rows [data-select]'), to, 18000)
    await check('restored')
    await hit(here(reverse))
    assert(await p.locator('#commands [data-act=useGate]').isVisible())
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      'preset, six-column approach table and current address across a real gate crossing and reconnect',
    )
  },
  {
    states: [{}],
    touch: small,
    prepare: (p) =>
      p.addInitScript(({ key, plans }) => localStorage.setItem(key, JSON.stringify({ active: 1, plans })), {
        key: holdKey,
        plans,
      }),
  },
)
