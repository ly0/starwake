// From the checkout, run node docs/system-index-159.mjs [--check].
// The packaged guide works under file: in Chrome. No profile, token or network required.
import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const api=name=>import(pathToFileURL(resolve('web',name+'.js')).href)
const {shipArt}=await api('shipkeys')
const {useText,highlights}=await api('systemroles')
const {originOf}=await api('provenance')
const {ports,admits}=await api('dockratings')
const {statNames,statValue}=await api('batchcard')
const {grade}=await api('chartkit')
const {slots}=await api('fitdata')
const data=k=>JSON.parse(read('internal/sim/'+k+'.json','utf8'))
const t=data('territory'),c=data('catalog'),s={products:t,catalog:c}
const rows=t.articles.filter(a=>a.id>=7619&&a.id<=7712||a.branch==='drillGlass')
const item=k=>t.articles[k-5000]
// Retain the 159 guide's categories when revisiting a newer catalogue.
const capital=t.groups.find(x=>x.key==='capital').branches
const kinds={...Object.fromEntries(Object.entries(capital).filter(([k])=>rows.some(a=>a.branch===k))),phaseOre:'压缩货物',drillGlass:'采矿晶体'}
const hardware=rows.filter(a=>a.stats?.rack)
const vessel=(h,i)=>{
  const scores=ports.map(x=>admits(x,h))
  const art=shipArt(i)
  const count=hardware.filter(x=>x.flight.ships.includes(i)).length
  assert(existsSync('web/'+art))
  const cell=t.systems.cells[i-8]
  return {i,name:h.name,code:h.code,type:h.family,m:h.length,art,count,scores,
    charge:cell?.[0],places:cell?.[11],fuel:cell?.[12]?item(cell[12]).name:''}
}
const objects=rows.map(a=>{
  const src=originOf(t,a),k=a.stats||{},f=a.flight?.flags||{}
  const mounted=!!k.rack
  const labels=['cpu','mw','cycleMS','recastMS','drawGJ','reachM','lossM','chargeType','glassBand','glassForm','cutGain','cutTime','cutDraw','wasteBase','residueOdds','fragility','fracture','wasteMass','residueMass']
  const stats=labels.filter(key=>k[key]!=null).map(key=>[statNames[key],statValue(s,a,key,k[key])])
  const delay=Math.max(f.damageDelayDuration||0,f.doomsdayWarningDuration||0)
  if(delay)stats.push(['释放前预警',delay/1000+' 秒'])
  const text=mounted?useText(a):src.hint
  const skills=(a.need||[]).map(([i,n])=>[t.courses[i].name,grade[n],t.courses[i].item])
  const related=src.kit.filter(n=>rows.some(x=>x.id===n))
  const ships=mounted?a.flight.ships:[]
  const art='art/mill/'+a.art+'.webp'
  const charge=a.branch==='commandHead'?related:[]
  const burn=charge.length?1:k.fuelCount||0
  const supplies=charge.length?charge:burn?[k.fuelItem]:[]
  const material=supplies.map(id=>{
    const {name,volume,price}=item(id)
    return {id,name,volume,price}
  })
  const info=highlights(a)
  assert(text&&kinds[a.branch]&&a.name&&existsSync('web/'+art))
  if(mounted)assert(ships.length&&ships.every(i=>c.hulls[i]))
  if(burn)assert(material.length)
  assert(!stats.some(([k,v])=>!k||!v||String(v).includes('undefined')))
  return {i:a.id,name:a.name,type:a.branch,art,text,info,skills,related,ships,stats,burn,material,volume:a.volume,
    price:a.field?0:a.price,src:src.headline,rack:slots[k.rack-1]||''}
})
const ships=c.hulls.map(vessel)
const docks=ports.map(x=>x.mark==='NPC'?'普通空间站':x.mark+' '+x.facility)
assert.equal(hardware.length,70)
assert.equal(objects.length,142)
assert.equal(ships.length,214)
assert.equal(ships.reduce((n,h)=>n+h.count,0),805)
const bundle={objects,ships,kinds,docks}
const out=read('docs/system-template-159.html','utf8').replace('/* data-tables */',()=>JSON.stringify(bundle).replaceAll('<','\\u003c'))
const lines=[['物品编号','物品','分类','槽位','基础单价 CR','体积 m³','适配舰型数','适配型号','技能','基础单轮用量','燃料或装药','获取方式']]
for(const a of objects){
  lines.push([a.i,a.name,kinds[a.type],a.rack,a.price||'玩家供应',a.volume/1000,
    a.rack?a.ships.length:'',a.ships.map(k=>ships[k].code).join(' / '),a.skills.map(([n,l])=>n+' '+l).join(' / '),
    a.burn||'',a.material.map(m=>m.name).join(' / '),a.src])
}
const csv='\ufeff'+lines.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
for(const [file,body] of [['docs/systems-159.html',out],['docs/systems-159.csv',csv]]){
  if(process.argv.includes('--check'))assert(read(file,'utf8')===body,'Guide needs regeneration. Run node docs/system-index-159.mjs')
  else write(file,body,{encoding:'utf8'})
  console.log(file,Buffer.byteLength(body),'bytes')
}

