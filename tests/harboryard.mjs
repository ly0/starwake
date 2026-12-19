import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

// The actual XL casting, the pilot and the work boats share one local
// coordinate system. Only the synthetic owner starts in the test fixture.
const data = await chartworld('sunforge')
for (const pilot of data.states) pilot.Law = {}
const port = Object.values(data.universe.yards).find(x => x.title === '白鹿天垒')
const key = 'yard-' + port.id.toString(16)
assert.equal(port.way, data.states[0].Orbit)
await game(async (pilot, errors) => {
  const {p, wait, click, snapshot} = await pilot(1540, 910, 0)
  const rows = '#rows [data-scope=port]'
  const contact = id => '#rows [data-select="' + id + '"]'
  await wait(id => messages.scene.entities.some(v=>v.id===id) && document.querySelector('#rows [data-scope=port]'),key)
  const boats = await p.evaluate(id => messages.scene.entities.filter(e => e.kind==='trader' && e.variant===5 && e.target===id), key)
  assert(boats.length >= 13 && boats.length <= 18)
  assert.equal(new Set(boats.map(e=>e.badge)).size,6)
  assert.equal(new Set(boats.map(e=>e.class)).size,5)
  for (const e of boats) {
    assert(e.hp > 0 && e.shield > 0 && e.rimM && e.face)
    assert(Math.max(Math.abs(e.x),Math.abs(e.y),Math.abs(e.z || 0)) <= 192)
  }
  const anchor = await p.evaluate(() => {
    const self=messages.scene.entities.find(e=>e.id===messages.self.id)
    return [self.x,self.y,self.z||0]
  })
  const km = e=> Math.hypot(e.x-anchor[0], e.y-anchor[1], (e.z||0)-anchor[2])
  const near = boats.sort((a,b)=>km(a)-km(b))[0]
  console.log('XL dispatch', {host:port.title, berths:6, workers:boats.length, nearest:km(near), contact:near.name})
  await click(contact(key))
  await p.keyboard.press('v')
  await wait(() => document.querySelector('#world').dataset.casting)
  await p.waitForTimeout(1600)
  await snapshot('workers-citadel')
  await click(rows)
  const find = await p.evaluate(() => messages.scene.entities.filter(e=>e.kind==='trader' && e.variant===5 && e.class===10 && e.action==='move'))
  const boat = find.sort((a,b)=>km(a)-km(b))[0] || near
  await p.locator(contact(boat.id)).click({button:'right'})
  assert.match(await p.locator('#context').innerText(),/白鹿天垒.*号泊位/)
  await p.keyboard.press('Escape')
  await click(contact(boat.id))
  await p.keyboard.press('v')
  await wait(id=> document.querySelector('#markers .selected[data-entity="' + id + '"]'), boat.id)
  await p.waitForTimeout(1800)
  await snapshot('workers-yard-focus')
  assert(await p.locator('#subject').getAttribute('title').then(s=>s.includes('白鹿天垒')))
  assert.deepEqual(errors,[])
  console.log('PASS real XL port contacts, server positions, focus on freighter, berth identification')
},data)
