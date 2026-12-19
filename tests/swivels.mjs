// Exercise the same bronze, bearings and real hull mesh that fly in Chrome.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import products from '../internal/sim/territory.json' with {type:'json'}
import catalog from '../internal/sim/catalog.json' with {type:'json'}
import {decode} from '../web/keel.js'
import {calibrate} from '../web/keelscale.js'
import {shipModel} from '../web/shipkeys.js'
import {pack,emptyFit} from '../web/fitdata.js'
import {unpackCasting} from '../web/partsweep.js'
import {swivel,flightModels} from '../web/gunmount.js'
import {batteries} from '../web/batteries.js'
import {battery,gunMap} from '../web/gunstock.js'

const load=async path=>{
  const b=await readFile(new URL('../web'+path,import.meta.url))
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
const bin=id=>'/art/mill/'+id+'.bin'
const weapons=products.articles.filter(battery)
assert.equal(weapons.length,92)
let tris=0,wide=0
for(const w of weapons){
  const stock=unpackCasting(await load(bin(w.id)),10000+w.id)
  const cast=swivel(stock)
  assert(cast.length>1 && cast.length<6)
  assert(cast.axis>1 && cast.axis<1.5)
  let faces=0
  assert.equal(cast.pieces.length,3)
  for(const part of cast.pieces){
    const index=part.getIndex()
    const {position,normal,color}=part.attributes
    assert(position.count>150 && position.count===normal.count && position.count===color.count)
    assert(index.count>150 && index.count%3===0 && index.array.every(x=>x<position.count))
    if(position.count>65535){
      assert(index.array instanceof Uint32Array && index.array.some(x=>x>65535))
      wide++
    }
    assert(normal.normalized && normal.array.some(x=>x))
    assert(position.array.every(Number.isFinite))
    assert(color.array.every(x=>Number.isFinite(x)&&x>=0) && color.array.some(x=>x>.02))
    assert(part.boundingSphere.radius>0&&part.boundingSphere.radius<6)
    faces+=index.count
    part.dispose()
  }
  assert.equal(faces,stock.parts.reduce((n,p)=>n+p.faces.length,0))
  tris+=faces/3
}
assert(wide>0)
console.log('PASS swivel castings',weapons.length,'triangles',tris,'32-bit buffers',wide)

// Each renderer owns a lease. A delayed response for a discarded ship
// cannot replace a mount on a newly boarded ship, even with the same ID.
const old=globalThis.fetch
const frames=[]
globalThis.fetch=(url,options)=>new Promise(resolve=>frames.push({url,resolve,signal:options.signal}))
const releases=[]
const cache=flightModels(key=>releases.push(key))
const fill=async i=>{
  const f=frames[i]
  f.resolve(new Response(await load(f.url)))
  await new Promise(r=>setImmediate(r))
}
assert(!cache.get(7792))
assert(!cache.get(7792))
assert.equal(frames.length,1)
cache.reset([7815])
assert(frames[0].signal.aborted)
assert(!cache.get(7792))
await fill(0)
assert(!cache.get(7792))
assert.equal(frames.length,2)
await fill(1)
assert(cache.get(7792))
let disposed=0
for(const p of cache.get(7792).pieces)p.addEventListener('dispose',()=>disposed++)
cache.reset()
cache.reset()
assert.deepEqual(releases,[4*7792,4*7792+1,4*7792+2])
assert.equal(disposed,3)
frames.length=0

const hull=156
const {layers}=decode(await load('/media/hulls/'+shipModel(hull)+'.bin'),null)
const ship=new T.Group()
ship.add(new T.Mesh(layers[0],new T.MeshStandardMaterial({side:T.DoubleSide})),new T.Mesh(layers[1],new T.MeshBasicMaterial()))
calibrate(ship)
const km=catalog.hulls[hull].length/1000
ship.scale.setScalar(km/10)
ship.position.set(15,13,-1)
const plan=emptyFit(hull)
const kit={ships:{[hull]:pack(plan)},instruments:{[hull]:[7766,7792,-7815,7792]}}
const s={id:'pilot',catalog,products,self:{class:hull,systems:{runs:[]}},brief:{career:{equipment:kit}},impacts:[]}
const scene=new T.Scene(), rack=batteries(scene)
const mark={position:ship.position.clone().add(new T.Vector3(-2,10,4))}
const draw=t=>rack.draw(s,ship,id=>id==='mark'?mark:null,t,false,ship)
const parts=(id,k=0)=>scene.getObjectByName('Fitted ordnance '+(4*id+k))
const matrix=(id,k=0,j=0)=>{
  const m=new T.Matrix4()
  parts(id,k).getMatrixAt(j,m)
  assert(m.elements.every(Number.isFinite)&&m.determinant()>0)
  return m
}
const barrels=()=>rack.muzzles('',255).map(v=>v.clone())
rack.draw(s,ship,()=>null,0,false,ship,null,.6/km)
assert.equal(frames.length,0)
assert.equal(barrels().length,3)
draw(0)
draw(.1)
assert.deepEqual(frames.map(f=>f.url),[7766,7792,7815].map(bin))
await Promise.all(frames.map((_,i)=>fill(i)))
draw(.2)
assert.equal(parts(7766).count,2)
assert.equal(parts(7792,1).count,4)
assert.equal(parts(7815,2).count,2)
assert.equal(rack.muzzles('',4).length,0)
assert.equal(barrels().length,3)
const base=matrix(7766),initial=matrix(7766,2)
s.self.systems.runs=[{slot:0,target:'mark'}]
for(let i=3;i<=15;i++)draw(.1*i)
assert(base.equals(matrix(7766)))
assert(!initial.equals(matrix(7766,2)))
const ready=barrels()
s.impacts=[{source:s.id,bank:1,effect:'prism',victim:'mark',start:1.5}]
draw(1.644)
const after=barrels()
const dist=after.map((p,i)=>p.distanceTo(ready[i]))
assert(Math.abs(dist[0]-.28*Math.min(.016*km,.085))<.00001 && dist[1]<1e-7 && dist[2]<1e-7,JSON.stringify(dist))
assert(base.equals(matrix(7766)))
draw(1.9)
assert(barrels()[0].distanceTo(ready[0])<1e-7)
kit.instruments[hull]=[0,7792,0]
draw(2)
assert(!parts(7766)&&!parts(7815))
assert.equal(parts(7792,1).count,2)
rack.draw(s,ship,()=>null,2.1,false,ship,null,.6/km)
assert(!parts(7792).visible)
draw(2.4)
assert(parts(7792).visible)
const display={sockets:plan.slots.slice(0,8).join(','),swivels:gunMap(s,hull),seat:1,km}
rack.inspect(ship,display,3)
assert(parts(7792,1).instanceColor.getY(0)>2)
assert.equal(frames.length,3)
rack.inspect(ship,undefined,4)
assert(!parts(7792))
assert.equal(barrels().length,0)
rack.dispose()
assert.equal(scene.children.length,0)
globalThis.fetch=old
console.log('PASS live gun mounts, paired sockets, aim, recoil, magazine changes, studio highlight and expiry')

