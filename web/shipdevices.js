import { mountedPrism } from './prismatic.js'
import { generator,fieldLabel,coil } from './limiter.js'
import { ringHotkey } from './projectors.js'
import { fieldSettings } from './fieldguard.js'
import { battery, chamberDevice, chamber, probeDescription, fitsCharge } from './gunstock.js'
import { esc, item, dots, num } from './chartkit.js'
import { labelOf, hotkey, carriedAt } from './fitdata.js'
import { plate } from './batchcard.js'

export const body = s => s.self?.class || 0
export const point = s => ({origin:s.scene.sector.id+1, item:s.scene.sector.orbit||0})
export const scope = s => ({...point(s), value:body(s)})
export const sec = ticks => dots((ticks||0)/5,1)+' s'
export const reach = m => m>=1000 ? dots(m/1000,2)+' km' : num(m||0)+' m'
export const at = (s,i) => s.self?.systems?.runs?.find(r=>r.slot===i)
export const stock = (b,k) => (b?.stock?.[k]||0)+(b?.tank?.[k]||0)
export const inGrid = (s,b) => !!(b&&s.scene&&b.system===s.scene.sector.id&&b.orbit===(s.scene.sector.orbit||0)&&b.hull===body(s))
export const readings = s => inGrid(s,s.systemReadings)&&s.systemReadings.pilot===s.id ? s.systemReadings : null
export const fleetData = s => inGrid(s,s.fleetServices) ? s.fleetServices : null
export const readUnit = (s,i) => readings(s)?.slots?.find(u=>u.slot===i)
export const capital = a => a?.group==='capital' && !!a.stats?.rack
export const carriers = (a,h) => !!a?.flight?.ships?.includes(h)
export const headCharges = (s,a) => a?.branch==='commandHead' ? s.products.articles.filter(x=>x.branch==='orderAmmo'&&x.flight.family===a.stats.chargeType) : []
export const heavy = a => ['solar','pike','remotePulse'].includes(a?.branch)
export const bridge = a => ['bridge','industryBridge'].includes(a?.role)
export const assist = a => ['shieldRelay','armorRelay','powerRelay','hullRelay'].includes(a?.role)
export const needLock = a => battery(a)||assist(a)||['daystar','towLine','shelter','mandate'].includes(a?.role)
export const aimed = a => needLock(a)||heavy(a)
export const riskText = code => ({suspect:'触发嫌疑',criminal:'触发刑事追缉',blocked:'目标受保护'}[code] || '限定合法目标')
export const permits = (s,risk) => !risk || risk==='suspect'&&(s.self.safety||0)>=1 || risk==='criminal'&&s.self.safety===2
export const span = (s,h=body(s)) => s.products?.systems?.cells?.[h-8]||[]
export const clockText = ticks => ticks>300 ? Math.floor(Math.ceil(ticks/5)/60)+'∶'+String(Math.ceil(ticks/5)%60).padStart(2,'0') : sec(ticks)
export function phase(r) {
  if (!r) return '待命'
  if (r.reloading) return '装填中'
  if (r.id>=8111&&r.id<=8116)return r.cold?'链路断开':r.tuned?'接管链已接入':'首轮校准'
  if (r.delay && !r.cold) return '蓄能'
  if (!r.left || r.cold) return '冷却'
  if (r.heated) return r.repeat?'连续超载':'本轮超载'
  if(r.id===8129)return '发射间隔'
  if(r.id>=8121&&r.id<=8128)return '稳芯生效'
  if(r.id>=8117&&r.id<=8120)return '反拦截生效'
  return r.repeat?'连续运行':'本轮后停机'
}
export function remaining(r) { return !r?0:r.delay&&!r.cold?r.delay:r.cold?r.left+(r.cool||0):r.left||r.cool||0 }
export const duration = (r,a,h) => {
  const cooldown=fieldSettings(a,h)?.cool||a?.stats?.recastMS/200||1
  return Math.min(1,Math.max(0,r?(r.left?r.left/r.length:(r.cool||0)/cooldown):0))
}
export const rackState = (s,i) => ({tab:'shipSystems',sysSlot:i,product:carriedAt(s,body(s),i)?.id||0,sysTab:'rack'})
export function deviceButton(s,i,id,a) {
  a=mountedPrism(a,readUnit(s,i)?.ring?.piece||s.brief?.career?.equipment?.prismatic?.[body(s)]?.[i])
  const r=at(s,i),off=id<0, state=off?'离线':phase(r), name=labelOf(i)+' · '+a.name, key=hotkey(i)
  const time=remaining(r)
  const pack=chamberDevice(a)?chamber(s,i):null
  const ammo=item(s,pack?.id)
  const summary=generator(a)?fieldLabel(pack?.id)+(pack?.id?" · 强度 ∞":" · 本舰和友军也会被牵滞"):coil(a)?"穿洞减质 80% · 禁止跃迁和微曲":chamberDevice(a)?fitsCharge(a,ammo)?ammo.name+' × '+num(pack.units)+(pack.wear?' · 磨损 '+dots(pack.wear/10000,3)+'%':''):'弹仓空 · 点击装填':''
  const damage=readUnit(s,i)?.ring?.wear??s.brief?.career?.equipment?.wear?.[body(s)]?.[i]??0
  const text=[damage>0&&('热损伤 '+damage+'%'),a.role==='ringPulse'&&ringHotkey(a)+' · 无差别范围伤害',tube(a)&&dropTip(ammo||a),a.role==='sphereBay'&&'本舰和友军同样受影响 · '+probeDescription(ammo),name+'　['+key+']',a.role==='stabilizer'&&'核心稳定 +2 点 · 扰频对推进的压制和区域牵滞仍在',a.role==='nullifier'&&'起跳前启动 · 免疫区域牵滞 · 单体干扰仍生效',summary,state+(r?' · '+clockText(time):''),r?.target&&s.entities.find(e=>e.id===r.target)?.name,
    s.self.docked?'打开装配':r?.repeat?'点击在本轮结束后停止':'点击操作　·　右键打开舰载系统'].filter(Boolean).join('\n')
  const v=readUnit(s,i)
  const supply=generator(a)?null:chamberDevice(a)?(pack?.units||0):v?.count && v.fuel>0 ? Math.floor(stock(readings(s),v.fuel)/v.count):null
  return `<button type="button" class="fc-cell sw-device${r?.heated&&!r.cold?' burning':''}${off?' offline':''}${r?(r.cold?' sw-restart':r.delay?' pending':' executing'):''}" data-key="system-${id}-${i}" data-flight="${i}" style="--arc:${(duration(r,a,body(s))*360).toFixed(1)}deg" title="${esc(text)}" aria-keyshortcuts="${key}" aria-label="${esc(name+' · '+state)}">${plate(a,'',false)}${generator(a)?'<strong class="lf-dial" data-script="'+(pack?.id||0)+'">'+(pack?.id===8306?'长':pack?.id===8307?'短':'场')+'</strong>':''}<i class="fc-bezel"></i><kbd>F${i%8+1}</kbd>${time?'<em>'+clockText(time).replace(' s','')+'</em>':off?'<em>停</em>':supply!=null?'<small>'+num(supply)+'</small>':''}${r?.repeat?'<b>↻</b>':''}${damage?'<i class="fc-wear" style="--wear:'+damage+'%"></i>':''}</button>`
}
// Hold the dock, orbit, item and socket version constant until the order
// reaches the ship. The server is authoritative about power, mass and aim.
export function cycle(s,slot,a,options={}) {
  const v=readings(s), live=at(s,slot)
  const rev=v?.revision??s.brief?.career?.equipment?.order??0
  const data={...point(s),ref:rev,slot,value:a.id,pulse:1,...options}
  if (live?.repeat && data.pulse===3) data.runId=live.key
  return data
}
import {tube,guard,dropTip} from './dropdata.js'
export function hotCycle(s,i,a,{send,toast,panel,invalidTarget}){
  const open=()=>panel.open('ship',rackState(s,i),true)
  const r=at(s,i)
  if (r) {
    if (r.id===a.id&&r.repeat) return send('systemCycle',cycle(s,i,a,{pulse:3}))
    return toast(a.name+' · '+phase(r)+' · '+clockText(remaining(r)),false)
  }
  // Expensive, immobilising, fleet, and projected effects always get a
  // dedicated preview. A shortcut never weakens safety or picks a beacon.
  if (s.self.docked||heavy(a)||bridge(a)||['furnace','commandHead','foldKit','realmField','mandate','radialPulse'].includes(a.branch)) return open()
  const args={}
  if(coil(a))return open()
  if(generator(a)){
    const id=s.target()?.id,pack=chamber(s,i),d=readings(s)
    if(!pack?.units){
      if(s.scene.sector.security>0)return open()
      return send('systemCycle',cycle(s,i,a,{ref:s.brief.career.equipment.order,charge:0,price:0}))
    }
    if(!fitsCharge(a,item(s,pack.id))||!id||invalidTarget()||!s.self.sensors?.tracks?.some(t=>t.id===id&&!t.left&&!t.waiting)||d?.target===id&&d.strike||s.scene.sector.security>0&&(d?.target!==id||!d.locked))return open()
    return send('systemCycle',cycle(s,i,a,{ref:s.brief.career.equipment.order,target:id,price:pack.units,charge:pack.id,pulse:2}))
  }
  if(tube(a)||a.role==='sphereBay'){
    if(tube(a)&&!guard(a)&&(s.scene.sector.security>0||!s.self.speed))return open()
    const pack=chamber(s,i)
    if(!pack?.units||!fitsCharge(a,item(s,pack.id)))return open()
    args.charge=pack.id
    args.price=pack.units
  }
  if(needLock(a)){
    const id=s.target()?.id
    if(!id||invalidTarget()||!s.self.sensors?.tracks?.some(t=>t.id===id&&!t.left&&!t.waiting))return open()
    if(assist(a)&&(!readings(s)||readings(s).target!==id||readings(s).aid)) return open()
    if(battery(a)){
      const pack=chamber(s,i)
      if(!pack?.units||!fitsCharge(a,item(s,pack.id)))return open()
      // A shortcut never supplies consent. A new risk at the server is
      // also denied by the missing permission on this particular shot.
      const d=readings(s)
      if(d?.target===id&&d.strike)return open()
      args.charge=pack.id
      args.pulse=2
    }
    args.target=id
  }
  return send('systemCycle',cycle(s,i,a,args))
}
export function controlsRead(s,send,services=false){
  if (!s.id || !s.self || !s.scene || !s.products?.systems) return
  send('systemReadings',{target:s.selected||''})
  if (services) send('fleetServices',{})
}
export function clearReadings(s) {
  s.systemReadings=null
  s.fleetServices=null
}
export function usefulCargo(s,b) {
  return Object.entries(b?.cargo||{}).filter(([k,n])=>n&&item(s,k)).map(([k])=>+k)
}

