// Read the same plotted voyage from independent, private pilot records.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { passageStatus, passageReport } from '../web/passagewatch.js'

const small = process.argv.includes('--touch')
const state = (standing = -250, extra = {}, sampled = 1000999) =>
  passageStatus({ features: { safety: true }, self: { law: { standing, ...extra } }, scene: { sampled } })
const sky = (...secs) => secs.map((security, id) => ({ id, security, name: '岚' + id }))
function rules() {
  const limits = [null, null, null, null, null, -450, -400, -350, -300, -250]
  const systems = sky(...Array.from({ length: 9 }, (_, i) => (i + 1) / 10))
  assert.equal(passageStatus(), null)
  assert.equal(
    passageStatus({ features: { justice: true }, self: { law: { standing: -700 } }, scene: { sampled: 80 } }),
    null,
  )
  assert.equal(passageStatus({ features: { safety: true }, self: {} }), null)
  assert.equal(passageReport(state(), [], false), null)
  let count = 0
  for (let i = -1000; i <= 500; i++) {
    const result = passageReport(state(i), systems, true)
    for (const [k, row] of result.route.entries()) {
      const grade = k + 1
      assert.equal(row.limit, limits[grade])
      assert.equal(row.response, grade >= 5 && i <= limits[grade] ? '巡缉' : '')
      assert.equal(row.belt.label, grade <= 4 ? '低安' : grade < 9 ? '警戒' : '静区')
      assert.equal(row.denied, grade === 9 && i <= -495)
      count++
    }
    assert.equal(result.publicName, i <= -495 ? '通缉' : '')
  }
  const mix = sky(0.2, 0.8, 0.9, 0.8, 0.9)
  mix[4] = mix[2]
  const local = passageReport(state(), mix, false)
  assert.deepEqual([local.first, local.watched], [2, 2])
  assert.equal(local.warning, '第 2 跳会触发巡缉')
  const publicOnly = passageReport(state(0, { suspect: 1001 }), mix, true)
  assert.equal(publicOnly.warning, '')
  assert.equal(publicOnly.publicName, '嫌疑')
  assert.equal(publicOnly.watched, 0)
  const urgent = passageReport(state(0, { criminal: 1001 }), mix, true)
  assert.equal(urgent.publicName, '刑事')
  assert.deepEqual(
    urgent.route.map((x) => x.response),
    ['', '执法', '执法', '执法', '执法'],
  )
  assert.equal(urgent.dockDenied, true)
  assert.equal(passageReport(state(0, { criminal: 1001 }, 1001000), mix, true).warning, '')
  const overdue = passageReport(state(0, { intercept: 1000000 }), mix, true)
  assert.equal(overdue.watched, 4)
  assert.equal(overdue.publicName, '')
  assert.equal(passageReport(state(0, { weapons: 1001 }), sky(0.2), false).held, false)
  assert.equal(passageReport(state(0, { weapons: 1001 }), sky(0.2), true).held, true)
  assert.equal(passageReport(state(0, { weapons: 1001 }, 1001000), mix, true).held, false)
  assert.equal(passageReport(state(-495), sky(0.9, 0.2), true).dockDenied, false)
  assert.equal(passageReport(state(-495), sky(0.9, 0.8), false).dockDenied, false)
  console.log(
    'PASS',
    count,
    'jurisdictions, duplicate visits, current timers, expiry, destination rules and older servers',
  )
}
rules()
await game(
  async (pilot, errors) => {
    const two = await Promise.all([0, 1].map((n) => pilot(...(small ? [390, 844] : [1570, 920]), n)))
    for (const [i, session] of two.entries()) {
      const { p, open, wait, click, snapshot } = session
      await open('map')
      const search = p.locator('.route-find input')
      const sheet = p.locator('.route-watch')
      const reveal = p.locator('.route-alert')
      const choose = async (id) => {
        await search.fill('#' + id)
        await search.press('Enter')
        await wait(
          (n) =>
            document.querySelector('.route-watch:not([hidden]) li:last-child button')?.dataset.id ===
            String(n),
          id,
        )
      }
      await choose(16)
      await wait(() => !!document.querySelector('.route-alert:not([hidden])'))
      assert.equal(await reveal.locator('span').innerText(), '起点会触发巡缉')
      if (small) await reveal.tap()
      else {
        await reveal.focus()
        await p.keyboard.press('Enter')
      }
      await wait(() => document.querySelector('.route-watch')?.open)
      const first = await sheet.locator('.rw-copy').innerText()
      assert.match(first, i ? /−4\.95.*通缉/ : /−2\.50.*无公开标记/)
      assert.deepEqual(await sheet.locator('.rw-status').allInnerTexts(), i ? ['巡缉', '巡缉'] : ['巡缉', ''])
      assert.deepEqual(await sheet.locator('.rw-place small').allInnerTexts(), [
        '巡缉线 −2.50　·　矿带静区',
        '巡缉线 −3.00　·　矿带警戒',
      ])
      const list = sheet.locator('button')
      await list.nth(1).click()
      assert.match(await p.locator('.route-summary strong').innerText(), /信风/)
      assert.equal(await p.evaluate(() => messages.self.docked), true)
      await p.locator('.landing-select select').selectOption('0')
      assert.match(await reveal.locator('span').innerText(), i ? /拒绝本舰停靠/ : /巡缉/)
      assert.equal(await sheet.locator('.rw-status b').getByText('拒停', { exact: true }).count(), i)
      assert.equal(await p.locator('.route-summary .btn').isDisabled(), false)
      await reveal.click()
      await p.mouse.move(9, 51)
      await snapshot(i ? 'outlaw' : 'neutral')
      const widths = small
        ? [320, 360, 390, 412, 568, 735, 800]
        : [820, 821, 900, 990, 1070, 1140, 1180, 1280, 1440, 1570, 1920]
      for (const width of widths) {
        await p.setViewportSize({ width, height: width < 900 ? 844 : 845 })
        const overflow = await p.evaluate(async () => {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          return [
            ...document.querySelectorAll(
              '.route-alert,.route-watch,.rw-copy,.rw-place,.route-watch summary,.route-watch button,.route-summary',
            ),
          ]
            .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1)
            .map((n) => [n.className, n.scrollWidth, n.clientWidth])
        })
        assert.deepEqual(overflow, [], width + ' ' + JSON.stringify(overflow))
      }
      await choose(1)
      await p.locator('.landing-select select').selectOption('0')
      assert.equal(await sheet.getByText('拒停', { exact: true }).count(), 0)
      assert.match(await sheet.locator('.rw-copy').innerText(), /低安港区/)
      const safe = p.locator('.route-controls input[type=checkbox]')
      await safe.check()
      await wait(() => document.querySelector('.route-summary .btn')?.disabled)
      assert.equal(await sheet.isVisible(), false)
      assert.equal(await reveal.isVisible(), false)
      await safe.uncheck()
      await choose(110)
      await safe.check()
      await click('[data-nav=policy][data-id=quick]')
      assert.equal(await p.locator('.route-watch[open]').count(), 1)
      const selected = await sheet
        .locator('li button')
        .evaluateAll((rows) => rows.map((b) => Number(b.dataset.id)))
      assert.equal(selected[0], 0)
      assert.equal(selected.at(-1), 110)
      const hops = await p
        .locator('.route-hop [data-nav=locate]')
        .evaluateAll((rows) => rows.map((b) => Number(b.dataset.id)))
      assert.deepEqual(selected.slice(1), hops)
      assert.equal(await p.evaluate(() => messages.self.docked), true)
      assert.deepEqual(errors, [])
    }
    console.log(
      'PASS route forecast across 2 private pilots, local pursuit, high and low berths, location-only focus, safe route recalculation and responsive limits',
      small,
    )
  },
  {
    gpu: !small,
    touch: small,
    states: [
      { Docked: true, Law: { standing: -250 } },
      { Docked: true, Law: { standing: -495 } },
    ],
    pilotNames: ['津渡', '星照'],
  },
)
