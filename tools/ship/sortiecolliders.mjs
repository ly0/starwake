// Generate the exact inert, static flight surfaces for patrols, contracts,
// fronts, coastal relief and deep-space research sites. No cosmetic detail
// such as light beams, crew traffic or billboard markers is included.
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sortieDesign } from '../../web/sortieshape.js'
import { initialYaw } from '../../web/proportions.js'

const silo=process.argv.includes('--silo')
const single=silo||process.argv.includes('--array')
const to = new URL('../../internal/sim/'+(silo?'silo.bin':single?'control.bin':'sortie.bin'), import.meta.url)
const parts=[]
const unit=32760
const c=Math.cos(initialYaw),s=Math.sin(initialYaw)
function group(list) {
  if (list.length<=8) return list
  let span=0, axis=0
  for(let j=0;j<3;j++){
    let lo=2e6,hi=-2e6
    for(const t of list) {lo=Math.min(lo,t.mid[j]);hi=Math.max(hi,t.mid[j])}
    if (hi-lo>span){axis=j;span=hi-lo}
  }
  list.sort((a,b)=>a.mid[axis]-b.mid[axis])
  return group(list.slice(0,list.length>>1)).concat(group(list.slice(list.length>>1)))
}
let total=0, maxError=0
for(let id=1;id<=(single?1:26);id++){
  const {points}=sortieDesign(silo?9181:single?9180:9140+id).skin
  assert.equal(points.length%9,0)
  const triangles=[]
  let furthest=0
  for(let j=0;j<points.length;j+=9){
    const raw=[],mid=[0,0,0]
    for(let i=j;i<j+9;i+=3) {
      const x=points[i],y=points[i+1],z=points[i+2]
      const world=[x*c-y*s,y*c+x*s,z]
      const b=world.map(v=>Math.round(v*unit))
      raw.push(...b)
      let side=0
      for(let k=0;k<3;k++){
        mid[k]+=b[k]
        assert(Math.abs(b[k])<=unit)
        side+=(world[k]-b[k]/unit)**2
      }
      furthest=Math.max(furthest,Math.hypot(...world))
      maxError=Math.max(maxError,Math.sqrt(side))
    }
    triangles.push({mid,raw})
  }
  assert(Math.abs(furthest-1)<.000001)
  const out=Buffer.alloc(4+triangles.length*18)
  out.writeUInt32LE(triangles.length,0)
  let offset=4
  for(const {raw} of group(triangles))for(const n of raw){out.writeInt16LE(n,offset);offset+=2}
  parts.push(out)
  total+=triangles.length
}
const source=Buffer.concat(parts)
if(process.argv.includes('--check'))assert.deepEqual(inflateRawSync(readFileSync(to)),source)
else writeFileSync(to,deflateRawSync(source,{level:9}))
console.log('PASS exact site surfaces',parts.length,total,'triangles','normalised deviation',maxError)
