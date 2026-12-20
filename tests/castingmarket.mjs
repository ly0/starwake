import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unpackCasting } from '../web/partsweep.js'

import catalog from '../internal/sim/territory.json' with { type: 'json' }
const flights = process.argv.includes('--fighters')
const crew = catalog.articles.filter((a) => a.branch === 'fighter')
const equipment = flights
  ? crew.map((a) => a.id)
  : [5351, 5352, 5354, 5355, 5356, 5357, 5358, 5359, 5360, 5361, 5362, 5366, 5367, 5399, 7619, 7629]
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
      const key = catalog.articles[id - 5000].art
      const buf = await readFile(new URL('../web/art/mill/' + key + '.bin', import.meta.url))
      const { parts } = unpackCasting(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        key + 10000,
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
        key,
      )
      const buttons = a.p.locator('.ct-inspect .ct-segments .btn')
      assert.deepEqual(await buttons.allTextContents(), ['整机', ...parts.map((p) => p.role)])
      const shot = [5352, 5358, 5360, 5366, 5399, 7619, 6713, 6721, 6722, 6755, 6758, 6794].includes(id)
      if (shot) {
        await a.p.waitForTimeout(450)
        await a.stable('whole' + id)
      }
      if (flights) {
        const { stats } = catalog.articles[id - 5000]
        await a.set('编队预览')
        await a.wait((n) => +document.querySelector('.ct-casting')?.dataset.flying === n, stats.count)
        if (shot) await a.stable('wings' + id)
        await a.set('减少一架')
        await a.wait((n) => +document.querySelector('.ct-casting')?.dataset.flying === n - 1, stats.count)
        await a.set('查看单机')
        await a.wait(() => !document.querySelector('.ct-casting')?.dataset.flying)
      } else {
        assert.equal(await a.p.locator('.ct-switchwing').count(), 0)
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
      assert.ok(seen.has(key), 'missing ' + key)
      await a.set('返回商品')
      console.log('checked', id, parts.length)
    }
    assert.deepEqual(errors, [])
    console.log('PASS', equipment.length, 'Chrome market inspections')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
