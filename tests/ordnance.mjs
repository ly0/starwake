import assert from 'node:assert/strict'
import products from '../internal/sim/territory.json' with {type:'json'}
import catalog from '../internal/sim/catalog.json' with {type:'json'}
import {battery,ordnance,fitsCharge,capacity,chamberTypes,stockTypes,chargeDamage,volley,instrumentUse} from '../web/gunstock.js'
import {rocketTrace} from '../web/rockettrack.js'
import {shotPlot,weaponSheet} from '../web/gunneryplot.js'
import {originOf} from '../web/provenance.js'
import {statValue} from '../web/batchcard.js'
import {useText} from '../web/systemroles.js'

const guns=products.articles.filter(battery)
const rounds=products.articles.filter(ordnance)
const entry=id=>products.articles[id-5000]
assert.equal(guns.length,92)
assert.equal(rounds.length,185)
assert.equal(new Set(guns.map(a=>a.role)).size,13)
assert.equal(new Set(rounds.map(a=>a.role)).size,7)
const s={products,catalog}
let matched=0, hulls=0
for(const a of [...guns,...rounds]){
  const markup=weaponSheet(a)
  assert(markup.length>64&&!/NaN|undefined|Infinity/.test(markup),a.name)
  for(const [k,n] of Object.entries(a.stats||{}))assert(!/NaN|undefined/.test(statValue(s,a,k,n)))
  const link=originOf(products,a)
  assert(link.headline&&link.hint&&link.kit.length)
  const fitting=battery(a)
  assert((fitting?chamberTypes:stockTypes)[a.role])
  if(!fitting){
    assert(volley(chargeDamage(a))>0)
    const ids=guns.filter(x=>fitsCharge(x,a)).map(x=>x.id)
    assert.deepEqual(link.kit,ids)
    continue
  }
  assert(useText(a))
  const row=rounds.filter(x=>fitsCharge(a,x))
  assert.deepEqual(link.kit,row.map(x=>x.id))
  matched+=row.length
  hulls+=a.flight.ships.length
  assert(a.flight.ships.every(h=>catalog.frames[h][a.stats.mount===1?'turrets':'launchers']>0))
  const cost=instrumentUse(s,a.flight.ships[0],a,{18:5,19:5})
  assert.equal(cost.cpu,a.stats.cpu*.75)
  assert.equal(cost.mw,a.stats.mw*.9)
  for(const b of rounds)assert.equal(capacity(a,b),row.includes(b)?Math.floor(a.stats.magazine/b.volume):0)
  for(const b of row)assert(capacity(a,b)>0)
}
assert.equal(matched,3003)
assert.equal(hulls,1259)
assert.equal(instrumentUse(s,48,entry(7672),{}).mw.toFixed(4),(entry(7672).stats.mw*.05).toFixed(4))
assert(!fitsCharge(entry(7766),entry(7717)))
assert.equal(capacity(entry(7766),entry(7884)),1)
assert.equal(capacity(entry(7841),entry(7892)),15)
assert.equal(capacity(entry(7853),entry(7858)),30)
const signal={from:[4,0,1],step:[1,-4,.5],start:20,end:123}
assert.deepEqual(rocketTrace(signal,0,20),{head:signal.from,tail:signal.from})
assert.deepEqual(rocketTrace(signal,.1).head,[4.5,-2,1.25])
assert.deepEqual(rocketTrace(signal,2).head,[5,-4,1.5])
assert.deepEqual(rocketTrace({...signal,step:null},.15).head,signal.from)
const active={id:7876,units:1,steps:1,reach:64000,falloff:16000,volley:[0,0,2163,1638],
  target:{chance:.5,range:80000,applied:.419}}
const body=shotPlot(entry(7792),active,true)
assert(body.includes('50%')&&body.includes('80 km'))
assert(!shotPlot(entry(7792),active,false).includes('预计命中率'))
assert(!/NaN|undefined|Infinity/.test(body))
console.log('PASS battery links, stats and skill forecasts',hulls,'hull pairs',matched,'feeds',guns.length*rounds.length,'compatibility decisions')

