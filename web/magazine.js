import { esc, dots, num, field, option, item, names, title, pads, note, pair, tab, meter } from './chartkit.js'
import { plate, preflight } from './batchcard.js'
import { at, body, readUnit, readings, stock, scope, sec } from './shipdevices.js'
import { chamberDevice, probeDescription, fitsCharge, capacity, chargeDamage, crystal, volley } from './gunstock.js'
import {tube,dropTip} from './dropdata.js'
import {fieldTip,generator,fieldLabel} from './limiter.js'
import { roundDescription } from './gunneryplot.js'

// Keep a choice attached to its physical slot, even when two turrets of
// the same model carry different ammunition. Never spend cargo on select.
export function magazine(s,v,b,k) {
  const {a,slot,m,installed} = k
  const d=readings(s),u=installed&&readUnit(s,slot)
  const g=installed&&u?.unit===a.id&&m.revision===d?.revision?u.gun:null
  const active=at(s,slot),run=tube(a)&&active?.id===a.id&&active.cool&&!active.left?null:active
  const options=s.products.articles.filter(q=>fitsCharge(a,q))
  const key='ord'+m.hull+'_'+slot+'_'+a.id
  const store=q=>b.stock?.[q.id]||0
  const held=q=>d?stock(d,q.id):b.cargo?.[q.id]||0
  const selected=Number(field(v,key,v.sysAmmo||0))
  const round=options.find(q=>q.id===selected)||options.find(q=>q.id===g?.id)||
    options.find(held)||options.find(store)||options[0]
  if(!round)return null
  const size=capacity(a,round)
  const loaded=g?.units||0
  const old=g?.id||0
  const wear=g?.wear||0
  const current=old&&item(s,old)
  const lens=generator(a)
  const label=lens?(old===round.id?'已装入':old?'换脚本':'装入脚本'):old===round.id?'补满弹仓':old?'换弹':'装填'
  const missing=size-(old===round.id?loaded:0)
  const count=Math.min(held(round),missing)
  const short=round.need?.find(([i,n])=>(b.ranks?.[i]||0)<n)
  const blocked=!installed?'请先安装对应设备':!g?'请等待弹仓同步':run?'本轮结束后才能更换弹药':''
  const why=blocked||(m.slots[slot]<0?'请先将设备上线':wear?'请先销毁磨损的晶体':short?'请先满足弹药技能要求':
    !missing?'已装满':!count?lens?'请先把脚本装进随舰货舱':'请先把弹药装进随舰货舱':'')
  const receipt={...scope(s),ref:d?.revision,slot,pulse:old,price:loaded,runId:wear}
  const feed=(text,mode,denied,cls='')=>tab('gunFeed',text,{...receipt,mode,charge:mode==='load'?round.id:0},'small '+cls,denied)
  const controls=pads(feed(label+(count?' × '+num(count):''),'load',why,'primary'),
    old?feed(wear?'销毁晶体':lens?'卸下 · 转范围':'卸回货舱',wear?'discard':'unload',blocked,wear?'sw-discard':''):'')
  const list=options.map(q=>[q.id,q.name+'　'+(q.id===old?'备弹 '+num(held(q)):
    held(q)?'随舰 '+num(held(q)):store(q)?'机库 '+num(store(q)):'随舰 0')])
  const pick=option({fields:{[key]:round.id}},key,list,round.id,lens?'选择聚焦脚本':'匹配弹药')
  const timing=s.self.docked?'站内即时':g?.reload?sec(g.reload):a.flight.flags.reloadTime>=1?sec(a.flight.flags.reloadTime/200):'即时'
  const charge=crystal(round)
  const life=charge&&!round.flight.flags.crystalsGetDamaged?' · 耐用':''
  const desc=lens?fieldTip(round):dropTip(round)||probeDescription(round)||roundDescription(round)
  const effect=lens?'可重复使用':tube(a)||a.role==='sphereBay'?'每次发射 1 枚':num(volley(chargeDamage(round)))+' HP'
  const clear=old&&!crystal(current)&&s.self.docked&&!count&&missing
  const rest=lens?(old?'持续锁定 · 脚本不消耗':'装入脚本可切换为单舰聚焦'):wear?'已损耗 '+dots(wear/10000,4)+'%':current&&crystal(current)?current.flight.flags.crystalsGetDamaged?'无磨损':'耐用晶体':''
  const head=`<div class="sw-loaded${!old?' empty':''}">${current?plate(current,'',false):'<i>—</i>'}
    <div><b>${current?names(s,old):installed?lens?fieldLabel(0):'弹仓空':'未装配'}</b>
    <small>${rest||(!old?'只从随舰货舱装填':'随舰备弹 '+num(held(current)))}</small></div>
    ${old?`<strong>${num(loaded)}<small> / ${num(g.capacity)}</small></strong>`:''}</div>
    ${old?meter(100*(wear?1-wear/1000000:loaded/g.capacity),wear>750000?'ct-gold':''):''}`
  const html=`<section class="sw-chamber" data-key="mag-${slot}-${a.id}" data-ord="${round.id}" data-filled="${old}" data-units="${loaded}">
    ${title(lens?'聚焦脚本':'弹药管理',timing)}${pick}
    <div class="sw-ammo">${plate(round,'',false)}<div><b>${effect} · ${num(size)} 件${life}</b>
    <small>${esc(desc)}</small></div></div>
    ${controls}${note(esc(blocked||missing?why:''),'ct-gold')}
    ${wear?note('此晶体只能继续使用或销毁，销毁后无法找回。','ct-gold'):''}
    ${short?preflight(s,b,round):''}
    ${clear?pair('需要补入',num(missing)+' 件'):''}</section>`
  return {g,round,head,html,size,missing,held:held(round)}
}

export function feedAction(x,c,k){
  const {v,s,toast,send,confirm}=c
  const valid=()=>{
    const d=readings(s),g=readUnit(s,k.slot)?.gun
    return chamberDevice(k.a)&&k.installed&&g&&x.value===body(s)&&x.slot===k.slot&&x.ref===d?.revision&&
      (!at(s,x.slot)||tube(k.a)&&at(s,x.slot)?.id===k.a.id&&at(s,x.slot)?.cool&&!at(s,x.slot)?.left)&&x.pulse===g.id&&x.price===g.units&&x.runId===(g.wear||0)&&
      x.origin===s.scene.sector.id+1&&x.item===(s.scene.sector.orbit||0)
  }
  const commit=()=>{
    if(!valid())return toast('弹仓或设备状态已变化，请重新核对',false)
    send('gunFeed',x)
    v.requested=v.lastSystems=0
  }
  if(x.mode==='discard'){
    if(!valid()||!x.runId)return toast('弹仓状态已变化',false)
    return confirm('销毁已磨损的晶体',item(s,x.pulse).name+' 磨损 '+dots(x.runId/10000,4)+'%。确认后从高槽 '+(k.slot+1)+' 永久移除，不会退回货舱。',commit,'确认销毁')
  }
  commit()
}
