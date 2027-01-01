// Follow a factory from the industrial survey into an independent practice flight.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'

const lobby = await openLobby(0)
const folder = process.env.SW_TEST_ARTIFACTS
const errors = []
let browser
try {
  if (folder) await mkdir(folder,{recursive:true})
  browser = await chromium.launch({channel:'chrome',args:['--enable-gpu']})
  const p = await browser.newPage({locale:'zh-CN',viewport:{width:1512,height:1000},hasTouch:true})
  p.setDefaultTimeout(12500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if (m.type()==='error') errors.push(m.text().slice(0,105))})
  await p.addInitScript(()=>{
    const proto = CanvasRenderingContext2D.prototype
    const text = proto.fillText
    proto.fillText = function(name,x,y,...args) {
      if (typeof name === 'string' && /^[ABC]-0[123] 厂区/.test(name)) {
        const loc = new DOMPoint(x,y).matrixTransform(this.getTransform())
        this.canvas.factoryTag = {name,x:loc.x / this.canvas.width,y:loc.y / this.canvas.height}
      }
      text.call(this,name,x,y,...args)
    }
  })
  const shot = async tag=>{
    await p.waitForTimeout(370)
    if (folder) await p.screenshot({path:join(folder,tag+'.jpg'),quality:97})
  }
  await p.goto(lobby.origin+'/?yard=quarry')
  await p.click('#embark:enabled')
  await p.waitForSelector('#stage[data-ready=true]',{timeout:28500})
  const f=p.frames().find(frame=>frame!==p.mainFrame())
  const key=k=>p.keyboard.press(k)
  const air=id=>f.locator('#sw-landing [data-air="'+id+'"]')
  const res='.ct-terrain'
  const local='.da-map canvas'
  const tag=async sel=>{
    await f.waitForFunction(sel=>document.querySelector(sel)?.factoryTag?.name?.startsWith('A-01 厂区'),sel)
    const canvas=f.locator(sel).first()
    const point=await canvas.evaluate(el=>el.factoryTag)
    assert(point.x>0&&point.y>0&&point.x<1&&point.y<1)
    const box=await canvas.boundingBox()
    return {name:point.name, click:()=>p.mouse.click(box.x+box.width*point.x,box.y+box.height*point.y)}
  }
  const quote=async name=>{
    await f.locator('#content [data-cmd=quote]').filter({hasText:name}).first().click()
    await f.click('.ct-veil [data-cmd=commit]:enabled')
    await f.waitForSelector('.ct-veil',{state:'hidden'})
  }
  try {
    await f.waitForSelector('.ct-ore-profile')
    assert.equal(await f.locator('[data-cmd=millVisit]').count(),0)
    assert.ok(!await f.locator(res).first().evaluate(el=>el.factoryTag))
    await quote('整线投建')
    const survey=await tag(res)
    await shot('survey')
    console.log('survey',survey.name)
    await survey.click()
    await f.waitForSelector('[data-cmd=millFind]')
    await f.locator('.ct-landplot [data-cmd=set]').filter({hasText:/^轨道$/}).click()
    const directory=f.locator('.ct-landplot [data-cmd=millSite]').filter({hasText:/A-01 厂区/})
    await directory.waitFor()
    await shot('orbit')
    await directory.click()
    await tag(res)
    await quote('全线暂停')
    await f.waitForFunction(sel=>document.querySelector(sel)?.factoryTag?.name.includes('停机'),res)
    await shot('paused')
    await quote('恢复生产')
    await f.waitForFunction(sel=>!document.querySelector(sel)?.factoryTag?.name.includes('停机'),res)
    await f.click('[data-cmd=millFind]')
    await f.click('[data-cmd=millVisit]:enabled')
    await f.waitForSelector('#sw-landing.da-ready [data-air=launch]:enabled')
    assert.match(await f.locator('.da-way[aria-current=true]').first().innerText(),/厂区/)
    await shot('preflight')
    await air('launch').click()
    await f.waitForSelector('#sw-landing[data-phase=air]',{timeout:65000})
    await key('f')
    await f.waitForSelector('#sw-landing[data-phase=ground]',{timeout:24000})
    await f.waitForSelector('.da-posts [data-air=factory]:visible')
    await shot('apron')
    await key('l')
    await f.waitForSelector(local)
    await air('plantview').click()
    const label=await tag(local)
    console.log('flight',label.name)
    await shot('flight')
    const relief=f.locator(local+'[data-relief=ready]')
    await air('proj-relief').click()
    await relief.waitFor()
    assert.match((await tag(local)).name,/^A-01 厂区/)
    await shot('relief-mill')
    await air('liftview').click()
    await p.waitForTimeout(200)
    await relief.waitFor()
    assert.equal(await air('proj-relief').getAttribute('aria-current'),'true')
    await shot('relief-lift')
    await air('proj-flat').click()
    await p.waitForTimeout(420)
    await shot('planet')
    await air('plantview').click()
    await p.waitForTimeout(420)
    await (await tag(local)).click()
    await f.locator('.da-works-map [data-air=factory]').click()
    await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=true]')
    await p.waitForTimeout(650)
    await shot('camera')
    await key('u')
    await shot('close')
    const lens=f.locator('.da-posts [data-air=inspectMill]')
    // The tool bar is hidden while filming. Both digit keys still work.
    await key('9')
    await shot('walking-beam')
    await key('u')
    for(const text of ['看矿斗','看精炼炉','看风机','看仓库','看全线']){
      assert.equal(await lens.locator('span').innerText(),text)
      await key('9')
    }
    assert.equal(await lens.locator('span').innerText(),'看抽采机')
    await key('Home')
    await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=false]')
    assert(!(await lens.isVisible()))
    await key('9')
    assert(!(await lens.isVisible()))
    await key('7')
    await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=true]')
    for (const [width,height] of [[320,690],[390,844],[844,390],[1512,1000]]) {
      await p.setViewportSize({width,height})
      await p.waitForTimeout(500)
      const control=f.locator('.da-posts [data-air=factory]')
      const interact=await control.evaluate(b=>{
        const r=b.getBoundingClientRect()
        return r.x>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
      await shot('factory-'+width)
      assert(interact,'factory camera at '+width)
      assert.equal(await lens.locator('span').innerText(),'看抽采机')
      assert(!await f.locator('.da-touch').isVisible())
      const visible=await lens.evaluate(b=>{
        const r=b.getBoundingClientRect()
        return r.x>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
      assert(visible,'inspection camera at '+width)
      await lens.tap()
      await lens.tap()
      assert.equal(await lens.locator('span').innerText(),'看精炼炉')
      await shot('carriers-'+width)
      await key('l')
      await air('plantview').tap()
      await shot('map-'+width)
      await air('proj-relief').tap()
      await relief.waitFor()
      await shot('relief-'+width)
      const controls=await f.locator('.da-tape button').evaluateAll(buttons=>buttons.every(b=>{
        const r=b.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
      }))
      assert(controls,'flight atlas controls at '+width)
      await f.locator('.da-works-map [data-air=factory]').tap()
      await f.waitForSelector('#sw-landing[data-phase=ground]')
      await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=true]')
      await control.tap()
      await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=false]')
      await control.tap()
      await f.waitForSelector('.da-posts [data-air=factory][aria-pressed=true]')
    }
    await key('w')
    await f.waitForSelector('#sw-landing:not([data-phase=ground])')
    assert(!await f.locator('.da-posts [data-air=factory]').isVisible())
    assert(!await lens.isVisible())
    await p.click('#exit')
    if(await p.isVisible('#confirm'))await p.click('#confirm')
    await p.waitForSelector('#embark:enabled')
    assert.deepEqual(errors,[])
    console.log('PASS factory map, live operation, site approach, landing, visit and departure',browser.version())
  } catch(e) {
    await shot('failure')
    console.error(errors.slice(-2))
    throw e
  }
} finally {
  await browser?.close()
  await lobby.close()
}
