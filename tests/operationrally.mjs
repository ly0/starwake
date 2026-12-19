// Two users, two genuine separate sessions and no privileged console.
import assert from 'node:assert/strict'
import {game} from './harness.mjs'
import {stars} from '../web/galaxy.js'

const base=1
const other=stars[base].links[0]
const gpu=!process.argv.includes('--flat')
const settings={states:[base,other].map(Sector=>({Sector,Docked:true,Credits:1e6})),gpu,serverBinary:process.env.SW_SYSTEM_SERVER}
const confirm=async(u,yes=true)=>{
  await u.wait(()=>document.querySelector('[role=alertdialog] #checkBody')?.textContent.includes('残骸'))
  await u.click('[role=alertdialog] [data-do='+(yes?'yes':'no')+']')
}
const order=(u,key)=>u.click('[data-cmd=rallySend][data-meta*="'+key+'"]')
const role=(u,id)=>u.p.locator('.or-intro [data-cmd=rallySelect]').nth(id-1).click()
const state=u=>u.p.evaluate(()=>messages.rally)
const resize=async(u,width)=>{
  await u.p.setViewportSize({width,height:width<670?821:949})
  await u.p.waitForTimeout(125)
  const clipped=await u.p.evaluate(()=>[...document.querySelectorAll('.or-lobby,.or-flex,.or-cards,.or-act,.or-call,.or-card,.or-picker')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]))
  assert.deepEqual(clipped,[])
}
await game(async(pilot,errors)=>{
  const a=await pilot(1552,992,0),b=await pilot(1390,890,1)
  await a.p.keyboard.press('Shift+y')
  await a.wait(()=>messages.operations?.rows&&document.querySelector('.op-group'))
  await a.click('.op-group[data-meta*="rescue"]')
  await a.click('.op-item[data-meta*="12"]')
  await a.click('.or-find')
  await a.wait(()=>messages.rally&&document.querySelector('.or-lobby'))
  assert.equal((await state(a)).records.length,0)
  await a.click('.op-wide-title [data-cmd=rallyToggle]')
  await a.click('.or-plan')
  await a.click('.or-picker [data-meta*="12"]')
  await a.p.locator('.or-draft [data-cmd=rallySelect]').nth(1).click()
  await a.snapshot('post')
  for(const x of [825,390,320,1500]) await resize(a,x)
  await order(a,'post')
  await confirm(a,false)
  assert.equal(await a.p.evaluate(()=>messages.fleet?.code||''),'')
  await order(a,'post')
  await confirm(a)
  await a.wait(()=>messages.fleet?.members?.length===1&&messages.rally?.records?.[0]?.mine&&document.querySelector('.or-card.aboard'))
  const live=(await state(a)).records[0]
  assert.equal(live.plan,12)
  assert.equal(live.need,2)
  assert.equal(live.role,1)
  await b.p.keyboard.press('f')
  await b.wait(()=>document.querySelector('#fleetName'))
  await b.p.getByText('作战行动 · 寻找舰队',{exact:true}).click()
  await b.wait(()=>messages.rally?.records?.length===1&&document.querySelector('.or-card'))
  const copy=(await state(b)).records[0]
  assert.equal(copy.id,live.id)
  assert.equal(copy.jumps,1)
  assert.equal(copy.star,base)
  assert(!['code','members','orbit','role'].some(k=>Object.hasOwn(copy,k)))
  await role(b,2)
  await b.snapshot('watch')
  await order(b,'join')
  await confirm(b,false)
  assert.equal(await b.p.evaluate(()=>messages.fleet?.code||''),'')
  await order(b,'join')
  await confirm(b)
  await b.wait(()=>messages.fleet?.members?.length===2 && messages.rally?.records?.[0]?.role===2&&document.querySelector('.or-card.aboard'))
  await a.wait(()=>messages.fleet.members.length===2)
  assert.equal(await a.p.evaluate(()=>messages.fleet.code),await b.p.evaluate(()=>messages.fleet.code))
  await role(b,3)
  await order(b,'role')
  await b.wait(()=>messages.rally?.records?.[0]?.role===3)
  await a.click('[data-cmd="rallyRefresh"]')
  await a.wait(()=>messages.rally?.records?.[0]?.roles?.[2]===1)
  assert.equal((await state(a)).records[0].roles[1],0)
  await a.snapshot('crew')
  for(const x of [975,671,390,320,1400]){
    await resize(b,x)
    if(x===390) await b.snapshot('mobile')
  }
  await b.p.locator('.or-card [data-go=map]').click()
  await b.wait(()=>document.querySelector('#dialog[data-page="map"][data-tab="planner"]'))
  await order(a,'close')
  await a.wait(()=>!messages.rally?.records?.length&&document.querySelector('.or-lobby'))
  assert.equal(await a.p.evaluate(()=>messages.fleet.members.length),2)
  assert.equal(await a.p.locator('.or-cards [data-cmd=rallySend]').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS two Chrome pilots, one jump away, no code broadcast, cancel, publish, join, change duty, navigate and withdraw with two members')
},settings)
