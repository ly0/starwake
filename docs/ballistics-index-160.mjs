// Regenerate from the game root. The isolated simulation test exports
// anonymous, full-skill dry-dock profiles. It never opens either pilot store.
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync as read,writeFileSync as write,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import products from '../internal/sim/territory.json' with {type:'json'}
import catalog from '../internal/sim/catalog.json' with {type:'json'}
import {battery,ordnance,fitsCharge,chamberTypes,stockTypes,instrumentUse} from '../web/gunstock.js'
import {shipArt} from '../web/shipkeys.js'
import {roundDescription} from '../web/gunneryplot.js'
import {grade} from '../web/chartkit.js'
import {originOf} from '../web/provenance.js'

const temp=mkdtempSync(join(tmpdir(),'starwake-guide-'))
let shots
try{
  const file=join(temp,'guns.json')
  execFileSync('go',['test','-count=1','-run','^TestHeavyGuide$','./internal/sim'],{
    env:{...process.env,SW_GUN_TABLE:file},stdio:'inherit'
  })
  shots=JSON.parse(read(file))
}finally{
  rmSync(temp,{recursive:true})
}
const gear=products.articles.filter(battery),stock=products.articles.filter(ordnance)
const verify=path=>{assert(existsSync('web/'+path),path);return '../web/'+path}
const ships=catalog.hulls.map((h,i)=>({
  i,name:h.name,code:h.code,role:h.family,len:h.length,
  rim:Math.ceil((h.radiusMM||0)/1000),sig:h.receiver.signature,
  mounts:[catalog.frames[i].turrets,catalog.frames[i].launchers],
  art:verify(shipArt(i))
}))
const bundle={...shots,ships,units:{},roles:chamberTypes,types:stockTypes}
const rows=[['本地编号','名称','门类','基础单价 CR','体积 m³','基础 CPU tf','基础电网 MW','技能要求','适配本舰型号','弹药或武器编号']]
const s={catalog,products}
const ranks=Array(32).fill(5)
for(const a of [...gear,...stock]){
  const skills=(a.need||[]).map(([k,n])=>products.courses[k].name+' '+grade[n])
  const src=originOf(products,a)
  assert(src,a.name)
  const type=chamberTypes[a.role]||stockTypes[a.role]
  const common={i:a.id,n:a.name,kind:a.role,type,cost:a.price||0,volume:a.volume/1000,
    art:verify('art/mill/'+a.art+'.webp'),skills}
  const f=a.flight.flags
  const bank=shots.guns[a.id]
  const hulls=bank?Object.keys(bank.hulls).map(Number):[]
  const use=instrumentUse(s,hulls[0],a,ranks)
  const pairs=bank?stock.filter(b=>fitsCharge(a,b)):gear.filter(w=>fitsCharge(w,a))
  if(bank){
    assert.deepEqual(hulls,[...a.flight.ships].sort((x,y)=>x-y))
    assert.deepEqual(bank.rounds,pairs.map(b=>b.id))
  }
  bundle.units[a.id]=bank?{...common,draw:[use.cpu,use.mw],base:[a.stats.cpu,a.stats.mw],
    seat:a.stats.mount-1,build:f.damageMultiplierBonusPerCycle||0}:
    {...common,info:roundDescription(a),wear:f.crystalsGetDamaged?[f.crystalVolatilityChance,f.crystalVolatilityDamage/(f.hp||1)]:null}
  rows.push([a.id,a.name,type,a.price||'玩家供应',a.volume/1000,a.stats?.cpu??'',a.stats?.mw??'',
    skills.join(' / '),hulls.map(h=>ships[h].code).join(' / '),pairs.map(b=>b.id).join(' / ')])
}
const count=Object.values(shots.guns).reduce((n,x)=>n+x.rounds.length*Object.keys(x.hulls).length,0)
assert.equal(count,45733)
assert.equal(rows.length,278)
const html=read('docs/ballistics-template-160.html','utf8')
  .replace('/* tables */',()=>JSON.stringify(bundle).replaceAll('<','\\u003c'))
const csv='\ufeff'+rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
for(const [file,data] of [['docs/ballistics-160.html',html],['docs/ballistics-160.csv',csv]]){
  if(process.argv.includes('--check'))assert.equal(read(file,'utf8')===data,true,file+' is out of date')
  else write(file,data)
  console.log(file,Buffer.byteLength(data),'bytes')
}
console.log('Verified',gear.length,'weapons,',stock.length,'ammunition types and',count,'ship, weapon and load combinations')

