import assert from 'node:assert/strict'
import {scene,show,check,observe,selectUnit} from './systempilot.mjs'

const pack = (a,slot=0) => a.p.evaluate(i=>messages.systemReadings?.slots?.find(x=>x.slot===i)?.gun,slot)
async function expectPack(a,slot,id,n){
  await a.wait(([slot,id,n])=>{
    const g=messages.systemReadings?.slots?.find(x=>x.slot===slot)?.gun
    const shown=document.querySelector('.sw-chamber')?.dataset
    return g?.id===id&&g.units===n&&messages.workshop.pages?.instruments?.revision===messages.systemReadings.revision&&
      (slot!==0 || Number(shown?.filled)===id&&Number(shown?.units)===n)
  },[slot,id,n])
}
const selectAmmo = async (a,num) => {
  await a.p.locator('select[aria-label=匹配弹药]').selectOption(String(num))
  await a.wait(id=>document.querySelector('.sw-chamber')?.dataset.ord===String(id),num)
}
const activate = async (a,pilotId) => {
  await a.pick('aimSystem',pilotId)
  await a.wait(id=>messages.systemReadings.target===id,pilotId)
  assert(await a.cmd('fire').first().isDisabled())
  await a.hit('link','锁定目标')
  await a.wait(id=>messages.self.sensors?.tracks?.some(t=>t?.id===id&&t.left>0),pilotId)
  assert(await a.cmd('fire').first().isDisabled())
  await a.wait(()=>messages.systemReadings.locked,null,39000)
}
const settled = (a,slot=0)=>a.wait(i=>!messages.self?.systems?.runs?.some(r=>r.slot===i),slot,45000)
const readFit = async (a, banks) => {
  await a.wait(n=>{
    const plan=messages.brief?.batteries
    if((plan?.banks?.length||0)!==n)return false
    const dps=(plan?.banks||[]).reduce((v,b)=>v+5*b.volley/b.steps,0)
    const tag=document.querySelector('.ft-stat[data-key=power] [data-do=ftFold] em')
    const rel=Number(tag?.textContent.replace(/[^0-9.]/g,''))
    return tag && Math.abs(rel-dps)<.006
  },banks)
  const expected=await a.p.evaluate(()=>messages.brief?.batteries?.capacity||100)
  const text=await a.p.locator('.ft-cap span b').first().textContent()
  assert.equal(Number(text.replace(/[^0-9.]/g,'')),expected)
}
const opticLayout = async (a,w,h) => {
  await a.p.setViewportSize({width:w,height:h})
  await a.p.waitForTimeout(310)
  const errors=await a.read(()=>{
    const hits=[], boxes=[...document.querySelectorAll('.ft-scene :is(.ft-tools,.ft-sight,.ft-flank,.ft-next-gun)')]
    for(const b of boxes){
      const r=b.getBoundingClientRect()
      if(!r.width || r.left<0 || r.right>innerWidth+1)hits.push(['clipped',b.className])
      for(const button of document.querySelectorAll('.ft-circle :is(.ft-band,.ft-socket)')){
        const s=button.getBoundingClientRect()
        if(s.width && Math.min(r.right,s.right)-Math.max(r.left,s.left)>1 && Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)
          hits.push([b.className,button.getAttribute('title')||button.className])
      }
    }
    return hits
  })
  if(errors.length)await a.snapshot('overlap-'+w)
  assert.deepEqual(errors,[],w+' × '+h)
}
const refit = (a,id)=>a.wait(k=>messages.workshop.pages?.instruments?.slots?.includes(k)&&
  messages.systemReadings?.slots?.some(x=>x.unit===k)&&document.querySelector('.sw-chamber'),id)

await scene('magazine', async a=>{
  await show(a)
  await selectUnit(a,7766)
  await a.trade('rackMount')
  await refit(a,7766)
  await selectAmmo(a,7884)
  await a.trade('dealer')
  await a.wait(()=>messages.workshop.stock?.[7884]===1)
  await a.trade('load')
  await a.wait(()=>messages.systemReadings.stock?.[7884]===1)
  await a.hit('gunFeed','装填')
  await expectPack(a,0,7884,1)
  assert.equal((await a.read(()=>messages.systemReadings.stock?.[7884]))||0,0)
  assert.equal(await a.qFor('rackLeave').isDisabled(),true)
  await a.wait(()=>document.querySelector('.sw-plot')&&document.querySelector('.ss-scope [data-mounted] canvas'))
  await check(a,'loaded')
  await a.close()
  await a.p.keyboard.press('Alt+f')
  await a.wait(()=>document.querySelector('.ft-scene .model-holder canvas')&&document.querySelector('.ft-sight'))
  assert.match(await a.p.locator('.ft-scene [data-swivels]').getAttribute('data-swivels'),/0:7766:2/)
  await a.p.waitForTimeout(1400)
  await readFit(a,1)
  await a.snapshot('mount-ship')
  await a.click('.ft-sight')
  await a.wait(()=>document.querySelector('.ft-gun-close [data-optic="1"] canvas'))
  await a.p.waitForTimeout(650)
  await a.snapshot('mount-back')
  await a.click('.ft-flank')
  await a.wait(()=>document.querySelector('.ft-gun-close [data-side="-1"] canvas'))
  await a.p.waitForTimeout(430)
  await a.snapshot('mount-belly')
  for(const [w,h] of [[1616,1000],[960,720],[390,844],[320,640],[1616,1000]])await opticLayout(a,w,h)
  await a.click('.ft-tools')
  await expectPack(a,0,7884,1)
  await a.hit('gunFeed','卸回货舱')
  await expectPack(a,0,0,0)
  assert.equal(await a.read(()=>messages.systemReadings.stock?.[7884]),1)
  await a.close()
  await a.p.keyboard.press('Alt+f')
  await readFit(a,0)
  await a.click('.ft-sight')
  await a.click('.ft-tools')
  await expectPack(a,0,0,0)
  await a.hit('gunFeed','装填')
  await expectPack(a,0,7884,1)
  const hullCell=await a.read(()=>messages.brief.batteries.capacity)
  await a.trade('rackOff')
  await a.wait(()=>messages.workshop.pages.instruments.slots[0]===-7766)
  await a.wait(()=>messages.brief?.career?.equipment?.instruments?.[156]?.[0]===-7766)
  assert.equal(await a.read(()=>messages.brief?.batteries?.capacity),hullCell)
  await a.close()
  await a.p.keyboard.press('Alt+f')
  await readFit(a,0)
  await a.click('.ft-sight')
  await a.wait(()=>document.querySelector('.ft-gun-close .ft-subline')?.textContent.includes('离线'))
  await a.click('.ft-tools')
  await expectPack(a,0,7884,1)
  await a.hit('gunFeed','卸回货舱')
  await expectPack(a,0,0,0)
  await a.trade('rackLeave')
  await a.wait(()=>messages.workshop.pages.instruments.slots[0]===0&&messages.workshop.stock?.[7766]===1)
})

await scene('switchAmmo',async a=>{
  await show(a)
  await expectPack(a,0,7876,18)
  await selectAmmo(a,7881)
  await a.hit('gunFeed','换弹')
  await expectPack(a,0,7881,43)
  assert.equal(await a.read(()=>messages.systemReadings.stock?.[7876]),18)
  await a.wait(()=>messages.self.systems?.runs?.some(r=>r.slot===0&&r.reloading&&r.left>0))
  assert(await a.cmd('gunFeed').last().isDisabled())
  await check(a,'reloading')
  await settled(a)
  await a.hit('gunFeed','卸回货舱')
  await expectPack(a,0,0,0)
  assert.deepEqual(await a.read(()=>[messages.systemReadings.stock?.[7876],messages.systemReadings.stock?.[7881]]),[18,43])
})


for(const [stage,id,charge,n] of [['battery',7792,7876,80],['fish',7841,7892,15],['optic',7766,7896,1],['tide',7838,8038,180],['security',7792,7876,80]]){
  await scene(stage,async(a,seed,pilot,companion)=>{
    const peer=await companion(1)
    const target=seed.pilotIds[1]
    if(stage==='battery'){
      await a.p.keyboard.press('Alt+f')
      await readFit(a,2)
      await a.click('.ft-sight')
      await a.wait(()=>document.querySelector('.ft-gun-close .ft-callout')?.textContent.includes('F1'))
      await a.click('.ft-next-gun')
      await a.wait(()=>document.querySelector('.ft-gun-close .ft-callout')?.textContent.includes('F2'))
      await a.p.waitForTimeout(1300)
      await a.snapshot('double')
      await a.click('.ft-sight')
      await a.wait(()=>!document.querySelector('.ft-gun-close'))
      await a.close()
    }
    await show(a)
    await expectPack(a,0,charge,n)
    await activate(a,target)
    const g=await pack(a)
    assert(g&&g.target&&g.target.chance>0&&g.steps>0)
    await a.wait(()=>document.querySelector('.sw-focus'))
    if(stage==='security'){
      assert(await a.cmd('fire').first().isDisabled())
      assert.equal(await a.read(()=>messages.systemReadings.strike),'suspect')
      assert.match(await a.p.locator('.ss-control').innerText(),/安全等级/)
      await check(a,'safety')
      await a.close()
      await a.p.keyboard.press('F1')
      await a.wait(()=>document.querySelector('.ss-control'))
      assert.equal((await pack(a)).units,n)
      return
    }
    if(stage==='battery'){
      for(const [w,h] of [[960,720],[390,844],[1616,1000]]){
        await a.p.setViewportSize({width:w,height:h})
        await check(a,'turret-'+w)
      }
      await a.p.locator('.ss-cast').evaluate(e=>e.scrollTop=e.querySelector('.sw-plot').offsetTop-e.offsetTop-10)
      await check(a,'solution')
    }
    const automatic=stage==='tide'
    await a.hit('fire',automatic?'连续射击':'单次开火')
    if(automatic)await a.click('#dialog [data-do=yes]')
    if(stage==='fish'){
      await a.wait(id=>messages.scene.signals?.some(q=>q.unit===id&&
        messages.self.systems?.runs?.some(r=>r.slot===0&&r.launch===q.seq)),id,6500)
      await check(a,'torpedo-flight')
    }
    await a.wait(id=>messages.battle?.rows?.some(q=>q.fire?.unit===id),id,24000)
    const hit=await a.p.evaluate(id=>messages.battle.rows.find(q=>q.fire?.unit===id),id)
    assert.equal(hit.fire.charge,charge)
    assert.equal(hit.peer,target)
    assert.equal(hit.fire.group,1)
    if(stage==='fish')assert(hit.fire.delay>0)
    if(stage==='optic'){
      await a.wait(()=>messages.systemReadings.slots?.[0].gun?.wear>0)
      const snapshot=await pack(a)
      assert.equal(snapshot.units,1)
      assert(snapshot.wear>0&&snapshot.wear<1000000)
      await settled(a)
      await selectAmmo(a,7884)
      assert(await a.cmd('gunFeed').filter({hasText:'换弹'}).isDisabled())
      await a.hit('gunFeed','销毁晶体')
      await a.click('#dialog [data-do=yes]')
      await expectPack(a,0,0,0)
      assert.equal(await a.read(()=>messages.systemReadings.stock[7896]),1)
      await a.hit('gunFeed','装填')
      await expectPack(a,0,7884,1)
    }else if(automatic){
      await a.wait(()=>messages.systemReadings.slots[0].gun.ramp>0,null,32000)
      await a.hit('fire','本轮后停止')
      await settled(a)
      await a.wait(()=>!messages.systemReadings.slots[0].gun.ramp)
    }else{
      await expectPack(a,0,charge,n-1)
    }
    assert(peer.battle?.rows?.every(row=>!row.fire))
    if(stage==='battery'){
      await expectPack(a,1,7881,29)
      await a.close()
      await a.p.keyboard.press('F2')
      await a.wait(()=>messages.battle?.rows?.some(r=>r.fire?.unit===7792&&r.fire?.charge===7881&&r.fire?.group===2))
      await a.p.keyboard.press('F2')
      await a.wait(()=>!messages.self.systems?.runs?.find(r=>r.slot===1&&r.repeat))
      await a.p.locator('#battle-open').click()
      await a.p.locator('#battle .war-out[data-hit]').first().click()
      assert.match(await a.p.locator('#battle .war-facts').innerText(),/相位等离子/)
      await a.snapshot('report')
    }
  })
}


await scene('field',async(a,seed,pilot,companion)=>{
  const peer=await companion(1)
  await show(a)
  const points=()=>a.p.evaluate(ids=>ids.slice(0,2).map(id=>{
    const e=messages.scene.entities.find(r=>r.id===id)
    return [e.x,e.y,e.z||0]
  }),seed.pilotIds)
  const before=await points()
  assert.match(await a.p.locator('.ss-cast').innerText(),/100 km/)
  assert.match(await a.p.locator('.ss-cast').innerText(),/6 km/)
  await a.hit('fire','启动一轮')
  await a.click('#dialog [data-do=yes]')
  await a.wait(()=>messages.self?.systems?.runs?.some(r=>r.id===7765&&r.left>0&&!r.cold))
  await a.close()
  await observe(a,'leapField','escort-spool',1800)
  await a.wait(()=>messages.scene.effects?.some(e=>e.effect==='leap'),null,21000)
  await a.wait(()=>!document.querySelector('canvas[data-fields]'))
  const after=await points()
  const deltas=after.map((p,j)=>p.map((v,i)=>v-before[j][i]))
  for(const d of deltas)assert(Math.abs(Math.hypot(...d)-100)<.15,JSON.stringify(deltas))
  assert(Math.hypot(...deltas[0].map((v,i)=>v-deltas[1][i]))<.15)
  assert(peer)
  await check(a,'escort-arrival')
})

