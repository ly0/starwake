// A single on-demand viewport for the private flight log. Only measured
// poses move the ship. Panning, zooming and playback never send commands.
import * as T from 'three'
import { backdrop } from './dutyscene.js'
import { hull, shipLength } from './hulls.js'
import { shipModel } from './shipkeys.js'
import { stars } from './galaxy.js'
import { createStation } from './architecture.js'
import { portDesign } from './dockplans.js'
import { postCasting } from './portcast.js'
import { plateStock } from './rolledplate.js'
import { installedYaw, modelOffset, objectScale } from './proportions.js'

const v=(...args)=>new T.Vector3(...args)
const rad=Math.PI/18000
const {clamp}=T.MathUtils
const at=p=>v(p[3],p[5],-p[4]).multiplyScalar(.001)
let screen, courier, previous

// All port books share this context, including the cached procedural
// courier. Only this renderer owns its canvas. Spaceflight stays live.
function viewport(){
  if(screen&&!screen.getContext().isContextLost())return screen
  const canvas=document.createElement('canvas')
  const opts={antialias:true,alpha:false,powerPreference:'low-power'}
  const context=canvas.getContext('webgl2',opts)
  if(!context)return
  screen=new T.WebGLRenderer({canvas,context,...opts})
  screen.toneMapping=T.ACESFilmicToneMapping
  screen.toneMappingExposure=1.25
  screen.setClearColor(0x070e1a)
  return screen
}

function portBody(row){
  const [x,y,z]=row.pier||[0,0,0]
  const e={kind:row.citadel?'habitat':'station',variant:row.model||0,rimM:row.rimM,x:x/1000,y:y/1000}
  const tier=row.citadel?0:portDesign(stars[row.system],row.to,e.variant)
  const size=objectScale(e,tier)
  const obj=row.citadel?postCasting(e,size):createStation(tier,row.name)
  const base=new T.Group()
  base.add(obj)
  base.scale.setScalar(size)
  base.rotation.y=installedYaw(e,row.system,row.to)
  base.position.fromArray(modelOffset(e,tier))
  base.position.y-=z/1000
  const ready=row.citadel
    ?Promise.all([obj.userData.loaded,plateStock().ready]).then(()=>obj.userData.cast>0)
    :obj.userData.detail
  function release(){
    if(row.citadel)return obj.userData.release()
    // Stations are generated for this viewer. Their image maps are
    // shared with the live scene and never disposed by this viewport.
    obj.traverse(o=>{
      o.geometry?.dispose()
      if(Array.isArray(o.material))o.material.forEach(m=>m.dispose())
      else o.material?.dispose()
    })
  }
  return {base,obj,size,ready,release}
}

export function landingView(root,r,s){
  previous?.()
  const renderer=viewport()
  if(!renderer)return
  const stage=root.querySelector('.visit-space')
  const canvas=renderer.domElement
  const label=root.querySelector('[data-camera]')
  const swap=root.querySelector('.visit-vantage button[data-view]')
  const mark=document.createElement('i')
  mark.className='visit-pin'
  mark.setAttribute('aria-hidden','true')
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(33,1,.0001,1000)
  const port=portBody(r)
  const id=shipModel(r.hull)
  const ship=id===0?(courier??=hull(0)):hull(id)
  const length=shipLength(id,s.catalog)/1000
  ship.scale.setScalar(length*.1)
  ship.userData.setFit(r.fit||0,r.livery||0)
  scene.add(port.base,ship)
  const first=at(r.path[0]), centre=port.base.position
  const outward=first.clone().sub(centre)
  if(outward.length()<.001)outward.set(0,0,1)
  outward.normalize()
  const right=v().crossVectors(Math.abs(outward.y)>.98?v(0,0,-1):v(0,1,0),outward).normalize()
  const up=v().crossVectors(outward,right)
  const bounds=new T.Box3().setFromCenterAndSize(centre,v(1,1,1).multiplyScalar(port.size*2))
  const spread=bounds.clone()
  for(const p of r.path)spread.expandByPoint(at(p))
  const middle=spread.getCenter(v())
  const radius=Math.max(port.size+middle.distanceTo(centre),...r.path.map(p=>at(p).distanceTo(middle)+length*.55))
  const lamp=(rgb,n,x,y,z)=>{
    const light=new T.DirectionalLight(rgb,n)
    light.position.copy(outward).multiplyScalar(z).addScaledVector(right,x).addScaledVector(up,y)
    scene.add(light)
  }
  scene.add(new T.HemisphereLight(0xd6e6ff,0x8c879a,1.1))
  lamp(0xffe1ac,4.5,-4,4,1.3)
  lamp(0x85ccff,3,3,1,-2)
  lamp(0xff8e50,1.1,-1,-4,1)
  let disposed=false,ready=false,inview=true,wide=false,drag,raf=0,point
  let yaw=0,tilt=0,zoom=1
  const space=backdrop(scene,invalidate)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  space.sky.rotation.set(-.04,Math.atan2(outward.x,outward.z)+.22,.06,'YXZ')
  function invalidate(){
    if(!disposed&&inview&&!raf&&ready&&point&&!document.hidden)raf=requestAnimationFrame(draw)
  }
  function pause(){
    if(raf)cancelAnimationFrame(raf)
    raf=0
  }
  function draw(){
    raf=0
    if(disposed||!root.isConnected||!stage.clientWidth||!stage.clientHeight||document.hidden)return
    const w=stage.clientWidth,h=stage.clientHeight,ratio=Math.min(2,Math.max(1.25,devicePixelRatio),1700/w,950/h)
    const pixels=Math.ceil(w*ratio),lines=Math.ceil(h*ratio)
    if(canvas.width!==pixels||canvas.height!==lines)renderer.setSize(pixels,lines,false)
    const time=point[0]/5
    ship.position.set(point[3],point[5],-point[4]).multiplyScalar(.001)
    ship.rotation.set(0,Math.PI/2-(point[6]||1318)*rad,point[7]*rad,'YZX')
    ship.userData.animate?.(time,clamp(point[2]/(s.catalog?.hulls?.[r.hull]?.speed||150),0,1))
    port.obj.userData.read?.(null,reduced.matches)
    port.obj.userData.animate?.(time,0)
    // The detailed hull and the installation retain the same kilometre
    // scale in both views. A reticle identifies sub-pixel ships at range.
    const dist=ship.position.distanceTo(centre)
    const offset=wide?-1.17:clamp(.16+.56*port.size/Math.max(.001,dist),.21,.7)
    const azimuth=yaw+offset,elevation=tilt+(wide?.25:.15)
    const subject=wide?middle:ship.position
    let range=wide?radius*3.82:length*(1.63+.52*Math.min(1,port.size/Math.max(.001,dist)))
    range*=zoom/Math.min(1,w/h)
    camera.position.copy(outward).multiplyScalar(Math.cos(azimuth))
      .addScaledVector(right,Math.sin(azimuth)).multiplyScalar(Math.cos(elevation))
      .addScaledVector(up,Math.sin(elevation)).multiplyScalar(range).add(subject)
    camera.up.copy(up)
    camera.lookAt(subject)
    camera.near=wide?Math.max(.002,range*.001):Math.max(.00001,length*.015)
    camera.far=Math.max(1000,range+radius*4)
    camera.setViewOffset(w,h,-w*(wide?.067:.017),wide?0:-h*.095,w,h)
    camera.updateMatrixWorld()
    space.sky.position.copy(camera.position)
    renderer.render(scene,camera)
    if(wide){
      const pt=ship.position.clone().project(camera)
      mark.style.left=(50+50*pt.x)+'%'
      mark.style.top=(50-50*pt.y)+'%'
    }
    mark.hidden=!wide
    stage.dataset.view=wide?'overview':'tracking'
    stage.dataset.hull=id
    stage.dataset.port=r.citadel?port.obj.userData.cast:'station'
    if(!canvas.isConnected)stage.append(canvas,mark)
  }
  const resize=new ResizeObserver(invalidate)
  resize.observe(stage)
  const visible=new IntersectionObserver(entries=>{
    inview=entries.at(-1).isIntersecting
    if(!inview)pause()
    else invalidate()
  })
  visible.observe(stage)
  function press(e){
    if(drag||e.button!==0)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt}
    canvas.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function turn(e){
    if(drag?.id!==e.pointerId)return
    yaw=drag.yaw-(e.clientX-drag.x)*.011
    tilt=clamp(drag.tilt+(e.clientY-drag.y)*.011,-1.51,1.19)
    invalidate()
  }
  function drop(e){
    if(drag?.id===e.pointerId)drag=null
  }
  function wheel(e){
    e.preventDefault()
    zoom=clamp(zoom*Math.exp(e.deltaY*.0014),wide?.45:.59,wide?2.8:20)
    invalidate()
  }
  function mode(){
    label.textContent=wide?'全景':'随舰'
    swap.textContent=wide?'切回随舰':'查看全景'
  }
  function switchView(){
    wide=!wide
    yaw=tilt=0
    zoom=1
    mode()
    invalidate()
  }
  function destroy(){
    if(disposed)return
    disposed=true
    pause()
    resize.disconnect()
    visible.disconnect()
    if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
    canvas.removeEventListener('pointerdown',press)
    canvas.removeEventListener('pointermove',turn)
    canvas.removeEventListener('lostpointercapture',drop)
    canvas.removeEventListener('wheel',wheel)
    canvas.removeEventListener('webglcontextlost',lost)
    swap.removeEventListener('click',switchView)
    swap.hidden=true
    label.textContent='航迹投影'
    canvas.remove()
    mark.remove()
    delete stage.dataset.view
    delete stage.dataset.port
    delete stage.dataset.hull
    space.dispose()
    scene.clear()
    port.release()
    ship.userData.release?.()
    renderer.renderLists.dispose()
    if(previous===destroy)previous=null
  }
  function lost(){destroy()}
  canvas.addEventListener('pointerdown',press)
  canvas.addEventListener('pointermove',turn)
  canvas.addEventListener('lostpointercapture',drop)
  canvas.addEventListener('wheel',wheel,{passive:false})
  canvas.addEventListener('webglcontextlost',lost)
  swap.addEventListener('click',switchView)
  canvas.title='拖动旋转，滚轮缩放。切换视角会还原镜头。'
  label.textContent='正在加载模型'
  previous=destroy
  Promise.all([ship.userData.detail,port.ready]).then(([surface,body])=>{
    if(disposed)return
    if(!surface||!body)return destroy()
    ready=true
    swap.hidden=false
    mode()
    invalidate()
  }).catch(destroy)
  return {show(value){point=value;invalidate()},pause,destroy}
}
