import * as T from 'three'
import { rolledParts, worksFinish } from './worksfinish.js'
import { exposeShop } from './shoplight.js'
import { finishMill, stackVapour } from './millfinish.js'
import { hearthPaint } from './machinepaint.js'
import { worksBay } from './factorymark.js'
import { beltLane, beltLength, deliveryX, shaftHeight, fitDrive } from './shiftline.js'

// West of the terminal, three contiguous work pads share one loading ramp.
// Their centres and maximum height agree with the clearance survey in crust.js.
// Local x follows the rail, y is height above the station datum.
const paint = {
  iron: 0x34434b, deck: 0x53626a, rim: 0x94a6a8, oxide: 0xac4923,
  glass: 0x21465b, amber: 0xf1a343, white: 0xd2d1bd, black: 0x161f24,
  ore: 0x937459, blue: 0x356577,
}
const { iron, deck, rim, oxide, glass, amber, white, black, ore, blue } = paint
const half = Math.PI / 2

function build(mask,weather,range) {
  const root = new T.Group()
  root.name = 'West processing yard'
  root.position.set(worksBay.east, 0, -worksBay.north)
  root.rotation.y = worksBay.angle
  const levels = Array.from({length:5},(_,i) => (mask >> (2*i)) & 3)
  const [drill, belt, kiln, generator, store] = levels
  const bins = new Map(), resources = new Set(), movers = []
  const glow = new T.MeshBasicMaterial({color:0xffffff})
  const {mat:hot,cycle} = hearthPaint()
  const light = {}
  const body = worksFinish(weather,glow,hot,light)
  const dim = new T.Color(0x281a18)
  for (const mat of [body,glow,hot]) resources.add(mat)
  const temp = new T.Object3D()
  function piece(kind, color, x, y, z, w, h, depth, rx=0, ry=0, rz=0) {
    const data = bins.get(kind) || []
    data.push([color,x,y,z,w,h,depth,rx,ry,rz])
    bins.set(kind,data)
  }
  const box = (...args) => piece('metal', ...args)
  const lamp = (...args) => piece('lamp', ...args)
  const tube = (color,x,y,z,r,h,rx=0,rz=0) => piece('pipe',color,x,y,z,r,h,r,rx,0,rz)
  const stripes = (x,y,z,width,count) => {
    for(let i=0;i<count;i++) box(amber,x + width*((i+.5)/count-.5),y,z,.32,.24,.08,0,0,-.28)
  }
  // All decks are fenced. Handrails have a break at the ore conveyor.
  for (const x of [-16,0,16]) {
    box(iron,x,-.22,0,15.94,1.3,10.6)
    box(deck,x,.44,0,15.8,.15,10.25)
    for(const z of [-5.12,5.12]){
      box(amber,x,.54,z,15.74,.12,.16)
      for(const k of [-7,-3.5,0,3.5,7]) if (k || x || z < 0) box(rim,x+k,1.14,z,.078,1.15,.078)
      if (x !== 0 || z < 0) box(rim,x,1.64,z,14.18,.08,.08)
      else {
        for (const side of [-1,1]) {
          box(rim,side*5.22,1.64,z,3.67,.08,.08)
          lamp(0xffcf5c,side*3.5,1.91,z,.12,.206,.12)
          box(amber,side*2.49,.25,7.53,.25,.36,4.7,.10)
        }
        box(deck,0,.14,7.53,4.82,.23,4.9,.10)
        for (let i=0;i<8;i++) box(iron,0,.51-i*.06,z+i*.6,4.61,.04,.065)
      }
    }
    stripes(x,.15,5.325,14.2,19)
  }
  if (drill) {
    // A walking beam, reactor casing and four braced drill legs.
    box(black,-16,.69,.4,8,.4,6.1)
    for(const x of [-18,-14]) for(const z of [-1.9,2.75]){
      box(iron,x,5.39,z,.56,9.88,.56)
      box(oxide,x,7.8,z,.68,2.4,.68)
      tube(rim,x,2.12,z,.51,2.8)
    }
    for(const z of [-1.9,2.75]){
      for(const h of [3.5,8.5]) for(const sign of [-1,1]) box(deck,-16,h,z,.23,6.05,.24,0,0,sign*.68)
    }
    box(oxide,-16,10.34,.4,5.6,.52,5.96)
    tube(iron,-16,shaftHeight,.4,.36,5.26,half)
    for(const side of [-1,1])box(iron,-16,11.2,.4+side*2.48,1.22,1.42,.31)
    for(const sign of [-1,1]) lamp(0xff9222,-16+2.56,10.91,.4+2.42*sign,.12,.207,.12)
    for(let i=0;i<drill;i++){
      tube(iron,-22,2.12,i*1.5-1,.62,3.4)
      tube(amber,-22,3.77,i*1.5-1,.65,.24)
    }
    movers.push(['jack',oxide],['rod',rim],['weight',black])
  }
  if (generator) {
    for(let j=0;j<generator;j++) {
      const x=-10.8+j*2.2
      tube(blue,x,2.72,-2.94,1.01,4.4)
      tube(iron,x,4.82,-2.94,1.09,.51)
      for (let y=1.1;y<4.8;y+=.77) tube(rim,x,y,-2.94,1.055,.12)
      lamp(0x99edff,x,4,-1.92,.45,.18,.1)
      movers.push(['fan',white,x],['fan2',white,x])
    }
  }
  if (belt) {
    for(let j=0;j<belt;j++){
      const z=beltLane(j)
      box(iron,.5,1.66,z,25,.54,.78)
      box(black,.5,1.94,z,25,.09,.64)
      for(const side of [-1,1]) box(rim,.5,2.06,z+side*.348,25,.23,.058)
      for(let x=-11;x<14;x+=2.4) box(deck,x,.99,z,.19,.98,.64)
      for(let x=0;x<13;x++) {
        movers.push(['parcel',x%2 ? ore : oxide,x,z,j],['tray',iron,x,z,j],
          ['brace',rim,x,z,j,-1],['brace',rim,x,z,j,1])
      }
    }
    // Covered turnarounds contain the whole skip at both ends, even on
    // a three-lane conveyor built before the mine or the warehouse.
    for(const side of [-1,1]){
      const x=.5+side*12
      box(oxide,x,3.16,3.53,1.86,.76,2.49)
      box(iron,x,3.56,3.53,2.04,.103,2.66)
      box(black,x,3.625,3.53,1.58,.046,2.32)
      for(const z of [2.263,4.797])box(iron,x,2.52,z,1.885,1.4,.084)
      box(black,x+side*.91,2.4,3.53,.088,1,2.478)
      box(black,x+side*.681,1.15,3.53,.479,1.32,2.541)
    }
  }
  if(kiln) {
    box(iron,.27,2.62,-.36,8,4.35,5.16)
    box(oxide,.27,4.96,-.36,8.3,.43,5.45)
    for(let i=0;i<kiln;i++){
      const x=-2.43+i*2.75
      tube(white,x,8.71,-.83,1.23,7.46)
      tube(oxide,x,9,-.83,1.29,2.7)
      tube(iron,x,13.77,-.83,.68,3.56)
      for (const y of [6,7.12,11.72,12.31,15.42]) tube(rim,x,y,-.83,y>13?.84:1.31,.23)
      lamp(0xff6741,x,16.008,-.83,.12,.207,.12)
      piece('furnace',0xff8d36,x,3.42,2.245,1.98,.56,.1)
      for(const z of [-2.29,.54]) tube(iron,z<0?x:x+.89,8.6,z,.126,7.88)
    }
    box(iron,3.87,7.24,1.93,.17,5.72,.14)
    for(let i=0;i<13;i++) box(rim,3.47,4.9+i*.40,1.93,.85,.07,.07)
  }
  if (store) {
    box(blue,17,3.35,-.38,8.22,5.8,7.42)
    box(white,17,6.36,-.38,8.58,.34,7.91)
    box(glass,17,5.4,3.36,7.94,.92,.23)
    box(iron,17,3.4,-4.18,7.97,4.9,.16)
    for (let i=0;i<6;i++) {
      box(glass,13.8+i*1.27,5.25,-4.3,1.12,.81,.11)
      lamp(0x8bc4cd,13.8+i*1.27,5.46,-4.38,.77,.09,.08)
    }
    for(let i=0;i<9;i++) box(deck,17,1.03+i*.36,-4.33,5.3,.31,.12)
    stripes(17,4.18,-4.5,5.6,9)
    for(let i=0;i<5;i++){
      box(iron,13.65+i*1.67,5.39,3.54,.11,1.14,.19)
      lamp(0xa3efff,13.65+i*1.67,6,3.56,.36,.11,.22)
    }
    for(let i=0;i<store;i++) {
      box(i===1 ? amber : oxide,15.94,1.31+i*1.32,4.056,4.26,1.27,1.51)
      for(let j=0;j<7;j++) box(iron,14.2+j*.58,1.31+i*1.32,4.796,.067,1.09,.069)
    }
    for (const z of [-2.6,.12]) {
      tube(deck,21.63,3.07,z,1.06,5.1)
      tube(rim,21.63,5.71,z,1.12,.21)
    }
  }
  function transform(mesh,i,x,y,z,w,h,b,rx=0,ry=0,rz=0) {
    temp.position.set(x,y,z)
    temp.scale.set(w,h,b)
    temp.rotation.set(rx,ry,rz)
    temp.updateMatrix()
    mesh.setMatrixAt(i,temp.matrix)
  }
  const tint = new T.Color()
  const cube = new T.BoxGeometry()
  resources.add(cube)
  function batch(kind,geometry,material,count){
    if (material===body) rolledParts(geometry)
    const mesh = new T.InstancedMesh(geometry,material,count)
    mesh.name='Mill ' + kind
    mesh.castShadow=mesh.receiveShadow=material===body
    root.add(mesh)
    resources.add(mesh)
    resources.add(geometry)
    return mesh
  }
  for(const [kind,rows] of bins) {
    const mat=kind==='lamp'?glow:kind==='furnace'?hot:body
    const mesh=batch(kind,kind==='pipe'?new T.CylinderGeometry(1,1,1,28):cube,mat,rows.length)
    rows.forEach(([color,...vals],i)=>{
      transform(mesh,i,...vals)
      mesh.setColorAt(i,tint.setHex(color))
    })
    mesh.computeBoundingSphere()
  }
  const parts=movers.length?batch('drive',cube,body,movers.length):null
  if (parts) {
    parts.instanceMatrix.setUsage(T.DynamicDrawUsage)
    parts.boundingSphere=new T.Sphere(new T.Vector3(0,7,0),27)
    movers.forEach(([,color],i)=>parts.setColorAt(i,tint.setHex(color)))
  }
  let pump=0, load=0, fan=0, previous, flags=-1, close, drive
  // Acquire the optional tool sheets before an upgrade releases the old drive.
  if (range<319) drive=fitDrive(root,levels,light)
  const exhaust=kiln ? stackVapour(root,kiln,worksBay.angle) : null
  function update(code,t,range,air,wind,sky) {
    exhaust?.update(t,code & 4096,air,wind,sky,range)
    const dt=previous==null?0:Math.max(0,Math.min(t-previous,.12))
    previous=t
    if (!close && range<360) {
      close=finishMill(root,levels,body,glow,hot)
      exposeShop(root,body,glow,hot)
    }
    if (close) close.group.visible=range<(close.group.visible ? 430 : 360)
    if (!drive && range<319) drive=fitDrive(root,levels,light)
    const powered=code & 8192
    glow.color.setScalar(powered ? 1.45 : .08)
    if (code & 4096) {
      hot.color.setScalar(2+.17*Math.sin(t*4.27))
      cycle.value=t
    }
    else hot.color.copy(dim)
    if (range>950 && flags===code) {
      drive?.update(range)
      if (parts) parts.visible=true
      return
    }
    if (code & 1024) pump+=dt*1.83
    if (code & 2048) load=(load+dt*1.65)%beltLength
    if (powered) fan+=dt*4.72
    const angle=.255*Math.sin(pump)
    const detailed=drive?.update(range,angle,load,fan)
    if (parts) parts.visible=!detailed
    if (!parts || (!(code & 15360) && flags===code)) return
    flags=code
    for (let i=0;i<movers.length;i++){
      const [kind,,x,z,lane,side]=movers[i]
      if(kind==='parcel') transform(parts,i,deliveryX(load,x,lane),2.26,z,.791,.342,.49)
      else if(kind==='tray') transform(parts,i,deliveryX(load,x,lane),2.093,z,.89,.096,.581)
      else if(kind==='brace') transform(parts,i,deliveryX(load,x,lane)+side*.229,2.264,z,.051,.372,.52)
      else if(kind==='jack') transform(parts,i,-16,shaftHeight,.4,8.74,.77,1.22,0,0,angle)
      else if(kind==='weight') transform(parts,i,-16-3.95*Math.cos(angle)+.87*Math.sin(angle),shaftHeight-.87*Math.cos(angle)-3.95*Math.sin(angle),.4,1.19,1.34,1.65,0,0,angle)
      else if(kind==='rod') transform(parts,i,-16+3.87*Math.cos(angle),shaftHeight-4.51+3.87*Math.sin(angle),.4,.28,9.02,.28)
      else transform(parts,i,x,5.236,-2.94,1.79,.14,.29,0,fan+(kind==='fan2'?half:0))
    }
    parts.instanceMatrix.needsUpdate=true
  }
  return {root,update,dispose(){
    drive?.dispose()
    close?.dispose()
    exhaust?.dispose()
    for(const item of resources)item.dispose()
  }}
}

export function millYard(parent,weather) {
  let mask=0, plant
  function dispose() {
    if (plant) {
      parent.remove(plant.root)
      plant.dispose()
      plant=null
    }
    mask=0
  }
  function update(code,time,range,air=0,wind,sky=1) {
    const next=code & 1023
    if (mask!==next) {
      // An upgrade may be the last consumer on this planet. Acquire
      // the replacement's sheets before releasing the old workshop.
      const replacement=next && build(next,weather,range)
      dispose()
      if (!replacement) return
      plant=replacement
      parent.add(plant.root)
      mask=next
    }
    if (!plant) return
    plant.root.visible=range<4200
    if (plant.root.visible) plant.update(code,time,range,air,wind,sky)
  }
  return {update,dispose}
}
