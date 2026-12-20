import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1490, 948)
    await a.shortcut('market', 'r')
    await a.input('match', '驻防改装')
    await a.wait(() => document.querySelectorAll('.ct-lot').length === 34)
    const seen = new Set()
    a.p.on('response', (response) => {
      const source = /\/art\/mill\/(54\d\d)\.bin$/.exec(response.url())
      if (source && response.ok()) seen.add(+source[1])
    })
    for (let id = 5454; id <= 5487; id++) {
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((i) => messages.workshop?.item === i, id)
      await a.hit('inspectArt')
      await a.wait(
        (i) =>
          +document.querySelector('.ct-casting')?.dataset.equipment === i + 10000 &&
          document.querySelector('.ct-casting canvas') &&
          document.querySelector('.ct-inspect').textContent.includes('拆分组件'),
        id,
      )
      const buttons = a.p.locator('.ct-inspect .ct-segments .btn')
      assert.ok((await buttons.count()) >= 3)
      const example = [5454, 5457, 5458, 5463, 5465, 5469, 5470, 5479, 5487].includes(id)
      if (example) {
        await a.p.waitForTimeout(460)
        await a.stable('whole' + id)
        if (id === 5469) {
          const rect = await a.p.locator('.ct-casting canvas').boundingBox()
          await a.p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
          await a.p.mouse.down()
          await a.p.mouse.move(rect.x + rect.width * 0.71, rect.y + rect.height * 0.63, { steps: 15 })
          await a.p.mouse.up()
          await a.p.waitForTimeout(220)
          await a.stable('rotate' + id)
        }
      }
      await a.set('拆分组件')
      await a.wait(() => document.querySelector('.ct-casting')?.dataset.explode === '1')
      if (example) {
        await a.p.waitForTimeout(760)
        await a.stable('open' + id)
      }
      await buttons.nth(2).click()
      await a.set('单独显示')
      await a.wait(() => document.querySelector('.ct-casting')?.dataset.solo === '1')
      if (example) await a.stable('solo' + id)
      await a.set('返回商品')
      assert.ok(seen.has(id), 'missing model ' + id)
      console.log('inspected', id)
    }
    assert.equal(seen.size, 34)
    assert.deepEqual(errors, [])
    console.log('PASS 34 individual station casts in Chrome')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
