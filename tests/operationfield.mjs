// Open a mid-sortie server checkpoint. Exercise the real cockpit controls
// against the live actors, timers and lock channels after a reconnect.
import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const group=process.argv.includes('--facility')?[3]:
 process.argv.includes('--coast')?[24,25,26]:
 process.argv.includes('--customs')?[26]:
 process.argv.includes('--cycles')?[25,26]:
 process.argv.includes('--capital')?[22,23]:
 process.argv.includes('--industry')?[15,16,17]:
 process.argv.includes('--rescue')?[12,13,14]:
 Array.from({length:26},(_,i)=>i+1)
const gpu=!process.argv.includes('--flat')
for(const plan of group) {
 const state=await chartworld('operation-'+plan)
 await game(async(pilot,errors)=>{
   const {p,wait,snapshot,click}=await pilot(gpu?1536:1024,gpu?924:684,0)
   const live=()=>p.evaluate(()=>messages.scene.rift.objective)
   const base='.op-local '
   const key=(op,id='')=>base+'[data-op-action="'+op+'"]'+(id?'[data-op-target="'+id+'"]':'')
   const enabled=async(sel,ms=15500)=>wait(sel=>document.querySelector(sel+':enabled'),sel,ms)
   const aim=async m=>{
     await click(key('lock',m.id))
     await wait(id=>messages.self?.sensors?.tracks?.some(t=>t.id===id&&!t.left&&!t.waiting),m.id,19000)
   }
   const shot=n=>snapshot('site-'+String(plan).padStart(2,'0')+'-'+n)
   const execute=async(sel,mode)=>{
     await enabled(sel)
     await click(sel+':enabled')
     await wait(x=>window.opReport?.some(q=>q.done===x),mode)
   }
   await p.evaluate(()=>{
     window.opReport=[]
     window.testOnSnapshot=m=>{
       if(m.type==='operations'&&m.done!=='list')
         opReport.push({done:m.done,problem:m.message,points:m.personal?.points,count:m.local?.count,held:m.local?.held,active:m.local?.keyed})
     }
   })
   try {
    await wait(plan=>document.querySelector('#incident .op-hud')&&messages.scene.rift?.objective?.plan===plan,plan)
    await p.waitForTimeout(520)
    await wait(()=>document.querySelector('#deep-card [data-act=opWatch] .dg-step')?.textContent.startsWith(messages.scene.rift.objective.phase))
    assert.equal(await p.locator('#deep-card b').textContent(),await p.evaluate(()=>messages.scene.rift.name))
    assert(!/消散|Shift \+ X|NaN|undefined/.test(await p.locator('#deep-card').textContent()))
    await shot('fly')
    const q=await live()
    assert.equal(q.plan,plan)
    assert(!q.owner)
    assert(!q.points)
    const actions=q.marks
    assert(actions?.length>0)
    await p.keyboard.press('Shift+y')
    await wait(()=>document.querySelector('.op-local')&&messages.operations?.local?.id===messages.scene.rift?.objective?.id)
    await shot('work')
    const layout=await p.evaluate(()=>{
      const main=document.querySelector('.op-center'),hud=document.querySelector('#incident')
      const clipped=[...document.querySelectorAll('.op-local,.op-buttons,.op-tools,.op-quick,.op-hud,.op-goal,.op-live')]
        .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)
      return {clipped,bad:/undefined|NaN|null/.test(main.innerText+hud.innerText)}
    })
    assert.deepEqual(layout,{clipped:[],bad:false})
    const ally=actions.find(m=>m.role==='ally')
    const network=async(n,veils=1)=>wait(value=>document.querySelector('canvas[data-operation-signals="'+value+'"]'),n+'/'+veils)
    const idle=async()=>wait(()=>!document.querySelector('canvas[data-operation-signals]'))
    if(gpu&&q.marks.some(m=>m.role==='core')) {
      const ports=q.marks.filter(m=>m.role==='node'||m.role==='relay').length
      if(ports) await network(ports)
    }
    if(plan===3){
      const nodes=actions.filter(a=>a.role==='node'),core=actions.find(a=>a.role==='core')
      assert.equal(nodes.length,2)
      assert(await p.locator(key('attack',core.id)).isDisabled())
      if (gpu) {
        await click(key('view',core.id))
        await wait(()=>!document.querySelector('.op-local'))
        await wait(id=>document.querySelector('canvas[data-operation-focus]')?.dataset.operationFocus===id,core.id,6500)
        await p.waitForTimeout(2100)
        await network(2)
        await shot('linked')
      }
      const engage=async m=>{
        if(!await p.locator('.op-local').isVisible())await p.keyboard.press('Shift+y')
        const trigger=key('attack',m.id)
        await enabled(trigger)
        await click(trigger+':enabled')
        await wait(id=>messages.self?.sensors?.tracks?.some(t=>t.id===id)||!messages.scene.rift?.objective?.marks?.some(t=>t.id===id),m.id)
        await wait(id=>!messages.scene.rift?.objective?.marks?.some(t=>t.id===id),m.id,60000)
      }
      await engage(actions.find(a=>a.role==='medic'))
      await engage(nodes[0])
      if(gpu)await network(1)
      assert(!(await live()).marks.find(a=>a.role==='core').act)
      await p.waitForTimeout(750)
      await shot('single')
      await engage(nodes[1])
      if(gpu)await idle()
      assert.equal((await live()).marks.find(a=>a.role==='core').act,'attack')
      await p.waitForTimeout(750)
      await shot('exposed')
      await engage(core)
      await wait(()=>messages.operationStatus?.settled&&messages.operationStatus.receipt?.income>0)
      await shot('clear')
    }
    if(plan===24){
      const wrecks=actions.filter(a=>a.role==='drive')
      assert.equal(wrecks.length,8)
      const k=wrecks[0]
      await aim(k)
      await click(key('recoverDrive',k.id))
      await wait(id=>messages.survey?.recovery?.entries?.some(e=>e.target===id&&e.locked)&&document.querySelector('.ct-salvage'),k.id)
      const field=await p.evaluate(()=>messages.survey.recovery)
      assert.equal(field.entries.filter(e=>e.operation===24).length,8)
      assert(field.tools[0]?.reach>=5000)
      if (field.entries.find(e=>e.target===k.id).gap*1000>field.tools[0].reach)
        await click('.ct-salvage [data-cmd=siteAction][data-meta*="approach"]')
      const btn=p.locator('.ct-salvage [data-cmd=signal]').filter({hasText:'启动打捞'}).first()
      await btn.click({timeout:53000})
      await wait(id=>messages.survey?.recovery?.tools?.some(t=>t.target===id&&t.seconds>0),k.id)
      await shot('reclaim')
    }
    if(plan===25){
      const banks=actions.filter(a=>a.role==='bank')
      assert.equal(banks.length,3)
      assert.equal(await p.locator('.op-banks>span').count(),3)
      const k=banks[0]
      assert(await p.locator(key('invert',k.id)).isDisabled())
      await aim(k)
      await execute(key('invert',k.id),'invert')
      await wait(id=>messages.scene.rift?.objective?.marks?.some(a=>a.id===id&&a.step<=60),k.id)
      assert((await p.evaluate(()=>opReport.at(-1))).points===36)
      if(gpu) await network(3,0)
      await shot('drain')
    }
    if(plan===26){
      const n=actions.filter(a=>a.role==='cargo')
      assert.equal(n.length,4)
      assert.equal(await p.locator('.op-lane>span').count(),4)
      const k=n[0]
      assert.equal(await p.locator(key('attack',k.id)).count(),0)
      await aim(k)
      await execute(key('inspect',k.id),'inspect')
      await wait(id=>messages.scene.rift?.objective?.marks?.some(a=>a.id===id&&a.role==='cargo'&&a.step>0),k.id)
      if(gpu) await network(0)
      await shot('scan')
      await wait(id=>messages.scene.rift?.objective?.marks?.some(a=>a.id===id&&['clear','wanted'].includes(a.role)),k.id)
      const result=(await live()).marks.find(a=>a.id===k.id)
      assert.equal(await p.locator(key('attack',k.id)).count(),Number(result.role==='wanted'))
      if(gpu) await idle()
      await shot('verdict')
    }
    if(plan===12||plan===13) {
      const op=plan===12?'repair':'charge'
      assert.equal(ally.act,op)
      assert(await p.locator(key(op,ally.id)).isDisabled())
      await aim(ally)
      await execute(key(op,ally.id),op)
      const receipt=await p.evaluate(()=>opReport.at(-1))
      assert(receipt.points>0)
      if(plan===13)assert(receipt.count>0)
      await wait(sel=>document.querySelector(sel)?.disabled,key(op,ally.id))
      await shot('cycle')
    }
    if(plan===14){
      const relays=actions.filter(a=>a.role==='relay')
      assert.equal(relays.length,2)
      let total=0
      for(const post of relays) {
        await aim(post)
        for(let j=0;j<3;j++){
          const now=(await live()).marks.find(m=>m.id===post.id)
          assert.equal(now.step||0,j)
          const match=key('decode',post.id)+'[data-op-lane="'+now.key+'"][data-op-pulse="'+now.pulse+'"]'
          await enabled(match)
          if(!j)await shot('lock-'+total)
          await click(match+':enabled')
          await wait(n=>messages.scene.rift?.objective?.count===n,++total)
        }
      }
      assert((await live()).window>0)
      assert.equal(await p.evaluate(()=>opReport.filter(m=>m.done==='decode').length),6)
      await shot('breach')
    }
    if(plan===15){
      const crate=actions.find(m=>m.act==='load')
      assert(crate.units>0)
      await execute(key('load',crate.id),'load')
      assert.equal(await p.evaluate(()=>opReport.at(-1)?.held),crate.units)
      await wait(id=>!messages.scene.entities.some(e=>e.id===id),crate.id)
      await shot('cargo')
    }
    if(plan===16||plan===17) {
      const ore=actions.find(m=>m.act==='mine')
      await click(key('mine',ore.id))
      await wait(id=>messages.self.target===id&&messages.self.action==='mine',ore.id,30000)
      await wait(id=>!messages.scene.rift?.objective?.marks?.find(m=>m.id===id&&m.units>=36),ore.id,37000)
      await shot('mining')
    }
    if(plan===22){
      assert.equal(actions.filter(m=>m.role==='node').length,3)
      const core=actions.find(m=>m.role==='core')
      assert(!core.act)
      assert(await p.locator(key('attack',core.id)).isDisabled())
      assert.equal(q.count,0)
    }
    if(plan===23){
      assert.equal(ally.act,'link')
      await enabled(key('link',ally.id))
      // Periodic full-board replies must agree with the smaller HUD pulse.
      // A stationary deployment ship must not see "waiting for stop" again.
      await p.evaluate(sel=>{
        const watch=window.testOnSnapshot
        window.linkRefresh=[]
        window.testOnSnapshot=m=>{
          watch(m)
          if(m.type==='operations'&&m.local?.plan===23&&m.linkReady)
            requestAnimationFrame(()=>requestAnimationFrame(()=>{
              const link=document.querySelector(sel)
              linkRefresh.push(link?.matches(':enabled')?true:link?.textContent||'missing')
            }))
        }
      },key('link',ally.id))
      await wait(()=>linkRefresh.length>=2,null,14500)
      assert.deepEqual(await p.evaluate(()=>linkRefresh.slice(0,2)),[true,true])
      await click(key('link',ally.id))
      await wait(()=>document.querySelector('[role=alertdialog] [data-do=yes]'))
      assert.match(await p.locator('[role=alertdialog]').innerText(), /300/)
      await shot('terms')
      await click('[role=alertdialog] [data-do=no]')
      assert(!(await live()).keyed)
      await click(key('link',ally.id))
      await click('[role=alertdialog] [data-do=yes]')
      await wait(()=>messages.scene.rift?.objective?.keyed)
      assert((await live()).contact>235)
      await shot('fixed')
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(await p.evaluate(()=>opReport.filter(r=>r.problem)),[])
    console.log('PASS restored action',plan,q.phase,q.rule,actions.length)
   } catch(e){
     console.error('plan',plan,await p.evaluate(()=>[messages.self?.action,opReport?.slice(-4),document.querySelector('.op-local')?.innerText.slice(0,420),document.querySelector('#incident')?.innerText.slice(0,230)]))
     await shot('failure')
     throw e
   }
 },{...state,gpu,serverBinary:process.env.SW_SYSTEM_SERVER})
}
