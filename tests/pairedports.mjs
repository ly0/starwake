// Verify physical scale independently of the labels and the player's camera.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { structure } from '../web/dimensions.js'
import { pairedProjection } from '../web/yardlens.js'
import { stars, portList } from '../web/galaxy.js'
import { stationRadii } from '../web/stationgauge.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const all = new Map()
for (const sector of stars) {
  for (const way of portList(sector.id).concat(sector.gates)) {
    const m = structure(sector.id, way, catalog)
    if (!all.has(m.key)) all.set(m.key, m)
  }
  if (all.size === stationRadii.length + 3) break
}
assert.equal(all.size, stationRadii.length + 3)
let frames = 0
for (const left of all.values()) for (const right of all.values()) {
  for (const [w,h] of [[1390,930],[790,455],[366,530],[305,206]]) {
    const state = {yaw:left.yaw+.3, tilt:1.15, guides:true, zoom:1, panX:0, panY:0}
    const pair = pairedProjection(left, right, state, w, h)
    for (const item of pair.stations) {
      const rx = pair.k * item.box.width / 2
      const ry = pair.k * item.box.height / 2
      assert(rx > 0 && ry > 0)
      assert(item.x - rx >= item.left && item.x + rx <= item.left + pair.width)
      assert(item.y - ry >= item.top && item.y + ry <= item.top + pair.height)
      if (left.key === right.key) assert(Math.abs(item.box.width - pair.stations[0].box.width) < 1e-6)
    }
    for (let axis = 0; axis < 4; axis++) {
      const other = pairedProjection(left, right, {...state, yaw:axis+.21, tilt:axis, zoom:1.5}, w, h)
      assert(Math.abs(other.k - 1.5 * pair.k) < 1e-8)
    }
    frames++
  }
}
console.log('PASS common scale, both viewports and rotation',frames)
const run = async (pilot, errors) => {
  const {p, wait, click, snapshot} = await pilot(1680, 990, 0)
  await click('#services [data-act=inspectPort]')
  const viewer = p.locator('.yardview')
  const read = k => click('.yardview [data-read="' + k + '"]')
  const board = viewer.locator('canvas')
  const check = async (primary, peer, label) => {
    await wait(([a,b]) => {
      const e = document.querySelector('.yardview')
      return e?.dataset.site === a && e?.dataset.peer === b &&
        Number(e.querySelector('canvas')?.dataset.peerWidth) > 0
    }, [primary,peer])
    await p.mouse.move(0,0)
    await p.waitForTimeout(350)
    const stats = await board.evaluate(e => ({...e.dataset}))
    const detail = await viewer.locator('.yard-choice').innerText()
    assert(!detail.includes('NaN'))
    assert.match(detail, /相差 .* m/)
    assert.match(detail, /B 投影宽 × 高/)
    const overflow = await viewer.evaluate(el => [...el.querySelectorAll('header,.yard-choice,.yard-side,.yard-tools')].filter(x => x.scrollWidth > x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth]))
    assert.deepEqual(overflow, [])
    if (label) await snapshot('wharves-'+label)
    return stats
  }
  await read('along')
  const initial = await check('port0', 'port13', 'dawn')
  assert.match(await viewer.locator('.yard-choice').innerText(), /1\.65 倍/)
  await read('plus')
  const zoom = await check('port0', 'port13')
  assert(Math.abs(+zoom.scale - 1.32 * initial.scale) < 0.001)
  await read('plan')
  await viewer.locator('.yard-choice select').selectOption('12')
  await check('port0', 'port16', 'plan')
  await viewer.locator('.yard-choice select').selectOption('34')
  await check('port0', 'gate0', 'gate')
  await click('.yard-neighbours [data-way="20"]')
  await check('port17', 'gate0')
  await read('back')
  await check('port0', 'gate0')
  await viewer.locator('.yard-choice select').selectOption('6')
  for (const [width,height] of [[1040,720],[782,471],[440,966],[320,650]]) {
    await p.setViewportSize({width,height})
    await check('port0', 'port13', 'width'+width)
  }
  await board.focus()
  await p.keyboard.press('b')
  await wait(() => !document.querySelector('.yardview').dataset.peer &&
    !document.querySelector('.yardview canvas').dataset.peerWidth)
  await read('close')
  assert(await p.evaluate(() => messages.self.docked && messages.scene.sector.id===0))
  assert.deepEqual(errors, [])
  await p.close()
}
await game(run, {states:[{Sector:0,Orbit:0,Docked:true}],serverBinary:process.env.SW_SYSTEM_SERVER})
console.log('PASS common-scale inspection, reference changes, zoom, back and narrow views')
