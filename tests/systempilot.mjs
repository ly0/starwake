import {strict as assert} from 'node:assert'
import {game} from './harness.mjs'
import {charter} from './chartpilot.mjs'
import {chartworld} from './chartworld.mjs'
import registry from '../internal/sim/territory.json' with {type:'json'}

export async function scene(name,run){
  if(process.env.SW_SYSTEM_CASE&&process.env.SW_SYSTEM_CASE!==name)return
  // The mining tutorial starts from the common docked profile.
  const seed=await chartworld(name==='deckMine'?name:'ship-system/'+name)
  await game(async (pilot,errors,companion)=>{
    const a=await charter(pilot,0,1616,1000)
    a.p.on('console',entry=>{if(/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(entry.text()))errors.push(entry.text())})
    try{
      await run(a,seed,pilot,companion)
      assert.deepEqual(errors,[])
      console.log('PASS',name)
    }catch(e){
      const details=await a.read(()=>({
        text:document.querySelector('#dialog[open] #content')?.innerText.slice(-420),
        msg:messages.notice,work:messages.workshop?.message,
        issue:messages.workshop?.quote?.blocked,
        running:messages.self?.systems?.runs,
        controls:messages.systemReadings?.slots,
      }))
      console.error('ship systems',name,details,errors.slice(0,2))
      throw e
    }
  },{...seed,serverBinary:process.env.SW_SYSTEM_SERVER})
}
export async function observe(a,kind,name,pause=320){
  await a.wait(kind=>messages.scene.fields?.some(x=>x.kind===kind)&&document.querySelector('canvas[data-fields]'),kind,5200)
  await a.p.waitForTimeout(pause)
  await a.snapshot(name)
}
export async function show(a){
  await a.p.keyboard.press('Shift+f')
  await a.wait(()=>document.querySelector('.ss-top')&&messages.systemReadings&&messages.workshop?.pages?.instruments)
}
export const selectUnit=(a,id)=>a.p.locator('.ss-entry[data-cmd=device]').filter({hasText:registry.articles[id-5000].name}).first().click()
export const mount=(a,i)=>a.p.locator('.ss-seat').evaluateAll((nodes,i)=>nodes.find(x=>JSON.parse(x.dataset.meta).i===i)?.click(),i)
export async function check(a,label){
  await a.p.waitForTimeout(200)
  const errors=await a.read(()=>{
    const bad=[]
    for(const b of document.querySelectorAll('.ss-nav .btn')){
      const r=b.getBoundingClientRect()
      if(!r.width||!r.height||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))bad.push(b.innerText+' hidden')
    }
    for(const el of document.querySelectorAll('.ct-systems :is(.ss-workspace,.ss-top,.ss-catalog,.ss-change,.ss-stats,.ss-rooms,.ss-room,.ss-side,.ss-cast,.ss-entry,.ss-scroll,.ss-fittings,.ss-nav,.sw-plot,.sw-yield,.sw-powers,.sw-loaded,.sw-ammo,.sw-chamber,.ct-window)')){
      if(el.clientWidth+3<el.scrollWidth)bad.push([el.className,el.clientWidth,el.scrollWidth])
    }
    return bad
  })
  assert.deepEqual(errors,[],label)
  await a.snapshot(label)
}
