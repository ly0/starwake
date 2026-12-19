// Enter an actual operation in Chrome. Never substitute mocks for the
// server, camera or WebGL scene. Capture outgoing command names only.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const arg=k=>process.argv.includes('--'+k)
const flat=arg('flat'), reduce=arg('reduced')
const plans=arg('all')?Array.from({length:26},(_,i)=>i+1):
  arg('one')?[22]:flat||reduce?[3]:[22,12,26]
for(const plan of plans) {
  const seed=await chartworld('operation-'+plan)
  await game(async pilot=>{
    const {p,click,wait,snapshot}=await pilot(1460,900,0)
    const shot=tag=>snapshot('engage-'+plan+'-'+tag)
    const marks=()=>p.evaluate(()=>messages.scene.rift.objective.marks)
    const pin='#incident .op-pins '
    const chosen=()=>p.evaluate(()=>document.querySelector('#incident .op-pins .is-active')?.dataset.opTarget)
    const mode=async key=>wait(key=>{
      const world=document.getElementById('world')
      const lens=document.querySelector('#incident [data-op-camera][aria-pressed=true]')
      return lens?.dataset.opCamera===key && (world.dataset.encounter||'free')===key &&
        (key==='duel'?world.dataset.encounterSubject===document.querySelector('#incident .op-pins .is-active')?.dataset.opTarget:!world.dataset.encounterSubject)
    },key)
    const camera=async key=>{
      await click('#incident [data-op-camera="'+key+'"]')
      await mode(key)
    }
    const checkPassive=async()=>{
      // The socket heartbeat, objective timer and social revision poll
      // (datalink.js) run even on an untouched cockpit.
      assert.deepEqual(await p.evaluate(()=>outgoing.filter(([op,m])=>op!=='ping' &&
        !(op==='operations'&&m==='status') && !(op==='brief'&&m==='social'))),[])
      assert(await p.evaluate(()=>!messages.self.fire && !messages.self.sensors?.fire &&
        !(messages.self.sensors?.tracks||[]).some(t=>t.id)))
    }
    try{
      await wait(()=>document.querySelector('#incident .op-pins .is-active')&&messages.scene.rift?.objective?.marks?.length)
      await p.evaluate(()=>{
        const proto=WebSocket.prototype,send=proto.send
        window.outgoing=[]
        proto.send=function(data){
          const packet=JSON.parse(data)
          // The local simulation and Chrome share a clock. Datalink
          // refreshes the brief as each 20-minute offer period ends.
          // Only exempt the unparameterized read across that boundary.
          if (packet.op==='brief' && packet.mode==='' && Object.keys(packet).length===2 &&
            Math.floor(messages.brief?.time/1200)<Math.floor(Date.now()/1200000)) {
            return send.call(this,data)
          }
          outgoing.push([packet.op,packet.mode||''])
          return send.call(this,data)
        }
      })
      const rows=await marks()
      await wait(()=>document.querySelector('#mission-contact .cc-pick')?.dataset.select===
          document.querySelector('#incident .op-pins .is-active')?.dataset.opTarget)
      assert.equal(await p.locator('#mission-contact .cc-pick').count(),1)
      assert.equal(await p.locator('#commands:visible').count(),0)
      assert.equal(await p.locator(pin+'[aria-pressed=true]').count(),1)
      assert.equal(await p.locator('#incident[data-rail]').count(),1)
      assert.equal(await p.locator(pin+'button:not(.op-cycle)').count(),Math.min(6,rows.length))
      if(flat){
        assert.equal(await p.locator('#incident .op-camera').count(),0)
        await click(pin+'button:not(.op-cycle)')
        await checkPassive()
        return
      }
      if(reduce){await mode('free');await camera('duel')}
      await mode('duel')
      await p.waitForTimeout(1740)
      await shot('arrival')
      const first=await chosen()
      assert(rows.some(m=>m.id===first))
      if(plan===22){
        assert.equal(rows.find(m=>m.id===first).role,'node')
        const seen=new Set()
        for(let i=0;i<rows.length;i++){
          const id=await chosen()
          seen.add(id)
          const actor=rows.find(m=>m.id===id)
          assert(actor)
          if(actor.role==='core')assert(await p.locator('#incident .op-quick [data-op-action=attack]').isDisabled())
          if(actor.role==='core'&&i>0)assert(await p.locator('#commands [data-act=attack]').isDisabled())
          const forward=p.locator(pin+'.op-next')
          const next=await forward.getAttribute('data-op-target')
          await forward.click()
          await wait(id=>document.querySelector('#incident .op-who')?.dataset.opTarget===id,next)
          await mode('duel')
        }
        assert.equal(seen.size,rows.length)
        assert.equal(await chosen(),first)
        await click(pin+'.op-cycle:not(.op-next)')
        await mode('duel')
        await click(pin+'.op-next')
        await mode('duel')
        assert.equal(await chosen(),first)
      }
      await camera('field')
      await p.waitForTimeout(1700)
      await shot('field')
      assert.equal(await chosen(),first)
      if(plan===22 || reduce || plan===26){
        await camera('free')
        await camera('duel')
        await p.mouse.move(383,287)
        await p.mouse.wheel(0,130)
        await mode('free')
        await camera('field')
        await p.mouse.move(394,271)
        await p.mouse.down()
        await p.mouse.move(479,266,{steps:6})
        await p.mouse.up()
        await mode('free')
        await camera('duel')
        await p.keyboard.press('t')
        await wait(()=>!document.querySelector('#incident .op-camera'))
        await p.keyboard.press('t')
        await wait(()=>document.querySelector('#incident .op-camera'))
        await camera('duel')
      }
      await checkPassive()
      if(plan===22){
        if(arg('layout')){
          for(const [width,height] of [[320,614],[390,844],[430,932],[650,425],[800,450],[899,703],
            [900,626],[970,679],[1010,680],[1080,700],[1130,710],[1330,800],[1440,900],[1920,1030]]){
            await p.setViewportSize({width,height})
            await p.waitForTimeout(410)
            const clipped=await p.evaluate(()=>[...document.querySelectorAll(
              '#incident .op-hud,#incident .op-hud button,#incident .op-quick,#incident .op-camera'
            )].flatMap(b=>{
              const r=b.getBoundingClientRect()
              if(!r.width||!r.height)return []
              if(r.x<-.5||r.right>innerWidth+.5||r.y<0||r.bottom>innerHeight+.5||b.scrollWidth>b.clientWidth+1)
                return [[b.className,Math.round(r.x),Math.round(r.right),Math.round(r.y),Math.round(r.bottom),b.scrollWidth-b.clientWidth]]
              return []
            }))
            console.log('viewport',width,height,JSON.stringify(clipped))
            await shot('layout-'+width)
            assert.deepEqual(clipped,[])
          }
          await p.setViewportSize({width:1460,height:900})
        }
        await checkPassive()
        const attack='#incident .op-quick [data-op-action=attack]:enabled'
        await click(attack)
        await wait(id=>messages.self.sensors?.fire===id && messages.self.sensors?.tracks?.some(t=>t.id===id&&t.left>0),first)
        await wait(()=>document.querySelector('#incident .op-quick .op-scanning:disabled') &&
          document.querySelector('#incident .op-quick [data-op-action=attack]')?.textContent==='取消攻击' &&
          document.querySelector('#banner [data-act=cease]')?.textContent==='取消攻击')
        await shot('acquiring')
        assert(!await p.evaluate(()=>messages.self.fire))
        await click(attack)
        await wait(()=>!messages.self.sensors?.fire&&!messages.self.fire)
        console.log('target cycle, acquisition, cancellation',rows.length)
      }
      console.log('pilot',plan,reduce?'reduced':'live',first)
    }catch(error){
      await shot('error')
      console.error(await p.evaluate(()=>[document.querySelector('#world')?.dataset.encounter,
        document.querySelector('#incident .op-hud')?.innerText,window.outgoing]))
      throw error
    }
  },{...seed,pilotNames:['临潮'],gpu:!flat,serverBinary:process.env.SW_SYSTEM_SERVER,
    prepare:reduce?p=>p.emulateMedia({reducedMotion:'reduce'}):undefined})
}
