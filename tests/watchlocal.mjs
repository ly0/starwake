// The observer uses an unmodified browser and public local list. A
// second browser, two independent gate travellers and three ordinary
// sockets fly in the same disposable high-security system.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
const src = 16, dst = 0
const here = { Sector: dst, Orbit: gateWay(dst, src) }
const there = { Sector: src, Orbit: gateWay(src, dst), X: -4.1, Y: 10.4 }
const states = [
  { ...here, X:-11, Y:4, Z:2 },
  { ...there, Law: {suspect:Math.floor(Date.now()/1000)+360} },
  { ...there, X:-11.5, Law: {standing:-495} },
  { ...there, X:-7.8, Y:14, Law: {standing:-250} },
  { Sector:dst, Orbit:0, X:12, Y:3, Law: {suspect:Math.floor(Date.now()/1000)+360} },
  { ...here, X:1, Y:8, Z:-2 },
  { ...here, X:3, Y:1, Z:3, Law: {suspect:Math.floor(Date.now()/1000)+360} },
]
const pilotNames=['白沙','渡影','临界之下','往来旅人','在远方','纵星者','逐潮客']
const pilotIds = states.map((_,i)=>'u000000000002aa0'+i)
const row = (i)=>`#rows [data-select="${pilotIds[i]}"]`
const member = (i)=>`#shade-panel [data-local-id="${pilotIds[i]}"]`
const route = {origin:src+1, target:gateKey(src,dst), value:dst}
await game(async(pilot,errors,companion)=>{
  const a = await pilot(1640,964,0)
  const {p, click, wait, snapshot}=a
  const b = await pilot(1320,798,1)
  const home = await companion(4,'s2')
  await companion(5,'s3')
  await companion(6,'s1')
  await wait(()=>messages.scene.local?.length===4)
  const act = x=>p.keyboard.press(x)
  const read = i=>p.locator(member(i)).innerText()
  const chip = i => p.locator(member(i)+' [data-veil=reason]')
  const detail = p.locator('#local-reason')
  const why = async i => {
    await chip(i).click()
    await detail.waitFor()
    assert.equal(await chip(i).getAttribute('aria-expanded'),'true')
    assert.equal(await detail.locator('b').textContent(),pilotNames[i])
    return detail.innerText()
  }
  await click(row(5))
  await click('#commands [data-act="inspect"]')
  await click('#content .private-entry')
  await click('.mark-options [data-score="-2"]')
  await wait(id=>messages.social?.book.marks?.[id]===-2,pilotIds[5])
  await a.close()
  await act('Alt+i')
  const box = p.locator('#shade-panel[open][data-mode=local]')
  await box.waitFor()
  assert.match(await read(5), /中立/)
  assert.match(await read(5), /私·避让/)
  assert.match(await read(6), /嫌疑/)
  assert.match(await read(4), /嫌疑/)
  home.send('chat',{text:'本地航行测试'})
  await wait(()=>messages.chat?.text==='本地航行测试')
  await p.locator('#messages [data-offence="suspect"]').waitFor({state:'attached'})
  assert.doesNotMatch(await read(4), /同场|在港| km| m|中立/)
  assert.match(await why(5),/受保护[\s\S]*仅自己可见，不改变许可/)
  await snapshot('reason-personal')
  const farReason=await why(4)
  assert.match(farReason,/仅见呼号/)
  assert.doesNotMatch(farReason,/追踪|通缉|隐匿|同站|可交战| km/)
  await click('[data-scope-local=marked]')
  assert(await detail.isHidden())
  assert.equal(await detail.locator('[data-reason-text]').textContent(),'')
  assert.equal(await box.locator('[data-local-id]').count(),1)
  await click('[data-scope-local=here]')
  assert.equal(await box.locator('[data-local-id]').count(),2)
  await click('[data-scope-local=all]')
  await b.click('#rows [data-select="'+route.target+'"]')
  await b.p.keyboard.press('d')
  await b.wait(id=>messages.scene.sector.id===id && !!messages.scene.reception?.[messages.self.id],dst)
  await p.locator(member(1)).waitFor()
  assert.doesNotMatch(await read(1), /同场|巡缉|门| km| m|隐匿|通缉/)
  const travellers = await Promise.all([companion(2),companion(3,'s2')])
  for(const x of travellers) x.send('jump',route)
  await wait(()=>messages.scene.local.length===7)
  await wait(()=>document.querySelectorAll('#shade-panel [data-local-id]').length===7)
  for(const i of [1,2,3]){
    assert.doesNotMatch(await read(i),/通缉|同场|巡缉| km| m|隐匿|门/)
    assert.equal(await p.locator(row(i)).count(),0)
  }
  assert.match(await read(1),/嫌疑/)
  assert.equal(await p.locator(member(1)+' [data-veil=select]').count(),0)
  assert.deepEqual(await p.evaluate(ids=>messages.scene.local.filter(x=>ids.includes(x.id)).map(x=>Object.keys(x).sort()),pilotIds.slice(1,4)),[['flag','id','name'],['id','name'],['id','name']])
  assert(await p.evaluate(()=>!messages.scene.reception && messages.scene.flashes?.length && messages.scene.flashes.every(x=>Object.keys(x).every(k=>['frame','at','count'].includes(k)))))
  await snapshot('watch-names')
  const arrivalReason=await why(1)
  assert.equal(arrivalReason.replace(pilotNames[1],''),farReason.replace(pilotNames[4],''))
  await box.locator('input').fill('渡影')
  assert.equal(await box.locator('[data-local-id]').count(),1)
  await box.locator('input').fill('')
  await b.click('#veil-open')
  await b.click('[data-veil=ask]')
  await b.click('[data-veil=reveal]')
  await wait(id=>messages.scene.entities.some(e=>e.id===id),pilotIds[1])
  await wait(()=>document.querySelector('#local-reason strong')?.textContent==='可交战')
  assert.doesNotMatch(await detail.innerText(),/仅见呼号/)
  await detail.locator('button').click()
  assert(await detail.isHidden())
  assert(await chip(1).evaluate(el=>document.activeElement===el))
  for(const x of travellers) {
    assert(x.scene?.reception?.[x.self.id])
    x.send('revealAtGate',{origin:dst+1, item:here.Orbit, target:gateKey(dst,src),ref:x.scene.frame})
  }
  await wait(ids=>ids.every(id=>messages.scene.entities.some(e=>e.id===id)),pilotIds.slice(1,4))
  await wait(q=>document.querySelector(q)?.innerText.includes('通缉'),member(2))
  assert.doesNotMatch(await read(3),/通缉|巡缉/)
  assert.match(await read(1),/同场/)
  assert.match(await read(2),/通缉/)
  await snapshot('watch-visible')
  await wait(ids=>ids.every(id=>messages.scene.entities.some(e=>e.flag==='marshal' && e.target===id)),pilotIds.slice(2,4))
  await wait(q=>document.querySelector(q)?.innerText.includes('巡缉舰追踪'),member(3))
  assert.match(await read(2),/巡缉舰追踪/)
  assert.match(await read(2),/通缉/)
  assert.match(await read(3),/中立/)
  assert.match(await read(3),/巡缉舰追踪/)
  assert.match(await read(5),/私·避让/)
  assert.doesNotMatch(await read(5),/通缉|巡缉/)
  assert(!home.scene.entities.some(e=>pilotIds.slice(1,4).includes(e.id)))
  assert.equal(home.scene.local.length,7)
  await p.mouse.move(4,2)
  await snapshot('watch-marshal')
  assert.match(await why(2),/可交战[\s\S]*公开通缉线/)
  assert.match(await why(3),/受保护[\s\S]*单凭追踪不能交战/)
  await snapshot('reason-neutral')
  await p.setViewportSize({width:390,height:844})
  await p.waitForTimeout(210)
  await snapshot('watch-small')
  assert.equal(await p.locator('.veil-list').evaluate(x=>x.scrollWidth>x.clientWidth+1),false)
  for (const [width,height] of [[320,568],[812,375],[568,320]]) {
    await p.setViewportSize({width,height})
    await p.waitForTimeout(130)
    assert(await box.evaluate(el=>[el,...el.querySelectorAll('.veil-list,.veil-member,#local-reason')].every(c=>c.scrollWidth<=c.clientWidth+1)))
    assert(await detail.isVisible())
  }
  await p.setViewportSize({width:1640,height:964})
  await click(member(1)+' [data-veil=select]')
  await box.waitFor({state:'hidden'})
  await p.locator(row(1)+'.active').waitFor()
  await wait(id=>messages.scene.entities.some(e=>e.kind==='guard' && e.flag==='patrol') && messages.scene.entities.some(e=>e.id===id && e.flag==='outlaw'),pilotIds[2])
  await snapshot('watch-grid')
  await act('Alt+i')
  await why(4)
  home.close()
  await wait(()=>messages.scene.local.length===6)
  await detail.waitFor({state:'hidden'})
  assert.equal(await detail.locator('[data-reason-text]').textContent(),'')
  await p.locator('#messages .local-offence').waitFor({state:'detached'})
  assert.match(await p.locator('#messages').textContent(),/本地航行测试/)
  assert.deepEqual(errors,[])
  console.log('PASS 7 live pilots, 2 browsers. Roster-only until visible, private/neutral, suspect, outlaw, and two pursuers alongside a routine patrol.')
},{states,pilotNames,pilotIds,gpu:!!process.env.SW_WATCH_RENDER})
