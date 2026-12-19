import { num, esc, dots, option, tab, field, pair, meter, note, pads, title, credit, item, go, names } from './chartkit.js'
import { preflight } from './batchcard.js'
import { labelOf } from './fitdata.js'
import { scope, readings, stock } from './shipdevices.js'
import { pane, fleetEmpty, services } from './fleetdesk.js'
import { supplies } from './systemcontrol.js'

import { processing, platform } from './pressbay.js'
import { material as goods } from './pressorders.js'
export { stack } from './pressorders.js'

function crystal(s,v,b,d){
  const list=s.products.articles.filter(a=>a.branch==='drillGlass')
  const first=list.find(a=>a.id===v.product)||list.find(a=>d.glass?.some(g=>g.id===a.id))||list.find(a=>stock(d,a.id))||list[0]
  const groups=list.filter(x=>x.stats.glassForm===0&&x.tier===1).map(x=>[x.stats.glassBand,x.name.split(' · ')[0]])
  const band=+field(v,'crystalBand',first.stats.glassBand)
  const set=list.filter(x=>x.stats.glassBand===band)
  const a=set.find(x=>x.id===+field(v,'crystalKind',first.id))||set[0],f=a.stats
  const filters=`<div class="ss-filter">${option(v,'crystalBand',groups,band,'矿石品类')}${option(v,'crystalKind',set.map(x=>[x.id,x.name.split(' · ').at(-1)]),a.id,'晶体规格')}</div>`
  const stat=`<div class="ss-stats">${pair('单轮产量','×'+dots(f.cutGain))}${pair('周期','×'+dots(f.cutTime))}${pair('耗电','+'+dots(f.cutDraw)+'%')}${pair('磨损率',dots(f.fragility*100)+'%')}${pair('基础残渣率',dots(f.residueOdds+f.wasteBase)+'%')}${pair('残渣量','×'+dots(f.residueMass+f.wasteMass))}</div>`
  const socket=(d.glass||[]).map(g=>{
    const damage=g.damage||0
    const why=g.id?'':g.reason||(!stock(d,a.id)?'货舱里没有此晶体':a.need?.some(([id,n])=>b.ranks[id]<n)?'尚未达到技能要求':'')
    const data={...scope(s),mode:damage?'discard':g.id?'unload':'load',ref:d.revision,slot:g.slot,pulse:g.id||0,price:damage,charge:g.id?0:a.id}
    const action=tab('lens',damage?'销毁':g.id?'卸下':'装入',{data},'small'+(!g.id?' primary':''),why)
    return `<div class="ss-offer">${title(labelOf(g.slot),action)}${g.id?pair(names(s,g.id),dots(damage/100)+'% 磨损')+meter((10000-damage)/100)+`<small>每轮磨损概率 ${dots(g.chance*100)}%</small>`:''}${note(why||g.reason||'','ct-gold')}</div>`
  }).join('')||note('辉脉采集器 II 和两款衍生型支持晶体。请先安装并上线。')+go('ship','前往常规装配',{tab:'outfit'},'small')
  return filters+supplies(s,v,b,a,1,'lensCount')+stat+preflight(s,b,a)+socket
}
function survey(s,v,d){
  const rows=d.survey||[]
  if(!rows.length)return note('在矿带内受到增强测矿脉冲时，可读出各矿体的余量、晶体类别和总估值。')
  const rowsHTML=rows.map(x=>{
    const e=s.entities.find(y=>y.id===x.id)
    const band=x.band>=0?item(s,7716+x.band*6).name.split(' · ')[0]:'无匹配晶体'
    return `<div class="ss-offer">${pair(esc(e?.name||goods(s,x.item).name),num(x.units)+' 份')}${pair(esc(band),credit(x.value))}
      ${pads(tab('focus',s.selected===x.id?'已选中':'选中矿体',{id:x.id},'small'),x.band>=0?tab('match','选择晶体',{band:x.band},'small'):'')}</div>`
  }).join('')
  return pair('基础估值',credit(rows.reduce((v,x)=>v+x.value,0)))+'<small>按基准价估算，实际成交价由市场决定。</small>'+rowsHTML
}
export function industry(s,v,b){
  const d=readings(s)
  if(!d)return fleetEmpty()
  const press=pane('压缩与拆包',s.self.docked?'港内作业':'随舰作业',processing(s,v,d),'pr-order')
  const host=pane('工业核心与压缩机','舰队共享',platform(s,v,b,d),'pr-platform')
  if(s.clinic?.guide) return `<div class="ss-rooms pr-floor mc-floor" data-key="resource"><div>${s.clinic.guide()}</div><div>${host}</div><div>${press}</div></div>`
  const glass=pane('采矿晶体','每个采集器一枚',crystal(s,v,b,d))
  const rocks=pane('增强测矿',num(d.survey?.length||0)+' 处',survey(s,v,d)+services(s,b,a=>a.role==='mineOrder'))
  return `<div class="ss-rooms pr-floor" data-key="resource"><div>${press}</div><div>${host}</div><div>${glass}${rocks}</div></div>`
}


export function industryAction(op,x,c){
  const {s,v,confirm,send,refresh}=c
  v.fields??={}
  if(op==='match'){
    v.fields.crystalBand=x.band
    delete v.fields.crystalKind
    return refresh()
  }
  const args=x.data
  const commit=()=>{
    send('miningLens',args)
    v.lastSystems=v.requested=0
  }
  if(op==='lens'){
    if(args.mode==='discard')return confirm('销毁磨损晶体',item(s,args.pulse).name+' 当前磨损 '+dots(args.price/100)+'%。销毁后不可找回。',commit,'销毁')
    commit()
  }
}
