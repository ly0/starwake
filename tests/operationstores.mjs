// Three launchers share the initial two magazines. Only the first two
// channels can be filled. Bind to both the installed code and the real rack.
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { starter, pack } from '../web/fitdata.js'
import { activeCore, resupply } from '../web/resonators.js'
import { taskTools } from '../web/operationflight.js'

const hull = 4
const onHull = (x, zero = 0) => [zero, zero, zero, zero, x]
const fit = starter({ catalog }, hull)
fit.slots.fill(23, 0, 3)
const group = [1, 1, 1, 0, 0, 0, 0, 0]

export function magazinePilot(Credits) {
  return {
    Sector: 1, Docked: true, Credits,
    Career: {
      owned: 1 << hull, active: hull,
      equipment: { ships: onHull(pack(fit), ''), order: 1, paid: onHull(7), retailHeads: 4 },
    },
    Rack: {
      order: 3, owned: 4, head: onHull(2), loaded: onHull(8),
      groups: onHull(group, Array(8).fill(0)),
      side: onHull([0,8,0,0,0,0,0,0,0], Array(9).fill(0)),
    },
  }
}

export async function checkMagazines(pilot, index, short) {
  const { p, open, tab, wait, click, close, snapshot } = await pilot(1366, 768, index)
  const state = () => p.evaluate(() => {
    const m = messages.self, r = m.rack, f = m.class
    return [m.credits, r.order, r.loaded[f], r.side[f][1] & 255, r.side[f][2] & 255, r.stock?.[2] || 0]
  })
  const start = short ? 300 : 10000
  const before = [start, 3, 8, 8, 0, 0]
  assert.deepEqual(await state(), before)
  await open('ship')
  await tab('battery')
  await wait(() => document.querySelector('.res-stores'))
  assert.match(await p.innerText('.res-stores'), /齐射 0\/8/)
  assert.match(await p.innerText('.res-foot'), /高槽 3 空匣/)
  assert.match(await p.innerText('[data-flight="0"]'), /×3\s+0$/)
  await close()
  await p.keyboard.press('Shift+y')
  await wait(() => document.querySelector('.op-supply'))
  assert.match(await p.innerText('.op-supply'), /高槽 3 空匣 · 主组无法齐射/)
  const buy = '.op-supply [data-cmd="opSupply"]'
  assert.match(await p.innerText(buy), /420 CR/)
  assert.equal(await p.locator(buy).isDisabled(), short)
  if (short) {
    assert.match(await p.innerText('.op-supply'), /余额不足/)
    await click('[data-cmd=opLeave]')
    await wait(() => !messages.self.docked && document.querySelector('.op-supply')?.textContent.includes('返港补给'))
    assert.equal(await p.locator(buy).count(), 0)
    assert.deepEqual(await state(), before)
    return
  }
  for (const width of [320,390,1024,1366]) {
    await p.setViewportSize({width,height:768})
    if (!await p.locator(buy).isVisible()) await click('.op-item.on')
    await p.locator(buy).scrollIntoViewIfNeeded()
    await p.locator(buy).click({trial:true})
    assert(await p.locator('.op-supply').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  }
  await snapshot('sortie-stores')
  await click(buy)
  assert.match(await p.innerText('#checkBody'), /按槽位顺序.+420 CR/)
  await click('#checkAction [data-do=no]')
  await p.waitForTimeout(450)
  assert.deepEqual(await state(), before)
  await click(buy)
  await click('#checkAction [data-do=yes]')
  await wait(() => messages.self.rack.order === 4 && !document.querySelector('.op-supply'))
  const full = [start - 420, 4, 8, 8, 8, 0]
  assert.deepEqual(await state(), full)
  assert.match(await p.innerText('[data-flight="0"]'), /×3\s+8$/)
  await p.reload()
  await wait(() => messages.self?.rack && messages.brief)
  assert.deepEqual(await state(), full)
  await open('ship')
  await tab('battery')
  await wait(() => document.querySelector('.res-stores'))
  assert.match(await p.innerText('.res-stores'), /齐射 8\/8/)
  await close()
  console.log('PASS grouped magazines, one confirmed invoice, cancellation and reconnect')
}

// Different lead mount, temporarily staggered reload timers, offline side
// channel and a second loaded weapon type cannot produce the same answer.
{
  const { Rack: rack, Career: career } = magazinePilot(10000)
  const s = {
    features: { equipment:true, emitters:true }, self: { class:hull, docked:true, rack },
    catalog, brief: { career },
  }
  const v = { ...fit, slots: fit.slots.slice(), primary: 2 }
  const apply = () => { career.equipment.ships[hull] = pack(v) }
  apply()
  rack.side[hull] = [6,0,0,0,0,0,0,0,0]
  assert.deepEqual(activeCore(s).empty, [2])
  assert.equal(activeCore(s).loaded, 0)
  assert.equal(resupply(s)[0].packs, 2)
  rack.side[hull][2] = 9 << 8
  rack.loading = onHull(4)
  assert.equal(activeCore(s).loading, 9)
  assert.deepEqual(resupply(s), [])
  rack.loading = onHull(0)
  rack.side[hull][2] = 0
  rack.groups[hull] = [0,0,0,0,0,0,0,0]
  assert.equal(activeCore(s).loaded, 8)
  assert(!resupply(s)[0].primary)
  v.slots[2] |= 128
  apply()
  assert.deepEqual(resupply(s), [])
  rack.owned |= 1 << 3
  v.slots[3] = 24
  apply()
  const other = resupply(s)
  assert.equal(other.length, 1)
  assert.equal(other[0].id, 3)
  assert.equal(other[0].slots, '高槽 4')
  assert(!other[0].primary)
  rack.stock = [0,0,0,12]
  assert.deepEqual(resupply(s), [])
  rack.stock = []
  v.slots[3] = 0
  v.slots[2] = 23
  apply()
  rack.groups[hull] = group
  rack.side[hull][2] = 2
  assert.equal(activeCore(s).loaded, 2)
  assert.deepEqual(resupply(s), [])
  s.self.class = 0
  assert.deepEqual(resupply(s), [])
}

// Read the private contact matching this button, never another pending
// target's time. Display an approach without inventing a scan duration.
{
  const tracks = [{ id:'other', left:45, total:52 }, { id:'chosen', waiting:true }]
  const s = { self:{ sensors:{ tracks } } }
  const panel = small => taskTools(s,{id:2},{ id:'chosen', role:'wanted', act:'attack', e:{} },small)
  assert.match(panel(false),/接近中/)
  assert.doesNotMatch(panel(true),/op-scanning|9\.0 s/)
  tracks[1] = { id:'chosen', left:17, total:34 }
  for (const small of [false,true]) {
    assert.match(panel(small),/--op-scan:50\.0%/)
    assert.match(panel(small),/锁定剩余 3\.4 s/)
  }
  tracks[1].left = 0
  assert.match(panel(false),/解除锁定/)
  assert.doesNotMatch(panel(true),/op-scanning/)
  s.self.sensors.runs = ['other','chosen']
  s.primaryTarget = () => s.self.sensors.runs[0]
  assert.match(panel(true),/主组转火/)
  s.self.sensors.runs[0] = ''
  assert.match(panel(true),/主组攻击/)
  s.self.sensors.runs[0] = 'chosen'
  assert.match(panel(true),/停火/)
}
