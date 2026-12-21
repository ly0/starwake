import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey, patterns, tabLimit } from '../web/watchplan.js'
import { deskKey } from '../web/watchlayout.js'
import { stars } from '../web/galaxy.js'

const ids = ['u0000000000000031', 'u0000000000000032', 'u0000000000000033']
const plans = Array.from({ length: tabLimit }, (_, i) => ({
  ...patterns[i % 4],
  name: ['编队', '采掘', '侦察', '枢纽', '后勤'][i] || '脉冲' + (i + 1),
}))
await game(
  async (pilot, errors, companion) => {
    const escort = await companion(1)
    await companion(2)
    const { p, click, wait, snapshot } = await pilot(1580, 978, 0)
    const at = (q) => p.locator(q).first()
    const shown = (q) => at(q).isVisible()
    const key = (k) => p.keyboard.press(k)
    const active = '#tabs button.active'
    const filter = () => at(active).getAttribute('data-filter')
    const right = (q) => at(q).click({ button: 'right' })
    const op = (k) => click('#overview-menu [data-window-op="' + k + '"]')
    const read = (k) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), k)
    const one = '#overview-1',
      two = '#overview-2'
    const plan = (i) => '#watch-tabs [data-plan="' + i + '"]'
    const peer = one + ' [data-select="' + ids[1] + '"]'
    const station = '#rows [data-select="port"]'
    const open = async (label) => {
      await click('#overview-add')
      await op('open-' + label)
    }
    const ready = () => wait(() => window.messages.self && document.querySelector('#rows [data-select=port]'))
    await ready()
    await click('#tabs [data-filter=base]')
    await right('#tabs [data-filter=other]')
    await snapshot('01-menu')
    await op('detach')
    assert(await shown(peer))
    assert.equal(await filter(), 'base')
    assert(!(await shown('#rows [data-select="' + ids[1] + '"]')))
    await click(peer)
    assert.equal(await filter(), 'base')
    assert(await shown(peer + '.active'))
    await right(peer)
    assert(await shown('#context [data-context=lock]'))
    await key('Escape')
    assert.equal(await filter(), 'base')
    await at(peer).click({ modifiers: ['Meta'] })
    await wait(() => !!document.querySelector('#locks [data-acquiring]'))
    await wait((id) => document.querySelector('#overview-1 [data-select="' + id + '"].acquiring'), ids[1])
    await snapshot('02-lock')
    await open('system')
    assert.equal(await p.locator(two + ' [data-address]').count(), stars[0].links.length)
    await click(two + ' [data-address="64"]')
    assert(await shown('#commands [data-flyto=other]'))
    assert.equal(await filter(), 'base')
    await click(two + ' [data-sheet="1"]')
    assert(!(await shown('#commands [data-flyto=other]')))
    await right(two + ' [data-address]')
    assert(await shown('#context [data-flyto]'))
    await key('Escape')
    await click(two + ' [data-sheet="2"]')
    // The primary occupies orbit 4. Planets and moons start at 5.
    assert.deepEqual(
      await p.locator(two + ' [data-address]').evaluateAll((buttons) =>
        buttons.map((button) => Number(button.dataset.address)).sort((a, b) => a - b)),
      [4, ...stars[0].bodies.map((_, i) => i + 5)],
    )
    await click(two + ' [data-address="17"]')
    assert(await shown('#commands [data-flyto]'))
    await click(peer)
    assert(await shown('#commands [data-act=lock]'))
    assert.equal(await filter(), 'base')
    await click('#tabs [data-filter=system]')
    await click(peer)
    assert.equal(await filter(), 'system')
    assert(await shown('#commands [data-act=lock]'))
    await click('#rows [data-address="64"]')
    assert(await shown('#commands [data-flyto=other]'))
    await click('#tabs [data-filter=base]')
    await click(station)
    await click(one + ' [data-pane-action=sort]')
    await click(one + ' .rate-select')
    await click('#rate-menu-1 [data-rate=radial]')
    assert.equal((await read(deskKey)).windows[0].rate, 'radial')
    assert.equal(await p.evaluate(() => localStorage.getItem('swRate')), null)
    await click(one + ' [data-pane-action=menu]')
    await op('compact')
    assert(await shown(one + '.compact-list'))
    await snapshot('03-traffic')
    await click(two + ' [data-pane-action=add]')
    await op('open-asteroid')
    await click(two + ' [data-hop]')
    assert(await shown('#commands [data-flyto]'))
    assert.equal(await filter(), 'base')
    await right(two + ' [data-hop]')
    assert(await shown('#context [data-flyto]'))
    await key('Escape')
    await click(two + ' [data-pane-key=system]')
    assert(await shown(two + ' [data-sheet="2"].current'))
    await right(plan(0))
    await op('move-1')
    assert(!(await shown(plan(0))))
    assert(await shown(one + ' .aux-fields'))
    await click(one + ' [data-order=name]')
    assert.equal((await read(holdKey)).plans[0].sort, 'name')
    await click(one + ' [data-pane-key=other]')
    await key('Alt+1')
    assert(await shown(one + ' [data-pane-key="p:编队"][aria-pressed=true]'))
    assert.equal(await filter(), 'base')
    await key('Alt+0')
    assert(await shown(plan(9) + '[aria-pressed=true]'))
    await right(one + ' [data-pane-key="p:编队"]')
    await op('edit')
    assert.equal(await at('#watch-name').inputValue(), '编队')
    assert(await at('[data-edit=copy]').isDisabled())
    await at('#watch-name').fill('战巡')
    await click('[data-edit=commit]')
    assert.equal((await read(deskKey)).windows[0].active, 'p:战巡')
    assert.equal((await read(holdKey)).active, 9)
    await snapshot('04-personal')
    await click(one + ' [data-pane-action=lock]')
    assert(!(await shown(one + ' [data-resize=e]')))
    await click(two + ' [data-pane-action=collapse]')
    assert(await shown(two + '.collapsed'))
    await p.reload()
    await wait(() => window.messages.self && document.querySelector('#overview-1 [data-pane-key="p:战巡"]'))
    assert(await shown(one + '.position-locked.compact-list'))
    assert(await shown(two + '.collapsed'))
    await click(one + ' [data-pane-action=lock]')
    await at(two + ' .pane-title').dblclick()
    assert(!(await shown(two + '.collapsed')))
    await p.setViewportSize({ width: 842, height: 760 })
    await wait(() => document.querySelectorAll('.aux-overview').length === 0)
    assert.equal(await p.locator('.rate-menu').count(), 1)
    await key('Alt+1')
    assert.equal((await read(holdKey)).active, 0)
    await p.setViewportSize({ width: 1580, height: 978 })
    await wait(() => document.querySelectorAll('.aux-overview').length === 2)
    assert.equal(await filter(), 'all')
    assert.equal(await p.locator('.rate-menu').count(), 3)
    await at(plan(1)).dragTo(at(two + ' .heading'))
    assert(await shown(two + ' [data-pane-key="p:采掘"]'))
    await at(two + ' [data-pane-key="p:采掘"]').dragTo(at(one + ' [data-pane-key=other]'))
    assert.equal((await read(deskKey)).windows[0].tabs[0], 'p:采掘')
    await at(one + ' [data-pane-key="p:采掘"]').dragTo(at('#tabs [data-filter=all]'))
    assert.equal((await read(holdKey)).plans.length, 20)
    assert(!(await shown(one + ' [data-pane-key="p:采掘"]')))
    await right(one + ' [data-pane-key="p:战巡"]')
    await op('edit')
    await click('[data-edit=delete]')
    await click('[data-edit=delete]')
    assert.deepEqual((await read(deskKey)).windows[0].tabs, ['other'])
    await click(two + ' [data-pane-action=close]')
    assert.equal(await p.locator('.aux-overview').count(), 1)
    await click('#overview-add')
    await op('merge')
    assert.equal(await p.locator('.aux-overview').count(), 0)
    assert.equal(await p.locator('.rate-menu').count(), 1)
    assert.equal((await read(holdKey)).plans.length, 19)
    assert.equal(await p.locator('#watch-tabs [data-plan]:visible').count(), 19)
    await snapshot('05-merged')
    assert.deepEqual(errors, [])
    escort.close()
    console.log(
      'PASS shared contacts, timed locks, independent navigation and telemetry, menus, 20 tabs, drag, edits, restore and merge',
    )
  },
  {
    states: [{}, { X: 3 }, { X: 17 }],
    pilotIds: ids,
    prepare: async (p) =>
      p.addInitScript(
        ({ key, plans }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ active: -1, plans }))
        },
        { key: holdKey, plans },
      ),
  },
)
