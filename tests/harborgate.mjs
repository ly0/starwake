// Follow one gate service boat all the way back. The relaunch uses
// the same call sign but must never inherit our sensor or weapon order.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const prepare = p => p.addInitScript(() => {
  window.sorties = []
  window.testOnSnapshot = scene => {
    if (scene.type !== 'scene') return
    const ships = scene.entities.filter(e => e.variant===5 && e.kind==='trader')
    sorties.push({ frame:scene.frame, ships })
    if (sorties.length > 320) sorties.shift()
  }
})
await game(async (pilot, errors) => {
  const {p, wait, click, snapshot} = await pilot(1450, 860, 0)
  await wait(() => sorties[0]?.ships.length && document.querySelector('#rows [data-scope=port]'))
  const gate = await p.evaluate(() => messages.scene.entities.find(e=>e.kind==='gate'))
  const initial = await p.evaluate(() => sorties[0].ships)
  assert.equal(initial.length,4)
  assert(initial.every(e => e.target === gate.id && (e.class===17 || e.class===9)))
  const target = await p.evaluate(() => sorties.at(-1).ships.find(e=>e.action==='move' && e.class===17))
  assert(target)
  const id = target.id
  const at = '[data-select="' + id + '"]'
  await click('#rows [data-scope=port]')
  await click('#rows '+at)
  await p.keyboard.press('l')
  await p.keyboard.press('v')
  await wait(id=>document.querySelector('#locks [data-locked="' + id + '"]'),id)
  await snapshot('workers-gate-service')
  await wait(id=>sorties.at(-1).ships.some(e=>e.id===id && e.action==='dock'),id,35000)
  await snapshot('workers-gate-inbound')
  await wait(id=>!sorties.at(-1).ships.some(e=>e.id===id),id,30000)
  await wait(id=>!document.querySelector('[data-entity="' + id + '"], #locks [data-contact="' + id + '"], #rows [data-select="' + id + '"]'),id)
  await wait(name=>sorties.at(-1).ships.some(e=>e.name===name),target.name,23000)
  const next = await p.evaluate(name=>sorties.at(-1).ships.find(e=>e.name===name),target.name)
  assert(next && next.id!==id && next.badge===target.badge && next.action==='move')
  const stages = await p.evaluate(id=>sorties.map(frame=>frame.ships.find(v=>v.id===id)?.action).filter(Boolean),id)
  assert.deepEqual([...new Set(stages)],['move','hold','dock'])
  assert.equal(await p.locator('#locks [data-contact]').count(),0)
  await snapshot('workers-gate-new')
  assert.deepEqual(errors,[])
  console.log('PASS gate service, work stop, inbound, automatic lock release, new departure', target.name, id, next.id)
},{states:[{Sector:0,Orbit:34,X:-3.12,Y:4.16}],prepare})
