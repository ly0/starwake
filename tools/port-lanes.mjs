// Convert the artist's actual exterior apertures into server coordinates.
// Render planes live in model space. The server uses km and the positive
// north axis. A supporting plane outside all opaque parts leaves a clear
// inbound corridor even on a shipyard with very tall crane pylons.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import * as T from 'three'
import {unpackCasting,template} from '../web/partsweep.js'
import {installedYaw} from '../web/proportions.js'

const all=[]
let mouths=0
const yaw=installedYaw({kind:'habitat'})
const cos=Math.cos(yaw),sin=Math.sin(yaw)
for(let id=5332;id<=5345;id++){
  const bytes=await readFile(new URL('../web/art/mill/'+id+'.bin',import.meta.url))
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  const {parts}=unpackCasting(data,10000+id)
  const layers=parts.map(template)
  const bounds=new T.Box3(),v=new T.Vector3()
  for(const g of layers)bounds.union(g.boundingBox)
  const center=bounds.getCenter(new T.Vector3())
  let radius=0
  function vertices(fn){
    for(const g of layers){
      const a=g.attributes.position
      for(let j=0;j<a.count;j++)fn(v.fromBufferAttribute(a,j).sub(center))
    }
  }
  vertices(q=>radius=Math.max(radius,q.length()))
  assert(radius>1&&radius<4)
  const piers=parts[0].ports.map(([x,y,z,angle,width])=>{
    const a=Math.cos(angle),b=Math.sin(angle)
    const q=new T.Vector3(x,y,z).sub(center)
    let limit=q.x*a+q.y*b
    vertices(p=>limit=Math.max(limit,p.x*a+p.y*b))
    // Only the displacement normal to the door changes. Keep the
    // original lateral marks and altitude of each individual mouth.
    const offset=limit-q.x*a-q.y*b
    q.x+=offset*a
    q.y+=offset*b
    q.divideScalar(radius)
    const row=[
      q.x*cos-q.y*sin,q.x*sin+q.y*cos,q.z,
      Math.cos(angle+yaw),Math.sin(angle+yaw),width/radius,
    ]
    assert(row.every(Number.isFinite)&&width>0)
    assert(Math.abs(row[0]*row[3]+row[1]*row[4]-limit/radius)<1e-6)
    return row.map(n=>+n.toFixed(9))
  })
  assert(piers.length>=3)
  all.push(piers)
  mouths+=piers.length
  layers.forEach(g=>g.dispose())
}
assert.equal(mouths,64)
const file=new URL('../internal/sim/port_lanes.json',import.meta.url)
const body='[\n'+all.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n'
if(process.argv.includes('--check'))assert.equal(await readFile(file,'utf8'),body)
else await writeFile(file,body)
console.log('Verified',mouths,'approaches from',all.length,'installed fortress, shipyard and refinery models.')

