import assert from 'node:assert/strict'
import { indexDaylight, sunSearch, signature, sunmarks } from '../web/sunmap.js'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
const marks = indexDaylight()
const newPorts = marks.filter((m) => stars[m.id].companion?.[1] === m.way)
assert.equal(marks.length - newPorts.length, 5315)
assert.equal(newPorts.length, 11)
assert.ok(newPorts.every((m) => m.kind === 'hidden' && m.type === '空间站' && m.fraction === 0))
assert.equal(marks.length, 5326)
assert.equal(marks.filter((m) => m.kind === 'partial').length, 1229)
assert.equal(marks.filter((m) => m.kind === 'partial' && m.normal).length, 136)
assert.equal(marks.filter((m) => m.kind === 'transit').length, 9)
assert.equal(sunSearch('星门偏食')[0].id, 3936)
assert.equal(sunSearch('星门偏食').length, 9)
assert.equal(sunSearch('执灯 凌日')[0].id, 31)
assert.equal(sunSearch('凌日 星门').length, 2)
assert.equal(sunSearch('全食')[0].way, 12)
assert.equal(sunSearch('天象')[0].way, 5)
assert.equal(sunSearch('星门'), null)
assert.equal(signature(0), 'partial')
assert.equal(signature(1718), 'partial')
assert.equal(signature(31), 'transit')
assert.equal(sunmarks(64).length, 0)
for (const a of stars)
  for (const m of sunmarks(a.id)) {
    assert.equal(m.id, a.id)
    assert.ok(a.ways[m.way])
  }
await game(async (pilot) => {
  const { p, click, open, wait, snapshot } = await pilot(1650, 970)
  const input = p.locator('.route-find input')
  const options = p.locator('.route-results .solar-option')
  const theme = p.locator('.route-controls select')
  const key = (k) => p.keyboard.press(k)
  const snap = async (name) => {
    await p.mouse.move(15, 103)
    await p.waitForTimeout(650)
    await snapshot('sunmap-' + name)
  }
  const shot = async (id, way) => {
    await wait(
      ([a, b]) => {
        const d = document.querySelector('#observatory')
        return d.open && +d.dataset.system === a && +d.dataset.way === b && d.dataset.object === 'sun'
      },
      [id, way],
    )
  }
  const back = () => click('#dialog [data-do=back]')
  await open('map')
  await theme.selectOption('daylight')
  await snap('universe')
  await click('#planner .sun-compare [data-sunview="0"][data-station="5"]')
  await shot(0, 5)
  assert.match(await p.locator('.ob-prompt').innerText(), /5.61%/)
  await click('[data-switch-sun="12"]')
  await shot(0, 12)
  await key('Escape')
  await click('[data-nav=scope][data-id=region]')
  await snap('region')
  await input.fill('信风')
  await input.press('Enter')
  await p.locator('.landing-select select').selectOption('18')
  const summary = await p.locator('.route-summary').innerText()
  const pick = async (term, id, way) => {
    // Match composition events which expose an ordinary star name before
    // a complete astronomical query is entered.
    for (let i = 1; i <= term.length; i++) await input.fill(term.slice(0, i))
    await snap('query-' + id)
    assert.equal(await options.count(), 1)
    assert.equal(await options.first().getAttribute('data-route-id'), String(id))
    await input.press('Enter')
    await wait(
      ([id, way]) =>
        +document.querySelector('[data-sunview]')?.dataset.sunview === id &&
        +document.querySelector('.orbital-row.chosen')?.dataset.way === way,
      [id, way],
    )
    await snap('chart-' + id)
    await click('.orbit-target [data-sunview]')
    await shot(id, way)
    await snap('found-' + id)
    await key('Escape')
    await back()
    await theme.waitFor()
    assert.equal(await theme.inputValue(), 'daylight')
    assert.equal(await p.locator('.landing-select select').inputValue(), '18')
    assert.equal(await p.locator('.route-summary').innerText(), summary)
  }
  await pick('雪原礁偏食', 1718, 21)
  await pick('执灯凌日', 31, 16)
  await p.setViewportSize({ width: 390, height: 816 })
  await input.fill('凌日')
  await snap('results')
  assert.equal(await options.count(), 9)
  assert.equal(
    await p.locator('.route-results').evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
    true,
  )
  await input.press('Escape')
  await pick('雪原礁偏食', 1718, 21)
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  console.log(
    'PASS direct optical chart and phenomena search, daylight markers, viewport, route preserved',
  )
})
