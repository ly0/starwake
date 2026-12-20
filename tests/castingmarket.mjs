import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unpackCasting } from '../web/partsweep.js'

const equipment = [
  5351, 5352, 5354, 5355, 5356, 5357, 5358, 5359, 5360, 5361, 5362, 5366, 5367, 5399, 7619, 7629,
]
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1490, 948)
    await a.shortcut('market', 'r')
    const seen = new Set()
    a.p.on('response', (r) => {
      const match = /\/art\/mill\/(\d+)\.bin$/.exec(r.url())
      if (match && r.ok()) seen.add(+match[1])
    })
    for (const id of equipment) {
      const buf = await readFile(new URL('../web/art/mill/' + id + '.bin', import.meta.url))
      const { parts } = unpackCasting(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        id + 10000,
      )
      await a.input('match', id)
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((k) => messages.workshop?.item === k, id)
      await a.hit('inspectArt')
      await a.wait(
        (k) =>
          +document.querySelector('.ct-casting')?.dataset.equipment === k + 10000 &&
          document.querySelector('.ct-casting canvas') &&
          document.querySelector('.ct-inspect').textContent.includes('拆分组件'),
        id,
      )
      const buttons = a.p.locator('.ct-inspect .ct-segments .btn')
      assert.deepEqual(await buttons.allTextContents(), ['整机', ...parts.map((p) => p.role)])
      const shot = [5352, 5358, 5360, 5366, 5399, 7619].includes(id)
      if (shot) {
        await a.p.waitForTimeout(450)
        await a.stable('whole' + id)
      }
      await a.set('拆分组件')
      await a.wait(() => document.querySelector('.ct-casting')?.dataset.explode === '1')
      if (shot) {
        await a.p.waitForTimeout(725)
        await a.stable('open' + id)
      }
      await buttons.last().click()
      await a.set('单独显示')
      await a.wait(
        (k) =>
          document.querySelector('.ct-casting')?.dataset.solo === '1' &&
          document.querySelector('.ct-casting')?.dataset.role === k,
        parts.at(-1).role,
      )
      if (shot) await a.stable('solo' + id)
      for (let n = 1; n <= parts.length; n++) {
        await buttons.nth(n).click()
        await a.wait((k) => document.querySelector('.ct-casting')?.dataset.role === k, parts[n - 1].role)
      }
      assert.ok(seen.has(id), 'missing ' + id)
      await a.set('返回商品')
      console.log('checked', id, parts.length)
    }
    assert.deepEqual(errors, [])
    console.log('PASS', equipment.length, 'Chrome market inspections')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
