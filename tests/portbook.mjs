// Chrome + actual checkpoint + two independent authenticated seats.
// The second seat must never receive the route, approach samples or
// selection of the first. The playback UI may only request details.
import {strict as assert} from 'node:assert'
import {game} from './harness.mjs'
import {chartworld} from './chartworld.mjs'

const old=process.argv.includes('--legacy')
const saver=process.argv.includes('--saver')
const seed=await chartworld('portbook')
const book=seed.states[0].portCalls
assert.deepEqual(book.entries.map(e=>e.kind),['auto','passenger','local','coast','auto','auto'])
if(old)delete seed.states[0].portCalls
if(saver)seed.gpu=false
seed.prepare=p=>p.addInitScript(({saver})=>{
  localStorage.swSaver=String(saver)
  localStorage.swSound='off'
  window.lectures=[]
  window.actions=[]
  const send=WebSocket.prototype.send
  WebSocket.prototype.send=function(payload){
    if(typeof payload==='string'){
      const {op,mode}=JSON.parse(payload)
      if(op!=='join')actions.push([op,mode])
    }
    return send.apply(this,arguments)
  }
  window.testOnSnapshot=m=>{
    if(m.type==='portbook')lectures.push(m.book?.serial)
  }
},{saver})

await game(async(pilot,errors,companion)=>{
  const {p,wait,click,tab,close,snapshot}=await pilot(1440,900,0)
  p.on('pageerror',e=>console.error(e.stack))
  const other=await companion(1)
  const query=new Promise(resolve=>{other.onSnapshot=m=>{if(m.type==='portbook')resolve(m.book)}})
  other.send('brief',{mode:'portbook',target:seed.pilotIds[0]})
  await wait(()=>messages.self.docked&&messages.self.class===152&&!!messages.brief?.career.travel)
  assert.equal(await Promise.race([query,p.waitForTimeout(5000).then(()=>false)]),null)
  assert(!other.brief?.portSerial)
  other.close()
  const asBefore=()=>p.evaluate(()=>[messages.self.class,messages.self.credits,messages.self.citadel,
    messages.self.docked,messages.brief.career.travel,messages.brief.career.berths])
  const initial=await asBefore()
  const enter=async()=>{
    await p.keyboard.press('Alt+m')
    await tab('travel')
    await wait(()=>document.querySelector('.tl-plate canvas')?.width>250)
    assert.match(await p.innerText('.tl-ends'),/白鹿天垒/)
    await click('[data-do=visitOpen]')
  }
  const visit=async()=>wait(()=>document.querySelector('.visit-plot[data-mounted]'))
  await enter()
  if(old){
    await wait(()=>document.querySelector('.visit-prior'))
    const hint=await p.innerText('.visit-prior')
    assert.match(hint,/白鹿天垒/)
    assert.match(hint,/太阳熔炉/)
    assert.match(hint,/无法判断/)
    assert.equal(await p.locator('.visit-list button,.visit-plot').count(),0)
    assert.deepEqual(await p.evaluate(()=>lectures),[])
    await snapshot('visits-prior')
    await close()
    return
  }
  await visit()
  assert.deepEqual(await p.evaluate(()=>messages.portbook.book),book)
  assert.deepEqual(await p.evaluate(()=>lectures),[book.serial])
  const list=p.locator('.visit-list button')
  assert.equal(await list.count(),6)
  const row=book.entries[0]
  const article=p.locator('.visit-book article')
  const control=article.locator('input[type=range]')
  const number=n=>n.toLocaleString('en-US')
  const line=await article.innerText()
  for(const phase of [row.align,row.warp,row.ticks,row.align+row.warp+row.ticks])
    assert(line.includes((phase/5).toFixed(1)+' s'),line)
  const pose=async sample=>{
    const [tick,gap,speed]=sample
    await control.fill(String(tick))
    assert.equal(await article.locator('[data-gap]').innerText(),number(gap)+' m')
    assert.equal(await article.locator('[data-speed]').innerText(),number(speed)+' m/s')
    assert.equal(await article.locator('output').innerText(),(tick/5).toFixed(1)+' / '+(row.ticks/5).toFixed(1)+' s')
    assert.match(await control.getAttribute('aria-valuetext'),/m\/s/)
  }
  if(!saver){
    await wait(()=>document.querySelector('.visit-space[data-view=tracking]')?.dataset.hull==='166')
    assert.equal(await p.getAttribute('.visit-space','data-port'),'5334')
    await snapshot('visits-start')
    await click('.visit-vantage button')
    await wait(()=>document.querySelector('.visit-space[data-view=overview] .visit-pin:not([hidden])'))
    await snapshot('visits-wide')
    await click('.visit-vantage button')
    await wait(()=>document.querySelector('.visit-space[data-view=tracking]'))
    const stage=await p.locator('.visit-space canvas').boundingBox()
    const x=stage.x+stage.width/2,y=stage.y+stage.height/2
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x-115,y+38,{steps:6})
    await p.mouse.up()
    await p.mouse.wheel(0,-82)
  }else{
    assert.equal(await p.locator('.visit-plot canvas').count(),0)
    assert(await p.locator('.visit-path').isVisible())
    assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(x=>x.name.endsWith('/portcamera.js'))),false)
    await snapshot('visits-quiet')
  }
  const before=await p.evaluate(()=>actions.length)
  for(const sample of row.path)await pose(sample)
  await click('.visit-controls [data-run]')
  await wait(()=>document.querySelector('.visit-plot input')?.value>0&&document.querySelector('[data-run]')?.innerText==='暂停')
  await click('.visit-controls [data-rate]')
  assert.equal(await article.locator('[data-rate]').innerText(),row.ticks>400?'16×':'8×')
  await click('#dialog [data-do=minimize]')
  await wait(()=>document.querySelector('#dialog.folded')&&document.querySelector('.visit-plot [data-run]')?.textContent==='回放')
  const scrub=await control.inputValue()
  await p.waitForTimeout(380)
  assert.equal(await control.inputValue(),scrub)
  await click('#dialog [data-do=minimize]')
  await pose(row.path[0])
  await control.press('End')
  assert.equal(await control.inputValue(),String(row.ticks))
  await control.press('Home')
  assert.equal(await control.inputValue(),'0')
  assert.deepEqual(await asBefore(),initial)
  assert.deepEqual(await p.evaluate(()=>lectures),[book.serial])
  const ops=await p.evaluate(n=>actions.slice(n).map(q=>q[0]).filter(x=>!['brief','ping','sync'].includes(x)),before)
  assert.deepEqual(ops,[])
  for(const [width,height] of [[320,568],[568,320],[390,844],[640,720],[768,820],[1024,720],[1366,768],[1440,900]]){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(120)
    await control.scrollIntoViewIfNeeded()
    const report=await p.evaluate(()=>{
      const bad=[]
      for(const q of ['.visit-book','.visit-book header','.visit-body','.visit-book article','.visit-measures','.visit-plot','.visit-stage','.visit-controls']){
        for(const el of document.querySelectorAll(q)){
          const rect=el.getBoundingClientRect()
          if(rect.width<2||rect.left< -1||rect.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)bad.push([q,rect.left,rect.right,el.clientWidth,el.scrollWidth])
        }
      }
      return bad
    })
    assert.deepEqual(report,[],String(width)+' px '+JSON.stringify(report))
    if(!saver)await snapshot('visits-width-'+width)
  }
  for(const i of [1,2,3,4,5,0]){
    await list.nth(i).click()
    const r=book.entries[i]
    assert.equal(await list.nth(i).getAttribute('aria-pressed'),'true')
    assert((await article.innerText()).includes(r.name))
    if(r.path){
      await visit()
      if(!saver)await wait(()=>document.querySelector('.visit-space canvas'))
      assert.equal(await control.inputValue(),'0')
      assert.equal(await p.getAttribute('.visit-plot input','max'),String(r.ticks))
    }else{
      assert.equal(await p.locator('.visit-stage,.visit-controls').count(),0)
      if(i===1)assert.match(await article.innerText(),/登上自有舰/)
      else assert.match(await article.innerText(),/仅折航 · 30 km/)
    }
    if(!saver)await snapshot('visits-item-'+i)
  }
  assert.deepEqual(await asBefore(),initial)
  await click('[data-do=visitBack]')
  await wait(()=>!!document.querySelector('.tl-plate canvas'))
  await click('[data-do=visitOpen]')
  await visit()
  assert.deepEqual(await p.evaluate(()=>lectures),[book.serial])
  await close()
  await wait(()=>!document.querySelector('.visit-plot'))
  await p.reload()
  await wait(()=>messages.brief?.portSerial&&messages.self?.docked&&document.querySelector('#dossier button'))
  assert.deepEqual(await p.evaluate(()=>lectures),[])
  await enter()
  await visit()
  assert.deepEqual(await p.evaluate(()=>messages.portbook.book),book)
  await close()
  if(!saver){
    await click('#services [data-tab=fleet][data-item="1"]')
    await click('.fitcard [data-do=passage]')
    await click('#port-ticket [data-arrive=pod]')
    await wait(()=>messages.self.shuttle?.podOnly)
    const ticks=await p.evaluate(()=>messages.self.shuttle.total)
    await close()
    await wait(()=>document.querySelector('#services .passenger-receipt [data-act=port-book]'),null,22000)
    await snapshot('visits-disembark')
    await click('#services [data-act=port-book]')
    await wait(()=>messages.portbook?.book?.serial>messages.brief.portSerial-1&&document.querySelector('.visit-passenger')&&messages.self.class===214)
    const receipt=await p.evaluate(()=>messages.portbook.book.entries[0])
    assert.equal(receipt.hull,152)
    assert.equal(receipt.kind,'passenger')
    assert.equal(receipt.ticks,ticks)
    assert.equal(receipt.boarded,215)
    assert(!receipt.path)
    assert.deepEqual(await p.evaluate(()=>lectures),[book.serial,book.serial+1])
    assert.match(await article.innerText(),/太空舱/)
    await snapshot('visits-passenger')
  }
  assert.deepEqual(errors,[])
},seed)
console.log('PASS port history and owner-only playback',old?'legacy':saver?'saver':'3D')

