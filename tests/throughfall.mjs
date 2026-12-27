import { game } from './harness.mjs'
import { rainfall } from '../web/rainfall.js'
import * as T from 'three'
import assert from 'node:assert/strict'
import { conifer } from '../web/evergreen.js'
import { skyLattice } from '../web/skylattice.js'
import { rainShelter } from '../web/throughfall.js'

const frame = new T.Group()
const eye = new T.PerspectiveCamera()
const roof = rainShelter()
const { rainFrame, crownRain, foliage } = roof.uniforms
const { value: step } = roof.column(7.87)
const fast = roof.column(9.33).value
const wind = new T.Vector3()
const origin = new T.Vector3()
const q = new T.Vector3()
function density(point) {
  const { width: w, height: h, depth, data } = foliage.value.image
  const x = point.x * w - 0.5, y = point.y * depth - 0.5, z = point.z * h - 0.5
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  assert(i >= 0 && i + 1 < w && j >= 0 && j + 1 < depth && k >= 0 && k + 1 < h)
  let v = 0
  for(let a=i; a<=i+1; a++)for(let b=j; b<=j+1; b++)for(let c=k; c<=k+1; c++)
    v += data[a+w*(c+h*b)]*(1-Math.abs(a-x))*(1-Math.abs(b-y))*(1-Math.abs(c-z))
  return v / 255
}
function path(t, pos = origin, range = pos.distanceTo(eye.position)) {
  let amount = 0
  for (let j = 0; j < 16; j++) {
    const m = j + 0.5
    const span = range + m * t.w
    if(span >= 44) break
    q.copy(pos).applyMatrix4(rainFrame.value)
    q.x += t.x * m; q.y += t.y * m; q.z += t.z * m
    q.x = (Math.floor(q.x*256+.5)/256 + roof.uniforms.rainCell.value.x) / foliage.value.image.width
    q.y = (Math.floor(q.y*256+.5)/256 + roof.uniforms.rainCell.value.y) / foliage.value.image.depth
    q.z = (Math.floor(q.z*256+.5)/256 + roof.uniforms.rainCell.value.z) / foliage.value.image.height
    amount += (1-T.MathUtils.smoothstep(span,39,44))*density(q)
  }
  return Math.max(0,amount-0.5/255)
}
function survey(key, x=0, z=0, yaw=0) {
  const matrix=new T.Matrix4().makeRotationY(yaw)
  matrix.scale(new T.Vector3(6,24,5))
  matrix.setPosition(x,0,z)
  const row={ key, kind:1, lod:0, count:1, matrix:new Float32Array(matrix.toArray()) }
  roof.survey({ layers:[row,{...row,kind:0},{...row,lod:1},{...row,lod:2}] })
}
for (let k=0;k<10;k++) {
  const meshes=[0,1].map((lod)=>conifer({terrain:7},lod,k,true))
  const light=skyLattice(meshes,roof.shapes)
  assert.deepEqual(light,skyLattice(meshes))
  const points=roof.shapes[k]
  assert(points.length>0&&points.length%4===0)
  for(let j=0;j<points.length;j+=4) {
    for(let a=0;a<3;a++) assert(Math.abs(points[j+a])<1.14)
    assert(points[j+3]>0&&Number.isFinite(points[j+3]))
  }
  for(const part of meshes)part.dispose()
}
survey(4)
roof.place(frame,eye)
assert(foliage.value===null)
roof.setRain(true,wind)
eye.position.y=600
roof.place(frame,eye)
assert.equal(crownRain.value,0)
assert(foliage.value===null)
eye.position.y=2
roof.place(frame,eye)
assert.equal(crownRain.value,1)
const first=foliage.value.version
const amounts=[]; const signatures=new Set()
for(let k=0;k<10;k++){
  survey(k)
  roof.place(frame,eye)
  const mid=path(step)
  amounts.push(mid)
  signatures.add(foliage.value.image.data.reduce((sum,v)=>sum+v,0))
  assert(mid>0.9)
  assert.equal(path(step,new T.Vector3(11,0,0)),0)
  assert.equal(path(step,new T.Vector3(0,25.5,0)),0)
}
assert.equal(signatures.size,10)
console.log('density',Math.min(...amounts), Math.max(...amounts))
survey(2)
roof.setRain(true,wind.set(8,0,0))
roof.place(frame,eye)
assert(step.x<fast.x&&fast.x<0)
assert(Math.abs(step.x*7.87-fast.x*9.33)<1e-9)
assert(path(step,new T.Vector3(9,0,0))>0.20)
assert.equal(path(step,new T.Vector3(-9,0,0)),0)
const version=foliage.value.version
for(const x of [7.9,8.1,7.8,8.2,8,0]){
  eye.position.x=x
  roof.place(frame,eye)
}
assert.equal(foliage.value.version,version)
console.log('stable version',version-first)
let checks=0, maximum=0
for(let k=0;k<10;k++) {
  survey(k,1.33,-0.12,0.73*k)
  roof.setRain(true,wind.set(0.97*k,0,2*k-9))
  const previous=[]
  for(const [x,y,z] of [[0,0,0],[9.1,0,0],[6.5,6,9.4],[-9.8,-6,-9.8]]) {
    eye.position.set(x,y,z)
    roof.place(frame,eye)
    let i=0
    for(let a=-7;a<=7;a++)for(let b=-7;b<=7;b++){
      const t=path(step,origin.set(0.32*a,0.55,0.31*b),19)
      if(x===0)previous.push(t)
      else{
        maximum=Math.max(maximum, Math.abs(t-previous[i]))
        checks++
      }
      i++
    }
  }
}
assert(maximum<1e-6)
frame.visible=false
roof.place(frame,eye)
assert.equal(crownRain.value,0)
frame.visible=true
roof.setRain(false,wind)
roof.place(frame,eye)
assert.equal(crownRain.value,0)
let disposed=0
foliage.value.addEventListener('dispose',()=>disposed++)
roof.dispose()
assert.equal(disposed,1)
console.log('PASS crown interception', {checks,maximum})
// Two co-located clusters deposit 96 units. The point sits halfway
// between eight cell centres, so each must receive twelve units.
{
  const rain = rainShelter()
  rain.shapes.push(new Float32Array([0,0,0,1, 0,0,0,.5]))
  const root=new T.Group(), camera=new T.PerspectiveCamera()
  const matrix=new T.Matrix4()
  const row={key:0,kind:1,lod:0,count:1,matrix:new Float32Array(matrix.elements)}
  rain.survey({layers:[row]})
  rain.setRain(true,new T.Vector3())
  rain.place(root,camera)
  const field=rain.uniforms.foliage.value
  assert(field.version>0)
  const {width:w,height:d,data}=field.image
  let sum=0
  for(const amount of data)sum+=amount
  assert.equal(sum,96)
  const y=rain.uniforms.rainCell.value.y
  for(let i=-1;i<=0;i++)for(let j=-1;j<=0;j++)for(let k=-1;k<=0;k++)
    assert.equal(data[w/2+i+w*(d/2+j+d*(y+k))],12)
  rain.dispose()
}

// Exercise both speeds and the real mixed precipitation state. Inertial
// rain paths do not depend on the observer's speed or panning velocity.
function airLayers() {
  const base = {seed:175, R:2940000}
  const uniforms={globalFrame:{value:new T.Matrix3()}}
  const d = rainfall({...base, terrain:7}, uniforms)
  const q = rainfall({...base, terrain:0}, uniforms)
  const view = new T.PerspectiveCamera()
  const local = new T.Group()
  const state={wind:[3,5],speed:47,side:8,vs:6}
  const drops={falling:1,rain:1,snow:0}
  const emit=(s,sky,observer=false)=>s.update([.8,.03],0,state,view,4,sky,900,true,observer)
  assert(q.shelter===null)
  emit(q,drops)
  assert(!q.root.children.some(a=>a.material.defines.CROWN_RAIN))
  const owner=d.shelter
  owner.shapes.push(new Float32Array([0,.54,0,1]))
  const matrix=new T.Matrix4().makeScale(4,23,6)
  const row={key:0,kind:1,lod:0,count:1,matrix:new Float32Array(matrix.elements)}
  owner.survey({layers:[row]})
  const place=()=>owner.place(local,view)
  const enable=()=>owner.uniforms.crownRain.value
  emit(d,{falling:1,rain:0,snow:1})
  place()
  assert.equal(enable(),0)
  assert(owner.uniforms.foliage.value===null)
  emit(d,{...drops,snow:.5})
  place()
  const tex=owner.uniforms.foliage.value
  const original=tex.image.data.slice()
  assert(original.some(x=>x>0))
  assert.equal(enable(),1)
  const close=d.root.children.filter(a=>a.material.defines.CROWN_RAIN)
  assert.deepEqual(close.map(a=>a.name),['Rain 23 m','Rain 59 m'])
  assert.equal(d.root.children.length,6)
  const v=tex.version
  const paths=close.map(a=>{
    const u=a.material.uniforms
    assert.equal(u.foliage.value,tex)
    assert.equal(u.crownRain,owner.uniforms.crownRain)
    const delta=u.rainStep.value
    assert(Math.abs(delta.x/delta.z+3/5)<1e-10)
    assert(Math.abs(delta.y-1)<1e-10)
    assert(Math.abs(delta.w-Math.abs(delta.z))<1e-10)
    return delta.clone()
  })
  assert(Math.abs(paths[0].x*7.87+.68*3*2.25)<1e-9)
  assert(Math.abs(paths[1].z*9.33-.68*5*2.25)<1e-9)
  emit(d,drops,true)
  place()
  assert.equal(tex.version,v)
  for(let j=0;j<2;j++)assert.deepEqual(close[j].material.uniforms.rainStep.value,paths[j])
  emit(d,{falling:0,rain:0,snow:0})
  place()
  assert.equal(enable(),0)
  assert.equal(tex.version,v)
  emit(d,drops)
  place()
  assert.equal(enable(),1)
  assert.equal(tex.version,v)
  const others=[{...row,lod:2},{...row,lod:1},{...row,kind:0}]
  owner.survey({layers:others})
  place()
  assert.equal(enable(),0)
  owner.survey({layers:[row,...others]})
  place()
  assert.equal(enable(),1)
  assert(tex.image.data.length===original.length && tex.image.data.every((x,i)=>x===original[i]))
  let released=0
  tex.addEventListener('dispose',()=>released++)
  d.dispose();q.dispose()
  assert.equal(released,1)
  assert(owner.uniforms.foliage.value===null)
  assert.equal(d.root.children.length,0)
}
airLayers()

// A three-channel test plate samples the production shader at fixed
// positions. Shift the volume across each horizontal and vertical boundary.
await game(
 async (pilot, errors) => {
   const { p } = await pilot(720,560,0)
   const info = await p.evaluate(test)
   console.log('Rain at moving grid boundaries',info)
   assert.equal(info.total,9830400)
   assert.equal(info.error,0)
   assert.equal(info.black+info.dry,0)
   assert(info.min>100&&info.max<20000)
   assert(info.peak<=2&&info.changed<info.total*.0001)
   assert.deepEqual(errors,[])
 },
 {states:[{Sector:1,X:1,Y:0,Z:0}],serverBinary:process.env.SW_SYSTEM_SERVER},
)

async function test(){
  const T=await import('three')
  const { throughfall, rainShelter } = await import('/throughfall.js')
  const { conifer } = await import('/evergreen.js')
  const { skyLattice }=await import('/skylattice.js')
  const gl=new T.WebGLRenderer({alpha:true,antialias:false})
  const roof=rainShelter(), field=new T.Group(),cam=new T.PerspectiveCamera()
  const speed=roof.column(7.87)
  const size=128
  const pixels=new T.WebGLRenderTarget(size,size,{depthBuffer:false})
  const screen=new T.Scene()
  const material=new T.ShaderMaterial({
    uniforms:{...roof.uniforms, rainStep:speed, place:{value:field.matrix}, distanceFromEye:{value:12}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:throughfall+`
uniform mat4 place;
uniform float distanceFromEye;
void main(){
 vec2 xz=22.*(gl_FragCoord.xy/128.-.5);
 vec3 q=(place*vec4(xz.x,1.,xz.y,1.)).xyz;
 float a=throughfall(q,distanceFromEye,.17);
 float b=throughfall(q,distanceFromEye,.49);
 float c=throughfall(q,distanceFromEye,.87);
 gl_FragColor=vec4(a,b,c,1.);
}
`
  })
  const plate=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plate.frustumCulled=false
  screen.add(plate)
  gl.setRenderTarget(pixels)
  const draw=(x,y,z)=>{
    cam.position.set(x,y,z).applyMatrix4(field.matrix)
    roof.place(field,cam)
    gl.render(screen,cam)
    const data=new Uint8Array(4*size*size)
    gl.readRenderTargetPixels(pixels,0,0,size,size,data)
    return data
  }
  const rows=[]
  const wind=new T.Vector3()
  const offsets=[[9.1,0,0],[-9.4,-6.1,0],[0,5.8,9.5],[0,-5.9,-9.55]]
  let changed=0,peak=0,total=0,black=0,dry=0
  for(let k=0;k<10;k++){
    const parts=[0,1].map(l=>conifer({terrain:7},l,k,true))
    skyLattice(parts,roof.shapes)
    parts.forEach(obj=>obj.dispose())
    const matrix=new T.Matrix4().makeRotationY(k*.611)
    matrix.scale(new T.Vector3(6,24,5))
    matrix.setPosition(.483,0,-.27)
    field.matrix.makeRotationY(.73*k)
    field.matrix.setPosition(4.289,-3.417,2.027)
    roof.survey({layers:[{kind:1,key:k,lod:0,count:1,matrix:Float32Array.from(matrix.elements)}]})
    for (const strength of [0,2.2,5.3,12.6,23.71]){
      wind.set(strength,0,.533*strength)
      roof.setRain(true,wind)
      const first=draw(0,0,0)
      let hits=0, n=0, top=0, sum=0
      for(let j=0;j<first.length;j++)if(j%4!==3&&first[j]<255)hits++
      for(const o of offsets){
        const ver=roof.uniforms.foliage.value.version
        const other=draw(...o)
        if(roof.uniforms.foliage.value.version<=ver) throw Error('No refresh')
        for(let j=0;j<first.length;j++){
          if(j%4===3)continue
          const d=Math.abs(first[j]-other[j])
          if(d){n++;top=Math.max(top,d);sum+=d}
          total++
        }
      }
      changed+=n;peak=Math.max(peak,top)
      rows.push({k,strength,hits,n,top,sum})
    }
    material.uniforms.distanceFromEye.value=20
    if(draw(0,0,0).some(x=>x!==255))black++
    material.uniforms.distanceFromEye.value=12
    roof.setRain(false,wind)
    if(draw(0,0,0).some(x=>x!==255))dry++
  }
  const error=gl.getContext().getError()
  plate.geometry.dispose()
  roof.dispose();material.dispose();pixels.dispose();gl.dispose()
  const hits = rows.map(a=>a.hits)
  return {total,changed,peak,black,dry,error,min:Math.min(...hits),max:Math.max(...hits)}
}
