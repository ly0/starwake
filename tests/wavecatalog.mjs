// The same identifiers must name the server article, receipt, HUD,
// rotating market model, and the physical socket's inventory item.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unpackCasting } from '../web/partsweep.js'
import { waveItem, waveMetric, waveDetail, waveUnit, onboard, emitterRoles, glyph, period } from '../web/waves.js'
import { arrivalPlan, arrivalRange } from '../web/astrometry.js'
import { afterWarp } from '../web/warpgraph.js'

const read=path=>readFile(new URL('../'+path,import.meta.url))
const products=JSON.parse(await read('internal/sim/territory.json'))
const articles=products.articles.filter(a=>a.group==='electronic')
const shapes=new Set(), names=new Set()
let triangles=0
assert.equal(articles.length,30)
const lenses=products.articles.filter(a=>a.branch==='focusScript').map(a=>a.role)
assert.deepEqual(lenses,['focusPoint','focusBrake'])
const transmitters=Object.keys(emitterRoles).filter(k=>!lenses.includes(k))
assert.equal(transmitters.length,10)
assert.equal(new Set(Object.keys(emitterRoles).map(k=>glyph(k))).size,12)
for(const [i,a] of articles.entries()){
  assert.equal(7340+i,a.id)
  assert.equal(a.art,a.id)
  assert.equal(a.tier,i%3+1)
  assert.equal(a.role,transmitters[Math.floor(i/3)])
  assert.equal(!!a.maker,a.tier===3)
  assert(a.price>0&&a.volume>0&&a.need.length>0)
  assert(a.need.every(([k,n])=>Number.isSafeInteger(k)&&n>=1&&n<=5))
  assert.equal(waveItem({products},a.id),a)
  const x=a.stats
  assert(x.draw>0&&x.cpu>0&&x.mw>0&&x.rack===2)
  assert([5000,10000,20000].includes(x.cycle))
  assert.equal(!x.reach,onboard(a))
  assert.equal(period(x.cycle/200),(x.cycle/1000).toFixed(1)+' s')
  const detail=waveDetail(a)
  assert(detail.includes(waveMetric(a))&&!/undefined|NaN|Infinity/.test(detail))
  assert.equal(detail.includes('ew-curve'),!!x.falloff)
  if(x.points)assert.equal(waveUnit('points',x.points),x.points+' 点')
  if(x.falloff)assert(x.falloff>0&&x.reach>0)
  const file='web/art/mill/'+a.id
  const b=await read(file+'.bin')
  const cast=unpackCasting(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),10000+a.id)
  assert.equal(cast.parts.length,5)
  assert.equal(new Set(cast.parts.map(p=>p.role)).size,5)
  const count=cast.parts.reduce((s,p)=>s+p.indices/3,0)
  assert(Number.isInteger(count)&&count>5500)
  triangles+=count
  shapes.add(cast.crc)
  names.add(a.name)
  const image=await read(file+'.webp')
  assert.equal(image.toString('ascii',8,12),'WEBP')
}
assert.equal(names.size,30)
assert.equal(shapes.size,30)
for(const stand of [10,20,30,50,70,100]){
  const inbound={kind:'citadel',stand,gap:stand*1000+1945,dock:false}
  const line=arrivalPlan({inbound})
  assert(line.includes(stand+' km')&&line.includes('仅折航'))
  assert(afterWarp(inbound).includes('留在站外'))
  assert.equal(arrivalRange({inbound}),(inbound.gap/1000).toFixed(2)+' km')
}
console.log('PASS 10 emitters + 2 lenses, 30 products, 30 distinct Blender assemblies,', triangles,'triangles, six stand-off readings')
