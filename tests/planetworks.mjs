import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

const dir = await mkdtemp(join(tmpdir(), 'starwake-works-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'quarry']))
  const home = data.stops[0]
  await game(async (pilot) => {
    const { p, wait, click, shortcut, stable, peek, hit, pick, close, trade, snapshot } =
      await charter(pilot, 0, 1512, 944)
    const surface = async () => (await peek()).pages.planet
    const read = async () => (await surface()).district.works[0]
    await shortcut('planet','p')
    await pick('chooseBody',home.planet)
    await wait((n)=>messages.workshop?.pages.planet?.planet===n,home.planet)
    await hit('landTab','军团产线')
    await wait(()=>document.querySelector('.ct-ore-profile'))
    const v=await read()
    assert.ok(!v.built && v.admin)
    await stable('ore')
    await pick('resource',(await surface()).resources[1])
    await wait((k)=>messages.workshop.pages.planet.district.works[0].line.raw!==k,v.line.raw)
    const canvas=p.locator('.ct-terrain').first()
    const area=await canvas.boundingBox()
    await p.mouse.click(area.x+area.width*.63, area.y+area.height*.58)
    await wait(()=>messages.workshop.pages.planet.district.works[0].flow.km>0)
    await stable('route')
    await trade('plantBuild')
    const start=await read()
    assert.ok(start.built && start.flow.km>0)
    assert.equal(start.line.made,0)
    await stable('assembly')
    await trade('plantSwitch')
    assert.equal((await read()).line.paused,true)
    await trade('plantSwitch')
    await trade('plantBuild',0)
    assert.equal((await read()).status,'供电不足')
    await stable('blackout')
    await trade('plantBuild',3)
    assert.notEqual((await read()).status,'供电不足')
    for(const [width,height] of [[844,390],[390,844],[1512,944]]){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(380)
      await stable('chain-'+width)
    }
    console.log('assembled',start.flow)
    // Fly over the assets while the server advances real production time.
    await close()
    await p.evaluate(async()=>{
      const T=await import('three')
      const draw=T.Scene.prototype.onBeforeRender
      window.millCheck={ frames:0, parts:0, changed:false }
      let prior
      T.Scene.prototype.onBeforeRender=function(renderer,...rest){
        const node=this.getObjectByName('West processing yard')
        if(node?.visible){
          const mesh=node.getObjectByName('Mill drive')
          if(mesh){
            const meter=window.millCheck
            meter.frames++
            // Count the working yard independently of optional walkways and the vapour mesh.
            meter.parts=node.children.reduce((total,part)=>total+(part.isInstancedMesh?part.count:0),0)
            const next=mesh.instanceMatrix.version
            if(prior!==undefined && prior!==next)meter.changed=true
            prior=next
          }
        }
        return draw.call(this,renderer,...rest)
      }
    })
    await click('#planet-call')
    await click('#planet-desk [data-globe=descent]')
    await wait(()=>document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await click('#sw-landing [data-air=launch]:enabled')
    await wait(()=>messages.self.descent?.phase==='air',null,52000)
    await wait(()=>window.millCheck.changed)
    const go=await p.evaluate(()=>[messages.self.descent.ports.mills[0],window.millCheck])
    assert.ok(go[0] > 0 && go[1].parts>75,JSON.stringify(go))
    await p.keyboard.press('f')
    await wait(()=>messages.self.descent?.phase==='ground')
    await p.keyboard.press('u')
    const view=async(dx,dy)=>{
      await p.mouse.move(760,470)
      await p.mouse.down()
      await p.mouse.move(760+dx,470+dy,{steps:15})
      await p.mouse.up()
      await p.waitForTimeout(930)
    }
    await view(591,66)
    await snapshot('west-yard')
    await p.keyboard.press('Home')
    await view(389,129)
    await snapshot('spur')
    await p.keyboard.press('Home')
    await view(635,91)
    await snapshot('dispatch')
    await p.keyboard.press('Home')
    await view(-486,88)
    await snapshot('east-yard')
    await p.keyboard.press('u')
    await click('#sw-landing [data-air=return]:visible')
    await wait(()=>!messages.self.descent,null,72000)
    await shortcut('planet','p')
    await pick('chooseBody',home.planet)
    await wait((n)=>messages.workshop?.pages.planet?.planet===n,home.planet)
    await hit('landTab','军团产线')
    await wait(()=>messages.workshop.pages.planet.district.works[0].line.cycles>0,null,225000)
    await stable('kiln')
    await wait(()=>messages.workshop.pages.planet.district.works[0].line.stock>0,null,130000)
    assert.ok((await read()).line.first>0)
    await stable('warehouse')
    await trade('plantSend')
    const bond=(await surface()).district.bond
    assert.equal(bond.office[start.flow.item],1)
    await hit('landTab','海关仓')
    await stable('bonded')
    await trade('piCollect')
    assert.ok(!(await surface()).district.bond)
    console.log('PASS physical production, upgrades, power, in-flight yard, refining, shipping and customs',go)
  }, { ...data, serverBinary })
} finally {
  await rm(dir,{recursive:true,force:true})
}
