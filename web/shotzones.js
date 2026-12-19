// Coordinates received in millimetres, radii in metres. Test a ship's
// centre exactly as the host does. No faction or damage inference here.
const kinds=new Set(['sunbeam','pike','daystar','sweep','cone','pulse'])
const valid=x=>Array.isArray(x)&&x.length===3&&x.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<2**31)
const inner=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const dif=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k]
const mag=a=>Math.sqrt(inner(a,a))
const step=(n=0)=>Number.isSafeInteger(n)&&n>=0&&n<=1e6
export function shotZone(x){
  if(!x||!valid(x.from)||!valid(x.to)||!kinds.has(x.shape))return null
  if(!Number.isSafeInteger(x.key)||x.key<=0||typeof x.sender!=='string'||!x.sender||!Number.isSafeInteger(x.weapon)||x.weapon<=0)return null
  if(!(x.warmup>0)||!step(x.warmup)||!step(x.delay)||x.delay>x.warmup||!step(x.remain)||!step(x.radius)||!step(x.drain))return null
  if(x.shape==='daystar'&&(!x.mark||typeof x.mark!=='string'))return null
  const a=scale(x.from,1e-6),b=scale(x.to,1e-6),d=dif(b,a),length=mag(d)
  if(length<.000001||x.shape==='cone'&&!(Number.isInteger(x.half)&&x.half>0&&x.half<90))return null
  const unit=scale(d,1/length),radius=(x.radius||0)*.001
  const z={a,b,unit,length,radius,burn:(x.drain||0)*.001,slope:x.shape==='cone'?Math.tan(x.half*Math.PI/180):0,source:x}
  if(x.shape==='sweep'){
    if(!valid(x.next))return null
    const vec=dif(scale(x.next,1e-6),a)
    if(mag(vec)<.000001)return null
    const end=scale(vec,1/mag(vec))
    const cosine=Math.max(-1,Math.min(1,inner(unit,end)))
    if(cosine<-.99991)return null
    z.turn=Math.acos(cosine)
    if(z.turn>.00001)z.bend=scale(dif(end,scale(unit,cosine)),1/Math.sin(z.turn))
  }
  return z
}
export function swept(z,u){
  if(!z.bend)return z.unit
  const theta=u*z.turn, c=Math.cos(theta),h=Math.sin(theta)
  return z.unit.map((k,i)=>k*c+z.bend[i]*h)
}
export function exposure(z,point,id){
  const {source:x,unit,length,a,b,radius}=z
  if(id===x.sender)return 'own'
  if(x.shape==='daystar')return x.mark===id?'target':''
  const delta=dif(point,a)
  const along=inner(delta,unit)
  if(x.shape==='pulse')return mag(dif(point,b))<=radius?'inside':''
  const hits=(projection,u,r)=>projection>=0&&projection<=length&&mag(dif(delta,scale(u,projection)))<=r+1e-8
  if(hits(along,unit,z.slope?z.slope*along:radius))return 'inside'
  if(z.burn&&mag(delta)<=z.burn)return 'drain'
  if(z.bend){
    const theta=Math.atan2(inner(delta,z.bend),along)
    const v=swept(z,Math.min(1,Math.max(0,theta/z.turn)))
    if(hits(inner(delta,v),v,radius))return 'path'
  }
  return ''
}
const order={target:0,inside:1,drain:2,path:3,own:4,'':5}
export function zoneList(s){
  if(!Array.isArray(s.scene?.hazards)||!s.scene.hazards.length||!s.me||s.self?.docked)return []
  const at=[s.me.x,s.me.y,s.me.z||0],out=[]
  for(const x of s.scene.hazards){
    const z=shotZone(x)
    if(!z)continue
    z.state=exposure(z,at,s.id)
    z.rank=order[z.state]
    z.proximity=Math.min(mag(dif(at,z.a)),mag(dif(at,z.b)))
    out.push(z)
  }
  return out.sort((a,b)=>a.rank-b.rank||(a.source.delay||0)-(b.source.delay||0)||a.proximity-b.proximity)
}
export const telegraph = (x,delta=0) => Math.min(1,Math.max(0,1-((x.delay||0)-Math.min(.9999,5*Math.max(0,delta)))/x.warmup))
export function tone(x){
  if(x.shape==='pulse')return [0xf4ae54,0x97bcff,0xd095ff,0x869bff,0xff816a,0x7bf2c4,0xa479ff][x.weapon-7665]||0xb59aff
  if(x.shape==='cone')return 0xff9a57
  return [0x56d8ff,0xff9243,0xb797ff,0xff6864][(x.weapon-7644)%4]||0x9ddfff
}

