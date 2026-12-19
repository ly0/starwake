// Run from the checkout with node docs/port-index-158.mjs [--check].
import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { capsuleClass, capsuleHull, capsuleFrame } from '../web/capspec.js'
import { shipArt } from '../web/shipkeys.js'
import { classes, gradeOf, admits, commission, ports } from '../web/dockratings.js'
import { harborLabel } from '../web/berthspec.js'

const parse = file => JSON.parse(read('internal/sim/'+file+'.json'))
const c=parse('catalog'), t=parse('territory')
const list=t.articles.filter(a=>a.id>=5332&&a.id<=5345)
const terminals=[{name:'普通空间站',label:'普通空间站',item:0,size:0,art:'media/plan/port5.webp'},...list.map(a=>{
  const x={item:a.id,size:a.stats.size}
  return {...x,name:a.name.split(' · ')[0],label:harborLabel(x),art:'art/mill/'+a.art+'.webp',radius:a.stats.radius,services:a.stats.services}
})]
const plans={},recipes={}
for (const [id,row] of Object.entries(t.keels)){
  const {units,seconds,inputs,hull,parent,skills}=row
  recipes[id]={units,seconds,inputs,parent,skills:skills.map(([i,n])=>[t.courses[i].name,n])}
  if(hull!==undefined) plans[hull]=Number(id)
}
const names=Object.fromEntries(t.articles.map(a=>[a.id,a.name]).filter(([k])=>recipes[k]||Object.values(recipes).some(x=>k in x.inputs)))
for(const v of Object.values(recipes)){
  for(const k of Object.keys(v.inputs)) assert(names[k],k)
  if(v.parent) assert(c.hulls[v.parent])
}
assert.equal(c.hulls.length,capsuleClass)
const ships=[...c.hulls,capsuleHull].map((h,i)=>{
  const f=c.frames[i]??capsuleFrame
  const {code,name,line,family,group,role,capital,length,beam,height,speed,hold,warp,cargoAux,hangar,infrastructure,miningHold,fighterBay,tubes}=h
  return {code,name,line,family,group,role,capital,length,beam,height,speed,hold,warp,cargoAux,hangar,infrastructure,miningHold,fighterBay,tubes,
    grade:gradeOf(h),slots:f.slots,launchers:f.launchers,turrets:f.turrets,bay:f.bay,mass:h.drive.mass,
    art:shipArt(i),ratings:terminals.map(x=>admits(x,h)),how:plans[i]?commission(ports[0],h):'',plan:plans[i]}
})
assert.equal(Object.keys(plans).length,59)
for(const {art} of [...ships,...terminals])assert(existsSync('web/'+art),art)
const payload={ships,terminals,types:classes.map(x=>x[0]),recipes,names}
const html=read('docs/port-template-158.html','utf8').replace('{:STARWAKE:}',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
if (process.argv.includes('--check')) assert.equal(read('docs/ports-158.html','utf8'),html)
else write('docs/ports-158.html',html)
console.log(ships.length,'vehicles',terminals.length,'harbours',Object.keys(recipes).length,'plans and parts')
