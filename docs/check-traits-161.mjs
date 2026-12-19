import {chromium} from 'playwright'
import {readFileSync as read,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {factorOf} from '../web/traitmath.js'
const doc=resolve(process.argv[2]||'docs/traits-161.html')
const dir=process.env.SW_TEST_ARTIFACTS
if(dir)mkdirSync(dir,{recursive:true})
const catalog=JSON.parse(read('internal/sim/catalog.json'))
const products=JSON.parse(read('internal/sim/territory.json'))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({offline:true,viewport:{width:1460,height:948}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(!r.url().startsWith('file:')||r.status()!==200)errors.push(r.url().slice(0,128))})
 await p.goto(pathToFileURL(doc).href+'?a=180&b=185')
 await p.locator('.hero img').first().waitFor({timeout:4000})
 const shot=async id=>{if(dir)await p.screenshot({path:join(dir,id+'.jpg'),quality:94,fullPage:true})}
 await shot('compare')
 await p.click('[data-pair="173,177"]')
 await p.locator('button[data-i="1"][data-course="274"][data-level="3"]').click()
 const x=await p.locator('[data-stat="microSpool"] td.b b').innerText()
 assert.equal(x,'−15%')
 await p.click('#distinct')
 await p.locator('.ticket details summary').last().click()
 for(const [width,height] of [[1536,910],[1200,750],[845,645],[670,825],[390,844],[320,730]]){
   await p.setViewportSize({width,height})
   const bad=await p.evaluate(()=>{
     const bad=[]
     for(const x of document.querySelectorAll('html,body,header,.card,.card>*,.hero>div,.ticket,.ticket>*,.facts>*,.ledger>*,td,th,.tools,footer')){
       if(x.scrollWidth>x.clientWidth+2)bad.push([x.className||x.tagName,x.clientWidth,x.scrollWidth])
     }
     return bad
   })
   assert.deepEqual(bad,[],String(width))
   await shot('command-'+width)
 }
 await p.click('#reset')
 assert.equal(await p.locator('[data-stat="microSpool"] td.b b').innerText(),'−25%')
 await p.selectOption('select[data-i="1"]','173')
 assert.match(await p.locator('.effects').innerText(),/相同/)
 await p.click('#distinct')
 const {entries,plans,loaded}=await p.evaluate(async()=>{
   await Promise.all(icons.map(img=>img.decode()))
   const loaded=icons.filter(img=>img.naturalWidth).length
   const entries=[],plans=[]
   for(const ship of Object.values(ships)){
     picks[0]=ship.id
     const mask=Array.from(new Set(ship.traits.map(x=>x.stat)))
     for(let a=0;a<=5;a++){
       const cols=ship.courses.length===2?6:1
       for(let b=0;b<cols;b++){
         draft[0]={[ship.courses[0]]:a,[ship.courses[1]]:b}
         const values=mask.map(k=>[k,effect(0,k).value])
         entries.push([ship.id,draft[0],values])
         plans.push([ship.id,draft[0],plan(0)])
       }
     }
   }
   return {entries,plans,loaded}
 })
 assert.equal(loaded,26)
 let checked=0
 for(const [h,talents,values]of entries){
   for(const [stat,value]of values){
     assert(Math.abs(1+value/100-factorOf({products},h,stat,talents))<1e-8)
     checked++
   }
 }
 // Check against an independent backwards closure over all still-missing
 // prerequisites. Every row must follow its prerequisites in the UI.
 for(const [h,talents,ticket]of plans){
   const wanted=new Map()
   const add=(i,n)=>{
     if(n<=(wanted.get(i)||products.courses[i].initial||0))return false
     wanted.set(i,n);return true
   }
   for(const x of products.systems.traits[h])if(x.course)add(x.course,talents[x.course])
   let dirty=true
   while(dirty){
     dirty=false
     for (const i of Array.from(wanted.keys()))for(const [j,n]of products.courses[i].need)dirty=add(j,n)||dirty
   }
   assert.equal(wanted.size,ticket.rows.length)
   const learned=products.courses.map(x=>x.initial||0)
   let cost=0,work=0,sp=0
   for(const row of ticket.rows){
     const c=products.courses[row.k]
     assert.equal(wanted.get(row.k),row.n)
     for(const [i,n]of c.need)assert(learned[i]>=n,'prerequisite')
     learned[row.k]=row.n
     const ceiling=k=>k===0?0:Math.ceil(250*c.factor*Math.pow(32,(k-1)/2))
     if(!c.bridge) {
       sp+=ceiling(row.n)-ceiling(c.initial||0)
       if(!c.initial)cost+=products.articles[c.item-5000].price
       const r=60-2*Number(!c.primary)-Number(!c.secondary)
       for(let k=c.initial||0;k<row.n;k++)work+=Math.ceil((ceiling(k+1)-ceiling(k))*120/r)
     }else{
       const base=catalog.skills[c.bridge-1]
       if(!base.starter)cost+=base.price
       work+=base.seconds*row.n*(row.n+1)*(2*row.n+1)/6
     }
   }
   assert.deepEqual([ticket.sec,ticket.total,ticket.sp],[work,cost,sp])
 }
 assert.deepEqual(errors,[])
 console.log('PASS Chrome offline, 6 sizes,',loaded,'models,',entries.length,'plans,',checked,'comparisons')
}finally{await browser.close()}
