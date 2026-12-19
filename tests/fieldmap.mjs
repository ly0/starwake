import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { stars, portList } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { fieldMark } from '../web/minerals.js'
import { prospects } from '../tools/deposits.mjs'
import {
  arrivalName,
  arrivalType,
  orbitalSearch,
  stopAt,
  validArrival,
} from '../web/destination.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const amounts = [0, 0, 0, 0]
let min = Infinity,
  max = 0
for (const a of stars) {
  const prefix = '#' + a.id + ' '
  const choices = orbitalSearch(prefix + '矿带')
  assert.equal(choices.length, a.security < 0.5 ? 4 : 3)
  assert.deepEqual(a.belts, prospects(a))
  for (const [way, k] of a.belts) {
    const mark = fieldMark(a, way)
    const search = orbitalSearch(prefix + mark.addr)
    assert.equal(search.length, 1)
    assert.equal(search[0].id, a.id)
    assert.deepEqual(search[0].way, stopAt(way))
    assert.ok(!a.ways[way][5] && a.gates[0] > way)
    assert.equal(orbitalSearch(prefix + catalog.goods[k].name)[0].way.orbit, way)
    assert.ok(validArrival(a.id, stopAt(way)))
    assert.equal(arrivalType(a.id, stopAt(way)), '矿带')
    assert.ok(arrivalName(a.id, stopAt(way), catalog).includes(mark.name))
    amounts[k]++
    for (const p of [...a.gates, ...portList(a.id)]) {
      const d = leg(a.id, p, way).au
      min = Math.min(min, d)
      max = Math.max(max, d)
      assert.ok(d * 149597870.7 > (way === 2 ? 12000 : 100000))
    }
  }
  if (a.security >= 0.5) assert.deepEqual(orbitalSearch(prefix + '夜铱'), [])
}
assert.deepEqual(amounts, [4096, 4096, 4096, 1820])
console.log(
  'PASS mineral addresses',
  amounts,
  'min and max km',
  min * 149597870.7,
  max * 149597870.7,
)
await game(async (pilot, errors) => {
  const { p, wait, open, click, snapshot, close } = await pilot(1760, 990)
  const src = p.locator('.route-find input')
  const search = async (q, i) => {
    await src.fill(q)
    await src.press('Enter')
    await wait((i) => document.querySelector('.landing-select select')?.value === 'o' + i, i)
    console.log(q, await p.locator('.terminal-leg button').innerText())
  }
  await open('map')
  await src.fill('矿带')
  await wait(() => document.querySelectorAll('[data-route-id="0"][data-index]').length === 3)
  await p.waitForTimeout(650)
  await snapshot('field-search')
  await search('白鹿径 夜铱', 24)
  assert.match(await p.locator('.terminal-leg button').innerText(), /夜铱/)
  await p.waitForTimeout(590)
  await snapshot('field-route')
  await search('曙光 钛辉石', 14)
  assert.match(await p.locator('.terminal-leg button').innerText(), /1\.21 AU/)
  await click('.terminal-leg button')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '14')
  await p.waitForTimeout(750)
  await snapshot('field-planet')
  assert.match(await p.locator('.orbit-target').innerText(), /钛辉石/)
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  await close()
  await open('map')
  await search('钛辉石', 14)
  await click('.route-summary .btn')
  await wait(
    () => messages.scene.sector.orbit === 14 && messages.self.action === 'idle',
    null,
    24000,
  )
  await click('[data-filter=asteroid]')
  await wait(() => document.querySelectorAll('#rows .asteroid[data-select]').length === 12)
  await snapshot('field-delivery')
  assert.equal(await p.evaluate(() => !!messages.self.docked), false)
  assert.deepEqual(errors, [])
  console.log('PASS chart, local and off-world search, auto-flight and shared work volume')
})
