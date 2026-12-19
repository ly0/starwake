// Verify the result using a basis transform and perspective divide independent
// of the solver. The camera may move. Celestial coordinates must not.
import assert from 'node:assert/strict'
import { hullAxes } from '../web/hullaxes.js'
import { cameraTurn, duelPose, firingWindow, linkPose, surveyPose } from '../web/engagement.js'
import { contactPage, orderInSpace, priorityMark, sceneMarks } from '../web/operationflight.js'

let points=0
function projection(p,h,view) {
  const {yaw,pitch,range,fov,ox,oy}=p
  assert(Object.values(p).every(Number.isFinite) && range>0 && fov>10 && fov<100)
  const c=Math.cos(yaw), s=Math.sin(yaw), u=Math.cos(pitch), v=Math.sin(pitch)
  const focal=h/2/Math.tan(fov*Math.PI/360)
  const right=[c,0,s], up=[v*s,u,-v*c], forward=[s*u,-v,-c*u]
  return function point(x,y,z) {
    const dot=a=>a[0]*x+a[1]*y+a[2]*z
    const d=range+dot(forward)
    assert(d>0)
    const px=ox+focal*dot(right)/d,py=oy-focal*dot(up)/d
    if(px<view.left-1e-5||px>view.right+1e-5||py<view.top-1e-5||py>view.bottom+1e-5)
      assert.fail(JSON.stringify({px,py,x,y,z,p,view}))
    points++
  }
}
function sphere(project,{x,y,z,radius}) {
  const phi=Math.PI*(Math.sqrt(5)-1)
  for(let i=0;i<=96;i++){
    const t=i/48-1,f=radius*Math.sqrt(1-t*t)
    project(x+Math.cos(i*phi)*f,y+radius*t,z+Math.sin(i*phi)*f)
  }
}
const box=(id,left,top,width,height)=>({id,left,top,width,height,right:left+width,bottom:top+height})
const hullPose=(vertices,k,a)=>{
  const c=k*Math.cos(a),s=k*Math.sin(a)
  return {vertices,matrix:[c,0,-s,0,0,k,0,0,s,0,c,0,40,76,-29,1]}
}
function model(project,{vertices,matrix:m}) {
  for(let i=0;i<vertices.length;i+=3) {
    const x=vertices[i]*1e-7,y=vertices[i+1]*1e-7,z=vertices[i+2]*1e-7
    project(x*m[0]+z*m[8],y*m[5],x*m[2]+z*m[10])
  }
}
const unit=(x,y,z,radius)=>Object.freeze({x,y,z,radius})
const bearings=[unit(0,30,0,.1),unit(0,-2,0,.1),unit(-.01,-.01,.01,.01),
  unit(0,0,0,1),unit(1,0,1,.2),unit(-15,-1,13,6),unit(0,1,-7,.019),
  unit(1,-.64/.768374908,0,.01),unit(-.15,0,200,1)]
let ships=0
for (const [w,h] of [[320,568],[390,844],[674,424],[910,615],[1080,700],[1440,900],[2560,1440],[3440,1440]]) {
  const panels=[box('incident',w/2-180,h*.57,360,120),
    box('toasts',w/2-110,65,220,106),box('deep-card',60,80,w>900?224:55,w>900?130:40)]
  if(w>=900)panels.push(box('overview',w-302,10,290,620))
  const view=firingWindow(w,h,panels)
  assert(view.right>view.left && view.bottom>view.top && view.top>=0 && view.right<=w)
  if(w>=900) assert(view.right<=w-302 && view.bottom<=h*.57)
  const bare=firingWindow(w,h,panels,true)
  assert(bare.right-bare.left>w*.88 && bare.bottom-bare.top>h*.8)
  for(const length of [.015,.043,.164,1.74,3.97,19.1]){
    const own=unit(0,0,0,length*.55)
    const field=projection(surveyPose(view,h,length,bearings,-2.38),h,view)
    sphere(field,own)
    for(const other of bearings) {
      sphere(field,other)
      const p=projection(duelPose(view,h,length,other,1.73),h,view)
      sphere(p,other)
      sphere(p,own)
    }
  }
  for(const [i,vertices] of hullAxes.entries()) {
    if(!vertices?.length) continue
    const length=[.018,.17,.31,1.91,4.08,15.6][i%6]
    const shape=hullPose(vertices,length/10,i*.235)
    const target=bearings[i%bearings.length]
    const aim=projection(duelPose(view,h,length,target,-1.78,false,shape),h,view)
    model(aim,shape)
    sphere(aim,target)
    const core=i%2?unit(-8,1,10,4.482):unit(9,-6,-2,.78)
    const link=projection(linkPose(view,h,length,core,target,shape),h,view)
    model(link,shape)
    sphere(link,target)
    sphere(link,core)
    ships++
  }
}
assert(ships>=8*200)
const start=Math.PI-.005
const {yaw,pitch}=cameraTurn(start,0,{yaw:-start,pitch:0},.02)
assert(yaw>start && yaw-start<.01 && pitch===0)
for(const dt of [-1,0,.01,.022,.05,.5]) {
  const next=cameraTurn(0,0,{yaw:3.1,pitch:1},dt)
  assert(Math.hypot(next.yaw,next.pitch)<=1.941*Math.max(0,Math.min(dt,.12)))
}

const marks=['core','node','node','drain','light','medic','ally','drive','bank','rare','heavy']
  .map((role,i)=>({id:'m'+i,role,act:i?'attack':''}))
const field={id:7,marks:[...marks,{role:'node',id:'gone',act:'attack'}]}
const s={entities:marks.map(({id})=>({id})),scene:{rift:{objective:field}},self:{}}
const rows=sceneMarks(s,field)
assert.equal(rows.length,marks.length)
assert.equal(priorityMark(s,rows).id,'m1')
s.self.fire='m2'
assert.equal(priorityMark(s,rows).id,'m2')
s.selected='m5'
assert.equal(priorityMark(s,rows).id,'m5')
assert.equal(priorityMark(s,[]),undefined)
assert.equal(contactPage([],null),null)
for(let n=1;n<=rows.length;n++) {
  const page=rows.slice(0,n)
  let selected=page[n-1]
  const seen=new Set()
  for(let i=0;i<n;i++) {
    const {at,items,prev,next}=contactPage(page,selected)
    assert.equal(page[at],selected)
    assert.equal(items.length,Math.min(n,4))
    assert(items.includes(selected))
    assert.equal(contactPage(page,next).prev,selected)
    assert.equal(contactPage(page,prev).next,selected)
    seen.add(selected.id)
    selected=next
  }
  assert.equal(seen.size,n)
  assert.equal(selected,page[n-1])
}
const calls=[]
s.engagement={choose:(_,key)=>calls.push(key)}
const ctx={s,refresh(){},select:id=>calls.push(id),toast:()=>calls.push('toast'),
  send:()=>assert.fail('passive input sent a packet'),act:()=>assert.fail('passive input issued a maneuver')}
const click=d=>orderInSpace({opId:'7',...d},ctx)
click({opAction:'camera',opCamera:'duel'})
click({opAction:'select',opTarget:'m0'})
click({opAction:'attack',opTarget:'m0'})
click({opId:'6',opAction:'camera',opCamera:'field'})
s.tactical=true
click({opAction:'camera',opCamera:'free'})
assert.deepEqual(calls,['duel','m0','toast','toast'])
console.log('PASS engagement projection, hull poses, camera, contact order and inputs', {points,ships})
