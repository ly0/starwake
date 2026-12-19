import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const a = await charter(pilot)
    await a.shortcut('market', 'r')
    for (const id of [5333, 6599, 5599, 7030, 6825, 7345, 7353, 7363, 7368]) {
      await a.input('match', id)
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((k) => messages.workshop?.item === k, id)
      await a.hit('inspectArt')
      await a.wait(
        () =>
          document.querySelector('.ct-casting canvas') &&
          document.querySelector('.ct-inspect').textContent.includes('拆分组件'),
      )
      await a.stable('whole' + id)
      await a.set('拆分组件')
      await a.wait(() => document.querySelector('.ct-casting')?.dataset.explode === '1')
      await a.p.waitForTimeout(590)
      assert.ok((await a.p.locator('.ct-inspect .ct-segments .btn').count()) >= 4)
      await a.stable('open' + id)
      await a.p.locator('.ct-inspect .ct-segments .btn').nth(2).click()
      await a.set('单独显示')
      await a.wait(() => document.querySelector('.ct-casting')?.dataset.solo === '1')
      await a.stable('solo' + id)
      await a.set('返回商品')
    }
    console.log('PASS linked desktop casts')
  },
  { states: [{ Docked: true }] },
)
