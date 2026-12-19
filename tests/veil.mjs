// Real browser, disposable pilots and the real server clock. No mock
// scene injection or CSS fixture. The passive run lasts one full minute.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'

const mobile = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const expire = process.argv.includes('--expire')
const calm = process.argv.includes('--calm')
const source = 0
const target = mobile ? 64 : flat ? 1 : 16
const departure = gateWay(source,target)
const arrival = gateWay(target,source)
const gate = gateKey(target,source)
const ids = ['u000000000003d20a','u000000000003d20b','u000000000003d20c']
const names = ['玦光','轻舟','孤岛']
const states = [
  {Sector:source, Orbit:departure,X:-4.1,Y:10.4,Career:{owned:254,chapter:3,active:mobile?7:0}},
  {Sector:target, Orbit:arrival,X:-3.17,Y:4.12,Z:2.2},
  {Sector:target, X:2, Y:3},
]
const display = mobile ? [390,844] : [1664,960]
const closed = ()=>!document.querySelector('#shade-panel').open
const ready = ()=>messages.scene?.reception?.[messages.self?.id] > 0
const outside = ()=>!messages.scene?.reception?.[messages.self?.id]
const trigger = '#veil-open'
const dialog = '#shade-panel'
const op = value=>`${dialog} [data-veil="${value}"]`

await game(async(pilot,errors,companion)=>{
  const peer=await companion(1,flat?'s1':'s3')
  const port=await companion(2,'s2')
  const me=await pilot(...display,0)
  const {p,wait,snapshot}=me
  const click=selector=>mobile?p.locator(selector).first().tap():me.click(selector)
  const key=which=>p.keyboard.press(which)
  const local=()=>p.evaluate(()=>messages.scene.local)
  const shot=async(tag,ms=0)=>{
    if(ms)await p.waitForTimeout(ms)
    await snapshot('veil-'+tag)
  }
  const room=async(selector)=>{
    const panel=p.locator(selector)
    await panel.waitFor({state:'visible'})
    const q=await panel.evaluate(x=>{
      const r=x.getBoundingClientRect()
      return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom,x.clientWidth-x.scrollWidth]
    })
    assert(q.every(x=>x>=-1), selector+' clip '+q)
  }
  const trace=[]
  peer.onSnapshot=msg=>{
    if(msg.type!=='scene')return
    const present=msg.local?.some(x=>x.id===ids[0])
    const shown=msg.entities.some(x=>x.id===ids[0])
    const empty=!msg.pulses?.some(x=>x.ship===ids[0]) && !msg.reception?.[ids[0]]
    if(!empty || shown && !present)errors.push('unexpected owner data')
    if(present)trace.push({frame:msg.frame,present,shown})
  }
  const allKnown=async(shown)=>{
    for(let i=0; i<100; i++){
      if (peer.scene.local?.length===3 && port.scene.local?.length===3 &&
          peer.scene.entities.some(e=>e.id===ids[0])===shown) break
      await p.waitForTimeout(35)
    }
    assert.equal(peer.scene.local?.length,3)
    assert.deepEqual(port.scene.local,await local())
    assert(!port.scene.entities.some(x=>x.id===ids[0]))
    assert.equal(peer.scene.entities.some(x=>x.id===ids[0]),shown)
  }
  if(await p.locator('#overview.collapsed').isVisible())await click('[data-act="collapseList"]')
  await click(`#rows [data-select="${gateKey(source,target)}"]`)
  await p.mouse.move(3,2)
  await key('d')
  await wait(ready)
  const entered=await p.evaluate(()=>[messages.scene.frame,messages.scene.sampled,messages.self.gateWait,messages.scene.reception[messages.self.id]])
  assert(entered[2]>0 && entered[2]<=50)
  assert(entered[3]>245 && entered[3]<=300)
  assert.equal(entered[3]-entered[2],250)
  await allKnown(false)
  await room(trigger)
  const owner=await p.evaluate(()=>{
    const {scene,self}=messages
    return {velocity:self.speed, gap:window.testGap(scene.entities.find(x=>x.kind==='gate'),scene.entities.find(x=>x.id===self.id)), orbit:scene.sector.orbit}
  })
  assert(Math.abs(owner.gap-12)<.000002 && owner.velocity===0 && owner.orbit===arrival)
  if(!flat)await wait(()=>document.querySelector('#world').dataset.gateVeil==='hidden')
  if (mobile) {
    const strip=p.locator('#tray-security')
    await room('#tray-security')
    assert.match(await strip.innerText(), /0\.2 低安/)
    assert.match(await strip.innerText(), /烬海/)
    assert.match(await strip.innerText(), /无联防响应/)
  }
  await shot('arrival',480)
  if (mobile) {
    const strip=p.locator('#tray-security')
    assert.match(await strip.getAttribute('aria-label'), /交战规约/)
    await strip.tap()
    await p.locator('.res-law').waitFor({state:'visible'})
    assert.match(await p.locator('.jr-check').innerText(),/本地 0.2/)
    assert.match(await p.locator('.jr-legend').filter({hasText:'哨卫'}).innerText(),/哨卫/)
    await shot('rules',240)
    await key('Escape')
    await wait(()=>!document.querySelector('#dialog').open)
    await wait(ready)
    await allKnown(false)
    await click('[data-act=collapseList]')
    await p.locator('#overview.collapsed').waitFor()
    await room(trigger)
  }
  await shot('ship',1750)
  await click(trigger)
  await room(dialog)
  assert.match(await p.locator(dialog).innerText(), /呼号和临时违法标记仍然可见/)
  await shot('clock',160)
  await click(op('ask'))
  await room(dialog)
  assert.equal(await p.locator(op('cancel')).evaluate(e=>e===document.activeElement),true)
  await click(op('cancel'))
  await click(op('local'))
  await room(dialog)
  assert.equal(await p.locator('.veil-member').count(),3)
  assert.match(await p.locator('.veil-member').first().innerText(),/隐匿中/)
  await shot('roster',140)
  await key('Escape')
  await wait(closed)
  if(expire){
    await click(trigger)
    await click(op('sweep'))
    await p.locator('#longwave[open]').waitFor()
    await key('Escape')
    await wait(()=>!document.querySelector('#longwave').open)
    await wait(()=>!messages.self.gateWait)
    await wait(ready)
    await click(trigger)
    await wait(()=>document.querySelector('#shade-panel [data-gate-status]')?.textContent==='已放行')
    await shot('released')
    await key('Escape')
    await wait(closed)
    const prior=await p.evaluate(()=>messages.scene.reception[messages.self.id])
    await p.reload()
    await wait(ready)
    await wait(()=>messages.self && messages.scene.sector.id!==0)
    const later=await p.evaluate(()=>messages.scene.reception[messages.self.id])
    assert(later<=prior && later>0 && later<250)
    await allKnown(false)
    await click(trigger)
    await wait(()=>messages.scene?.reception?.[messages.self.id]<=24,null,62000)
    await shot('final-seconds')
    await wait(outside)
    const duration=await p.evaluate(()=>[messages.scene.frame,messages.scene.sampled])
    const seconds=(duration[1]-entered[1])/1000
    assert(seconds>56 && seconds<62,seconds)
    assert(duration[0]-entered[0]>=275)
    await wait(closed)
    console.log('reception elapsed',seconds,'s',duration[0]-entered[0],'frames')
  } else {
    if(!mobile && !flat) {
      await key('Alt+i')
      await room(dialog)
      await click(op('chat'))
      await wait(()=>document.activeElement===document.querySelector('#say input'))
      await p.keyboard.type('0-16')
      await key('Enter')
      await wait(()=>document.querySelector('#messages').innerText.includes('0-16'))
      await key('Escape')
      await wait(ready)
    }
    await click(trigger)
    await click(op('ask'))
    await shot('confirm')
    await click(op('reveal'))
    await wait(outside)
    await wait(closed)
    if(!calm && !flat){
      await wait(()=>document.querySelector('#world').dataset.gateVeil==='revealing',null,1800)
      await shot('reveal',235)
    }
    if(await p.evaluate(()=>messages.self.gateWait>2)){
      await room('#veil-handoff')
      await shot('handoff')
      await wait(()=>!messages.self.gateWait)
    }
  }
  await allKnown(true)
  assert(trace.some(x=>!x.shown) && trace.at(-1).shown)
  assert(!trace.slice(trace.findIndex(x=>x.shown)).some(x=>!x.shown))
  assert.equal(await p.locator(trigger).count(),0)
  assert.equal(await p.evaluate(()=>messages.self.speed),0)
  const item=peer.scene.entities.find(e=>e.id===ids[0])
  assert(Math.abs(Math.hypot(item.x+7.8,item.y-10.4,item.z||0)-12-peer.scene.entities.find(e=>e.id===gate).rimM/1000)<.01)
  await shot('unmasked',1080)
  if(!flat) {
    const result=await p.evaluate(()=>{
      const c=document.querySelector('#world')
      return [!!c.dataset.gateVeil,c.getContext('webgl2').getError()]
    })
    assert.deepEqual(result,[false,0])
  }
  assert.deepEqual(errors,[])
  console.log('PASS separation, list, protection, handoff, visibility', {expire,flat,calm,mobile,owner,entered,seen:trace.length})
},{states,pilotIds:ids,pilotNames:names,gpu:!flat,touch:mobile,prepare:async p=>{
  if(calm)await p.emulateMedia({reducedMotion:'reduce'})
}})
