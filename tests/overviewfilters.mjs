import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { groups, patterns, holdKey, protectedMark } from '../web/watchplan.js'
import { deskKey } from '../web/watchlayout.js'
import { panelBounds } from '../web/contactlabels.js'

const ids = ['u0000000000000071', 'u0000000000000072']
const mini = {
  id: 'self',
  selected: 'own',
  features: { justice: true },
  contactNotices: new Map([['threat', 'lock']]),
  acquiring: (id) => id === 'acquiring',
}
assert(protectedMark(mini, { id: 'threat', kind: 'player' }))
assert(protectedMark(mini, { id: 'acquiring' }))
assert(!protectedMark(mini, { id: 'civil', kind: 'player' }))
assert.equal(typeof panelBounds, 'function')
await game(
  async (pilot, errors, companion) => {
    await companion(1)
    const { p, click, wait, snapshot } = await pilot(1580, 970, 0)
    const at = (q) => p.locator(q).first()
    const right = (q) => at(q).click({ button: 'right' })
    const op = (name) => click('#overview-menu [data-window-op="' + name + '"]')
    const show = (q) => at(q).isVisible()
    const key = (k) => p.keyboard.press(k)
    const read = (k = holdKey) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k)
    const row = '#rows [data-select="port"]'
    const worker = '#rows [data-select="' + ids[1] + '"]'
    await wait(() => document.querySelector('#rows [data-select=port]'))
    await click(worker)
    await right('#tabs [data-filter=all]')
    await op('filters')
    await op('hide-2')
    await key('Escape')
    assert(!(await show(row)))
    assert(await show(worker))
    assert(await show('#overview .overview-mask'))
    const old = await read()
    await snapshot('01-local')
    await click('#overview .overview-mask')
    assert(await show(row))
    await right('#tabs [data-filter=all]')
    await op('filters')
    await op('hide-2')
    await key('Escape')
    await click('#tabs [data-filter=other]')
    await click('#tabs [data-filter=all]')
    assert(await show(row))
    assert(!(await show('#overview .overview-mask')))
    assert.deepEqual(await read(), old)
    await right('#watch-tabs [data-plan="0"]')
    await op('detach')
    const first = '#overview-1 [data-pane-key="p:追踪"]'
    await click('#tabs [data-filter=base]')
    await right(first)
    await op('mark-tab')
    assert.equal((await read(deskKey)).marker, 'p:追踪')
    assert(await show('#overview-1 .marker-source'))
    await click('#overview-1 [data-select="' + ids[1] + '"]')
    await wait(
      () =>
        ![...document.querySelectorAll('.marker:not([hidden])')].some((n) => n.classList.contains('station')),
    )
    assert(await show(row))
    await right(first)
    await op('filters')
    await op('hide-0')
    await key('Escape')
    assert(await show('#overview-1 .overview-mask'))
    assert(!(await show('#overview .overview-mask')))
    assert(await show('#overview-1 [data-select="' + ids[1] + '"]'))
    await click('#overview-1 .overview-mask')
    const sort = async (prefix, a, b) =>
      at(prefix + ' [data-order=' + a + ']').dragTo(at(prefix + ' [data-order=' + b + ']'))
    await click('#overview-1 [data-order=radial]')
    await sort('#overview-1 .aux-fields', 'radial', 'driveSpeed')
    assert.deepEqual((await read()).plans[0].fields, ['radial', 'driveSpeed', 'speedChange'])
    assert.equal((await read()).plans[0].sort, 'radial')
    assert(await show('#overview-1 [data-order=radial][aria-pressed=true]'))
    await key('Alt+2')
    await sort('#watch-fields', 'radial', 'stock')
    assert.deepEqual((await read()).plans[1].fields, ['radial', 'stock'])
    assert.equal((await read()).plans[1].sort, 'stock')
    await right(first)
    await op('edit')
    await p.fill('#watch-name', '纵队')
    await click('[data-edit=commit]')
    assert.equal((await read(deskKey)).marker, 'p:纵队')
    await snapshot('02-marker')
    await p.reload()
    await wait(() => window.messages.self && document.querySelector('#overview-1 .marker-source'))
    await click('#overview-add')
    await op('mark-focus')
    await wait(() =>
      [...document.querySelectorAll('.marker:not([hidden])')].every(
        (n) => n.classList.contains('selected') || n.classList.contains('pinned'),
      ),
    )
    await click('#overview-add')
    await op('mark-auto')
    assert.equal((await read(deskKey)).marker, '')
    const before = await read()
    await key('Alt+o')
    await click('[data-pattern="3"]')
    assert(await show('[data-pick=station][aria-pressed=true]'))
    await p.fill('#watch-search', '星门')
    assert.equal(await p.locator('[data-pick]:visible').count(), 1)
    assert(await show('[data-pick=gate]'))
    await click('[data-edit=clear]')
    assert.equal(await at('[data-pick=gate]').getAttribute('aria-pressed'), 'false')
    assert.equal(await at('[data-pick=station]').getAttribute('aria-pressed'), 'true')
    await snapshot('03-find')
    await p.fill('#watch-search', 'not a group')
    assert(await at('[data-edit=select-all]').isDisabled())
    await p.fill('#watch-search', '')
    const picks = await p.locator('[data-pick]:visible').evaluateAll((rows) => rows.map((r) => r.dataset.pick))
    assert.deepEqual(picks.sort(), groups.flatMap(([, kinds]) => kinds).sort())
    assert(picks.includes('signalNode') && picks.includes('silo'))
    await p.fill('#watch-search', '试剂仓')
    assert(await show('[data-pick=silo]'))
    await p.fill('#watch-search', '指挥节点')
    assert.equal(await p.locator('[data-pick]:visible').count(), 1)
    assert(await show('[data-pick=signalNode]'))
    await click('[data-edit=close]')
    assert.deepEqual(await read(), before)
    assert.deepEqual(errors, [])
    console.log(
      'PASS local group exceptions, independent markers, protected targets, column drag, rename, persistence and scoped search',
    )
  },
  {
    states: [{}, { X: 6 }],
    pilotIds: ids,
    prepare: (p) =>
      p.addInitScript(
        ({ k, plans }) => {
          if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ plans, active: -1 }))
        },
        { k: holdKey, plans: patterns },
      ),
  },
)
