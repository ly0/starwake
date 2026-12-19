import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'

// A partly stocked ship plans a two-ingredient batch at the factory. Only
// actual raw inputs, never refinements or warehouse balances, count aboard.
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, action, close, snapshot } = await pilot(1376, 804, 0)
    const desk = (k) => click('#assay ' + k)
    const key = (k) => p.keyboard.press(k)
    const start = '#assay [data-ore=start]'
    await open('industry')
    await p.locator('#content .shelf-track .shelf-item').filter({ hasText: '晶格电池' }).first().click()
    await p.fill('#batch', '6')
    await wait(() => document.querySelector('[data-do=trackMaterials]')?.dataset.count === '6')
    await action('trackMaterials')
    await wait(() => document.querySelector('[data-do=trackMaterials]')?.textContent === '取消备料')
    await snapshot('battery-plan')
    await close()
    await wait(() => document.querySelector('[data-act=oreBlueprint]')?.textContent.includes('晶格电池'))
    await click('#services [data-act=undock]')
    await wait(() => !messages.self.docked)
    await click('#tabs [data-filter=asteroid]')
    await click('#rows [data-hop=way-14]')
    await key('s')
    await wait(() => messages.scene.sector.orbit === 14 && messages.self.action==='idle',null,32000)
    await click('#tabs [data-filter=asteroid]')
    await p.locator('#rows [data-select=o14-a3]').click({ button: 'right' })
    await click('#context [data-context=assay]')
    await wait(() => document.querySelector('#assay')?.dataset.target === 'o14-a3')
    assert.equal(await p.inputValue('#ore-count'), '6')
    assert.equal(await p.inputValue('#ore-output'), '6')
    assert.match(await p.textContent(start), /舱容不足/)
    assert.ok(await p.isDisabled(start))
    assert.match(await p.textContent('#assay [data-ore=fit]'), /改为 5 批/)
    assert.match(await p.textContent('#assay [data-part="0"]'), /8 \/ 90/)
    assert.match(await p.textContent('#assay [data-part="2"]'), /3 \/ 36/)
    await snapshot('too-many')
    await desk('[data-ore=fit]')
    assert.equal(await p.inputValue('#ore-count'), '5')
    assert.equal(await p.isDisabled(start), false)
    await p.fill('#ore-count', '1')
    assert.match(await p.textContent(start), /采集 7 份/)
    await desk('[data-ore=power]')
    await click(start)
    await wait(() => messages.self.mining?.goal === 15)
    await wait(() => messages.self.mining?.result === 'quota', null, 47000)
    assert.equal(await p.evaluate(() => messages.self.cargo), 15)
    assert.equal(await p.evaluate(() => messages.self.mining.taken), 7)
    await snapshot('sand-complete')
    await desk('[data-part="2"]')
    assert.equal(await p.getAttribute('#assay', 'data-target'), 'o14-a2')
    assert.match(await p.textContent(start), /采集 3 份/)
    await click(start)
    await wait(() => messages.self.mining?.goal === 6 && messages.self.mining?.item === 2)
    await wait(() => messages.self.mining?.result === 'quota', null, 55000)
    await wait(() => document.querySelector('#assay [data-ore=start]')?.textContent === '原料已齐')
    assert.equal(await p.evaluate(() => messages.self.mining.taken), 3)
    assert.equal(await p.evaluate(() => messages.self.freight), 6)
    await snapshot('battery-ready')
    await click('#banner [data-act=dock]')
    await wait(() => messages.self.docked, null, 55000)
    await click('[data-act=oreBlueprint]')
    assert.equal(await p.inputValue('#batch'), '1')
    await action('produce')
    await wait(() => messages.brief.career.jobs?.[0]?.recipe === 6)
    assert.equal(await p.evaluate(() => messages.self.cargo), 0)
    assert.equal(await p.evaluate(() => messages.brief.career.items[2]), 0)
    await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 23000)
    await action('collect')
    await wait(() => messages.self.freight === 6)
    await close()
    assert.equal(await p.locator('[data-act=oreBlueprint]').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS dock tracking, two minerals, 6 -> 5 feasible batches, partial stocks, 7+3 units, manufacturing and retrieval',
    )
  },
  {
    gpu: false,
    states: [
      { Docked: true, Cargo: 8, Career: { items: Array.from({ length: 18 }, (_, i) => (i === 2 ? 3 : 0)) } },
    ],
  },
)
