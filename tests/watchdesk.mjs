import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { decodePlan, patterns, holdKey, getPlan, encodePlan } from '../web/watchplan.js'
import { game } from './harness.mjs'
const small = process.argv.includes('--small')
const tag = small ? 'watch-phone' : 'watch-bridge'
const ids = ['u0000000000000040', 'u0000000000000041', 'u0000000000000042']
await game(
  async (pilot, errors, companion) => {
    const a = await companion(1)
    const b = await companion(2)
    const { p, wait, snapshot } = await pilot(...(small ? [390, 844] : [1540, 937]), 0)
    const $ = (q) => p.locator(q).first()
    const touch = async (q) => (small ? $(q).tap() : $(q).click())
    const key = (k) => p.keyboard.press(k)
    const vis = (q) => $(q).isVisible()
    const read = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), holdKey)
    const eq = async (q, v) => assert.equal(await $(q).getAttribute('aria-pressed'), String(v), q)
    const dlg = '#watch-editor[open]',
      panel = '#overview',
      rows = '#rows [data-select]',
      mine = '#watch-name'
    const choose = (id) => touch('[data-pattern="' + id + '"]')
    const option = (id) => touch('#watch-pages [data-section="' + id + '"]')
    const edit = (name) => touch('#watch-editor [data-edit="' + name + '"]')
    const open = async () => {
      if (!(await vis('#open-watch')) || (await vis('#overview.collapsed')))
        await touch('#overview [data-act=collapseList]')
      await touch('#open-watch')
      assert(await vis(dlg))
    }
    const go = async () => {
      await edit('commit')
      assert(!(await vis(dlg)))
      assert(await vis('#watch-fields'))
    }
    const press = async (i) => (small ? touch('#watch-tabs [data-plan="' + (i - 1) + '"]') : key('Alt+' + i))
    const order = () => p.locator(rows).evaluateAll((nodes) => nodes.map((n) => n.dataset.select))
    const row = (id) => '#rows [data-select="' + id + '"]'
    const first = (id) => wait((id) => document.querySelector('#rows [data-select]')?.dataset.select === id, id)
    const quick = async () => {
      if (small) await option('shelf')
    }
    const plots = { visible: '.marker:not([hidden])', selected: '.marker.selected:not([hidden])' }
    await wait(() => document.querySelector('#rows [data-select=port]'))
    if (!small) await key('Alt+o')
    else await open()
    assert(await vis(dlg))
    assert.equal(await read(), null)
    await snapshot(tag + '-begin')
    await choose(0)
    await option('fields')
    await touch('#watch-editor [data-field=angular]')
    await touch('#watch-editor [data-right="1"]')
    await touch('#watch-editor [data-field=stock]')
    assert.match(await $('#watch-status').textContent(), /最多/)
    await snapshot(tag + '-fields')
    await key('Escape')
    assert(!(await vis(dlg)))
    assert.equal(await read(), null)
    await open()
    await choose(0)
    await $(mine).fill('近距离追踪')
    await option('types')
    await touch('#watch-editor [data-pref="range"][data-value="10"]')
    await touch('#watch-editor [data-pref="relation"][data-value="outside"]')
    await touch('#watch-editor [data-edit="clear"]')
    assert(await $('[data-edit=commit]').isDisabled())
    await touch('#watch-editor [data-category="0"]')
    await option('fields')
    await touch('#watch-editor [data-field=angular]')
    await touch('#watch-editor [data-right="1"]')
    await $('#watch-rank select').selectOption('name')
    await option('marks')
    await touch('#watch-editor [data-pref="marks"][data-value="focus"]')
    if (small) await option('preview')
    await snapshot(tag + '-preview')
    await go()
    let library = await read()
    assert.equal(library.plans.length, 1)
    assert.equal(library.active, 0)
    assert.deepEqual(library.plans[0], {
      ...getPlan(patterns[0]),
      name: '近距离追踪',
      types: ['player', 'vacant', 'drone', 'guard', 'trader'],
      range: 10,
      relation: 'outside',
      marks: 'focus',
      fields: ['driveSpeed', 'radial', 'speedChange', 'angular'],
      sort: 'name',
    })
    assert(!(await order()).includes('port'))
    assert((await order()).includes(ids[1]))
    assert(!(await order()).includes(ids[2]))
    assert.equal(await p.locator('#rows [data-hop]').count(), 0)
    assert(await vis('#watch-fields'))
    assert(!(await vis('#overview .columns')))
    await touch('#watch-fields [data-order=distance]')
    await first(ids[1])
    await eq('#watch-fields [data-order=distance]', true)
    await touch(row(ids[1]))
    await wait((id) => document.querySelector('.marker.selected[data-entity="' + id + '"]'), ids[1])
    await wait(() =>
      [...document.querySelectorAll('.marker:not([hidden])')].every(
        (e) => e.classList.contains('selected') || e.classList.contains('pinned'),
      ),
    )
    await touch('#commands [data-act=lock]')
    await wait(() => document.querySelector('#locks [data-acquiring]'))
    assert.equal(await p.locator('#rows .pinned').count(), 0)
    await wait(() => document.querySelector('#locks [data-locked]'))
    assert.equal(await p.locator('#rows .pinned').count(), 1)
    a.send('move', { x: 18, y: 0 })
    await wait(
      (id) =>
        Number(document.querySelector('#rows [data-select="' + id + '"] [data-reading=driveSpeed]')?.textContent) >
        320,
      ids[1],
    )
    const result = await $(row(ids[1])).evaluate((e) =>
      Object.fromEntries([...e.querySelectorAll('[data-reading]')].map((n) => [n.dataset.reading, n.textContent])),
    )
    assert(+result.speedChange > 0, JSON.stringify(result))
    assert(+result.radial > 0)
    assert(Math.abs(+result.angular) < 0.01)
    console.log('pilot tracking', result)
    await snapshot(tag + '-motion')
    await open()
    await choose(1)
    await go()
    library = await read()
    assert.equal(library.plans.length, 2)
    assert.equal(library.active, 1)
    assert((await order()).includes(ids[1]), 'retained explicit lock')
    await touch('#locks [data-unlock="' + ids[1] + '"]')
    await wait((id) => !document.querySelector('#rows [data-select="' + id + '"]'), ids[1])
    assert.equal(await p.locator('#rows .row[data-select]:not(.asteroid):not(.wreck)').count(), 0)
    assert.equal(await p.locator('#rows .asteroid[data-select]').count(), 0)
    assert.equal(await p.locator('#rows [data-hop].asteroid').count(), 3)
    const hop = '#rows [data-hop]'
    assert(await vis(hop))
    assert.match(await $(hop + ' .velocity').textContent(), /s$/)
    await touch(hop)
    assert.equal(await p.locator('#commands [data-act=lock]').count(), 0)
    await snapshot(tag + '-ore')
    await press(1)
    await eq('#watch-tabs [data-plan="0"]', true)
    await press(2)
    await eq('#watch-tabs [data-plan="1"]', true)
    await p.reload()
    await wait(() => document.querySelector('#rows [data-hop]'))
    if (small) await touch('#overview [data-act=collapseList]')
    await eq('#watch-tabs [data-plan="1"]', true)
    assert(await vis('#watch-fields'))
    await touch('#tabs [data-filter=system]')
    assert(await vis('#directory-tabs'))
    assert(!(await vis('#watch-fields')))
    assert(!(await vis('#watch-tabs')))
    await touch('#tabs [data-filter=all]')
    assert.equal((await read()).active, -1)
    assert(await vis('#rate-select'))
    assert(await vis('#watch-tabs'))
    await press(1)
    if (!small) await $('#watch-fields').click({ button: 'right' })
    else await open()
    assert.equal(await $(mine).inputValue(), '近距离追踪')
    await $(mine).fill('采矿')
    assert(await $('[data-edit=commit]').isDisabled())
    await $(mine).fill('观察甲')
    await go()
    await eq('#watch-tabs [data-plan="0"]', true)
    await open()
    await edit('copy')
    assert.equal(await $(mine).inputValue(), '观察甲2')
    await go()
    await eq('#watch-tabs [data-plan="2"]', true)
    await open()
    await quick()
    const file = p.waitForEvent('download')
    await edit('write')
    const download = await file
    const text = await readFile(await download.path(), 'utf8')
    assert.equal(download.suggestedFilename(), 'starwake-overview.json')
    assert.equal(text, encodePlan((await read()).plans[2]))
    assert.equal(decodePlan(text).name, '观察甲2')
    assert(!text.includes(ids[1]))
    await $('#watch-import').setInputFiles({
      name: 'wrong.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    })
    await wait(() => document.querySelector('#watch-status').innerText.includes('无法读取'))
    await $('#watch-import').setInputFiles({
      name: 'mine.json',
      mimeType: 'application/json',
      buffer: Buffer.from(encodePlan({ ...patterns[3], name: '<港口&"' })),
    })
    await wait(() => document.querySelector('#watch-name').value === '<港口&"')
    assert.equal((await read()).plans.length, 3)
    await go()
    assert.equal(await $('#watch-tabs [data-plan="3"]').textContent(), '<港口&"')
    await press(4)
    assert(await vis('#rows [data-hop].gate'))
    await snapshot(tag + '-four')
    await open()
    assert(await $('[data-edit=copy]').isEnabled())
    await edit('delete')
    await key('Escape')
    assert.equal((await read()).plans.length, 4)
    await open()
    await edit('delete')
    await edit('delete')
    assert.equal((await read()).plans.length, 3)
    assert.equal((await read()).active, -1)
    assert(await vis('#rate-select'))
    await press(1)
    await open()
    await $(mine).fill('qwes1234')
    await $(mine).focus()
    await key('Space')
    await key('Escape')
    assert.equal((await read()).plans[0].name, '观察甲')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    // A berth has only remote belts. Fly the saved preset to a real field
    // and compare its order to the deposits in the same server snapshot.
    await press(2)
    await touch('#rows [data-hop="way-30"]')
    await touch('#commands [data-flyto="depart"]')
    await wait(
      () =>
        messages.scene.sector.orbit === 30 &&
        document.querySelectorAll('#rows .asteroid[data-select] [data-reading=stock]').length === 12,
      null, 50000,
    )
    const [stock, expected] = await p.evaluate(() => [
      Array.from(document.querySelectorAll('#rows .asteroid[data-select] [data-reading=stock]'), (n) =>
        Number(n.textContent.replaceAll(',', '')),
      ),
      messages.scene.entities.filter((e) => e.kind === 'asteroid').map((e) => e.hp).sort((a, b) => b - a),
    ])
    assert.equal(expected.length, 12)
    assert.deepEqual(stock, expected)
    await snapshot(tag + '-field')
    assert.deepEqual(errors, [])
    await a.close()
    await b.close()
    console.log(
      tag,
      'PASS create, cancel, filter, reorder, live motion, proximity, locks, belts, hotkeys, restore, rename, copy, import, export, delete and native modal isolation',
    )
  },
  { states: [{}, { X: 2 }, { X: 24 }], pilotIds: ids, touch: small },
)
