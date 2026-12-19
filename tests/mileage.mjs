import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, groups } from '../web/galaxy.js'
import { frameGroup } from '../web/neighborhood.js'

const small = process.argv.includes('--small')
await game(
  async (pilot) => {
    const { p, wait, open, click, snapshot } = await pilot(...(small ? [390, 844] : [1650, 952]))
    p.on('pageerror', (e) => console.log(e.message))
    const field = p.locator('.route-controls select')
    const lane = p.locator('.link-inspect')
    const mode = p.locator('.range-source select')
    const nav = (op, id) =>
      p
        .locator('#planner [data-nav="' + op + '"]' + (id != null ? '[data-id="' + id + '"]' : ''))
        .first()
        [small ? 'tap' : 'click']()
    const shot = async (id) => {
      await p.mouse.move(5, 6)
      await p.waitForTimeout(550)
      await snapshot('mileage-' + (small ? 'phone-' : '') + id)
      const issue = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.range-panel, .range-panel :is(div,select,button,i,b,small),.route-legend,.link-inspect,.route-toolbar',
          ),
        ]
          .filter((n) => n.scrollWidth > n.clientWidth + 2 && n.clientWidth > 0)
          .map((n) => [n.className, n.scrollWidth, n.clientWidth, n.innerText.slice(0, 18)]),
      )
      assert.deepEqual(issue, [])
    }
    const cnt = async () =>
      (await p.locator('.range-bins i').allInnerTexts()).map((n) => Number(n.replaceAll(',', '')))
    const ports = () => lane.locator('select[data-place]').evaluateAll((all) => all.map((s) => s.value))
    const legs = () => lane.locator('.link-leg strong').allInnerTexts()
    const dismiss = () => click('.link-inspect [data-link=close]')
    await open('map')
    await nav('mileage')
    await p.locator('.range-panel').waitFor()
    await shot('overview')
    assert.deepEqual(await cnt(), [1077, 1543, 1141, 289, 46])
    const current = async () => p.locator('#planner').evaluate((el) => el._routeState())
    const plan = async () => {
      const { destination, arrival } = await current()
      return [destination, arrival]
    }
    const initial = await plan()
    assert.match(await p.locator('.range-note').innerText(), /9.50 AU/)
    assert.equal(await p.locator('.range-lane').count(), 7)
    await nav('rangeShow', 0)
    await lane.waitFor({ state: 'visible' })
    assert.deepEqual(await ports(), ['20', '18'])
    assert.deepEqual(await legs(), ['9.50 AU', '30.29 AU'])
    await shot('nearest')
    await dismiss()
    await mode.selectOption('0')
    assert.equal(await p.locator('.range-lane').first().getAttribute('data-gate'), '34')
    await nav('rangeShow', 0)
    assert.deepEqual(await legs(), ['11.55 AU', '30.29 AU'])
    await shot('mooring')
    await dismiss()
    await nav('rangeOrbit', 0)
    await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '34')
    assert.match(await p.locator('.orbit-target').innerText(), /11.55 AU/)
    await shot('orbit')
    await click('#dialog [data-do=back]')
    await mode.waitFor()
    assert.equal(await field.inputValue(), 'mileage')
    assert.equal(await mode.inputValue(), '0')
    await mode.selectOption('')
    await nav('scope', 'galaxy')
    await nav('filter', 2)
    await p.waitForTimeout(600)
    await shot('network')
    assert.deepEqual(await cnt(), [3, 14, 22, 54, 29])
    await nav('rangeBin', 0)
    assert.match(await p.locator('.range-pick').innerText(), /3 星系/)
    await shot('customs')
    await nav('rangeExtreme')
    assert.equal(await lane.getAttribute('data-source'), '1352')
    await shot('short')
    await nav('rangeStep', 1)
    assert.notEqual(await lane.getAttribute('data-source'), '1352')
    await nav('rangeStep', -1)
    assert.equal(await lane.getAttribute('data-source'), '1352')
    await dismiss()
    await nav('rangeStat', 1)
    assert.equal(await p.locator('[data-nav=rangeExtreme]').isDisabled(), true)
    await nav('rangeBin', 0)
    await nav('scope', 'galaxy')
    await nav('filter', 2)
    await p.waitForTimeout(600)
    await shot('dense')
    assert.deepEqual(await cnt(), [4, 123, 722, 1586, 1661])
    await shot('far')
    await nav('rangeExtreme')
    assert.equal(await lane.getAttribute('data-source'), '871')
    assert.equal((await legs())[0], '175.87 AU')
    await shot('long')
    await dismiss()
    assert.deepEqual(await plan(), initial)
    await nav('rangeStat', 0)
    await nav('scope', 'group')
    await shot('group')
    if (!small) {
      const sky = p.locator('.route-sky canvas'),
        { width: w, height: h } = await sky.boundingBox()
      const g = frameGroup(groups[stars[0].group], (s) => [s.x, s.y], w, h)
      const at = stars[0]
      await sky.hover({ position: { x: w / 2 + (at.x - g.x) * g.k, y: h / 2 + (at.y - g.y) * g.k } })
      await p.waitForTimeout(250)
      assert.match(await p.locator('.route-sky .sky-tip').innerText(), /9.50 AU/)
      await snapshot('mileage-hover')
    }
    await nav('scope', 'diagram')
    await shot('diagram')
    await field.selectOption('security')
    assert.equal(await p.locator('.range-panel').count(), 0)
    assert.equal(await p.locator('[data-nav=corri' + 'dor]').count(), 7)
    await nav('corridor', 16)
    assert.deepEqual(await legs(), ['11.55 AU', '31.94 AU'])
    await dismiss()
    await field.selectOption('mileage')
    await nav('rangeShow', 0)
    await click('.link-inspect [data-link=plan]')
    assert.equal(await p.locator('.landing-select select').inputValue(), '18')
    assert.match(await p.locator('.route-info').innerText(), /1 跳/)
    await shot('planned')
    console.log(
      'PASS map ranges, bins, station switch, lane inspections, orbit history and route handoff',
      small ? 'phone' : 'desktop',
    )
  },
  { touch: small },
)
