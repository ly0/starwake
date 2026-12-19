// End-to-end on a fresh account. Inputs use the same controls as a pilot.
// No position/HP injections, clock changes, fabricated contacts or rewards.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const agent = process.argv.includes('--agent')
const gpu = !process.argv.includes('--flat')
const family=agent?'agent':'alert'
const choice=agent?7:1
const start=1000000
await game(async (pilot,errors)=>{
 const {p,wait,click,close,snapshot}=await pilot(1560,990,0)
 const shot=(name)=>snapshot('operations-'+family+'-'+name)
 const book=async()=>{
   if(!await p.locator('.op-center').isVisible())await p.keyboard.press('Shift+y')
   await wait(()=>document.querySelector('.op-group') && messages.operations?.rows?.length===26)
 }
 const menu=(key)=>click('.op-group[data-meta*="'+key+'"]')
 const primary=(mode)=>click('.op-buttons [data-meta*="'+mode+'"]:not(:disabled)')
 const saved=()=>p.evaluate(()=>messages.operations)
 await p.evaluate(()=>{
   const log=window.testOps={events:[],times:{},waves:[],wrong:false}
   window.testOnSnapshot=packet=>{
     if(packet.type==='operations'&&packet.done!=='list')log.events.push(packet.done||packet.message)
     const q=packet.rift?.objective
     if(q&&(!log.waves.length||q.wave!==log.waves.at(-1)))log.waves.push(q.wave)
     const owner=packet.type==='self'?packet:packet.owner
     if(!owner?.sensors?.tracks)return
     for(const t of owner.sensors.tracks){
       const pair=log.times[t.id]??={}
       if(t.left||t.waiting)pair.first??=performance.now()
       else pair.ready??=performance.now()
       if((t.left||t.waiting)&&owner.fire===t.id)log.wrong=true
     }
   }
 })
 await book()
 const sheet=await saved()
 assert.equal(sheet.star,240)
 assert.equal(sheet.rows.length,26)
 assert.deepEqual(sheet.rows.map(a=>a.id),Array.from({length:26},(_,i)=>i+1))
 assert.equal(sheet.rows.filter(a=>a.family==='rescue').length,9)
 assert.equal(sheet.rows.filter(a=>a.family==='front').length,5)
 assert.equal(sheet.rows.filter(a=>a.family==='agent').length,5)
 assert(sheet.rows[22].need)
 assert(sheet.rows.slice(23).every(a=>a.need.includes('高安')))
 assert(!sheet.rows[choice-1].need)
 await wait(()=>document.querySelector('.op-hero img')?.naturalWidth>=1000)
 await shot('desk')
 for(const k of ['agent','rescue','front','beacon','survey','journal',family]){
   await menu(k)
   await wait(()=>document.querySelector('.op-group.on'))
   assert(await p.locator('.op-group.on').getAttribute('data-meta').then(v=>v.includes(k)))
 }
 if(agent){
   await primary('accept')
   await wait(()=>messages.operations.journal.ticket?.id)
   assert.equal((await saved()).journal.ticket.plan,choice)
   await shot('accept')
 }
 await click('[data-cmd=opLeave]')
 await wait(()=>!messages.self.docked)
 await book()
 await wait(()=>document.querySelector('.op-buttons [data-meta*="launch"]'))
 await primary('launch')
 await wait(()=>window.testOps.events.includes('launch'))
 await wait(()=>document.querySelector('#incident .op-hud'),null,70000)
 await wait(()=>document.querySelector('#incident .op-hud') && messages.scene?.rift?.objective)
 const initial=await p.evaluate(()=>{
   const q=messages.scene.rift.objective
   const ground=messages.scene.entities.find(e=>e.variant===9140+q.plan)
   const beacon=messages.scene.entities.find(e=>e.variant===9110+q.plan)
   return {ground,beacon,plan:q.plan}
 })
 assert.equal(initial.plan,choice)
 assert(initial.ground?.rimM>10000)
 assert(initial.beacon?.rimM>0)
 const card='#deep-card [data-act=opWatch]'
 await wait(el=>document.querySelector(el)?.innerText.includes('行动详情'),card)
 const checkTracker=async(completed=false)=>{
   // A wide cockpit keeps the report on the same rail during recovery.
   // Narrow or bottom layouts retain a compact guide.
   const rail='#incident[data-rail] .op-hud-title'
   const entry=await p.locator(rail).isVisible()?rail:card
   const el=p.locator(entry)
   assert(await el.isVisible())
   const data=await p.evaluate(sel=>{
     const q=messages.scene.rift.objective,box=document.querySelector(sel)
     return {step:box.querySelector('.dg-step').textContent,name:box.querySelector('b').textContent,
       key:box.querySelector('em').textContent,phase:q.phase,outcome:q.outcome,actual:messages.scene.rift.name,
       label:box.querySelector('strong').textContent,bad:/消散|Shift \+ X|NaN|undefined/.test(box.innerText)}
   },card)
   assert.equal(data.name,data.actual)
   assert.equal(data.key,'Shift + Y')
   assert.match(data.label,/^\d+:\d\d$/)
   assert(!data.bad)
   assert(data.step.includes(completed?data.outcome:data.phase))
   if(entry===rail){
     assert.equal(await el.locator('strong').innerText(),data.actual)
     assert.equal(await el.locator('span').innerText(),data.phase)
     assert.match(await el.locator('time').innerText(),/^\d+:\d\d$/)
   }
   await click(entry)
   await wait(complete=>messages.operations?.local?.id===messages.scene.rift.objective.id
    && document.querySelector(complete?'.op-center .op-clear':'.op-center .op-local'),completed)
   await close()
 }
 await checkTracker()
 await shot('space')
 const ground=p.locator('#rows [data-select="'+initial.ground.id+'"]').first()
 await ground.click({button:'right'})
 await click('#context [data-context=opWatch]')
 await wait(()=>document.querySelector('.op-center .op-local'))
 await shot('field')
 await close()
 let n=0,first
 for(;n<5;n++){
   await wait(()=>document.querySelector('#incident [data-op-action=attack]:enabled,#incident .complete'),null,40000)
   if(await p.locator('#incident .complete').count())break
   const button=p.locator('#incident [data-op-action=attack]:enabled').first()
   const id=await button.getAttribute('data-op-target')
   first??=id
   await button.click()
   if(!n){
     await wait(id=>window.testOps.times[id]?.first,id)
     await wait(id=>{
       const scan=document.querySelector('#incident .op-scanning[data-op-target="'+id+'"]')
       const t=messages.self?.sensors?.tracks?.find(u=>u.id===id)
       return t?.left && scan?.disabled && scan.textContent.includes((t.left/5).toFixed(1)+' s')
     },id)
     await shot('acquiring')
     await wait(id=>window.testOps.times[id]?.ready,id)
     await shot('engagement')
   }
   await wait(id=>!document.querySelector('#incident [data-op-target="'+id+'"]'),id,60000)
 }
 assert.equal(n,agent?2:3)
 const log=await p.evaluate(()=>window.testOps)
 assert(log.waves.includes(1)&&log.waves.includes(2))
 assert(!log.wrong)
 assert(log.times[first]?.ready-log.times[first].first>=900)
 await wait(()=>messages.operationStatus?.settled&&document.querySelector('#incident .op-personal b'))
 const record=await p.evaluate(()=>messages.operationStatus.receipt)
 assert.equal(record.plan,choice)
 assert.equal(record.income,agent?0:sheet.rows[choice-1].pay)
 assert.equal(record.lp,agent?0:sheet.rows[choice-1].lp)
 assert(record.points>0)
 const feedback=await p.locator('#incident .op-personal').textContent()
 assert(feedback.includes(record.status))
 assert.equal(feedback.includes('CR'),!agent)
 assert.equal(await p.locator('#incident .op-personal').getAttribute('data-record'),agent?'deliver':'paid')
 assert.equal(await p.locator('#incident .debrief-award').count(),agent?0:1)
 assert.equal(await p.locator('#incident .debrief-result').count(),1)
 await wait(status=>document.querySelector('#deep-card .dg-note')?.textContent.includes(status),record.status)
 await checkTracker(true)
 await click('#incident [data-op-action=mark]')
 await wait(()=>document.querySelector('#incident [data-op-action=mark]')?.textContent.includes('打开航标'))
 const place=await p.evaluate(()=>({way:messages.scene.sector.orbit,markers:messages.brief.career.markers}))
 assert.equal(place.markers.length,1)
 assert.equal(place.markers[0].orbit,place.way)
 assert.equal(place.markers[0].name,'回收 · '+sheet.rows[choice-1].name)
 await shot('evacuation')
 await click('#incident [data-op-action=salvage]')
 await wait(n=>messages.survey?.recovery?.entries?.length>=n&&document.querySelector('.ct-salvage'),n)
 const salvage=await p.evaluate(()=>messages.survey.recovery.entries)
 assert.equal(salvage.filter(x=>x.operation===choice&&!x.player&&x.access==='own'&&x.full).length,n)
 if(!agent){
   const wreck=salvage.reduce((a,b)=>b.gap<a.gap?b:a)
   if(!wreck.inside) await click('.ct-salvage [data-cmd=siteAction][data-meta*="approach"]')
   await wait(id=>messages.survey?.recovery?.entries?.some(x=>x.target===id&&x.items?.length),wreck.target,85000)
   await shot('salvage')
   const expected=await p.evaluate(id=>{
     const stack=messages.survey.recovery.entries.find(x=>x.target===id).items
     return {id,hold:messages.self.freight||0,items:stack.map(k=>[k.item,k.count+(messages.brief.career.items[k.item]||0)])}
   },wreck.target)
   await p.locator('.ct-salvage [data-cmd=signal]').filter({hasText:'全部取走'}).first().click()
   await wait(({id,hold,items})=>messages.self.freight>hold&&items.every(([k,count])=>messages.brief.career.items[k]===count)&&messages.survey?.recovery?.entries?.some(x=>x.target===id&&!x.full),expected)
   console.log('collected and checked',expected.items)
 }else await shot('salvage')
 await close()
 await click('#incident [data-op-action=return]')
 await wait(()=>messages.self.docked,null,135000)
 await book()
 if(agent){
   await wait(()=>messages.operations.journal.ticket?.complete>0)
   assert.equal((await saved()).journal.history[0].income,0)
   await primary('return')
   await wait(()=>window.testOps.events.includes('return')&&!messages.operations.journal.ticket?.id)
 }
 await wait(plan=>messages.operations?.journal.history?.some(r=>r.plan===plan&&r.income>0),choice)
 const report=await saved()
 const claim=report.journal.history.find(r=>r.plan===choice&&r.income>0)
 const plan=sheet.rows[choice-1]
 assert.equal(claim.income,plan.pay+(agent?Math.floor(plan.pay/4):0))
 assert.equal(claim.lp,plan.lp)
 assert.equal(report.journal.history.filter(r=>r.income>0).length,1)
 if(agent)assert(report.journal.trust>0)
 await wait(min=>messages.self.credits>=min,start+claim.income)
 await menu('journal')
 await wait(()=>document.querySelector('.op-saved-site button'))
 assert.equal(report.salvage[claim.id],place.way)
 assert.equal(await p.locator('.op-saved-site').count(),1)
 await shot('receipt')
 await click('.op-saved-site button')
 await wait(()=>document.querySelector('[data-do=moveMark]'))
 await shot('homecoming')
 if(!agent){
   await click('[data-do=moveMark]')
   await wait(way=>!messages.self.docked && messages.scene.sector.orbit===way,place.way,130000)
   await wait(ids=>ids.every(id=>messages.scene.entities.some(e=>e.kind==='wreck'&&e.id===id)),salvage.map(x=>x.target),25000)
   await wait(()=>!messages.scene.rift?.objective,null,70000)
   await wait(ids=>ids.every(id=>messages.scene.entities.some(e=>e.kind==='wreck'&&e.id===id)),salvage.map(x=>x.target))
   assert(!await p.locator('#incident .op-hud').count())
   await wait(()=>document.querySelector('#deep-card [data-act=opRecovery]'))
   assert(!/消散|Shift \+ X/.test(await p.locator('#deep-card').innerText()))
   await shot('revisit')
   await click('#deep-card [data-act=opRecovery]')
   await wait(()=>document.querySelector('.ct-salvage'))
   await close()
 }
 assert.deepEqual(await p.evaluate(()=>window.testOps.events),agent?['accept','launch','mark','return']:['launch','mark'])
 assert.deepEqual(errors,[])
 console.log('PASS',family,plan.name,n,'ships',log.waves,'first lock ms',Math.round(log.times[first].ready-log.times[first].first),claim.income,'CR',claim.lp,'LP')
},{states:[{Sector:240,Docked:true,Credits:start}],gpu,serverBinary:process.env.SW_SYSTEM_SERVER})
