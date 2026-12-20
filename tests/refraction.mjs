import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import { show, check } from './systempilot.mjs'
import registry from '../internal/sim/territory.json' with { type: 'json' }
import { comparePrism, mountedPrism } from '../web/prismatic.js'
import { originOf } from '../web/provenance.js'
const get = (id) => registry.articles[id - 5000]
const doses = registry.articles.filter((o) => o.pattern)
assert.equal(doses.length, 36)
const compatible = new Set()
for (const agent of doses) {
  const data = agent.pattern
  const info = originOf(registry, agent)
  assert.match(info.headline, /深渊/)
  assert.equal(get(info.kit[0]).stats.weather, agent.stats.weather)
  for (const id of data.accepted) {
    compatible.add(id)
    const a = get(id)
    const f = { base: id, dose: agent.id, serial: 7, rolls: data.bounds.map((k) => 100 * k[1]) }
    const x = mountedPrism(a, f)
    const gauge = comparePrism(a, agent, f)
    assert.equal(gauge.length, 6)
    for (const r of gauge) {
      assert.equal(r.ratio, 1)
      assert.equal(r.value, r.high)
      assert(r.low < r.base && r.base < r.high)
    }
    assert.equal(gauge[4].value, x.stats.radiusM)
    assert.equal(gauge[2].value, x.stats.drawGJ)
    assert.equal(gauge[1].value, x.stats.mw)
    assert.equal(gauge[0].value, x.stats.cpu)
    assert.equal(x.volume, data.litres)
    assert.notEqual(x.stats, a.stats)
    assert.notEqual(x.flight.flags, a.flight.flags)
  }
}
assert.equal(compatible.size, 101)
const seed = await chartworld('refraction')
const pane = async (a, what) => a.p.locator('.ps-tabs button').filter({ hasText: what }).first().click()
const open = async (a) => {
  await show(a)
  await a.hit('pan', '深渊重构')
  await a.wait(() => messages.workshop?.pages?.prism && document.querySelector('.ps-view canvas'))
}
async function snap(a, label) {
  if (process.env.SW_GUIDE_PLATE)
    await a.wait(() => !document.querySelector('#panelNotice div,.ct-signal:not([hidden])'))
  await a.p.waitForTimeout(320)
  await a.snapshot(label)
  const bugs = await a.read(() =>
    [
      ...document.querySelectorAll(
        '.ps-rail,.ps-value,.ps-frame,.ps-row,.ps-base,.ps-middle,.ps-tabs,.ps-locations,.ps-bar,.ps-right,.ps-origin,.ps-view,.ps-index,.ps-receipt,.ps-bench,.ss-nav',
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth - e.clientWidth])
      .slice(0, 3),
  )
  assert.deepEqual(bugs, [], label)
}
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    try {
      await open(a)
      assert.equal(await a.p.locator('.ps-row').count(), 36)
      await snap(a, 'gallery')
      await a.wait(() => {
        const el = document.querySelector('.ps-submit')
        return (
          el &&
          el.getBoundingClientRect().bottom <=
            document.querySelector('.ps-right').getBoundingClientRect().bottom + 2
        )
      })
      for (const [width, height] of [
        [1280, 720],
        [1050, 692],
        [820, 662],
        [390, 844],
      ]) {
        await a.p.setViewportSize({ width, height })
        await check(a, 'bench-' + width)
        await snap(a, 'bench-' + width)
      }
      await a.p.setViewportSize({ width: 1600, height: 1000 })
      await a.pick('psSize', 2)
      await a.pick('psBand', 0)
      await a.pick('psGrade', 2)
      await a.wait(
        () =>
          document.querySelector('.ps-middle[data-dose="8288"] canvas') &&
          document.querySelectorAll('.ps-value').length === 6,
      )
      await snap(a, 'make')
      const term = await a.quote('prismCreate')
      assert.equal(term.piece.base, 8159)
      assert.equal(term.piece.serial, 0)
      await snap(a, 'consume')
      await a.sign('prismCreate')
      await a.wait(
        () =>
          messages.workshop.pages.prism.bank?.length === 1 &&
          document.querySelector('.ps-assay.fixed') &&
          document.querySelector('.ps-view canvas'),
      )
      const u = (await a.peek()).pages.prism.bank[0].piece
      const raw = await a.p.locator('.ps-value').evaluateAll((all) => all.map((e) => +e.dataset.value))
      assert.deepEqual(
        raw,
        comparePrism(get(8159), get(8288), u).map((e) => e.value),
      )
      await snap(a, 'roll')
      assert(
        await a.read(() =>
          [...document.querySelectorAll('.ps-value')].every((node) => {
            const r = node.getBoundingClientRect()
            return r.bottom <= node.closest('.ps-middle').getBoundingClientRect().bottom + 1
          }),
        ),
      )
      await a.trade('prismLoad')
      await a.wait(() => messages.workshop.pages.prism.hold?.length === 1)
      await a.trade('prismMount')
      await a.wait(
        () =>
          messages.systemReadings?.slots?.some((m) => m.ring?.piece?.serial) &&
          document.querySelector('.ps-right')?.innerText.includes('高槽 1'),
      )
      assert.deepEqual((await a.peek()).pages.instruments.pieces[0], u)
      await snap(a, 'mount')
      await a.set('查看操作与补给')
      await a.wait(
        () =>
          document.querySelector('.ss-cast')?.innerText.includes('重构') &&
          document.querySelector('.ss-cast canvas'),
      )
      await check(a, 'rack')
      await a.set('核对重构属性')
      await a.wait(() => document.querySelector('.ps-assay.fixed'))
      await a.trade('prismRemove', 0)
      await a.wait(() => messages.workshop.pages.prism.bank?.[0].piece.serial)
      await a.hit('prism', '签发交换合同')
      await a.input('psPrice', 1200000)
      await a.pick('psDays', 14)
      await a.pick('psAsk', 'yes')
      await a.input('psAskSearch', '7138')
      await a.pick('psAskItem', 7138)
      await a.input('psAmount', 3)
      await snap(a, 'offer')
      const terms = await a.quote('prismOffer')
      assert.equal(terms.terms.days, 14)
      assert.equal(terms.terms.units, 3)
      await snap(a, 'fees')
      await a.sign('prismOffer')
      const b = await charter(pilot, 1, 1440, 900)
      await open(b)
      await pane(b, '交换合同')
      await b.wait(
        () =>
          document.querySelector('.ps-confirm') ||
          document.querySelector('.ps-right')?.innerText.includes('核对交割明细'),
      )
      await snap(b, 'bid')
      const cash = (await b.peek()).balance
      await b.trade('prismBuy')
      await b.wait(() => messages.workshop.pages.prism.bank?.[0].own === true)
      const receipt = await b.peek()
      assert.equal(receipt.balance, cash - 1200000)
      assert.equal(receipt.stock[7138], 9)
      assert.deepEqual(receipt.pages.prism.bank[0].piece, u)
      await pane(a, '成交与清算')
      await a.wait(() => document.querySelector('.ps-receipt'))
      await snap(a, 'settled')
      assert.equal((await a.peek()).proceeds, terms.terms.net)
      await a.trade('settle')
      await b.hit('prism', '拆解为矿物')
      const m = await b.quote('prismMelt')
      assert.deepEqual(m.changes, { 7138: 25, 7139: 19, 7142: 1, 7143: 2, 7144: 1 })
      await snap(b, 'melt')
      await b.sign('prismMelt')
      assert.equal((await b.peek()).stock[7138], 34)
      await a.close()
      await a.shortcut('market', 'r')
      await a.input('match', 8288)
      await a.click('.ct-lot[data-id="8288"]')
      await a.wait(
        () =>
          messages.workshop?.item === 8288 &&
          document.querySelector('.ct-origin[data-stock-source="8288"]'),
      )
      await a.snapshot('market')
      await a.hit('jump', '深渊重构')
      await a.wait(() => document.querySelector('.ps-middle[data-dose="8288"] canvas'))
      await a.trade('prismCreate')
      await a.wait(() => messages.workshop.pages.prism?.bank?.[0]?.piece.serial)
      const made = (await a.peek()).pages.prism.bank[0].piece
      await a.close()
      await a.p.keyboard.press('Alt+c')
      await a.wait(
        (serial) => document.querySelector('[data-store="refraction"][data-serial="' + serial + '"]'),
        made.serial,
      )
      await a.snapshot('warehouse')
      await a.p.locator('[data-store="refraction"]').first().click()
      await a.wait(
        (serial) => document.querySelector('.ps-middle[data-serial="' + serial + '"] canvas'),
        made.serial,
      )
      assert.deepEqual(errors, [])
      console.log('PASS refraction')
    } catch (e) {
      console.error(
        await a.read(() => ({
          mode: messages.workshop?.request,
          problem: messages.workshop?.message,
          panel: document.querySelector('.ct-window')?.innerText?.slice(-343),
        })),
        errors.slice(-3),
      )
      throw e
    }
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['照海', '寻川'] },
)
