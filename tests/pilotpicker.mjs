import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {mkdtemp,rm,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const d=await mkdtemp(join(tmpdir(),'profile-return-'))
const executable=process.argv[2]||join(d,'server')
if(!process.argv[2])execFileSync('go',['build','-o',executable,'./cmd/server'])
const issues=[]
const server=spawn(executable,['-data',join(d,'isolated'),'-addr','127.0.0.1:0'],{stdio:['ignore','ignore','pipe']})
let context
try{
 const base=(await once(server.stderr,'data'))[0].toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
 server.stderr.resume()
 const track=async p=>{
  p.on('pageerror',e=>issues.push(String(e)))
  await p.addInitScript(()=>{
   window.socketsOpened=0; class Track extends WebSocket{constructor(...args){super(...args); window.socketsOpened++; this.addEventListener('message',(e)=>{
    if(typeof e.data==='string'){
     const v=JSON.parse(e.data)
     if(v.type==='welcome')window.seat={id:v.id,name:v.name}
    }
   })}}
   window.WebSocket=Track
  })
 }
 const enter=async (suffix='',profile='chrome')=>{
  context=await chromium.launchPersistentContext(join(d,profile),{channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader','--use-angle=metal'],viewport:{width:1440,height:927}})
  const p=context.pages()[0]||await context.newPage()
  await track(p)
  await p.goto(base+suffix)
  return p
 }
 const ready=async p=>{
  await p.waitForFunction(()=>window.seat && localStorage['swCharter.'+window.seat.id] && !document.querySelector('#origins') && document.querySelector('#dossier button'))
  return p.evaluate(()=>window.seat)
 }
 const enroll=async(p,n)=>{
  await p.locator('[data-faction="'+n+'"]').click()
  await p.locator('.og-next').click()
  await p.locator('[data-blood="2"]').click()
  await p.locator('[data-school="1"]').click()
  await p.locator('[name=callsign]').fill('寄星回航'+n)
  await p.locator('.og-enter').click()
  const a=await ready(p)
  assert.equal(a.name,'寄星回航'+n)
  return a
 }
 const one=await enroll(await enter(),1)
 await context.close()
 assert.deepEqual(await ready(await enter()),one)
 console.log('PASS Chrome process exit, new window on same origin, same authenticated pilot')
 await context.close()
 const two=await enroll(await enter('?enroll=1'),2)
 assert.notEqual(one.id,two.id)
 await context.close()
 const page=await enter('?enroll=1')
 await page.locator('#origins [data-charter]').first().waitFor()
 assert.equal(await page.locator('#origins [data-charter]').count(),2)
 await page.locator('#origins [data-charter="'+one.id+'"]').click()
 assert.deepEqual(await ready(page),one)
 await context.close()
 assert.deepEqual(await ready(await enter()),one)
 console.log('PASS 2 saved identities, explicit older pilot selection and another full Chrome restart')
 const primary=context.pages()[0]
 const companion=await context.newPage()
 await track(companion)
 await companion.goto(base+'?pilots='+two.id)
 await companion.locator('.pp-target').waitFor()
 const forge=companion.locator('.pp-registry a[href="/foundry.html"]')
 assert.equal(await forge.getAttribute('target'),'_blank')
 assert.ok((await forge.getAttribute('rel')).split(' ').includes('noopener'))
 const [visitor]=await Promise.all([context.waitForEvent('page'),forge.click()])
 await visitor.waitForURL(base+'foundry.html*')
 await visitor.locator('#start').waitFor()
 assert.equal(await visitor.evaluate(()=>window.opener===null),true)
 assert.equal(await companion.evaluate(()=>window.socketsOpened),0)
 assert.deepEqual(await ready(primary),one)
 await visitor.close()
 const clinic=companion.locator('.pp-registry a[href="/clinic.html"]')
 assert.equal(await clinic.getAttribute('target'),'_blank')
 assert.ok((await clinic.getAttribute('rel')).split(' ').includes('noopener'))
 const showcase=companion.locator('.pp-registry a[href="/showroom.html"]')
 assert.equal(await showcase.getAttribute('target'),'_blank')
 assert.match(await companion.locator('.pp-registry kbd').textContent(),/^(?:⌘ D|Ctrl \+ D)$/)
 assert.ok((await companion.title()).includes(two.name))
 assert.ok((await showcase.getAttribute('rel')).split(' ').includes('noopener'))
 assert.equal(await companion.locator('[data-pilot]').count(),2)
 assert.equal(await companion.locator('.pp-target').getAttribute('data-pilot'),two.id)
 assert.equal(await companion.evaluate(()=>window.socketsOpened),0)
 const proof=process.env.SW_TEST_ARTIFACTS
 if(proof){
   await mkdir(proof,{recursive:true})
   for(const [width,height] of [[1440,900],[390,844]]){
     await companion.setViewportSize({width,height})
     await companion.waitForFunction(()=>[...document.querySelectorAll('#origins img')].every(x=>x.naturalWidth>0))
     await companion.screenshot({path:join(proof,'chooser-'+width+'.jpg')})
     assert(await companion.evaluate(()=>[...document.querySelectorAll('#origins,.pp-pilot,.pp-registry,.pp-list,.pp-registry footer')].every(el=>el.scrollWidth<=el.clientWidth+1)))
   }
 }
 await companion.locator('.pp-target').click()
 assert.deepEqual(await ready(companion),two)
 assert.deepEqual(await ready(primary),one)
 assert(await primary.evaluate(id=>JSON.parse(localStorage['swCharter.'+id]).token===localStorage.swPilot,two.id))
 const phrase='pilot-test-pass-phrase'
 await primary.locator('#pilot').click()
 await primary.locator('.paneTabs [data-tab=account]').click()
 await primary.locator('#passphrase').fill(phrase)
 await primary.locator('#repeatPhrase').fill(phrase)
 const download=primary.waitForEvent('download')
 await primary.locator('[data-form=backup] button').click()
 const saved=await download
 assert.equal(saved.suggestedFilename(),'starwake-'+one.id+'.swi')
 const file=join(d,'pilot.swi')
 await saved.saveAs(file)
 await primary.reload()
 assert.deepEqual(await ready(primary),one)
 await companion.reload()
 assert.deepEqual(await ready(companion),two)
 console.log('PASS restoring both open tabs preserves each pilot')
 // A third tab explicitly selects the first pilot, even though the second
 // pilot is now the default. A refusal cannot silently change that choice.
 const blocked=await context.newPage()
 await track(blocked)
 const online=async()=> (await (await fetch(base+'health')).json()).online
 const waitForSeats=async count=>{
   for(let i=0;i<80&&await online()!==count;i++)await blocked.waitForTimeout(100)
   assert.equal(await online(),count)
 }
 assert.equal(await primary.title(),one.name+' · 星潮')
 assert.equal(await companion.title(),two.name+' · 星潮')
 await blocked.goto(base+'?pilots='+one.id)
 await blocked.locator('.pp-target').click()
 const busy=blocked.locator('.pp-inuse[open]')
 const retry=busy.locator('[data-act=reconnect]')
 await retry.waitFor()
 assert.equal(await busy.locator('strong').innerText(),one.name)
 assert.match(await busy.locator('kbd').innerText(),/^(⌘ ⇧ A|Ctrl \+ Shift \+ A)$/)
 assert.equal(await blocked.locator('#disconnected [data-act=guest]').count(),0)
 assert(await blocked.evaluate(id=>{
   const t=JSON.parse(localStorage['swCharter.'+id]).token
   return !window.seat && t===sessionStorage.swPending && t!==localStorage.swPilot &&
     !document.body.innerText.includes(t) && !location.href.includes(t) && !document.title.includes(t)
 },one.id))
 for(const [width,height] of [[1440,900],[390,844],[320,568],[568,320]]){
    await blocked.setViewportSize({width,height})
    // Wait for the compositor to present the resized WebGL surface as well as the modal.
    await blocked.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))))
    assert(await busy.evaluate(el=>{
      const rect=el.getBoundingClientRect()
      return el.scrollWidth<=el.clientWidth+1&&el.matches(':modal')&&rect.top>=0&&rect.bottom<=innerHeight&&
        [...el.querySelectorAll('button')].every(button=>{
          const {x,y,width,height}=button.getBoundingClientRect()
          return document.elementFromPoint(x+width/2,y+height/2)===button
        })
    }))
    if(proof)await blocked.screenshot({path:join(proof,'occupied-'+width+'.jpg')})
 }
 await blocked.keyboard.press('Escape')
 assert(await busy.isVisible())
 await blocked.setViewportSize({width:1440,height:900})
 await retry.click()
 await retry.waitFor()
 assert.equal(await busy.locator('strong').innerText(),one.name)
 await waitForSeats(2)
 assert.equal(await blocked.evaluate(()=>window.socketsOpened),2)
 await busy.locator('[data-busy-pilots]').click()
 const other=blocked.locator('[data-pilot="'+one.id+'"]')
 await other.waitFor()
 assert(await blocked.evaluate(()=>!sessionStorage.swPending && !window.socketsOpened))
 await other.click()
 await retry.waitFor()
 await blocked.reload()
 await retry.waitFor()
 assert.equal(await busy.locator('strong').innerText(),one.name)
 await primary.close()
 await waitForSeats(1)
 await retry.focus()
 await retry.press('Enter')
 assert.deepEqual(await ready(blocked),one)
 assert.deepEqual(await ready(companion),two)
 assert.equal(await blocked.title(),one.name+' · 星潮')
 assert.equal(await busy.count(),0)
 assert(await blocked.evaluate(()=>!sessionStorage.swPending&&window.socketsOpened===2))
 await waitForSeats(2)
 console.log('PASS duplicate refusal, retry, picker, reload and keyboard recovery retain the requested pilot')
 await context.close()
 // The bookmarked activity waits for an explicit selection and never flies the ship.
 await waitForSeats(0)
 const patrol=await enter('?pilots='+one.id+'&pve=patrol')
 await patrol.locator('#pick-title').waitFor()
 assert.match(await patrol.locator('#pick-title').innerText(),/作战行动/)
 assert.equal(await patrol.evaluate(()=>window.socketsOpened),0)
 const orders=[]
 patrol.on('websocket',ws=>ws.on('framesent',({payload})=>{
   if(typeof payload==='string'){
     const m=JSON.parse(payload)
     orders.push([m.op,m.mode])
   }
 }))
 await patrol.locator('[data-pilot="'+one.id+'"]').click()
 assert.deepEqual(await ready(patrol),one)
 await patrol.locator('.op-center').waitFor({timeout:12000})
 assert.match(await patrol.locator('.op-center').innerText(),/失联的巡灯艇/)
 assert(orders.some(([op,mode])=>op==='operations'&&mode==='list'))
 assert(!orders.some(([op,mode])=>op==='undock'||op==='warp'||op==='attack'||op==='operations'&&mode!=='list'))
 assert.equal(new URL(patrol.url()).search,'')
 if(process.env.SW_TEST_ARTIFACTS)await patrol.screenshot({path:join(process.env.SW_TEST_ARTIFACTS,'patrol-entry.jpg'),quality:91})
 await context.close()
 console.log('PASS patrol bookmark, correct selected pilot, brief only and no helm orders')
 // A different, empty profile cannot recover by ID alone. A wrong phrase
 // must neither sign in nor mutate local data.
 const recovery=await enter('?pilots=u0000000000000000','clean')
 await recovery.locator('.pp-restore[open]').waitFor()
 assert.equal(await recovery.evaluate(()=>window.socketsOpened),0)
 await recovery.locator('.pp-restore[open] input[type=file][accept=".swi"]').setInputFiles(file)
 await recovery.locator('.pp-restore input[type=password]').fill(phrase+'X')
 await recovery.locator('.pp-restore [type=submit]').click()
 await recovery.locator('.pp-restore [role=alert]').waitFor()
 assert(await recovery.evaluate(()=>!window.socketsOpened && !sessionStorage.swPending))
 await recovery.locator('.pp-restore input[type=password]').fill(phrase)
 await recovery.locator('.pp-restore [type=submit]').click()
 assert.deepEqual(await ready(recovery),one)
 assert.equal(new URL(recovery.url()).search,'')
 assert.deepEqual(issues,[])
 console.log('PASS no automatic sign-in, 2 live windows, encrypted backup of first window, wrong passphrase and restoration')
}finally{
 await context?.close()
 if(server.exitCode===null){const done=once(server,'exit');server.kill('SIGINT');await done}
 await rm(d,{force:true,recursive:true})
}
