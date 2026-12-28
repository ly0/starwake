import * as T from 'three'
import { rolledParts, worksFinish } from './worksfinish.js'
import { exposeShop } from './shoplight.js'
import { fitOut } from './fielddetail.js'
import { stencils } from './fieldstencil.js'
import { rangeBearing } from './geodesy.js'

// Independent plots share a surveyed 16 m radius, a 24 m flight limit
// and a local east/up/south frame. The decks never serve as landing pads.
const half=Math.PI/2, tau=Math.PI*2
const iron=0x495963, navy=0x263846, blue=0x306a81, glass=0x163d51
const cream=0xdcd8c4, trim=0x94a9ac, gold=0xe89e34, red=0xae4b2b, dark=0x182328
const cold=0xa4d8e4, warm=0xffcf82, light=0xf3f7f3

function construct(site,assets) {
  const anchor=new T.Group(), deck=new T.Group()
  anchor.matrixAutoUpdate=false
  anchor.name='Surface '+site.kind
  deck.position.y=site.h
  anchor.add(deck)
  const batches=new Map(), draws=[]
  const part=(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>{
    if(!batches.has(shape))batches.set(shape,[])
    batches.get(shape).push([c,x,y,z,w,h,d,rx,ry,rz])
  }
  const box=(...a)=>part('box',...a)
  const lamp=(...a)=>part('lamp',...a)
  const pipe=(c,x,y,z,r,h,rx=0,rz=0)=>part('pipe',c,x,y,z,r,h,r,rx,0,rz)
  const sleeve=(c,x,y,z,r,h)=>part('cone',c,x,y,z,r,h,r)
  const grill=(x,y,z,w,h,n)=>{
    box(dark,x,y,z,w,h,.15)
    for(let i=0;i<n;i++)box(trim,x,y+h*((i+.5)/n-.5),z+.11,w-.23,.11,.21,.31)
  }
  function rail(x,y,z,w,angle=0){
    const u=Math.cos(angle),v=-Math.sin(angle), n=Math.ceil(w/2)
    for(let k=0;k<=n;k++){
      const a=(k/n-.5)*w
      box(trim,x+a*u,y+.55,z+a*v,.094,1.08,.094)
    }
    for(const h of [.46,1.05])box(h===.46?iron:gold,x,y+h,z,w,.088,.088,0,angle)
  }
  function tank(x,z,r,h,c){
    pipe(c,x,h*.5,z,r,h)
    sleeve(trim,x,h+.37,z,r+.02,.75)
    pipe(navy,x,h+.84,z,r*.55,.24)
    for(const y of [.53,h*.72,h-.25])pipe(iron,x,y,z,r+.09,.19)
    pipe(gold,x,h*.78,z,r+.086,.26)
    pipe(trim,x,h*.5,z+r+.16,.102,h)
    pipe(iron,x,1.04,z+r+.56,.142,1.19,half)
  }
  // Legs extend down to the lowest edge of the bank. A marine platform
  // has a broad pontoon skirt and a pair of amber navigation lights.
  const skirt=site.skirt
  for(const x of [-8,0,8]) for(const z of [-6.3,6.3]){
    pipe(iron,x,-skirt*.5,z,.76,skirt)
    pipe(red,x,-1.31,z,.88,.48)
    pipe(dark,x,-.87,z,1.13,.5)
  }
  if(site.afloat)for(const z of [-6.2,6.2]){
    pipe(iron,0,-1.91,z,1.33,20,0,half)
    for(const x of [-8,-6,6,8])pipe(gold,x,-1.91,z,1.38,.24,0,half)
  }
  box(navy,0,-.5,0,22.2,.82,17)
  box(iron,0,-.07,0,21.96,.18,16.98)
  for (const side of [-1,1]) {
    box(gold,0,.061,side*8.24,21.82,.094,.17)
    box(cream,side*10.58,.054,0,.18,.092,16.32)
    rail(side*10.71,0,0,15.81,half)
    for(const x of [-10.41,-5.21,0,5.21,10.41]) {
      box(dark,x,-.39,side*8.54,1.67,.49,.22)
      lamp(x?warm:cold,x,-.38,side*8.68,1.34,.18,.09)
    }
    rail(side*6.53,0,7.98,7.96)
    for(let i=0;i<10;i++)box(trim,-9.7+i*2.15,.054,side*6.69,1.14,.04,.107)
    for(const x of [-10.52,10.52]) {
      pipe(iron,x,1.07,side*7.76,.135,2.1)
      lamp(warm,x,2.15,side*7.76,.228,.23,.228)
    }
  }
  rail(0,0,-8.05,20.84)
  const kind=site.kind
  const paint=assets.paint(kind)
  let scanner
  function block(x,z,w,h,d,c){
    const face=z+d/2
    box(c,x,h/2,z,w,h,d)
    box(navy,x,.42,z,w+.23,.84,d+.22)
    box(cream,x,h+.16,z,w+.42,.38,d+.44)
    box(glass,x,h-1.19,face+.11,w-.41,1.12,.24)
    const span=Math.max(2,Math.round(w/1.55))
    for(let i=0;i<span;i++){
      const a=x+w*((i+.5)/span-.5)
      box(iron,a-.55,h-1.25,face+.27,.087,1.45,.113)
      lamp(cold,a,h-.69,face+.31,.611,.042,.078)
      box(trim,a,h+.39,z,.072,.11,d-.08)
    }
    for(const u of [-1,1]){
      box(navy,x+u*(w/2-.18),h*.5,face+.2,.31,h,.4)
      for(let i=0;i<5;i++)box(iron,x+u*(w/2+.07),h*.5,z+d*((i+.5)/5-.5),.2,h,.16)
    }
    box(navy,x,1.48,face+.18,2.31,2.95,.31)
    for(let i=0;i<8;i++)box(trim,x,.58+i*.273,face+.37,2.06,.2,.12)
    box(red,x,3.18,face+.4,3,.24,1.29)
    lamp(warm,x,2.941,face+.89,1.68,.054,.198)
  }
  if(kind==='center'){
    block(-.8,-1.3,12.8,6.12,8.1,blue)
    pipe(iron,-.8,8.12,-.7,2.93,4.1)
    sleeve(cream,-.8,12.15,-.7,4.39,2.3)
    pipe(glass,-.8,11,-.7,4.15,1.87)
    pipe(trim,-.8,10.16,-.7,4.32,.33)
    for(let i=0;i<14;i++){
      const a=i*tau/14
      box(cream,-.8+4.15*Math.sin(a),11,-.7+4.15*Math.cos(a),.16,1.81,.2,0,a)
      lamp(cold,-.8+4.3*Math.sin(a),10.27,-.7+4.3*Math.cos(a),.73,.11,.21,0,a)
    }
    pipe(iron,-.8,14.78,-.7,.58,3.42)
    scanner=new T.Group()
    scanner.position.set(-.8,16.8,-.7)
    deck.add(scanner)
    for(let i=-3;i<=3;i++) {
      const x=i*1.07,z=i*i*.11,angle=-i*.19
      part('array',i===0?gold:trim,x,0,z,1.043,2.61,.174,-.31,angle)
      for(const y of [-1,1]){
        part('array',navy,x,y*1.21,z-y*.379,1.116,.111,.242,-.31,angle)
        part('array',iron,x,y*.72,z-y*.217-.411,.1,1.61,.16,y*-.07,angle)
        part('array',iron,x,y*.51,z-y*.161-.59,1.67,.106,.115,0,angle,.77*y)
      }
      for(let j=-6;j<=6;j++){
        part('array',i===0?red:navy,x,j*.169,z-j*.054+.106,1,.021,.032,-.31,angle)
      }
    }
    tank(8,-3.1,1.55,5.4,trim)
    for(let j=0;j<2;j++)grill(-5+j*8.4,1.99,2.91,3,1.98,6)
    for(const x of [-8,8]) {
      pipe(iron,x,4.53,4.87,.16,9.06)
      lamp(cold,x,9.2,4.87,.37,.37,.37)
      box(blue,x,7.03,4.87,.16,2.99,1.52)
    }
  } else if(kind==='ecu'||kind==='mine'){
    block(5.4,-1.24,6.73,5.98,7.13,kind==='mine'?red:blue)
    for (const x of [-7,-2.3]) for(const z of [-3.4,2.69]){
      box(iron,x,7.98,z,.52,16,.52)
      pipe(trim,x,1.53,z,.81,2.91)
      box(red,x,13.86,z,.64,3.54,.64)
    }
    for(const z of [-3.4,2.69])for(let j=0;j<3;j++)
      for (const s of [-1,1])box(trim,-4.65,3.89+j*4.31,z,.24,6.4,.24,0,0,s*.83)
    pipe(dark,-4.65,7.36,-.34,1.33,15)
    for(let j=0;j<12;j++) pipe(j%2?red:iron,-4.65,1.4+j*1.06,-.34,1.61,.46)
    box(red,-4.65,16.35,-.36,6.88,.98,8.03)
    box(cream,-4.65,17.1,-.36,5.14,.58,6)
    rail(-4.65,16.86,3.41,6.61)
    lamp(warm,-4.65,17.71,-.36,.5,.51,.5)
    tank(2.61,-5.31,1.26,7.06,trim)
    for(let i=0;i<7;i++){
      const x=-7.49+i*2.39
      box(navy,x,.91,5.73,.32,1.82,.92)
      pipe(gold,x,1.95,5.73,.35,1.17,half)
      box(i%3?iron:red,x,2.62,5.73,1.61,.75,.97)
    }
    box(iron,0,1.47,5.72,17.2,.37,1.35)
  } else if(kind==='storage') {
    block(0,-3.88,17.81,6.6,5.72,blue)
    for(let i=0;i<4;i++) for(let j=0;j<2+i%3;j++) {
      const x=-6.69+i*4.48, y=1.04+j*2.09
      box([red,trim,blue,gold][(i+j)%4],x,y,3.25,4.19,1.99,5.35)
      for(let k=0;k<7;k++)box(iron,x-1.78+k*.591,y,5.95,.086,1.84,.123)
      box(navy,x,y-.92,5.96,4.23,.14,.17)
    }
    for(const x of [-8.93,9.03]) box(iron,x,5.64,1.47,.58,11.36,.84)
    box(gold,0,11.43,1.47,19.68,.86,1.38)
    for (const x of [-3.68,-1.61])pipe(iron,x,9.89,1.47,.081,2.79)
    box(red,-2.64,8.55,1.47,3.2,.48,1.06)
  } else if (kind==='pad') {
    // Cargo launch machinery has no passenger or public berth.
    pipe(navy,0,.34,0,6.4,.65)
    pipe(trim,0,.71,0,6.11,.22)
    for(let i=0;i<18;i++) {
      const a=i*tau/18
      lamp(i%2?cold:light,5.61*Math.sin(a),.91,5.61*Math.cos(a),1.39,.12,.17,0,a)
    }
    pipe(cream,0,7.04,0,2.05,12.48)
    sleeve(iron,0,14.71,0,2.03,2.95)
    for(let i=0;i<8;i++)pipe(i%2?red:navy,0,2.4+i*1.42,0,2.09,.37)
    for(const x of [-7.76,7.76]) {
      box(iron,x,9.8,-2.66,1.73,19.52,1.94)
      for(let i=0;i<7;i++){
        box(trim,x,1.9+i*2.62,-2.66,2.33,.34,2.41)
        lamp(warm,x,2+i*2.62,-1.4,.64,.067,.089)
      }
      box(gold,x*.61,14,-1.56,6.65,.62,.74,0,x*.044)
      lamp(warm,x,19.88,-2.66,.43,.48,.43)
    }
  } else {
    const n=kind==='tech'?3:kind==='advanced'?2:1
    const accent=[dark,red,blue,cream][n]
    block(0,-1.18,13.73,7.68,8.37,accent)
    for(const x of [-8.31,8.31]){
      tank(x,1.96,1.26,6.29,trim)
      tank(x,-2.08,1.26,8.57,accent)
      pipe(iron,x,4.26,-.13,.48,4.86,half)
    }
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*4.19
      pipe(iron,x,11.53,-1.81,1.67,7.29)
      sleeve(trim,x,15.87,-1.81,1.72,1.45)
      pipe(cream,x,17.13,-1.81,.86,2.71)
      for(const y of [8.63,12.66,14.21])pipe(accent,x,y,-1.81,1.79,.73)
      lamp(warm,x,18.602,-1.81,.146,.132,.146)
      for(const off of [-1,1])pipe(trim,x+off*1.82,11.17,-1.54,.104,6.36)
    }
    rail(0,8,2.97,13.33)
    for (const x of [-4.81,4.81])grill(x,2.53,3.11,3.13,2.48,8)
    for(const s of [-1,1])box(iron,s*4.862,1.08,5.62,6.36,2.22,1.65)
    for(let i=0;i<12;i++)if(i!==5 && i!==6)
      box(i%3?trim:gold,-7.18+i*1.31,1.22,6.5,.89,1.37,.31)
  }
  const distant=new Map(Array.from(batches,([key,rows])=>[key,rows.length]))
  const marks=[]
  const badge=(...a)=>marks.push(a)
  const bar=(c,x,y,z,r,h,rx=0,rz=0)=>part('bar',c,x,y,z,r,h,r,rx,0,rz)
  fitOut(kind,{box,pipe,lamp,rail,bar,badge})
  const signs=stencils(assets,marks)
  deck.add(signs)
  const color=new T.Color(), model=new T.Object3D()
  for(const [kind,rows] of batches) {
    const lit=kind==='lamp'
    const dish=kind==='array'
    const draw=new T.InstancedMesh(lit||dish?assets.box:assets[kind],lit?assets.light:dish?assets.dish:paint,rows.length)
    draw.name='Surface '+kind
    draw.castShadow=draw.receiveShadow=!lit
    rows.forEach(([hex,x,y,z,w,h,d,rx,ry,rz],i)=>{
      model.position.set(x,y,z)
      model.rotation.set(rx,ry,rz)
      model.scale.set(w,h,d)
      model.updateMatrix()
      draw.setMatrixAt(i,model.matrix)
      draw.setColorAt(i,color.setHex(hex))
    })
    draw.computeBoundingSphere()
    draws.push([draw,distant.get(kind)||0])
    const mount=dish?scanner:deck
    mount.add(draw)
  }
  let previous
  return {
    anchor,scanner,
    detail(range) {
      const near=range<(previous?360:285)
      if(previous===near)return
      previous=near
      for(const [draw,count] of draws){
        draw.count=near?draw.instanceMatrix.count:count
        draw.visible=draw.count>0
      }
      signs.visible=near
      if(near)exposeShop(deck,paint,assets.light)
    },
    dispose(){
      for(const [draw] of draws)draw.dispose()
      signs.geometry.dispose()
    },
  }
}

function equipment(sky){
  const paints=new Map()
  const light=new T.MeshBasicMaterial()
  return {
    box:rolledParts(new T.BoxGeometry()),
    bar:rolledParts(new T.CylinderGeometry(1,1,1,10)),
    pipe:rolledParts(new T.CylinderGeometry(1,1,1,32)),
    cone:rolledParts(new T.CylinderGeometry(.51,1,1,32)),
    light,
    paint(kind){
      if(!paints.has(kind))paints.set(kind,worksFinish(sky,light))
      return paints.get(kind)
    },
    dispose(){
      for(const paint of paints.values())paint.dispose()
      this.badges?.dispose()
      for(const asset of [this.box,this.pipe,this.cone,this.bar,light,this.dish])asset.dispose()
    },
    dish:worksFinish(sky,light),
  }
}

export function buildPlots(c,place,sky) {
  const root=new T.Group(), live=new Map()
  root.name='Surface plots'
  let shared, sites
  function remove(site,row){
    root.remove(row.anchor)
    row.dispose()
    live.delete(site)
  }
  function update(origin,h,t,zoom){
    const plots=c.chart.buildings
    if(!plots?.length && !live.size)return
    if(sites!==plots) {
      for(const [site,row] of live)if(!plots?.includes(site))remove(site,row)
      sites=plots
    }
    if(!sites?.length)return
    root.visible=h<19500
    if(!root.visible)return
    for(const site of sites){
      const {range}=rangeBearing(origin,site.at,c.R)
      let row=live.get(site)
      const gap=Math.hypot(range,h-site.h)/Math.max(1,zoom)
      if(gap>(row?5100:4300)){
        if(row)remove(site,row)
        continue
      }
      if(!row){
        shared??=equipment(sky)
        row=construct(site,shared)
        root.add(row.anchor)
        live.set(site,row)
      }
      row.detail(gap)
      if(row.scanner)row.scanner.rotation.y=t*.61
      place(row.anchor.matrix,c,origin,site.at,h)
      row.anchor.matrixWorldNeedsUpdate=true
    }
  }
  function dispose(){
    for (const [a,b] of live)remove(a,b)
    shared?.dispose()
    shared=sites=null
  }
  return {root,update,dispose}
}

// The orbit camera is a view only. The server keeps the craft at its
// actual altitude and still checks contact, wind and incoming fire.
export function plotCamera(site,frame,cam,target,look,tilt,scale){
  const yaw=look-.51, pitch=Math.max(.48,Math.min(1.35,.56+tilt))
  const radius=43, run=radius*Math.cos(pitch)
  target.set(0,site.h+7.7,0).applyMatrix4(frame)
  cam.position.set(run*Math.sin(yaw),site.h+7.7+radius*Math.sin(pitch),run*Math.cos(yaw)).applyMatrix4(frame)
  const aperture=2*Math.tan(cam.fov*Math.PI/360)*radius
  return aperture / Math.max(31,39/Math.max(.2,cam.aspect)) / Math.max(.41,Math.min(1.32,scale))
}
