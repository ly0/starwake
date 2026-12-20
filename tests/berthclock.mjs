// Two real, independent orders. The station and citadel must both receive
// the phase durations from the owner packet, even with animation off.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const fleet = await chartworld('citadelmenu')
fleet.prepare = p => p.addInitScript(() => {
  localStorage.swPortFilm = 'false'
  window.actualReceipt = null
  window.testOnSnapshot = m => {
    const q = (m.owner || m).dockEntry
    if (q && !window.actualReceipt) window.actualReceipt = q
  }
})
async function arrive({ p, click, wait, snapshot }, citadel) {
  await wait(() => messages.self.docked && messages.brief.citadels?.some(v => v.name === '鹭岛'))
  const id = await p.evaluate(() => messages.brief.citadels.find(x => x.name === '鹭岛').id)
  await p.keyboard.press('d')
  await wait(() => !messages.self.docked && document.querySelector('#rows [data-hop^=citadel-]'))
  if (citadel) {
    await p.locator('#rows [data-hop="citadel-' + id + '"]').click({button:'right'})
    await click('#context:not([hidden]) [data-flyto=depart]')
  } else {
    await click('#tabs [data-filter=system]')
    await click('#directory-tabs [data-directory="1"]')
    await click('#rows [data-address="5"]')
    await click('#commands [data-flyto=depart]')
  }
  await wait(() => messages.self.action === 'cross' && messages.self.inbound?.dock,null,38000)
  const leg = await p.evaluate(() => messages.self.inbound)
  await wait(() => messages.self.docked && document.querySelector('[data-act=bay-memo]'), null, leg.ticks * 200 + 56000)
  const q = await p.evaluate(() => actualReceipt)
  assert(q?.automatic && !!q.citadel === citadel && q.alignTicks > 0 && q.ticks > 0)
  assert.equal(q.warpTicks, leg.ticks)
  assert.equal(q.gap,leg.gap)
  await click('[data-act=bay-memo]')
  const seconds = n => (n/5).toFixed(1)+' s'
  const expected = [q.alignTicks,q.warpTicks,q.ticks]
  const title = citadel ? 'citadel' : 'station'
  for (const [width,height] of [[1560,960],[1080,660],[760,592],[390,844],[360,670],[320,600]]) {
    await p.setViewportSize({width,height})
    await p.waitForTimeout(130)
    const clock = p.locator('#services .dock-clock')
    await clock.scrollIntoViewIfNeeded()
    const view = await clock.evaluate(root => {
      const columns = [...root.querySelectorAll('li b')]
      const box = root.getBoundingClientRect()
      return {
        total: root.querySelector('header b').textContent,
        entries: columns.map(e=>e.textContent),
        widths: columns.map(e=>[e.clientWidth,e.scrollWidth]),
        clipped: columns.some(e=>e.scrollWidth>e.clientWidth+1 || e.getBoundingClientRect().height===0) ||
          box.left<0 || box.right>innerWidth || box.top<0 || box.bottom>innerHeight || box.width<158,
      }
    })
    assert.equal(view.total,seconds(expected.reduce((a,b)=>a+b)))
    assert.deepEqual(view.entries,expected.map(seconds))
    assert.equal(view.clipped,false,JSON.stringify([title,width,height,view]))
    if ([1560,390].includes(width)) await snapshot('receipt-'+title+'-'+width)
  }
  assert.equal(await p.locator('[data-act=bay-replay]').count(),1)
  await p.setViewportSize({width:1220,height:800})
  await click('[data-act=bay-memo]')
  assert.equal(await p.locator('.dock-clock').count(),0)
  // D becomes available after the flight receipt and the separate handoff.
  await wait(()=>!messages.self.portClock?.hold && document.querySelector('#services [data-act=undock]:enabled'))
  await p.keyboard.press('d')
  await wait(()=>!messages.self.docked)
  assert.equal(await p.locator('.dock-memo').count(),0)
  console.log('PASS',title,expected.map(seconds),'six window sizes, one owner-only receipt')
}
await game(async(pilot, errors)=>{
  const clients = await Promise.all([pilot(1470,924,0),pilot(1440,850,1)])
  await Promise.all(clients.map((c,i)=>arrive(c,i===0)))
  assert.deepEqual(errors,[])
},fleet)
