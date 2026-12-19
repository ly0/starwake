import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { shipModel } from '../web/shipkeys.js'
import assert from 'node:assert/strict'
const d = await chartworld('pioneer')
for (const state of d.states) {
  state.Career.chapter = 3
  state.Career.accord = { version: 18, path: [2, 1, 1, 2, 2, 1, 3, 3, 3] }
}
await game(async (pilot, errors) => {
  for (const k of [0, 1]) {
    const { p, wait, open, tab, click, snapshot, action } = await pilot(1530, 929, k)
    await open('ship')
    await tab('paint')
    const view = async (h) =>
      wait((n) => +document.querySelector('.paint-world [data-model]')?.dataset.model === n, shipModel(h))
    const field = p.locator('.paint-filter input')
    const pick = p.locator('.paint-filter select')
    await view(k ? 0 : 6)
    await click('[data-page-step="1"]')
    await view(k ? 8 : 14)
    await click('[data-page-step="-1"]')
    await view(k ? 0 : 6)
    await field.fill('不存在的编号')
    assert.equal(await p.locator('.paint-world').count(), 0)
    await p.getByText('清除筛选', { exact: true }).click()
    await pick.selectOption('titans')
    await view(192)
    assert.equal(await p.locator('.paint-ship').count(), 8)
    await field.fill('XT-74')
    await view(199)
    assert.equal(await p.locator('.paint-ship').count(), 1)
    await p.locator('.paint-sample').nth(1).click()
    await wait(() => document.querySelector('.paint-world [data-paint="1"]'))
    if (!k) {
      assert.equal(await p.locator('[data-do=enamel]').count(), 0)
      assert.match(await p.locator('.paint-away').innerText(), /白鹿径/)
      await snapshot('preview-away')
      await click('.apply-paint [data-go=map]')
      await wait(() => document.querySelector('#planner'))
    } else {
      for (const w of [320, 390, 768, 994, 1530]) {
        await p.setViewportSize({ width: w, height: w < 400 ? 860 : 929 })
        await p.waitForTimeout(380)
        await snapshot('paint-' + w)
        const spill = await p.evaluate(() =>
          [
            ...document.querySelectorAll(
              '.atelier,.paint-filter,.paint-studio,.paint-lineup,.swatch-notes,.paint-pages,.paint-top,.paint-world,.paint-caption,.apply-paint,.workbench',
            ),
          ]
            .filter((el) => el.scrollWidth > el.clientWidth + 2)
            .map((el) => el.className),
        )
        assert.deepEqual(spill, [], w + 'px ' + spill)
      }
      await action('enamel')
      await wait(() => messages.brief.career.paints?.[199] === 1)
      await p.reload()
      // The saved livery arrives before the first interactive HUD in a cold tab.
      await wait(() => messages.brief?.career?.paints?.[199] === 1 && messages.self && document.querySelector('#dossier button'))
      await open('ship')
      await tab('paint')
      await field.fill('初始奇点')
      await view(199)
      await wait(() => document.querySelector('.paint-world [data-paint="1"]'))
      await snapshot('paint-reload')
    }
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log('PASS paint pagination, filters, 5 widths, capital preview, route, application and reload')
}, d)
