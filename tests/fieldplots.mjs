import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import * as T from 'three'
import { buildPlots } from '../web/fieldplant.js'

// Inspect all instanced vertices, including a complete rotation of
// the scanner. The flight model assumes a 16 m radius and a 24 m roof.
function models(){
  const kinds=['center','basic','advanced','tech','ecu','mine','storage','pad']
  const sites=kinds.map((kind,i)=>({kind,at:[0,i*.00004],h:365,skirt:4,afloat:true,pin:i+1}))
  const chart={buildings:sites}
  const plots=buildPlots({chart,R:5665000},m=>m.identity())
  const refresh=(at=[0,0],h=445,t=0)=>{
   plots.update(at,h,t,1)
   plots.root.updateMatrixWorld(true)
  }
  refresh()
  assert.equal(plots.root.children.length,8)
  const v=new T.Vector3(), m=new T.Matrix4()
  let disposed=0
  for(const [i,root] of plots.root.children.entries()){
   let r=0,y=0,low=Infinity,batches=0,n=0,vertex=0
   for(let tick=0;tick<(i?1:24);tick++){
    refresh([0,0],445,Math.PI*2*tick/24/.61)
    root.traverse(obj=>{
     if(!obj.isMesh)return
     const attr=obj.geometry.attributes.position
     if(!tick){
      obj.addEventListener('dispose',()=>disposed++)
      vertex+=attr.count*(obj.count||1)
      n+=obj.count||1;batches++
     }
     for(let j=0;j<(obj.count||1);j++){
      if(obj.isInstancedMesh)obj.getMatrixAt(j,m)
      else m.identity()
      m.premultiply(obj.matrixWorld)
      for(let k=0;k<attr.count;k++){
       v.fromBufferAttribute(attr,k).applyMatrix4(m)
       r=Math.max(r,Math.hypot(v.x,v.z));y=Math.max(y,v.y-365)
       low=Math.min(low,v.y-365)
      }
     }
    })
   }
   assert(n>120&&batches<=11&&vertex>5000,root.name)
   assert(r<16&&y<24&&low>=-4.01,root.name+' exceeds collision bounds')
  }
  refresh([0,0],22300);assert.equal(plots.root.visible,false)
  refresh([0,.05])
  assert.equal(plots.root.children.length,0)
  refresh([0,0]);assert.equal(plots.root.children.length,8)
  chart.buildings=sites.slice(3).map(x=>({...x,pin:0}))
  refresh()
  assert.equal(plots.root.children.length,5)
  chart.buildings=undefined
  refresh()
  assert.equal(plots.root.children.length,0)
  assert(disposed>=8*3)
  plots.dispose()
  console.log('PASS refresh, distance culling and live redaction',disposed)
}

// Put the private line in another corporation's hands before launch.
// After a claim the pilot overhead must see the same anonymous platform.
async function transfer(serverBinary){
  const data=JSON.parse(execFileSync(serverBinary,['-rehearsal','charter']))
  const [corp,tenant]=data.pilotIds
  const investors=data.universe.markets.investors
  data.states[1]=structuredClone(data.states[0])
  investors[tenant]=investors[corp]
  delete investors[corp]
  assert.equal(investors[tenant].lands.length,1)
  await game(async pilot=>{
    const open=async i=>{
      const s=await charter(pilot,i,1430,927)
      await s.shortcut('planet','p')
      await s.pick('chooseBody',data.stops[0].planet)
      await s.wait(n=>messages.workshop?.pages.planet?.planet===n,data.stops[0].planet)
      return s
    }
    const owner=await open(0)
    const land=async s=>(await s.peek()).pages.planet
    assert(!(await land(owner)).colony)
    await owner.hit('landTab','所有权')
    const visitor=await open(1)
    const {p,wait,snapshot,hit}=visitor
    const b=await land(visitor)
    assert.equal(b.colony.pins.length,3)
    assert(!b.district.title.control)
    assert(b.district.overhead)
    await hit('landTab','设施')
    await hit('landNode','初级加工厂')
    await hit('landVisit')
    await wait(()=>document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'),null,50000)
    const buildings=()=>p.evaluate(()=>messages.descentChart.chart.buildings||[])
    const before=await buildings()
    assert.deepEqual(before.map(x=>x.pin).sort(),[1,2,3])
    const focus=before.find(a=>a.kind==='basic')
    const air=k=>p.locator('#sw-landing [data-air="'+k+'"]').first()
    await air('launch').click()
    await wait(()=>messages.self?.descent?.phase==='air'&&!messages.self.descent.auto,null,110000)
    const position=()=>p.evaluate(()=>messages.self.descent)
    let f=await position()
    assert(f.distance<2)
    assert.equal(f.target,20)
    const version=f.ports.surfaceVersion
    assert.deepEqual(f.mark,focus.at)
    await p.keyboard.press('l')
    const picker=p.locator('.da-works-map select')
    await picker.waitFor()
    const options=()=>picker.locator('option').allTextContents()
    assert.equal((await options()).length,4)
    const raised = p.locator('.da-map canvas[data-relief=ready]')
    await air('proj-relief').click()
    await raised.waitFor()
    await snapshot('handover-before-claim')
    await owner.p.bringToFront()
    const terms=await owner.quote('planetClaim')
    assert.match(terms.warning,/1 处个人殖民地/)
    await owner.sign('planetClaim')
    await owner.wait(()=>messages.workshop.pages.planet.district.title.manager)
    await owner.trade('planetPolicy','本军团')
    const title=(await land(owner)).district.title
    assert.equal(title.port||0,0)
    assert.equal(title.estates.length,1)
    await owner.snapshot('handover-access')
    await p.bringToFront()
    await wait(v=>messages.self.descent.ports.surfaceVersion>v,version,15500)
    await wait(()=>messages.descentChart.chart.buildings?.every(a=>!a.pin&&!a.estate&&!a.mine),null,15500)
    await wait(()=>document.querySelector('.da-works-map select')?.options.length===2,null,13000)
    f=await position()
    const anonymized=await buildings()
    assert.equal(anonymized.length,1)
    assert.equal(anonymized[0].kind,'basic')
    assert.deepEqual(anonymized[0].at,focus.at)
    assert.equal(f.ports.open||0,0)
    assert.equal(f.phase,'air')
    assert.equal(f.surface.site,-1)
    assert(f.surface.block)
    assert(!(await options()).some(label=>label.includes('#3')||label.includes('园区')))
    await raised.waitFor()
    await snapshot('handover-after-claim')
    await p.keyboard.press('l')
    await p.keyboard.press('7')
    await wait(()=>document.querySelector('.da-posts [data-air=factory][aria-pressed=true]'))
    await p.waitForTimeout(1180)
    await snapshot('handover-local')
    await owner.p.bringToFront()
    await owner.hit('estatePick','园区')
    await owner.wait(()=>messages.workshop.pages.planet.estate>0)
    await owner.hit('landTab','设施')
    await owner.hit('landNode','初级加工厂')
    await owner.hit('landVisit')
    await owner.wait(()=>document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'),null,46000)
    const after=await owner.p.evaluate(()=>messages.descentChart.chart.buildings)
    assert.equal(after.length,3)
    for(const b of after){
     assert(b.estate>0)
     assert.deepEqual(b.at,before.find(x=>x.pin===b.pin).at)
    }
    await owner.snapshot('handover-new-owner')
    await p.bringToFront()
    await p.keyboard.press('Home')
    await air('return').click()
    await wait(()=>!messages.self.descent,null,100000)
    console.log('PASS same room, private plot to corporate estate, in-flight refresh, local visual contact, closed port and safe return')
  },{...data,serverBinary})
}

const dir=await mkdtemp(join(tmpdir(),'starwake-plots-'))
try {
  const serverBinary=process.env.SW_SYSTEM_SERVER || join(dir,'server')
  if (!process.env.SW_SYSTEM_SERVER)execFileSync('go',['build','-o',serverBinary,'./cmd/server'])
  const cases=['personal','estate','mine','transfer']
  const one=process.argv.includes('--one')
  if(one)assert.equal(cases.filter(k=>process.argv.includes(k)).length,1,'Choose a known test case')
  models()
  if(!one||process.argv.includes('transfer'))await transfer(serverBinary)
  for(const mode of cases.slice(0,3)){
    if(one&&!process.argv.includes(mode))continue
    const mine=mode==='mine', estate=mode==='estate'
    const data=JSON.parse(execFileSync(serverBinary,['-rehearsal',mine?'quarry':'charter']))
    await game(async pilot=>{
      const {p,wait,hit,shortcut,stable,peek,cmd,pick,trade,snapshot}=await charter(pilot,0,1512,944)
      const page=async()=>(await peek()).pages.planet
      const shot=async id=>{
        await p.waitForTimeout(570)
        await snapshot(mode+'-'+id)
      }
      const air=k=>p.locator('#sw-landing [data-air="'+k+'"]').first()
      const key=k=>p.keyboard.press(k)
      await shortcut('planet','p')
      await pick('chooseBody',data.stops[0].planet)
      await wait(n=>messages.workshop?.pages.planet?.planet===n,data.stops[0].planet)
      assert((await page()).district.overhead,'launch from overhead')
      if(mine) {
        await hit('landTab','军团产线')
        await wait(()=>document.querySelector('.ct-ore-profile'))
        const area=await p.locator('.ct-terrain').first().boundingBox()
        await p.mouse.click(area.x+area.width*.63,area.y+area.height*.58)
        await wait(()=>messages.workshop.pages.planet.district.works[0].flow.km>0)
        await trade('plantBuild')
        await stable('selected-mine')
        await hit('millMine')
      } else {
        assert.equal((await page()).colony.pins.length,3)
        if(estate) {
          await hit('landTab','所有权')
          await trade('planetClaim')
          await wait(()=>messages.workshop.pages.planet.district.title.manager)
          await hit('estatePick','园区')
          await wait(()=>messages.workshop.pages.planet.estate>0)
        } else await hit('landTab','设施')
        await hit('landNode',estate?'开采控制单元':'初级加工厂')
        await stable(mode+'-pin')
        await hit('landVisit')
      }
      const title=mine?'独立矿点':estate?'开采控制单元':'初级加工厂'
      await wait(()=>document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'),null,39000)
      const active=p.locator('.da-prep .da-way[aria-current=true]')
      assert((await active.innerText()).includes(title),await active.innerText())
      const sites=await p.evaluate(()=>messages.descentChart.chart.buildings)
      assert.equal(sites.length,mine?1:3)
      const focus=sites.find(a=>a.kind===(mine?'mine':estate?'ecu':'basic'))
      assert(focus)
      assert.equal(!!focus.estate,estate)
      await shot('approach')
      await air('ports').click()
      await air('facilities').click()
      await p.locator('.da-prep .da-way').filter({hasText:title}).first().click()
      assert((await active.innerText()).includes(title))
      await air('launch').click()
      await wait(()=>messages.self?.descent?.target===20)
      const mark=await p.evaluate(()=>messages.self.descent.mark)
      assert.deepEqual(mark,focus.at)
      console.log(mode,'selected',title,focus.afloat?'water':'land')
      await wait(()=>messages.self?.descent?.phase==='air'&&!messages.self.descent.auto,null,85000)
      await wait(()=>document.querySelector('#sw-landing[data-phase=air] .da-posts [data-air=factory]:not([hidden])'))
      const desc=await p.evaluate(()=>messages.self.descent)
      assert(desc.distance<2,desc.distance)
      assert(desc.surface.site<0)
      assert(desc.surface.block)
      await shot('hover')
      await key('l')
      const picker=p.locator('.da-works-map select')
      await picker.waitFor({state:'visible'})
      assert.equal(await picker.locator('option').count(),sites.length+1)
      await picker.selectOption(String(sites.indexOf(focus)))
      await shot('chart')
      await air('proj-relief').click()
      await p.waitForSelector('.da-map canvas[data-relief=ready]')
      assert.deepEqual(await p.evaluate(()=>messages.self.descent.mark),focus.at)
      await shot('model')
      await p.locator('.da-works-map [data-air=factory]').click()
      const control=p.locator('.da-posts [data-air=factory]')
      await wait(()=>document.querySelector('.da-posts [data-air=factory][aria-pressed=true]'))
      await shot('close')
      await key('u')
      await shot('deck')
      await key('u')
      await key('7')
      await wait(()=>document.querySelector('.da-posts [data-air=factory][aria-pressed=false]'))
      await key('7')
      await wait(()=>document.querySelector('.da-posts [data-air=factory][aria-pressed=true]'))
      if(!mine)for(const [width,height] of [[390,844],[844,390],[1512,944]]){
        await p.setViewportSize({width,height})
        await shot('site-'+width)
        assert(await control.evaluate(b=>{
          const r=b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }),'camera button '+width)
        await key('l')
        await picker.waitFor({state:'visible'})
        await shot('atlas-'+width)
        await key('l')
      }
      await key('Home')
      await air('return').click()
      await wait(()=>!messages.self.descent,null,89000)
      console.log('PASS landing chart, approach, roof, field camera and return',mode)
    },{...data,serverBinary})
  }
} finally {
  await rm(dir,{recursive:true,force:true})
}
