import * as T from 'three'
import { sortieDesign } from './sortieshape.js'
import { arrayMetal } from './arraymetal.js'
import { cladCasting } from './castfinish.js'
import { quayMetal } from './quaymetal.js'
import { installScreen } from './vesselscreen.js'

// Live actors share manufacturing geometry only while on the same grid.
// Rotors, damage, selection and transforms belong to individual actors.
const parts=new Map()
function article(portion){
  const asset=new T.BufferGeometry()
  asset.setAttribute('position',new T.BufferAttribute(portion.points,3))
  asset.setAttribute('paint',new T.BufferAttribute(portion.paint,3))
  asset.setAttribute('finish',new T.BufferAttribute(portion.finish,4))
  asset.computeVertexNormals()
  asset.computeBoundingSphere()
  return asset
}
function stock(key){
  let bank=parts.get(key)
  if(!bank){
    const {skin,blades}=sortieDesign(key)
    bank={skin:article(skin),blade:blades?article(blades):null,count:0}
    parts.set(key,bank)
  }
  bank.count++
  return bank
}
export function installation(id, metres = 240) {
  const base=stock(id)
  const root=new T.Group()
  root.rotation.x=-Math.PI/2
  const metal=id===9180
    ? cladCasting(arrayMetal(),'array',metres,id,false)
    : cladCasting(quayMetal(),'quay',metres,id,false)
  const skin=new T.Mesh(base.skin,metal)
  root.add(skin)
  if(base.blade){
    const spindle=new T.Mesh(base.blade,metal)
    root.add(spindle)
    spindle.rotation.x=id===9109?.29:0
    const slow=matchMedia('(prefers-reduced-motion: reduce)')
    root.userData.animate=(t)=>{
      if(!slow.matches)spindle.rotation.z=(t*(id===9109?.054:.137))%(2*Math.PI)
    }
  }
  let retired=false
  root.userData.release=()=>{
    if(retired)return
    retired=true
    metal.dispose()
    if(--base.count!==0)return
    parts.delete(id)
    base.skin.dispose()
    base.blade?.dispose()
  }
  return installScreen(root)
}
