// Build with Node from the repository root. The two documents have no
// network or JavaScript module dependencies at viewing time.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {strict as assert} from 'node:assert'
import {features,trainingPlan} from '../web/traitpanel.js'
import {shipModel} from '../web/shipkeys.js'
import {factorOf} from '../web/traitmath.js'

const catalog=JSON.parse(read('internal/sim/catalog.json'))
const products=JSON.parse(read('internal/sim/territory.json'))
const {traits,build,cells}=products.systems
const s={products,catalog,brief:{career:{}},self:{class:0}}
const ships={},lessons={},labels={},attributes=['魅力','智力','记忆力','感知力','意志力']
const ranks=Array(products.courses.length).fill(5)
const rows=[['舰船编号','名称','舰种','效果','来源','固定或每级百分比','0 级合计 %','I 级合计 %','II 级合计 %','III 级合计 %','IV 级合计 %','V 级合计 %','教材编号','教材基础价 CR','资料效果编号']]
function lesson(k) {
  if(lessons[k])return lessons[k]
  const c=products.courses[k]
  const base=c.bridge?catalog.skills[c.bridge-1]:null
  const item=base?null:products.articles[c.item-5000]
  assert(!item?.field && (base?.price||item?.price))
  const row={...c,price:base?.price||item.price,seconds:base?.seconds,starter:base?.starter}
  lessons[k]=row
  for(const [key] of c.need)lesson(key)
  return row
}
for(const id of Object.keys(traits).map(Number)){
  const {code,name,family,role,length,hold,warp,jump,tubes,fighterBay,hangar,miningHold}=catalog.hulls[id]
  const brief=catalog.frames[id]
  const ship={id,code,name,family,role,length,hold,warp,jump,tubes,fighterBay,hangar,miningHold,
    engine:cells[id-8][0],classBonus:brief.bonus,branch:brief.role}
  const illustration=read('web/media/hulls/'+shipModel(id)+'.webp')
  assert.equal(illustration.toString('utf8',8,12),'WEBP')
  const model='data:image/webp;base64,'+illustration.toString('base64')
  const panel=features(s,{traitHull:id},{ranks})
  for(const match of panel.matchAll(/data-stat="(\w+)">\s*<span>([^<]+)/g))labels[match[1]]=match[2]
  const plan=trainingPlan(s,{},{ranks},id)
  const elements=[]
  for(const t of plan.traits){
    assert(labels[t.stat],t.stat)
    const course=t.course?lesson(t.course):null
    const stats=Array.from({length:6},(_,k)=>Math.round((factorOf(s,id,t.stat,()=>k)-1)*1e6)/1e4)
    rows.push([code,name,family,labels[t.stat],course?.name||'舰体自带',t.percent,...stats,course?.item||'',course?.price||'',t.effect])
    elements.push({...t})
  }
  ships[id]={...ship,model,traits:elements,courses:plan.courses}
}
assert.equal(Object.keys(ships).length,26)
assert.equal(Object.keys(lessons).length,46)
assert.equal(rows.length,182)
const chars=[19,20,20,20,20]
const book={build,ships,lessons,labels,attributes,chars}
const template=read('docs/trait-template-161.html','utf8')
const html=template.replace('/* data-table */',()=>JSON.stringify(book).replaceAll('<','\\u003c'))
const csv='\ufeff'+rows.map(v=>v.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
for(const [file,out] of [['docs/traits-161.html',html],['docs/traits-161.csv',csv]]){
  if(process.argv.includes('--check'))assert(read(file,'utf8')===out,'Regenerate '+file)
  else write(file,out)
  console.log(file,Buffer.byteLength(out),'bytes')
}
console.log('Verified 26 ship portraits, 181 effects, 46 courses, training levels 0 to V')
