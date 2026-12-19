// Two Chrome sessions on an isolated server. Exercise the station board,
// private fleet offers, planner destination, navigation tabs and small layouts.
import assert from 'node:assert/strict'
import {game} from './harness.mjs'
import {magazinePilot, checkMagazines} from './operationstores.mjs'
import {stars} from '../web/galaxy.js'
import {route} from '../web/graph.js'

const home=1, other=stars[home].links[0]
const gpu=!process.argv.includes('--flat')
const settings={states:[home,other].map(Sector=>({Sector,Docked:true,Credits:1e6})),gpu,serverBinary:process.env.SW_SYSTEM_SERVER}
settings.states.push(magazinePilot(10000),magazinePilot(300))
const open=async u=>{
  if(!await u.p.locator('.op-center').isVisible())await u.p.keyboard.press('Shift+y')
  await u.wait(()=>messages.operations?.rows&&document.querySelector('.op-group'))
}
const menu=async(u,section)=>{
  await u.click('.op-group[data-meta*="'+section+'"]')
  await u.wait(k=>document.querySelector('.op-group.on')?.dataset.meta.includes(k),section)
}
async function squad(u,n){
  await u.p.keyboard.press('f')
  await u.p.fill('#fleetName','曙色接应')
  await u.p.locator('#fleetName').press('Enter')
  await u.wait(n=>messages.fleet?.members?.length===n,n)
  await u.close()
}
async function check(u,k,page,tab,title){
  await open(u)
  await menu(u,'survey')
  const a=u.p.locator('.op-guide').nth(k)
  assert.equal(await a.locator('b').innerText(),title)
  await a.click()
  await u.wait(([p,t])=>{
    const d=document.querySelector('#dialog')
    return d?.open&&d.dataset.page===p&&d.dataset.tab===t&&!document.querySelector('.op-center')
  },[page,tab],7000)
  if(tab==='signal'){
    // Give the first server response time to replace a cached survey.
    await u.p.waitForTimeout(1120)
    const pane=['scan','','abyss','trail','scan','recovery'][k]
    await u.wait(value=>Array.from(document.querySelectorAll('#dialog .ct-segments .selected[data-meta]')).some(button=>JSON.parse(button.dataset.meta).signalPane===value),pane,5400)
    if(pane==='recovery')assert.match(await u.p.innerText('#content'),/回收|残骸/)
  }
  console.log('OK',title,page,tab)
  await u.close()
}

await game(async(pilot,errors)=>{
 const a=await pilot(1540,992,0)
 const b=await pilot(1290,844,1)
 const {p,click,wait,snapshot}=a
 const job='[data-cmd="operate"]'
 await open(b)
 await menu(b,'agent')
 await b.click(job+'[data-meta*="accept"]')
 await b.wait(()=>messages.operations?.journal?.ticket?.id)
 const accepted=await b.p.evaluate(()=>messages.operations.journal)
 await open(a)
 await menu(a,'alert')
 await click('.op-item[data-meta*="3"]')
 await click('.oe-toggle')
 await wait(()=>document.querySelector('.oe-actual'))
 const body=await p.locator('.oe-intel').innerText()
 assert(body.includes('铸潮')&&body.includes('感应抑阻')&&body.includes('爆炸弱点')&&body.includes('流光脉环'),body)
 assert.equal(await p.locator('.oe-key b').count(),4)
 assert.equal(await p.locator('.oe-actual span').count(),3)
 for(const width of [1540,960,760,390,320]){
   await p.setViewportSize({width,height:width>600?960:838})
   await wait(w=>window.innerWidth===w,width)
   await p.waitForTimeout(120)
   await p.locator('.oe-intel').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
   const clip=await p.evaluate(()=>[...document.querySelectorAll('.oe-row,.oe-row b,.oe-table,.oe-toggle,.oe-intel,.oe-projection,.op-detail-body')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]))
   assert.deepEqual(clip,[])
   if(width===1540||width===390)await snapshot('intel-'+width)
 }
 await p.setViewportSize({width:1540,height:992})
 await click('.oe-toggle')
 await menu(a,'nearby')
 await wait(()=>messages.operations?.nearby?.calls&&document.querySelector('.op-filter'))
 const contacts=()=>p.evaluate(()=>messages.operations.nearby.calls)
 const before=await contacts()
 assert(before.every(x=>x.plan!==accepted.ticket.plan))
 await a.close()
 await b.close()
 await squad(b,1)
 await squad(a,2)
 await open(a)
 await menu(a,'nearby')
 await wait(k=>messages.operations?.nearby?.calls.some(x=>x.fleet&&x.star===k)&&document.querySelector('.op-reg-row.fleet'),other)
 const now=await contacts()
 assert(now.filter(x=>x.fleet).length===1)
 const peer=now.find(x=>x.fleet)
 assert(!peer.started&&peer.live&&peer.plan===accepted.ticket.plan&&peer.jumps===1&&peer.star===other)
 assert(!('way'in peer)&&!('creator'in peer))
 for(const row of now){
   assert.deepEqual(row.route||[],route(home,row.star))
   assert(row.live||row.premium>0)
 }
 await click('.op-filter [data-meta*="fleet"]')
 await wait(()=>document.querySelectorAll('.op-reg-row').length===1)
 assert((await p.innerText('.op-report')).includes(stars[other].name))
 await snapshot('region-team')
 await click('.op-report [data-go="map"]')
 await wait(name=>document.querySelector('.route-summary strong')?.textContent.includes(name),stars[other].name)
 await snapshot('region-course')
 assert(await p.evaluate(()=>messages.self.docked))
 await a.close()
 await open(a)
 await menu(a,'nearby')
 await wait(()=>document.querySelector('.op-reg-row.fleet'))
 for(const k of ['high','low','outer']){
   await click('.op-filter [data-meta*="'+k+'"]')
   assert.equal(await p.locator('.op-reg-row .op-reg-class:not(.'+k+')').count(),0)
 }
 await p.locator('.op-filter>div:nth-child(2) button').first().click()
 await click('.op-filter [data-meta*="opExtent"]')
 assert((await p.locator('.op-reg-range').allTextContents()).every(t=>['本星系','1 跳'].includes(t)))
 await click('.op-reg-row.fleet')
 for(const width of [1170,980,836,390,320]){
   await p.setViewportSize({width,height:width>600?685:838})
   await wait(w=>window.innerWidth===w,width)
   await p.waitForTimeout(115)
   const clip=await p.evaluate(()=>Array.from(document.querySelectorAll('.op-report,.op-reg-body,.op-report-in,.op-filter,.op-near,.op-reg-list')).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]))
   assert.deepEqual(clip,[])
   if(width===390){
     await snapshot('region-mobile')
     await click('.op-report-return')
     await snapshot('region-list')
     await click('.op-reg-row.fleet')
   }
 }
 await p.setViewportSize({width:1510,height:964})
 await open(b)
 await menu(b,'agent')
 const confirm=async ok=>{
   await b.click(job+'[data-meta*="cancel"]')
   await b.wait(()=>document.querySelector('[role=alertdialog] #checkBody')?.textContent.includes('声望'))
   await b.click('[role=alertdialog] [data-do='+ok+']')
 }
 await confirm('no')
 assert.equal(await b.p.evaluate(()=>messages.operations.journal.ticket.id),accepted.ticket.id)
 await confirm('yes')
 await b.wait(()=>messages.operations.journal.lost===1&&!messages.operations.journal.ticket?.id)
 await menu(b,'journal')
 assert((await b.p.innerText('.op-wide')).includes('结束委托'))
 await b.snapshot('cancel-ledger')
 await click('.op-refresh')
 await wait(()=>messages.operations?.nearby?.calls&&!messages.operations.nearby.calls.some(x=>x.fleet))
 await snapshot('expired')
 for(const [i,args]of[
  ['scan','signal','死亡空间'],['map','shoals','虫洞与未知星系'],['scan','signal','深渊远征'],['scan','signal','升级远征'],
  ['scan','signal','数据与遗迹'],['scan','signal','残骸打捞'],['tasks','convoy','航路护航'],['tasks','rescue','鲸灯搜救']
 ].entries())await check(a,i,...args)
 await checkMagazines(pilot,2,false)
 await checkMagazines(pilot,3,true)
 assert.deepEqual(errors,[])
 console.log('PASS private fleet assignment, cancellation, route planner, filters, '+now.length+' calls and 8 linked activities')
},settings)

