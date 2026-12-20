import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

const retorts = process.argv.includes('--reactors')
const gases = process.argv.includes('--gases')
const precision = process.argv.includes('--precision')
const civic = process.argv.includes('--decks')
const salvage = process.argv.includes('--salvage')
const industrial = process.argv.includes('--industrial')
const sequence = (start, n) => Array.from({ length: n }, (_, i) => start + i)
const articles = retorts
  ? sequence(8519, 196)
  : gases
    ? sequence(8465, 50)
    : precision
      ? sequence(8419, 46)
      : civic
        ? sequence(8388, 30)
        : salvage
          ? sequence(8341, 45)
          : industrial
            ? [5426, 5427, 5428, 5432, 5433, 5434, ...sequence(5446, 8), ...sequence(5488, 111)]
            : sequence(5454, 34)
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1490, 948)
    await a.shortcut('market', 'r')
    if (!industrial && !salvage && !civic && !precision && !gases && !retorts) {
      await a.input('match', '驻防改装')
      await a.wait(() => document.querySelectorAll('.ct-lot').length === 34)
    }
    const seen = new Set()
    a.p.on('response', (response) => {
      const source = /\/art\/mill\/(5[45]\d\d|8[34567]\d\d)\.bin$/.exec(response.url())
      if (source && response.ok()) seen.add(+source[1])
    })
    for (const id of articles) {
      if (industrial || salvage || civic || precision || gases || retorts) await a.input('match', id)
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((i) => messages.workshop?.item === i, id)
      if (industrial) {
        await a.set('属性')
        const model = a.p.locator('[data-workcell="' + id + '"]')
        await model.waitFor()
        const caption = await model.innerText()
        assert.match(caption, /低安/)
        const page = await a.p.locator('.ct-read').innerText()
        assert.doesNotMatch(
          page,
          /NaN|undefined|capitalSaving|outsideLaw|shopCost|shopTime|shopMaterial|reactionTime/,
        )
        if (id === 5598) {
          assert.match(caption, /-7\.03%/)
          assert.match(caption, /-0\.37%/)
        }
        if (id === 5426) assert.match(caption, /禁止安装/)
        if ([5426, 5548, 5555, 5598].includes(id)) {
          await model.scrollIntoViewIfNeeded()
          await a.stable('profile' + id)
        }
      }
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
      const example = [
        5426, 5447, 5501, 5521, 5538, 5548, 5555, 5568, 5583, 5598, 5454, 5457, 5458, 5463, 5465, 5469, 5470,
        5479, 5487, 8341, 8342, 8356, 8360, 8361, 8363, 8375, 8383, 8385, 8388, 8389, 8393, 8394, 8395, 8397,
        8399, 8401, 8403, 8405, 8412, 8414, 8416, 8417, 8419, 8424, 8429, 8431, 8434, 8435, 8441, 8443, 8450,
        8454, 8455, 8457, 8460, 8463, 8464, 8465, 8469, 8473, 8476, 8481, 8484, 8488, 8494, 8499, 8511, 8514,
        8519, 8524, 8539, 8553, 8570, 8596, 8601, 8603, 8604, 8616, 8681, 8714,
      ].includes(id)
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
    assert.equal(seen.size, articles.length)
    assert.deepEqual(errors, [])
    console.log('PASS', articles.length, 'individual station casts in Chrome')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
