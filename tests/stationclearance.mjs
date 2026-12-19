import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { structure } from '../web/dimensions.js'
import { stationIssue } from '../web/stationpass.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const id = 192
const opts = await chartworld('sunforgeTitan')
const start = opts.states[0]
assert.equal(start.Career.active, id)
Object.assign(start, { Sector: 1, Orbit: 0, X: -7.76, Y: 9.36, Z: -6.25, Law: {} })
const port = structure(1, 0, catalog)
assert.match(port.title, /白鹿庭医研院/)
assert.equal(Math.round(1000 * port.span), 65072)
assert(port.span > (2 * catalog.hulls[id].length) / 1000)
for (const [i, hull] of catalog.hulls.entries()) {
  const s = { scene: { sector: { id: 1 } }, self: { class: i }, catalog }
  assert.equal(!!stationIssue(s), hull.capital === 2)
  s.scene.sector.id = 0
  assert.equal(!!stationIssue(s), !!hull.capital)
}
await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(1592, 986, 0)
  const tab = '#rows [data-select="port"]'
  await wait(
    (id) => messages.self?.class === id && messages.scene?.sector?.id === 1 && !messages.self.docked,
    id,
  )
  await click(tab)
  await wait(() => document.querySelector('#commands [data-act=stationDock]')?.disabled)
  assert.match(await p.locator('#subject small').innerText(), /距引航标.*不可停靠/)
  assert.match(await p.locator('#subject').getAttribute('title'), /仅可停靠获准的 XL 城塞/)
  await p.locator(tab).click({ button: 'right' })
  await wait(() => !document.querySelector('#context').hidden)
  assert(await p.locator('#context [data-context=dock]').isDisabled())
  assert.match(await p.locator('#context').innerText(), /本站不可停靠/)
  assert.match(await p.locator('#context .st-denied').innerText(), /仅可停靠获准的 XL 城塞/)
  assert(await p.locator('#context [data-context=returnXL]').isEnabled())
  assert((await p.locator('#context .st-allowed').count()) === 0)
  await snapshot('clearance-menu')
  await click('#context [data-context=portScale]')
  const check = async () => {
    await wait((id) => document.querySelector('.loft')?.dataset.ready === 's' + (id + 14) + ' p0', id)
    await wait(() => !document.querySelector('.loft').dataset.transition)
    const text = await p.locator('dialog.loft').innerText()
    assert.match(text, /65,072 m/)
    assert(text.includes(catalog.hulls[id].length.toLocaleString('en-US') + ' m'))
    console.log(
      'common scale',
      catalog.hulls[id].name,
      catalog.hulls[id].length,
      port.title,
      Math.round(port.span * 1000),
    )
  }
  await check()
  await p.waitForTimeout(460)
  await snapshot('clearance-scale')
  await click('.loft [data-bench=section]')
  const section = p.locator('.lf-station-section')
  await section.locator('input').fill('1000')
  await wait(() => document.querySelector('.loft').dataset.bayStep === '1000')
  assert(+(await p.locator('.loft').getAttribute('data-bay-x')) < -catalog.hulls[id].radiusMM / 1000)
  assert.match(await section.locator('output').innerText(), /超出净空/)
  await snapshot('clearance-oversize')
  await click('.loft [data-bench=section]')
  await p.keyboard.press('Escape')
  await wait(() => !document.querySelector('.loft'))
  await click('#commands [data-act=portScale]')
  await check()
  await click('dialog.loft [data-bench=close]')
  const frame = await p.evaluate(() => messages.scene.frame)
  await p.keyboard.press('d')
  await wait((frame) => messages.scene.frame > frame + 6, frame)
  assert(
    await p.evaluate(
      () => messages.self.action === 'idle' && !messages.self.docked && !messages.scene.inbound,
    ),
  )
  await snapshot('clearance-refused')
  await p.keyboard.press('5')
  await wait(() => ['align', 'cross', 'spool'].includes(messages.self.action))
  console.log(
    'PASS explicit station blocked, D stays outside, 5 finds XL',
    await p.evaluate(() => messages.self.action),
  )
  assert.deepEqual(errors, [])
}, opts)
