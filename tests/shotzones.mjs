import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { exposure, shotZone, zoneList, telegraph, swept, tone } from '../web/shotzones.js'
import { warning } from '../web/shotwarning.js'

if(process.argv.includes('--parity')){
  const records=JSON.parse(readFileSync(0,'utf8'))
  let seen=0
  const weapons=new Set()
  for(const row of records){
    const z=shotZone(row.zone)
    assert.ok(z,JSON.stringify(row.zone))
    assert.equal(exposure(z,z.b,row.zone.sender),'own')
    weapons.add(row.zone.weapon)
    for(const q of row.cases){
      const state=exposure(z,q.at,q.id)
      const hit=state==='target'||state==='inside'
      if(q.hit!==hit||(!hit&&q.burn!==(state==='drain')))assert.fail(JSON.stringify({q,state,source:row.zone}))
      seen++
    }
  }
  assert.equal(weapons.size,24)
  console.log('Client matched',seen,'hazard checks across',weapons.size,'weapons.')
  process.exit(0)
}
const origin=[0,0,0]
const cone={from:origin,to:[30000000,0,0],key:1,weapon:7660,half:30,delay:25,warmup:50,shape:'cone',sender:'v'}
const sweep={...cone,weapon:7656,shape:'sweep',next:[0,30000000,0],radius:1000,drain:3500}
const bar={...cone,weapon:7644,shape:'pike',radius:1200,drain:3000}
const star={...cone,weapon:7648,shape:'daystar',mark:'me'}
const pulse={...cone,weapon:7665,shape:'pulse',radius:10000}
const z=shotZone(sweep)
assert.equal(exposure(z,[20,20,1],'me'),'path')
assert.equal(exposure(z,[20,20,1.0001],'me'),'')
assert.equal(exposure(z,[30,30,0],'me'),'')
assert.equal(exposure(z,[-4,0,0],'me'),'')
assert.equal(exposure(z,[0,-3,0],'me'),'drain')
assert.equal(exposure(z,[12,0,0],'me'),'inside')
assert.equal(exposure(z,[12,0,0],'v'),'own')
assert.equal(exposure(shotZone(star),[0,-5,0],'me'),'target')
assert.equal(exposure(shotZone(star),[23,0,0],'other'),'')
assert.equal(exposure(shotZone(cone),[10,0,10*Math.tan(Math.PI/6)],'me'),'inside')
assert.equal(exposure(shotZone(cone),[30.01,0,0],'me'),'')
assert.equal(exposure(shotZone(pulse),[24,8,0],'me'),'inside')
assert.equal(exposure(shotZone(pulse),[10,0,0],'me'),'')
assert.equal(exposure(shotZone(pulse),[30,0,10.001],'me'),'')
assert.equal(exposure(shotZone(bar),[12,0,1.2],'me'),'inside')
assert.equal(exposure(shotZone(bar),[12,0,1.2001],'me'),'')
assert.equal(exposure(shotZone(bar),[-.5,.3,0],'me'),'drain')
for(let i=0;i<=100;i++){
  const u=i/100, v=swept(z,u)
  assert(Math.abs(v[0]-Math.cos(u*Math.PI/2))<1e-12)
  assert(Math.abs(v[1]-Math.sin(u*Math.PI/2))<1e-12)
}
assert.equal(telegraph(cone),.5)
assert.equal(telegraph({...cone,delay:0},1),1)
assert.equal(telegraph({...cone,delay:50},-1),0)
const colors=new Set([0,1,2,3,4,5,6].map(i=>tone({...pulse,weapon:7665+i})))
assert.equal(colors.size,7)
assert.equal(shotZone(undefined),null)
for(const bad of [
  {shape:'unknown'},{key:0},{weapon:NaN},{sender:[]},{from:null},{warmup:0},{warmup:undefined},
  {delay:-1},{delay:51},{to:[1,0,NaN]},{radius:-1},{from:[2**31,1,0]},{drain:.4},{from:[3,4]},
  {to:origin},{half:'45'},{half:90},{shape:'sweep'},{shape:'sweep',next:origin},
  {shape:'sweep',next:[-1e6,0,0]},{shape:'daystar'},
])assert.equal(shotZone({...cone,...bad}),null,JSON.stringify(bad))
const scene={hazards:[null,pulse,bar,star,{...bar,sender:'me'},sweep]}
const s={id:'me',me:{x:24,y:0,z:0},scene}
const seen=zoneList(s)
assert.deepEqual(seen.map(x=>x.state),['target','inside','inside','inside','own'])
assert.deepEqual(zoneList({...s,self:{docked:true}}),[])
assert.deepEqual(zoneList({...s,me:null}),[])
const nodes={strong:{},span:{},time:{},i:{style:{}}}
const el={dataset:{},hidden:true,querySelector:k=>nodes[k]}
const post=warning(el)
post(seen,s)
assert.equal(el.hidden,false)
assert.equal(el.dataset.risk,'target')
assert(nodes.strong.textContent.includes('4'))
assert.equal(nodes.i.style.transform,'scaleX(0.5)')
post(zoneList({...s,scene:{hazards:[{...pulse,warmup:100}]}}),s)
assert.equal(nodes.i.style.transform,'scaleX(0.75)')
post([],s)
assert.equal(el.hidden,true)
console.log('PASS beam, cone, sweep, burst, drain, target, priority, timer and invalid data')

