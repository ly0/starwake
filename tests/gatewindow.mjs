// Compare both sides of a metre-scale operating limit on a real S3
// connection. Public packets have 10 m cells, the owner has a helm fix.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
const target = '#commands [data-act=useGate]'
const samples = [
  { to:16, radius:1333, gap:2497, state:'waiting' },
  { to:16, radius:1333, gap:2499, state:'inside' },
  { to:64, radius:2085, gap:2500, state:'inside' },
  { to:1,  radius:2287, gap:2501, state:'approach' },
]
const states = samples.map(({to,radius,gap},i)=>({
  Sector:0, Orbit:gateWay(0,to), X:-7.8, Y:10.4, Z:(radius+gap)/1000,
  ...(i===0 ? {Handoff:{steps:50,untilMs:Date.now()+10000}} : {}),
}))
const deadline=states[0].Handoff.untilMs
const row = i=>`#rows [data-select="${gateKey(0,samples[i].to)}"]`
const idle=()=>messages.self.action==='idle'
const receiving=id=>messages.scene.sector.id===id && !!messages.scene.reception?.[messages.self.id]
await game(async(pilot,errors)=>{
  for(const [i,{to,radius,gap,state}] of samples.entries()){
    const {p,wait,snapshot,click}=await pilot(1512,912,i)
    const read=async()=>{
      await click(row(i))
      await wait(([sel,state])=>document.querySelector(sel)?.dataset.clearance===state,[target,state],4000)
      const result=await p.evaluate(sel=>{
        const {scene,self}=messages
        const gate=scene.entities.find(e=>e.kind==='gate')
        const ship=scene.entities.find(e=>e.id===self.id)
        return { gap:window.testGap(ship,gate)*1000, radius:gate.rimM,
          action:self.action, wait:self.gateWait, frame:scene.frame,
          text:document.querySelector('#subject').textContent, hint:document.querySelector(sel).title }
      },target)
      const unclipped = await p.locator('#subject > div small').evaluate(e => e.clientWidth >= e.scrollWidth - 1)
      assert(unclipped,'gate range clipped at '+gap+' m')
      assert.equal(result.radius,radius)
      assert.ok(Math.abs(result.gap-gap)<.001,JSON.stringify(result))
      assert.ok(result.text.includes((gap/1000).toFixed(3)+' km'),result.text)
      assert.match(result.hint,state==='waiting'?/返跳等待/:state==='inside'?/已进门区 · 可以过门/:/还差 1 m · 先接近/)
      return result
    }
    await wait(idle)
    const before=await read()
    await snapshot('window-'+gap)
    if(!i){
      assert.ok(before.wait>3)
      await click(target)
      await wait(()=>messages.self.action==='jump' && document.querySelector('#veil-handoff')?.textContent.includes('已进门区'))
      await snapshot('window-queued')
      await click('#banner [data-act=stop]')
      await wait(idle)
      await p.keyboard.press('d')
      await wait(()=>messages.self.action==='jump')
      const first=await p.evaluate(()=>messages.self.gateWait)
      await wait(receiving,to)
      const entry=await p.evaluate(()=>[messages.scene.frame,messages.scene.sampled])
      assert(entry[0]-before.frame>=first-1)
      assert(entry[1]>=deadline-205,`early crossing ${deadline-entry[1]} ms`)
      console.log('queue, cancel, requeue and release delta ms',entry[1]-deadline)
    }else{
      if(gap>=2500){
        await p.reload()
        await wait(()=>messages.scene?.local && messages.self?.action==='idle')
        await read()
      }
      await click(target)
      await wait(receiving,to)
    }
    const exit=await p.evaluate(()=>{
      const {scene,self}=messages
      return window.testGap(scene.entities.find(e=>e.id===self.id),scene.entities.find(e=>e.kind==='gate'))
    })
    assert.ok(Math.abs(exit-12)<.000002)
    assert.equal(await p.locator('#veil-open').isVisible(),true)
    console.log('gate rim',radius,'clearance',gap,'m',state,'exit',exit)
    await p.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS 3 gate envelopes, S3 idle fixes, refresh, queue and actual passages at 2499, 2500 and 2501 m')
},{states,gpu:false})
