// A flight mount uses the same indexed casting as the market inspection.
// The frame in the furnace is X forward, Z up. The director uses Z
// forward, Y up. Put the azimuth ring and trunnions on separate pivots.
import * as T from 'three'
import { unpackCasting } from './partsweep.js'

export function swivel(packet) {
  const pivot = packet.parts.some(p=>p.role==='导弹冷发射舱') ? .651 : .577
  const axis = 1.317 + pivot - .577
  const groups = [[],[],[]]
  for(const p of packet.parts) groups[p.role==='轴承基座'?0:p.role==='伺服转台'?1:2].push(p)
  if(groups.some(g=>!g.length))throw Error('炮台缺少转轴')
  let length = 0
  const pieces = groups.map((group,piece)=>{
    const size=group.reduce((n,p)=>n+p.position.length,0)
    const count=group.reduce((n,p)=>n+p.faces.length,0)
    const pos=new Float32Array(size), normal=new Int8Array(size), rgb=new Float32Array(size)
    const faces=size/3>65535?new Uint32Array(count):new Uint16Array(count)
    let start=0,tail=0
    for(const p of group){
      for(let j=0;j<p.position.length;j+=3){
        const k=j+start, v=j/3
        pos[k]   = p.position[j+1]
        pos[k+1] = p.position[j+2]+(piece===2?-pivot:.74)
        pos[k+2] = p.position[j]+.39
        if(piece===2)length=Math.max(length,pos[k+2])
        normal[k]   = p.normal[j+1]
        normal[k+1] = p.normal[j+2]
        normal[k+2] = p.normal[j]
        const gain=(.94+Math.min(2,p.metal[4*v+2]*.65))*p.metal[4*v+3]
        for(let c=0;c<3;c++)rgb[k+c]=gain*p.paint[j+c]
      }
      for(const id of p.faces)faces[tail++]=start/3+id
      start+=p.position.length
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(pos,3))
    geo.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    geo.setIndex(new T.BufferAttribute(faces,1))
    geo.computeBoundingSphere()
    return geo
  })
  return {pieces,length,axis}
}

// A stale response can never install itself on the next ship. Instances
// are shared within one renderer and only retained for the current fit.
export function flightModels(drop){
  const cache=new Map()
  function release(id,slot){
    slot.stop.abort()
    if(slot.mount)for(const [piece,geo] of slot.mount.pieces.entries()){
      drop(4*id+piece)
      geo.dispose()
    }
    cache.delete(id)
  }
  function reset(needed=[]){
    for(const [key,lease] of cache)if(!needed.includes(key))release(key,lease)
  }
  async function receive(id,slot){
    try{
      const reply=await fetch('/art/mill/'+id+'.bin',{signal:slot.stop.signal})
      if(!reply.ok)throw Error('武器图样读取失败')
      const data=await reply.arrayBuffer()
      if(cache.get(id)!==slot)return
      slot.mount=swivel(unpackCasting(data,10000+id))
    }catch(e){
      if(!slot.stop.signal.aborted)slot.retry=performance.now()+30000
    }
  }
  function get(id){
    const current=cache.get(id)
    if(current&&(!current.retry||current.retry>performance.now()))return current.mount
    const slot={stop:new AbortController()}
    cache.set(id,slot)
    void receive(id,slot)
  }
  return {get,reset}
}
