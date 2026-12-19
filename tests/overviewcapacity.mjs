import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey, tabLimit, identityPattern, allKinds } from '../web/watchplan.js'
import { deskKey, filters, planKey } from '../web/watchlayout.js'
const plans = Array.from({ length: tabLimit }, (_, i) => ({
  ...identityPattern,
  name: '分队' + String(i + 1).padStart(2, '0'),
  types: allKinds,
  fields: ['model', 'length', 'identity', 'speed'],
  ascending: i % 2 === 1,
}))
const windows = [...filters, ...plans.map(planKey)].map((key, i) => ({
  id: i + 1,
  tabs: [key],
  active: key,
  compact: i % 2 === 0,
}))
const ids = ['u0000000000000018', 'u0000000000000019']
await game(
  async (pilot, errors, companion) => {
    await companion(1)
    const { p, wait, click } = await pilot(1708, 1068, 0)
    const count = windows.length
    const size = () => p.locator('.aux-overview').count()
    const full = async () =>
      wait(
        (n) =>
          document.querySelectorAll('.aux-overview').length === n &&
          document.querySelectorAll('.aux-overview [data-reading=length]').length >= 20,
        count,
        25000,
      )
    await full()
    const channels = await p.evaluate(() => {
      const panes = [...document.querySelectorAll('.aux-overview')]
      return {
        refs: new Set(panes.map((o) => o.querySelector('.aux-rows').dataset.navRef)).size,
        rows: panes.reduce((n, p) => n + p.querySelectorAll('[data-select]').length, 0),
        widths: panes.every((p) => p.offsetWidth > 230),
        displays: panes.filter((p) => p.querySelector('[data-reading=model]')).length,
        duplicateIds: [...document.querySelectorAll('[id]')]
          .filter((e) => e.id && document.getElementById(e.id) !== e)
          .map((e) => e.id),
      }
    })
    assert.equal(channels.refs, count)
    assert(channels.widths)
    assert.equal(channels.displays, 20)
    assert.deepEqual(channels.duplicateIds, [])
    console.log('Full desktop', channels)
    await p.keyboard.down('Control')
    await wait((n) => document.querySelectorAll('.fixed-order').length >= n, count - 1)
    // Count renders during a single Ctrl release without intercepting or
    // suppressing a frame. One event should not redraw every panel 27 times.
    const sample = await p.evaluate(async () => {
      const rows = document.getElementById('rows')
      const changes = []
      const observe = new MutationObserver((items) => {
        changes.push(
          items.filter((m) => m.attributeName === 'class' && m.target.parentElement === rows).length,
        )
      })
      observe.observe(rows, { attributes: true, subtree: true })
      const find = document.querySelector
      let repaints = 0
      document.querySelector = function (q) {
        if (q === '#overview .columns .icon') repaints++
        return find.call(this, q)
      }
      const before = performance.now()
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', code: 'ControlLeft', bubbles: true }))
      const sync = performance.now() - before
      delete document.querySelector
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      observe.disconnect()
      return { sync, changes, repaints, rows: rows.childElementCount, time: performance.now() - before }
    })
    await p.keyboard.up('Control')
    console.log('Release', sample)
    await wait(() => !document.querySelector('.fixed-order'))
    await p.setViewportSize({ width: 780, height: 560 })
    await wait(() => !document.querySelector('.aux-overview'))
    assert.equal(await size(), 0)
    assert.equal(await p.locator('#watch-tabs [data-plan]').count(), 20)
    await p.setViewportSize({ width: 1536, height: 900 })
    await full()
    await click('#overview-add')
    await click('#overview-menu [data-window-op=merge]')
    await wait(() => !document.querySelector('.aux-overview'))
    assert.equal(await p.locator('#watch-tabs [data-plan]').count(), 20)
    await p.keyboard.down('Control')
    assert.equal(await p.locator('.fixed-order').count(), 1)
    await p.keyboard.up('Control')
    await wait(() => !document.querySelector('.fixed-order'))
    assert.equal(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).windows.length, deskKey), 0)
    assert.deepEqual(errors, [])
    assert.equal(sample.repaints, 1)
    assert(Math.max(0, ...sample.changes) <= Math.max(2, sample.rows * 2), JSON.stringify(sample))
    console.log('PASS 20 custom + 7 built-in windows, independent rows, key release, narrow reflow and merge')
  },
  {
    gpu: process.argv.includes('--gpu'),
    states: [{}, { X: 4 }],
    pilotIds: ids,
    async prepare(p) {
      await p.addInitScript(
        ([key, plans, desk, windows]) => {
          localStorage.setItem(key, JSON.stringify({ plans, active: -1 }))
          localStorage.setItem(desk, JSON.stringify({ windows }))
        },
        [holdKey, plans, deskKey, windows],
      )
    },
  },
)
