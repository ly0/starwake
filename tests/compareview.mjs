import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const touch = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
const original = pack(starter({ catalog }))
const state = { Docked: true, Career: { equipment: { ships: [original], order: 1 } } }
const orders = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op } = JSON.parse(payload)
      if (
        [
          'parts',
          'equip',
          'outfit',
          'refit',
          'partTrade',
          'fit',
          'trade',
          'study',
          'inject',
          'book',
          'training',
          'order',
        ].includes(op)
      )
        orders.push(op)
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click } = await pilot(touch ? 390 : 1512, touch ? 844 : 946, 0)
    p.on('pageerror', (e) => console.warn(String(e)))
    const hit = (q) =>
      touch
        ? p
            .locator(q + ':visible')
            .first()
            .tap()
        : click(q + ':visible')
    const select = (k, o) =>
      hit(`[data-do=pmCompare][data-key="${k}"]` + (o == null ? '' : `[data-option="${o}"]`))
    const back = () => hit('#window [data-do=back]')
    const ids = () => p.locator('.mc-panel tbody tr').evaluateAll((ls) => ls.map((e) => +e.dataset.part))
    const value = (id, key) =>
      p
        .locator(`.mc-panel tr[data-part="${id}"] td[data-col="${key}"]`)
        .evaluate((n) => n.firstChild.textContent)
    const unchanged = async () => {
      assert.deepEqual(
        await p.evaluate(() => {
          const e = messages.brief.career.equipment
          return [messages.self.credits, e.order, e.ships[0], messages.brief.career.study?.length || 0]
        }),
        [28500, 1, original, 0],
      )
      assert.deepEqual(orders, [])
      assert.deepEqual(errors, [])
    }
    const shot = async (tag) => {
      await p.waitForTimeout(225)
      await snapshot(tag)
      await unchanged()
    }
    await p.keyboard.press('b')
    await hit('.paneTabs [data-tab=parts]')
    await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
    await hit('.pm-tabs [data-key=compare]')
    await select('open')
    await wait(() => document.querySelector('.mc-panel') && messages.parts?.asks)
    assert.deepEqual(await ids(), [32, 77, 78, 79, 80, 81, 82])
    if (gpu) await wait(() => document.querySelector('.mc-art .fit-specimen[data-mounted] canvas'))
    assert.equal(await value(77, 'mass'), '1,200')
    assert.equal(await value(77, 'burnMass'), '1,700')
    assert.equal(await value(77, 'align'), '2.6')
    assert.equal(await value(77, 'orbit'), '1,505')
    assert.equal(await value(77, 'charge'), '29')
    await select('focus', 81)
    await select('unfold')
    await p.waitForTimeout(860)
    await shot('flight')
    await select('unfold')
    await select('sort', 'pulse')
    const sorted = await ids()
    assert.equal(sorted.at(-1), 81)
    await select('sort', 'pulse')
    assert.equal((await ids())[0], 81)
    await select('diff')
    assert.equal(await p.locator('.mc-panel th[data-col=mass]').count(), 0)
    await select('pin')
    assert.equal(await p.locator('.mc-panel .reference').getAttribute('data-part'), '81')
    await select('focus', 82)
    await shot('delta')
    await select('diff')
    await select('tab', 'skills')
    assert.equal(await value(80, 'rank'), 'IV')
    assert.equal(await value(81, 'rank'), 'II')
    assert.equal(await value(82, 'rank'), 'I')
    assert.equal(await value(80, 'books'), '1,118')
    assert.equal(await value(80, 'state'), '未注入')
    await select('ready')
    assert.deepEqual(await ids(), [32])
    await select('ready')
    await select('focus', 80)
    await shot('training')
    await select('learn')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'plans')
    assert.match(await p.locator('#content').innerText(), /喷注调校/)
    await shot('plan')
    await back()
    await wait(() => document.querySelector('.mc-panel .chosen')?.dataset.part === '80')
    assert.equal(await p.locator('.mc-panel .reference').getAttribute('data-part'), '81')
    await select('tab', 'fit')
    assert.equal(await value(80, 'cpu'), '16')
    assert.equal(await value(80, 'pg'), '9')
    assert.equal(await value(80, 'fit'), '缺技能')
    await select('seat', 9)
    await shot('seat')
    await select('seat', 8)
    await select('tab', 'supply')
    assert.equal(await value(81, 'lp'), '160')
    assert.equal(await value(81, 'redeem'), '15,800')
    assert.equal(await value(81, 'dealer'), '—')
    assert.equal(await value(77, 'dealer'), '2,650')
    assert.equal(await value(77, 'ask'), '—')
    await shot('supply')
    await select('remove', 81)
    await select('remove', 82)
    assert.deepEqual(await ids(), [32, 77, 78, 79, 80])
    await select('family')
    assert.equal((await ids()).length, 7)
    if (touch) await hit('[data-do=pmPane][data-key=catalog]')
    await p.fill('#pm-find', '脉冲增压器')
    const part = p.locator('.pm-part[data-id="19"]')
    if (touch || process.argv.includes('--tap')) await hit('.pm-part[data-id="19"]')
    else await part.dragTo(p.locator('.mc-panel .mc-caption'))
    await wait(() => document.querySelector('.mc-panel .chosen')?.dataset.part === '19')
    assert.equal((await ids()).length, 8)
    await select('tab', 'hull')
    await shot('catalog')
    await select('focus', 80)
    await select('trial')
    await wait(() => document.querySelector('#trial-desk')?.offsetHeight > 0)
    await shot('trial')
    await p.keyboard.press('Escape')
    await select('fit')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'outfit')
    await shot('simulation')
    await back()
    await wait(() => document.querySelector('.mc-panel .chosen')?.dataset.part === '80')
    await select('market')
    await wait(() => document.querySelector('.pm-hero h2')?.textContent.includes('燃烧器 II'))
    await shot('market')
    console.log(
      'PASS comparison across data sheets, sort, filters, drag/tap, return from plans, trial and fitting, no billing',
      { touch, gpu },
    )
  },
  { states: [state], touch, gpu, prepare },
)
