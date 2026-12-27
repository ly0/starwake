import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(async pilot=>{
  const { p }=await pilot(1176,813)
  const result=await p.evaluate(async()=>{
    const T=await import('three')
    const { millYard }=await import('./millworks.js')
    const mount=new T.Group(), yard=millYard(mount)
    const find=name=>mount.getObjectByName(name)
    const line=341, full=1023, all=15360
    yard.update(0,0,100)
    if (mount.children.length)throw Error('empty lot')
    yard.update(line,0,1400)
    if(find('Plant walkways'))throw Error('long range fittings')
    yard.update(line,1,330)
    const details=find('Plant walkways')
    if(!details?.visible || !find('Plant signs'))throw Error('missing service deck')
    const drive=find('Mill drive')
    const before=drive.instanceMatrix.array.slice()
    yard.update(line,1.1,362)
    if(before.some((x,k)=>x!==drive.instanceMatrix.array[k]))throw Error('motion on idle line')
    yard.update(line|all,1.2,380)
    if(before.every((x,k)=>x===drive.instanceMatrix.array[k]))throw Error('no drive')
    if(!details.visible)throw Error('detail popped')
    yard.update(line|all,2,500)
    if(details.visible)throw Error('detail beyond cutoff')
    yard.update(line|all,2.1,380)
    if(details.visible)throw Error('detail reappeared too early')
    const disposed=new Set()
    const seen=new Set()
    function watch(mesh) {
      if(!mesh||seen.has(mesh))return
      seen.add(mesh)
      mesh.addEventListener('dispose',()=>disposed.add(mesh))
    }
    function observe(o) {
      if(o.isInstancedMesh)watch(o)
      watch(o.geometry)
      watch(o.material)
      watch(o.material?.map)
    }
    mount.traverse(observe)
    yard.update(full|all,3,40)
    if(disposed.size!==seen.size)throw Error('resource leak on rebuild')
    const fresh=find('Plant walkways')
    if(fresh===details||!fresh?.visible) throw Error('stale level')
    const vapour=find('Refinery vapour')
    if(!vapour||vapour.visible)throw Error('vapour in vacuum')
    yard.update(full|all,3.2,40,1,[4,2],.6)
    if(!vapour.visible)throw Error('missing plume')
    yard.update(full,4,40,1,[4,2],.6)
    if(!vapour.visible)throw Error('vapour cut too early')
    yard.update(full,7,40,1,[4,2],.6)
    if(vapour.visible)throw Error('still venting after stop')
    let calls=0, count=0,vertices=0
    const box=new T.Box3()
    fresh.traverse(o=>{
      if(!o.isMesh)return
      calls++
      const point=new T.Vector3(), transform=new T.Matrix4()
      const positions=o.geometry.attributes.position
      for(let i=0;i<(o.isInstancedMesh?o.count:1);i++) {
        if(o.isInstancedMesh) o.getMatrixAt(i,transform)
        for(let j=0;j<positions.count;j++) {
          const v=point.fromBufferAttribute(positions,j).applyMatrix4(transform)
          if(![14.4,16.8,11.2].some((h,k)=>v.y<=h&&Math.hypot(v.x-16*(k-1),v.z)<10.39))
            throw Error('detail exceeds surveyed roof '+v.toArray())
          vertices++
        }
      }
      if(o.isInstancedMesh){
        o.computeBoundingBox()
        box.union(o.boundingBox)
        count+=o.count
      }else{
        o.geometry.computeBoundingBox()
        box.union(o.geometry.boundingBox)
      }
    })
    mount.traverse(observe)
    yard.update(0,7.1,40)
    yard.dispose()
    if(disposed.size!==seen.size||mount.children.length)throw Error('leak on demolition')
    return {calls,count,vertices,disposed:disposed.size,min:box.min.toArray(),max:box.max.toArray()}
  })
  assert(result.calls<=6 && result.count>500)
  const {min,max}=result
  assert(min[0]>-24 && max[0]<24 && min[2]>-6 && max[2]<6 && min[1]>-1 && max[1]<16.8)
  console.log('PASS service deck, machinery, survey envelope and disposal',result)
},{serverBinary:process.env.SW_SYSTEM_SERVER})
