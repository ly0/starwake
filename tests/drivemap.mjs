import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { compareFlights } from '../web/fastest.js'
import { separation } from '../web/astrometry.js'
const small = process.argv.includes('--small')
await game(
  async (pilot) => {
    const { p, open, click, wait, snapshot } = await pilot(...(small ? [390, 844] : [1580, 950]), 0)
    await open('map')
    await p.locator('.route-controls input[type=checkbox]').check()
    const search = p.locator('.route-find input')
    await search.fill('#110')
    await search.press('Enter')
    await p.locator('.landing-select select').selectOption('0')
    const plans = compareFlights(0, 0, [110], { safe: true, arrival: 0 })
    const ledger = p.locator('.dc-schedule')
    const snap = async (tag) => {
      await p.mouse.move(18, 71)
      await p.waitForTimeout(310)
      await snapshot('draw-' + tag + (small ? '-small' : ''))
    }
    await click('.dc-schedule summary')
    for (const mode of ['short', 'quick']) {
      if (mode === 'quick') await click('[data-nav=policy][data-id=quick]')
      const report = plans[mode].report
      const rows = [...report.legs, report.landing].filter((q) => q.time)
      const costs = rows.map((q) => (q.way === 0 ? 0 : Math.round(6 + (94 * q.au) / (q.au + 38))))
      const res = await ledger.locator('button').evaluateAll((l) => l.map((n) => +n.dataset.cost))
      console.log(mode, res)
      assert.deepEqual(res, costs)
      assert(await ledger.evaluate((d) => d.open))
      assert.match(
        await ledger.locator('summary').innerText(),
        new RegExp('最高 ' + Math.max(...costs) + ' 点'),
      )
      assert.match(
        await ledger.innerText(),
        new RegExp('合计 ' + costs.reduce((a, b) => a + b, 0) + ' 点'),
      )
      assert.deepEqual(
        await ledger.evaluate((d) =>
          [...d.querySelectorAll('button,summary,span')]
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.className),
        ),
        [],
      )
      await ledger.locator('summary').scrollIntoViewIfNeeded()
      await snap(mode)
    }
    const row = plans.quick.report.legs.find((e) => e.time && e.from !== 0)
    const index = plans.quick.report.legs.indexOf(row)
    await click('.dc-schedule [data-id="' + index + '"]')
    const draw = Math.round(6 + (94 * row.au) / (row.au + 38))
    await wait(
      (v) => document.querySelector('.orbit-ruler')?.textContent.includes(v),
      separation(row.au),
    )
    assert.match(await p.locator('.orbit-separation').textContent(), new RegExp(draw + ' 电容'))
    await snap('orbit')
    console.log(
      'PASS multiple routes, per-leg debits, peak, free terminal and three-dimensional orbit ruler',
    )
  },
  { states: [{ Energy: 0 }], touch: small },
)
