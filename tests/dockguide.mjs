import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import { ports, classes, gradeOf, admits } from '../web/dockratings.js'
import c from '../internal/sim/catalog.json' with {type:'json'}
import { capsuleHull } from '../web/capspec.js'
const ships=c.hulls.concat(capsuleHull)
const ratings=classes.map((_,k)=>ports.map(x=>admits(x,ships.find(y=>gradeOf(y)===k))))
await game(async(pilot,errors)=>{
  const a=await charter(pilot)
  const {p,wait}=a
  await a.open('ship')
  await a.tab('dockGuide')
  await wait(()=>document.querySelectorAll('.dg-cell').length===90)
  assert.deepEqual(await p.locator('.dg-cell').evaluateAll(els=>els.map(el=>+el.dataset.rating)),ratings.flat())
  const shown = async i=>{
    await p.locator('[data-dockship]').selectOption(String(i))
    await wait(name=>document.querySelector('.dg-cover strong')?.textContent===name,ships[i].name,4800)
  }
  for(const [row,col,id] of [[6,0,172],[3,8,152],[8,3,189],[8,0,189],[9,6,197],[5,5,168],[2,1,140],[0,2,214],[1,4,213]]){
    await shown(id)
    await p.locator('.dg-cell').nth(9*row+col).click()
    await wait(([a,b])=>document.querySelector('.dg-cell[aria-pressed=true]')?.title.includes(a)&&document.querySelector('.dg-cover strong')?.textContent===b,[ports[col].mark,ships[id].name])
    if(id===189&&col===0 || id===197 || id===152) {
      for (const [width,height] of [[1440,900],[990,692],[390,844],[1440,900]]){
        await p.setViewportSize({width,height})
        await p.waitForTimeout(170)
        await wait(()=>Array.from(document.querySelectorAll('.dg-detail img')).every(el=>el.naturalWidth))
        await a.snapshot('guide-'+id+'-'+width)
        assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('#content,.dg-grid,.dg-header,.dg-guide,.dg-detail,.dg-layout')).filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth])),[])
      }
    }
  }
  await shown(136)
  await p.locator('.dg-links [data-go=market]').filter({hasText:'船台建造'}).click()
  await wait(()=>messages.workshop?.shipyard?.hull===136)
  await a.stable('from-guide')
  assert.deepEqual(errors,[])
  console.log('PASS interactive 10 x 9 guide, 3 sizes, 9 hulls, shipyard shortcut')
},await chartworld('keelShop'))
