// Two browsers, three additional real clients and two ports. Every contact
// transition here is delivered by the running simulation and decoded in the
// ordinary cockpit. No synthetic modification of packets or private data.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const touch = process.argv.includes('--touch')
const states = [
  { Docked: true },
  { X: 4, Y: -2, Z: 3 },
  { Docked: true, Law: { suspect: Math.floor(Date.now()/1000)+500 } },
  { Docked: true, Orbit: 18 },
  { Docked: true },
]
const pilotNames = ['霜亭','临风','陆离','暮山','岑青']
const pilotIds = states.map((_, i) => 'u0000000000051bd'+i)
const member = i => '#shade-panel [data-local-id="'+pilotIds[i]+'"]'
const row = i => '#rows [data-select="'+pilotIds[i]+'"]'
const guests = '#shade-panel [data-scope-local=guests]'
const here = '#shade-panel [data-scope-local=here]'
const all = '#shade-panel [data-scope-local=all]'
const local = '#shade-panel[open][data-mode=local]'

await game(async (pilot,errors,companion) => {
  const station = await pilot(...(touch ? [390,844] : [1540,912]),0)
  const space = await pilot(1340,810,1)
  const [guest,away,second] = await Promise.all([companion(2,'s1'),companion(3,'s2'),companion(4,'s3')])
  const open = async seat => {
    await seat.p.keyboard.press('Alt+i')
    await seat.p.locator(local).waitFor()
    await seat.wait(()=>document.querySelectorAll('#shade-panel [data-local-id]').length===5)
  }
  const {p,wait,snapshot} = station
  const click = sel => touch ? p.locator(sel).tap() : station.click(sel)
  const idsInView = () => messages.scene.entities.filter(e=>e.kind==='player').map(e=>e.id).sort()
  await space.wait(()=>messages.scene.local.length===5)
  await wait(()=>messages.scene.local.length===5)
  assert.deepEqual(await space.p.evaluate(idsInView),[pilotIds[1]])
  assert.deepEqual(await p.evaluate(idsInView),[0,1,2,4].map(i=>pilotIds[i]))
  await open(space)
  assert(!await space.p.locator(guests).isVisible())
  for (const i of [0,2,3,4]) {
    const entry = space.p.locator(member(i))
    assert.doesNotMatch(await entry.innerText(), /同站|在港|同场| km| m/)
    assert.equal(await entry.locator('[data-veil=select],[data-veil=guest]').count(),0)
    assert.equal(await space.p.locator(row(i)).count(),0)
  }
  assert.match(await space.p.locator(member(2)).innerText(), /嫌疑/)
  await space.snapshot('concourse-space')
  await open(station)
  await click(here)
  assert.equal(await p.locator('#shade-panel [data-local-id]').count(),1)
  assert.match(await p.locator(member(1)).innerText(),/同场/)
  await click(guests)
  assert.equal(await p.locator('#shade-panel [data-local-id]').count(),2)
  assert.match(await p.locator(member(2)).innerText(),/同站[\s\S]*陆离[\s\S]*嫌疑/)
  assert.equal(await p.locator(member(3)).count(),0)
  for (const w of touch?[320,360,390]:[1366,1540]) {
    await p.setViewportSize({width:w,height:touch?844:902})
    assert(await p.locator('.veil-filters').evaluate(el=>el.scrollWidth<=el.clientWidth+1 && [...el.children].every(e=>e.scrollWidth<=e.clientWidth+1)))
  }
  await snapshot('concourse-guests')
  const detail=p.locator('#local-reason')
  await click(member(2)+' [data-veil=reason]')
  assert.match(await detail.innerText(),/同站访客[\s\S]*停靠期间无法交战/)
  await snapshot('concourse-flags')
  await click(member(2)+' [data-veil=guest]')
  await p.locator('#dialog[open] #content .private-entry').waitFor()
  assert.match(await p.locator('#content').innerText(),/陆离/)
  await snapshot('concourse-profile')
  await station.close()
  await open(station)
  await click(guests)
  await click(member(2)+' [data-veil=reason]')
  assert(await detail.isVisible())
  guest.send('undock')
  await space.wait(id=>messages.scene.entities.some(e=>e.id===id && !e.docked),pilotIds[2])
  await space.wait(sel=>document.querySelector(sel)?.innerText.includes('同场'),member(2))
  await wait(()=>document.querySelectorAll('#shade-panel [data-local-id]').length===1)
  assert.equal(await p.locator(member(2)).count(),0)
  assert.match(await p.locator(member(4)).innerText(),/同站/)
  assert(await detail.isHidden())
  assert.equal(await detail.locator('[data-reason-text]').textContent(),'')
  await click(all)
  assert.match(await p.locator(member(2)).innerText(),/同场/)
  assert.match(await p.locator(member(2)).innerText(),/嫌疑/)
  assert.doesNotMatch(await p.locator(member(3)).innerText(),/同站|同场/)
  assert(!away.scene.entities.some(e=>pilotIds.slice(0,3).includes(e.id)))
  assert(second.scene.entities.find(e=>e.id===pilotIds[0])?.docked)
  guest.send('dock')
  await space.wait(id=>!messages.scene.entities.some(e=>e.id===id),pilotIds[2],32000)
  await space.wait(sel=>!document.querySelector(sel)?.innerText.includes('同场'),member(2))
  await wait(sel=>document.querySelector(sel)?.innerText.includes('同站'),member(2))
  await space.p.locator(row(2)).waitFor({state:'detached'})
  assert.match(await space.p.locator(member(2)).innerText(),/嫌疑/)
  assert.deepEqual(errors,[])
  console.log('PASS guest directory, two ports, outside opacity, re-entry, profiles, S1/S2/S3',touch)
},{states,pilotNames,pilotIds,touch,gpu:!!process.env.SW_WATCH_RENDER})
