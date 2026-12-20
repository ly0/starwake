import { esc, num, tab, icon, empty, meter, item, modify } from './chartkit.js'
import { refraction, prismSigned, prismAct } from './refraction.js'
import { features } from './traitpanel.js'
import { shipImg } from './ui.js'
import { vehicleSpec, pilotingPod } from './capspec.js'
import { bank, mounts, casting, catalogue, rackAction } from './systemrack.js'
import { body, bridge, controlsRead, readings } from './shipdevices.js'
import { capacitor, control, controlAction } from './systemcontrol.js'
import { chamberDevice } from './gunstock.js'
import { feedAction } from './magazine.js'
import { team, bay, fleetAction } from './fleetdesk.js'
import { pressAction, pressChange } from './pressbay.js'
import { industry, industryAction } from './cutdeck.js'

const tabs={rack:['tune','装备'],prism:['depot','深渊重构'],team:['convoy','跳桥与集群'],bay:['depot','维护与克隆'],industry:['quarry','采矿与压缩'],features:['hull','本舰特性']}
const page=(s,v)=>pilotingPod(s)&&v.sysTab!=='prism'?'bay':tabs[v.sysTab]?v.sysTab:'rack'
export function source(s,v){return {item:v.product||0,...(page(s,v)==='prism'?{page:'prism'}:{})}}
export function request(c,force=false){
  const {s,v,readShip}=c
  if(!readShip||!s.products||!s.scene)return
  const now=performance.now(),p=page(s,v)
  const panel=v.board?.pages?.instruments
  const active=v.product||Math.abs(panel?.slots?.[v.sysSlot]||0)
  const services=p!=='features'&&p!=='prism'&&(p!=='rack'||bridge(item(s,active))||(!active&&panel?.slots.some(id=>bridge(item(s,Math.abs(id))))))
  const marker=[s.id,s.scene.sector.id,s.scene.sector.orbit,body(s),s.selected,services,s.self.docked,panel?.revision].join('/')
  const fast=p==='rack'&&!s.self.docked&&chamberDevice(item(s,active))
  if(!force&&v.lastSystems&&now-v.lastSystems<(v.lastMarker===marker?(fast?600:1250):250))return
  v.lastMarker=marker
  v.lastSystems=now
  controlsRead(s,readShip,services)
}
export function receive(c,m){
  const {v}=c
  if(m.type==='systemReadings'||m.type==='fleetServices'){
    if(m.type==='systemReadings'&&m.revision!==v.board?.pages?.instruments?.revision&&v.board&&!v.check&&!v.sending&&!v.previewing)v.requested=0
    c.refresh()
  }
}
function header(s,v,p){
  const h=body(s),ship=vehicleSpec(s.catalog,h),d=readings(s)
  const nav=Object.entries(tabs).filter(([key])=>!pilotingPod(s)||key==='bay'||key==='prism').map(([to,[glyph,name]])=>tab('pan',icon(glyph,16)+name,{to},p===to?'selected':'')).join('')
  return `<header class="ss-top"><div class="ss-ship">${shipImg(h)}<div><strong>${esc(ship.name)}</strong><small>${esc([ship.code,ship.family].filter(Boolean).join(' · '))}</small></div></div>
    <div class="ss-nav" role="group" aria-label="舰载系统分区">${nav}</div>
    <div class="ss-energy">${d?.capacity?`<div><small>电容</small><span>${num(Math.floor(capacitor(s,d)))} / ${num(d.capacity)} GJ</span></div>${meter(s.self.energy)}`:'<small>舰载系统　Shift + F</small>'}</div></header>`
}
export function render(s,v,b){
  const p=page(s,v)
  if(b.pages?.instruments?.hull!==body(s))return empty('等待本舰装配数据','tune')
  const head=header(s,v,p)
  if(p!=='rack')return head+({team,bay,industry,features,prism:refraction}[p])(s,v,b)
  const k=bank(s,v,b)
  const live=v.sysMode?v.sysMode==='control':k.installed&&!b.docked||(k.a.branch==='commandHead'||chamberDevice(k.a))&&k.installed
  const switcher=`<div class="ss-switch">${modify('设备目录',{sysMode:'browse'},live?'':'selected')}${modify('操作与补给',{sysMode:'control'},live?'selected':'')}</div>`
  return head+`<div class="ss-workspace" data-key="rack-${k.m.hull}">${mounts(s,b,k)}${casting(s,v,b,k)}<div class="ss-change">${switcher}${live?control(s,v,b,k):catalogue(s,v,b,k)}</div></div>`
}
// Recenter when a different hull is selected or a narrow layout takes
// over. Never fight manual scrolling when fresh readings arrive.
const shown = new WeakMap()
export function after(){
  const list=document.querySelector('.ht-vessels')
  const target=list?.querySelector('.ht-pick.selected')
  if(!target)return
  const narrow=list.scrollWidth>list.clientWidth+1
  const id=target.dataset.meta+String(narrow)
  if(shown.get(list)===id)return
  shown.set(list,id)
  const box=list.getBoundingClientRect(), row=target.getBoundingClientRect()
  if(narrow) list.scrollLeft+=row.left-box.left+(row.width-box.width)/2
  else list.scrollTop+=row.top-box.top+(row.height-box.height)/2
}
export function change(key,el,c){
  pressChange(key,c)
  if(key==='aimSystem'){
    if(el.value)c.select(el.value,true)
    delete c.v.fields.zoneRisk
    request(c,true)
  }
}
export function signed(c,m){
  prismSigned(c.v,m)
  if(['rackMount','rackDark'].includes(m.done)){
    c.v.product=m.item
    c.v.sysSlot=m.request.slot||0
    c.v.sysMode='control'
  }
}
export function action(op,x,c){
  const {v,s}=c
  if(v.board?.pages?.instruments?.hull!==body(s))return
  if(op==='prism')return prismAct(x,c)
  if(op==='pan'||op==='equip'){
    const prior=v.sysTab
    v.sysTab=x.to||'rack'
    if(prior==='prism'||v.sysTab==='prism')c.need()
    if(x.id){v.product=x.id;v.sysMode='browse';delete v.sysSlot}
    if(v.fields)delete v.fields.zoneRisk
    request(c,true)
    return c.refresh()
  }
  if(op==='socket'||op==='device'){
    v.sysTab='rack'
    if(v.fields)delete v.fields.zoneRisk
    rackAction(op,x,c)
    return request(c,true)
  }
  if(op==='gunFeed')return feedAction(x,c,bank(s,v,v.board))
  if(op==='fire'||op==='link')return controlAction(op,x,c,bank(s,v,v.board))
  if(['fullStack','mill','millBatch','press','pressCycle'].includes(op))return pressAction(op,x,c)
  if(['match','lens'].includes(op))return industryAction(op,x,c)
  return fleetAction(op,x,c)
}
