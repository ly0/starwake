import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { shadowSearch, footprintsIn, bestSites } from '../web/shadowguide.js'
await game(async (pilot) => {
  const { p, click, wait, open, snapshot } = await pilot(1680, 990)
  const theme = p.locator('.route-controls select')
  const input = p.locator('.route-find input')
  const options = p.locator('.route-results .solar-option')
  const panel = p.locator('#observatory')
  const back = () => click('#dialog [data-do=back]')
  const key = (k) => p.keyboard.press(k)
  const snap = async (tag) => {
    await p.mouse.move(7, 3)
    await p.waitForTimeout(570)
    await p.locator('#observatory[data-focusing]').waitFor({ state: 'hidden' })
    await snapshot('shade-' + tag)
  }
  await open('map')
  await theme.selectOption('shadows')
  await snap('all')
  await input.fill('夕岚巢')
  await input.press('Enter')
  await snap('choice')
  const read = (selector, attribute) => p.locator(selector).getAttribute(attribute)
  const details = async (id) => {
    assert.equal(+(await panel.getAttribute('data-system')), id)
    const event = footprintsIn(id)[0]
    assert.equal(+(await panel.getAttribute('data-way')), bestSites(event)[0].way)
    assert.equal(await panel.getAttribute('data-object'), 'b' + event.way)
    assert.equal(await panel.locator('[data-aim-shadow]').count(), 1)
  }
  await click('#planner [data-shadow-id="647"]')
  await details(647)
  await click('[data-opt=rings]')
  await snap('gate')
  await click('[data-from-shadow="22"]')
  await snap('port')
  await click('[data-opt=observerOrbit]')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '22')
  assert.equal(await read('.orbit-target [data-sunview]', 'data-sunview'), '647')
  await snap('visit')
  await back()
  await theme.waitFor()
  await input.fill('信风')
  await input.press('Enter')
  await p.locator('.landing-select select').selectOption('18')
  const summary = await p.locator('.route-summary').innerText()
  await input.fill('月影')
  await snap('browse')
  assert.equal(await options.count(), 18)
  await input.press('Escape')
  const pick = async (term, tag) => {
    const { id, way } = shadowSearch(term)[0]
    for (let i = 1; i <= term.length; i++) await input.fill(term.slice(0, i))
    assert.equal(await options.first().getAttribute('data-route-id'), String(id))
    await input.press('Enter')
    await wait(
      ({ id, way }) =>
        document.querySelector('.orbit-target [data-shadow-id]')?.dataset.shadowId === String(id) &&
        document.querySelector('.orbital-row.chosen')?.dataset.way === String(way),
      { id, way },
    )
    await snap(tag + '-chart')
    await click('.orbit-target .watch-shadow')
    await details(id)
    await snap(tag + '-whole')
    await key('Escape')
    await back()
    await theme.waitFor()
    assert.equal(await theme.inputValue(), 'shadows')
    assert.equal(await p.locator('.landing-select select').inputValue(), '18')
    assert.equal(await p.locator('.route-summary').innerText(), summary)
  }
  await pick('银杏堡月影', 'ember')
  await pick('卫星互食', 'moons')
  await pick('行星影', 'planet')
  await p.setViewportSize({ width: 390, height: 815 })
  await pick('夕岚巢月影', 'small')
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  console.log(
    'PASS lunar, planet and moon-moon shadows, observer location, desktop and phone, return to original port and route',
  )
})
