import {strict as assert} from 'node:assert'
import {scene,show,check} from './systempilot.mjs'
import data from '../internal/sim/territory.json' with {type:'json'}
import ships from '../internal/sim/catalog.json' with {type:'json'}
import {factorOf, specialty} from '../web/traitmath.js'
import {trainingPlan} from '../web/traitpanel.js'
import {instrumentUse} from '../web/gunstock.js'

const s={products:data,catalog:ships}
const traits=data.systems.traits
let rows=0
for(const [key,list] of Object.entries(traits)){
  const h=Number(key)
  rows+=list.length
  const ranks=Array(data.courses.length).fill(3)
  for(let i=0;i<=5;i++){
    const draft={comparison:{hull:h,ranks:ranks.map(()=>i)}}
    const plan=trainingPlan(s,draft,{ranks},h)
    for(const stat of new Set(list.map(t=>t.stat))){
      const multiple=k=>list.filter(t=>t.stat===stat).reduce((x,t)=>x*(1+t.percent*(t.course?k:1)/100),1)
      assert(Math.abs(factorOf(s,h,stat)-multiple(0))<1e-10)
      assert(Math.abs(plan.prediction(stat)-multiple(i))<1e-10)
      assert(Math.abs(plan.actual(stat)-multiple(3))<1e-10)
    }
  }
}
assert.equal(rows,181)
for(let k=267;k<275;k++){
  const subject=data.courses[k]
  assert.equal(data.articles[subject.item-5000].stats.course,k)
  for(let j=1;j<=5;j++){
    const study={points:[],queue:[[k,5]]}
    const ship={...s,brief:{career:{institute:study}}}
    const sp=Math.ceil(250*subject.factor*2**(2.5*(j-1)))*120
    study.points[k]=sp-1
    assert.equal(specialty(ship,k),j-1)
    assert.equal(specialty(ship,k,'queue'),5)
    study.points[k]++
    assert.equal(specialty(ship,k),j)
  }
}
for(const [h,id,cpu,mw] of [[151,7674,50,10],[150,7674,50,100],[180,7672,25,100],[185,7675,25,100],[184,7640,40,15000],[182,7640,40,150000]]){
  const bill=instrumentUse(s,h,data.articles[id-5000])
  assert(Math.abs(bill.cpu-cpu)<1e-9&&Math.abs(bill.mw-mw)<1e-9)
}
console.log('PASS specialty levels 0–V, 26 hulls, 181 traits and eight skillbooks')

const value=(a,key)=>a.p.locator(`[data-stat="${key}"] b`).allTextContents()
const select=(a,course,n)=>a.p.locator(`.ht-class[data-course="${course}"] .ht-step`).nth(n).click()
async function openFeatures(a,hull){
  await show(a)
  await a.hit('pan','本舰特性')
  await a.wait(id=>document.querySelector('.ht-body')?.dataset.trait===String(id)&&document.querySelector('.ht-photo canvas'),hull,12000)
  await a.p.waitForTimeout(570)
}
async function inspect(a,tag){
  const issues=await a.read(()=>{
    const list=[]
    for (const el of document.querySelectorAll('.ht-body,.ht-body :is(.ht-lab,.ht-matrix,.ht-caption,.ht-label,.ht-row,.ht-class,.ht-figure,.ht-pick,.ht-grade,.btn)')){
      if(el.clientWidth+3<el.scrollWidth)list.push([el.className,el.clientWidth,el.scrollWidth])
    }
    const words=document.querySelector('.ht-body').innerText
    if (/undefined|NaN|Infinity/.test(words))list.push(words.slice(-200))
    return list
  })
  assert.deepEqual(issues,[],tag)
  await check(a,tag)
}
await scene('responder',async a=>{
  await openFeatures(a,185)
  assert.deepEqual(await value(a,'shieldRelayAmount'),['+15%','+15%'])
  assert.deepEqual(await value(a,'aidOutput'),['+1,000%'])
  await inspect(a,'responder-owned')
  await select(a,272,5)
  assert.deepEqual(await value(a,'shieldRelayAmount'),['+15%','+25%'])
  for(const [width,height] of [[1616,1000],[1152,760],[980,692],[820,660],[390,844]]){
    await a.p.setViewportSize({width,height})
    await a.p.waitForTimeout(260)
    await inspect(a,'responder-'+width)
  }
  await a.p.setViewportSize({width:1616,height:1000})
  await a.set('当前等级')
  assert.deepEqual(await value(a,'shieldRelayAmount'),['+15%','+15%'])
  assert.equal((await a.peek()).ranks[272],3)
  await a.p.locator('.ht-instrument').first().click()
  await a.wait(()=>document.querySelector('.ss-stats')?.innerText.includes('1,104 HP'))
  await check(a,'responder-gain')
  await a.close()
  await a.shortcut('wing','a')
  await a.wait(()=>document.querySelector('.ct-wing-stats')?.innerText.includes('330 HP'))
  const q=await a.p.locator('.ct-wing-stats').innerText()
  assert(q.includes('13.75'))
  await a.snapshot('responder-flight')
})

await scene('commander',async a=>{
  await openFeatures(a,177)
  assert.deepEqual(await value(a,'supportShield'),['+80%','+80%'])
  assert.deepEqual(await value(a,'microSpool'),['−10%','−10%'])
  assert.deepEqual(await value(a,'microRiders'),['+20%'])
  const stats=()=>a.p.locator('.ht-figure b').allTextContents()
  assert.deepEqual(await stats(),['60 艘','54 艘'])
  await a.set('全部 V')
  assert.deepEqual(await stats(),['60 艘','60 艘'])
  assert.deepEqual(await value(a,'microSpool'),['−10%','−25%'])
  await inspect(a,'carrier-compare')
  await select(a,271,0)
  assert.deepEqual(await stats(),['60 艘','30 艘'])
  await a.p.locator('.ht-instrument').first().isVisible().then(ok=>assert(!ok))
  await a.set('当前等级')
  await a.p.locator('.ht-instrument').first().click()
  await a.wait(()=>document.querySelector('.ss-spec')?.innerText.includes('60 艘'))
  const unit=await a.read(()=>messages.systemReadings.slots[0])
  assert.equal(unit.steps,45)
  assert.equal(unit.riders,60)
  assert.equal(unit.capitals,4)
  await check(a,'carrier-field')
  await a.close()
  await a.shortcut('wing','a')
  await a.wait(()=>document.querySelector('.ct-wing-stats')?.innerText.includes('1.4'))
  const card=await a.p.locator('.ct-wing-stats').innerText()
  assert(card.includes('1.8'))
  await a.snapshot('carrier-squadron')
})
await scene('outpost',async a=>{
  await openFeatures(a,150)
  assert.deepEqual(await value(a,'droneDamage'),['+160%','+160%'])
  await a.set('全部 V')
  assert.deepEqual(await value(a,'droneDamage'),['+160%','+250%'])
  assert.deepEqual(await value(a,'cargoHold'),['+10%','+25%'])
  assert.deepEqual(await value(a,'mineralHold'),['+10%','+25%'])
  await inspect(a,'mining-compare')
  await a.set('当前等级')
  await a.p.locator('.ht-class .btn[data-cmd=jump]').first().click()
  await a.arrive('market')
  await a.wait(()=>messages.workshop.item===8100)
  await a.snapshot('mining-skillbook')
})
await scene('hullClinic',async a=>{
  await openFeatures(a,0)
  const roster=a.p.locator('.ht-vessels .ht-pick')
  const stability=data.systems.stability
  const hulls=Object.keys({...traits,...stability}).map(Number)
  assert.equal(await roster.count(),38)
  for (const [i,h] of hulls.entries()){
    const point=roster.nth(i)
    await point.click()
    await a.wait(n=>Number(document.querySelector('.ht-body')?.dataset.trait)===n&&document.querySelector('.ht-photo canvas'),h)
    assert.equal(await a.p.locator('.ht-caption h3').textContent(),ships.hulls[h].name)
    const table=await a.p.locator('.ht-matrix').innerText()
    assert(!/undefined|NaN|Infinity/.test(table))
    assert.equal(await a.p.locator('.ht-row[data-stat]').count(),new Set((traits[h]||[]).map(t=>t.stat)).size+(stability[h]?1:0))
    if(!traits[h]&&stability[h].every(([id])=>!id)){
      assert.deepEqual(await value(a,'stability'),['+2 点'])
      continue
    }
    await a.set('全部 V')
    if(stability[h]){
      const v=await value(a,'stability')
      assert.equal(v[1],stability[h].reduce((sum,[,n])=>sum+5*n,0)+' 点')
      if(h===196){
        await select(a,188,2)
        assert.equal((await value(a,'stability'))[1],'42 点')
        await select(a,194,4)
        assert.equal((await value(a,'stability'))[1],'36 点')
        await a.p.setViewportSize({width:1680,height:1200})
        await a.p.locator('.ht-lab').evaluate(n=>n.scrollTop=0)
      }
    }
    for(const t of (traits[h]||[]).filter(t=>t.course)){
      const cells=await value(a,t.stat)
      assert.notEqual(cells[0],cells[1])
    }
    if([150,152,176,180,190,196].includes(h)){
      await a.p.waitForTimeout(450)
      await inspect(a,'gallery-'+h)
    }
  }
  await a.set('回到本舰')
  await a.wait(()=>document.querySelector('.ht-body')?.dataset.trait==='0')
  await a.set('晨雪')
  await a.p.locator('.ht-class[data-course="272"]').getByText('训练计划').click()
  await a.arrive('course')
  await a.wait(()=>messages.workshop.item===8104)
  await a.snapshot('before-skill')
  await a.trade('dealer')
  await a.trade('inject')
  await a.trade('award')
  await a.wait(()=>messages.workshop.ranks[272]===1)
  await a.trade('train')
  await a.wait(()=>messages.workshop.pages.academic.file.queue?.some(([k,n])=>k===272&&n===2))
  await a.snapshot('after-skill')
  await a.close()
  await openFeatures(a,0)
  await a.set('晨雪')
  assert.deepEqual(await value(a,'shieldRelayAmount'),['+5%','+5%'])
  assert((await a.p.locator('.ht-class[data-course="272"]').innerText()).includes('队列中'))
  await a.snapshot('learned')
})
