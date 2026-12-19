// The envelope is a geometric property of each installed, rotated
// structure. Measure it independently from the renderer and Go tables.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { stars, gateKey, gateWay, gateType } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { chartRim, installation } from '../web/installation.js'
import { gateRadii, serverBounds } from '../web/flightbounds.js'
import { centerRange, range3, crossRadius } from '../web/spatial.js'
import { passageCue } from '../web/passagecue.js'
import { readings } from '../web/rangeframe.js'
import { finalApproach, landingFrame } from '../web/approachplan.js'
import { localFrame, relative } from '../web/nearspace.js'
import { gatePad } from '../web/voyageframe.js'

const tally = [0, 0, 0]
let total = 0, worst = 0, vertices=0
for (const star of stars) {
  for (const target of star.links) {
    const way = gateWay(star.id,target)
    const tier = gateType(star,stars[target])
    const model = structure(star.id,way,{})
    const far = Math.max(...model.points.map(([x,y,z])=>Math.hypot(x,y,z)))
    const rimM = Math.ceil(far*1000)
    assert.equal(rimM,gateRadii[tier])
    assert.equal(rimM/1000,chartRim(star,way))
    assert.equal(rimM/1000,chartRim(stars[target],gateWay(target, star.id)))
    assert.equal(installation(star,way,{}).rimM,rimM)
    const plan = finalApproach(star.id,way,'observer',{})
    const { k, x, edge, reach, end } = landingFrame(plan, 7.8, 390, 180)
    assert(Math.abs((edge - x)/k-rimM/1000)<1e-9)
    assert(Math.abs((end - edge)/k-7.8)<1e-9)
    assert(Math.abs((reach - edge)/k-2.5)<1e-9)
    vertices+=model.points.length
    tally[tier]++
  }
}
assert.equal(tally.reduce((a,b)=>a+b),11088)
const hash = createHash('sha256')
const buf = Buffer.alloc(12)
const pilot='west'
const integer = x=>Math.sign(x)*Math.round(Math.abs(x))
const sample=x=>integer(x*100)/100
const size=1392
for (const dest of [16,64,1]){
  const entry=gateWay(0,dest), exit=gateWay(dest,0)
  const before={sector:{id:dest,orbit:exit}}
  const gate={...installation(stars[0],entry,{}),id:gateKey(0,dest)}
  const rim = gate.rimM/1000
  const radius=12+rim
  const sector={id:0,orbit:entry}
  const after={sector,entities:[gate],reception:{[pilot]:300}}
  const bands=Array(12).fill(0)
  assert.equal(gatePad(pilot,{p:{id:0,way:entry},gate:true,role:'in',drop:12}),null)
  for(let i=0;i<size;i++){
    const u=1-(i+.5)*2/size
    const scale=Math.sqrt(1-u*u)
    const phi = Math.PI*(3-Math.sqrt(5))*i
    const v=scale*Math.cos(phi), w=scale*Math.sin(phi)
    const x=gate.x+radius*(.6*u-.8*v)
    const y=gate.y+radius*(-.8*u-.6*v)
    const z=radius*w
    bands[Math.floor((1+w)*6)]++
    ;[x,y,z].forEach((a,index)=>buf.writeInt32LE(integer(a*1000),4*index))
    hash.update(buf)
    const pos={x,y,z}
    assert(Math.abs(centerRange(pos,gate)-radius)<1e-10)
    assert(Math.abs(range3(pos,gate)-12)<1e-10)
    const ship={kind:'player',id:pilot,x:sample(x),y:sample(y),z:sample(z)}
    after.entities[1]=ship
    const cue=passageCue(before,after,pilot,i)
    assert(cue)
    assert.equal(cue.km,range3(ship,gate))
    assert.equal(cue.radius,centerRange(gate,ship))
    assert.equal(passageCue(before,{...after,reception:{}},pilot,i),null)
    const local=localFrame({scene:after,entities:after.entities,id:pilot,me:ship},0)
    const q=relative(local.pilot,local.center)
    assert(Math.abs(q.km-cue.km)<1e-9)
    assert.equal(q.center,cue.radius)
    const scope=readings(ship,gate,{x:gate.x,y:gate.y},{end:pos})
    assert(Math.abs(scope.range-q.km)<1e-9)
    assert(Math.abs(scope.stopRange-12)<1e-9)
    assert.equal(scope.footprint,crossRadius(rim+2.5,ship.z))
    worst=Math.max(worst,Math.abs(cue.km-12))
    total++
  }
  assert(bands.every(n=>n>100 && n<130))
}
assert(worst<=Math.sqrt(3)*.005)
const log=execFileSync('go',['test','-count=1','-run','^TestGateSurfaceVolume$','-v','./internal/sim'],{encoding:'utf8'})
const [,n,sum]=log.match(/surface positions (\d+) ([a-f0-9]{64})/)
assert.equal(+n,total)
assert.equal(hash.digest('hex'),sum)
serverBounds({})
assert.equal(chartRim(stars[0],gateWay(0,16)),0)
assert.equal(installation(stars[0],gateWay(0,16),{}).rimM,undefined)
serverBounds({gateRim:true,solidApproach:true,gradualBerth:true})
assert.equal(chartRim(stars[0],gateWay(0,16)),1.333)
console.log('PASS paired physical envelopes and all inbound directions',{tally,total,vertices,worst,sum})
