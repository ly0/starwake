import { fromSeam } from './fieldseat.mjs'
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const states = [
  { ...fromSeam(2.65, -8.2), Career: { history: { mined: 399 } } },
  {
    Docked: true,
    Career: {
      chapter: 15,
      history: {
        mined: 404,
        defeats: 31,
        jumps: 43,
        produced: 22,
        battles: 2,
        assists: 18,
        couriers: 7,
        convoys: 8,
        shipments: 12,
        harvested: 280,
        salvages: 43,
      },
      accord: { version: 18, path: [2, 1, 1, 2, 2, 1, 3, 3, 3] },
    },
  },
]
await game(
  async (pilot) => {
    const a = await pilot(1496, 875, 0)
    await a.p.keyboard.press('2')
    await a.wait(() => !!document.querySelector('#accolade button'), null, 35000)
    await a.p.keyboard.press('Space')
    await a.p.waitForTimeout(550)
    await a.snapshot('badge-presentation')
    await a.click('#accolade button')
    assert.equal(await a.p.locator('.medal-case').count(), 16)
    assert.equal(await a.p.locator('.medal-case.earned').count(), 2)
    assert.match(await a.p.locator('.gift-medal').innerText(), /铁矿花/)
    await a.action('identity')
    await a.wait(() => messages.brief.career.title === 1)
    await a.click('.gift-medal button')
    await a.wait(() => document.querySelector('.paint-world [data-paint="3"]'))
    await a.close()
    await a.p.keyboard.press(']')
    await a.wait(() => document.querySelector('.medal-case.selected.earned'))
    await a.snapshot('badge-starter')
    await a.p.locator('.medal-case').nth(13).click()
    await a.click('.decoration .btn.primary')
    await a.wait(() => document.querySelector('#dialog[data-tab=freight]'))
    await a.close()
    await a.p.reload()
    await a.wait(() => messages.brief?.career.title === 1)
    assert.equal(await a.p.locator('#accolade button').count(), 0)
    const b = await pilot(1440, 862, 1)
    await b.p.keyboard.press(']')
    await b.wait(() => document.querySelector('.medal-case'))
    assert.equal(await b.p.locator('.medal-case.earned').count(), 14)
    assert.equal(await b.p.locator('.medal-case:has-text("其他终幕")').count(), 2)
    await b.p.locator('.medal-case').nth(12).click()
    await b.p.waitForTimeout(1000)
    await b.snapshot('badge-wall')
    await b.tab('identity')
    await b.p.waitForTimeout(200)
    await b.snapshot('badge-titles')
    await b.tab('medals')
    for (const width of [320, 375, 400, 622, 720, 810, 1024, 1160, 1920]) {
      await b.p.setViewportSize({ width, height: width <= 400 ? 685 : 796 })
      await b.p.waitForTimeout(100)
      await b.p.locator('.medal-case').nth(10).click()
      if (width === 375) {
        await b.p.waitForTimeout(550)
        await b.snapshot('badge-phone')
      }
      for (const n of [0, 1, 5, 7, 10, 14, 15]) {
        await b.p.locator('.medal-case').nth(n).click()
        const bad = await b.p.evaluate(() =>
          [
            ...document.querySelectorAll(
              '.cabinet,.trays, .medal-case, .decoration, .decoration button,.target-medal',
            ),
          ]
            .filter(
              (e) =>
                e.clientWidth &&
                (e.scrollWidth > e.clientWidth + 2 ||
                  (e.matches('.medal-case') && e.scrollHeight > e.clientHeight + 2)),
            )
            .map((e) => [
              e.className,
              e.textContent.slice(0, 18),
              e.scrollWidth - e.clientWidth,
              e.scrollHeight - e.clientHeight,
            ]),
        )
        assert.deepEqual(bad, [], width + ' ' + n + ' ' + JSON.stringify(bad))
      }
    }
    console.log(
      'PASS honors: mined 400+, notification, title, paint, reload, 14/16 including exclusivity, 63 layout checks',
    )
  },
  { states },
)
