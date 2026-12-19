// Execute from the root with Node, Playwright and the chosen browser installed.
// node docs/fitting-139-src/check.mjs [chrome|webkit|firefox]
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFileSync as read} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
const require=createRequire(resolve('package.json'))
const {chromium,firefox,webkit}=require('playwright')
const load=path=>import(pathToFileURL(resolve(path)))
const {pack,unpack,readList,starter}=await load('web/fitdata.js')
const {game}=await load('tests/harness.mjs')
const catalog=JSON.parse(read('internal/sim/catalog.json'))
const sim={catalog,self:{level:1},brief:{career:{ranks:catalog.skills.map(()=>0)}}}
const name=process.argv[2]||'chrome'
const browser=await ({chrome:chromium,firefox,webkit})[name].launch({headless:true,...(name==='chrome'?{channel:'chrome'}:{})})
const issues=[]
let code,list
try{
 const p=await browser.newPage({viewport:{width:1512,height:982}})
 const hit=(op,n)=>p.locator(`[data-do="${op}"]${n==null?'':'[data-i="'+n+'"]'}`).first().click()
 const input=()=>p.locator('#code').inputValue()
 p.setDefaultTimeout(20000)
 p.on('pageerror',e=>issues.push(e.message))
 p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
 await p.goto(new URL('../fitting-139.html',import.meta.url).href)
 assert.deepEqual(issues,[])
 assert.equal(await input(),pack(starter(sim)))
 await hit('series',1)
 await hit('show',85)
 await hit('explode')
 assert.match(await p.locator('#preview').innerText(),/1,410/)
 await hit('park')
 const proposal=starter(sim)
 proposal.slots[17]=128+85
 assert.equal(await input(),pack(proposal))
 await hit('switch',17)
 proposal.slots[17]=85
 assert.equal(await input(),pack(proposal))
 await hit('undo')
 assert.equal(unpack(sim,await input()).slots[17],213)
 await hit('remove',17)
 assert.equal(await input(),pack(starter(sim)))
 await hit('preset')
 assert.match(await p.locator('#bill').innerText(),/11,700 CR/)
 const study=await p.locator('#courses').innerText()
 for(const k of ['3,094 CR','5分 33秒','9分 10秒','1,859 CR'])assert(study.includes(k),k)
 assert.match(await p.locator('#shipStats').innerText(),/51.4 \/ 55/)
 await hit('course',1)
 assert.match(await p.locator('#shipStats').innerText(),/51.4 \/ 52.8/)
 await p.selectOption('#skills','start')
 assert.match(await p.locator('#flags').innerText(),/能量栅格不足 5 MW/)
 await p.selectOption('#skills','max')
 assert.match(await p.locator('#flags').innerText(),/满足当前技能基准/)
 code=await input()
 list=await p.locator('#words').inputValue()
 assert.equal(pack(readList(sim,list).plan),code)
 await p.locator('#from').fill('SW2-unknown')
 await hit('load')
 assert.equal(await input(),code)
 assert.match(await p.locator('#importNote').innerText(),/无效/)
 await hit('reset')
 await p.locator('#from').fill(code)
 await hit('load')
 assert.equal(await input(),code)
 await hit('image',0)
 assert(await p.locator('dialog').isVisible())
 await hit('dismiss')
 await p.locator('#query').fill('星潮领航局')
 assert.equal(await p.locator('.list .row').count(),3)
 await hit('series',-1)
 const tally=await p.evaluate(async()=>{
   const records=[],loaded=new Set()
   const img=document.getElementById('hero')
   const dispatch=(op,i)=>document.querySelector('[data-do="'+op+'"]'+(i?'[data-i="'+i+'"]':'')).click()
   for(let id=1;id<=124;id++){
    dispatch('show',id)
    for(const state of [0,1]){
     // A cached prior decode can resolve while Firefox still displays
     // the previous candidate. Check the new currentSrc on a paint.
     const src=img.src
     const due=performance.now()+6000
     while(img.currentSrc!==src||!img.complete){
       if(performance.now()>due)throw Error('Image timeout '+id+' / '+state)
       await new Promise(requestAnimationFrame)
     }
     await img.decode()
     if(img.currentSrc!==src||!img.naturalWidth||!img.naturalHeight)throw Error('image '+id)
     loaded.add(img.currentSrc)
     dispatch('explode')
    }
    records.push(document.getElementById('legend').querySelector('h2').textContent)
   }
   return [records,loaded.size]
 })
 assert.deepEqual(tally,[catalog.hardware.slice(1).map(x=>x.name),208])
 for(const width of [320,360,390,520,684,686,725,768,799,801,859,970,971,1024,1130,1231,1280,1512,1920]){
  await p.setViewportSize({width,height:900})
  const {overflow,overlaps,clipped}=await p.evaluate(()=>{
   const query=id=>document.getElementById(id).getBoundingClientRect()
   return {overflow:document.documentElement.scrollWidth-innerWidth,overlaps:query('model').top<query('legend').bottom-1||query('model').bottom>document.querySelector('.artfoot').getBoundingClientRect().top+1,
    clipped:[...document.querySelectorAll('.plane,.visual,.billrow,.row,.socket,.reading,.price,.shipbar,.series,.mast,.routes')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className).slice(0,6)}
  })
  assert.deepEqual({overflow,overlaps,clipped},{overflow:0,overlaps:false,clipped:[]},JSON.stringify({width,overflow,overlaps,clipped}))
 }
 await p.setViewportSize({width:1498,height:968})
 let accepted=0
 for(let hull=0;hull<8;hull++){
  await p.selectOption('#ship',String(hull))
  await hit('reset')
  const rows=await p.evaluate(()=>{
   const q=sel=>document.querySelector(sel)
   const select=(i)=>q('[data-do=show][data-i="'+i+'"]').click()
   const rows=[]
   for(let i=1;i<=124;i++){
    select(i)
    if(q('#fit').disabled)continue
    q('#fit').click()
    rows.push([i,q('#code').value,q('#words').value])
    q('#undo').click()
   }
   return rows
  })
  for(const [i,c,l]of rows){
   const v=unpack(sim,c)
   assert(v&&v.hull===hull&&v.slots.includes(i),c)
   const parsed=readList(sim,l)
   assert(parsed.plan&&!parsed.error,parsed.error)
   assert.equal(pack(parsed.plan),c)
   accepted++
  }
 }
 assert(accepted>=700)
 assert.deepEqual(issues,[])
 console.log('PASS',name,'19 layouts, 208 model views, 992 choices,',accepted,'compatible changed plans, SW2 and list import, skills, slot switches, undo, no network')
}finally{await browser.close()}
if(name==='chrome'){
 await game(async(pilot,errors)=>{
  const {p,dock,wait,snapshot}=await pilot(1500,932)
  const hit=op=>p.locator('.outfit [data-do=ft'+op+']:visible').first().click()
  await dock()
  const read=()=>p.evaluate(()=>[messages.self.credits,messages.brief.career.equipment.ships[0]])
  const before=await read()
  await p.keyboard.press('Alt+f')
  for(const proposal of [code,list]){
   await hit('Share')
   await p.locator('#ftPaste').fill(proposal)
   await hit('Import')
   await wait(c=>document.querySelector('.outfit')?.dataset.code===c,code)
   assert.match(await p.locator('.ft-needs').innerText(),/能量栅格不足 5 MW/)
   assert.deepEqual(before,await read())
   await snapshot(proposal===code?'from-code':'from-list')
   await hit('Home')
  }
  assert.deepEqual(before,await read())
  assert.deepEqual(errors,[])
  console.log('PASS code and textual list re-imported into the game. Original ship and credits unchanged.')
 },{gpu:true})
}
