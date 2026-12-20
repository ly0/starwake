import { mountedPrism } from './prismatic.js'
import { fieldSettings } from './fieldguard.js'
import { esc, num, input, field, option, dots, icon, tab, modify, pair, title, note, pads, meter, pct, go, jump, learn, item, quote, credit, cubic, empty } from './chartkit.js'
import { slots, hotkey, labelOf } from './fitdata.js'
import { tile } from './fitmedia.js'
import { plate, preflight } from './batchcard.js'
import { capital, carriers, at, readUnit, duration, phase, clockText, reach, sec, readings } from './shipdevices.js'
import { fitsCharge, chamberDevice, instrumentUse } from './gunstock.js'
import { ring,ringPlot,ringFilter,ringCard,ringMatches } from './projectors.js'
import { generator,coil,fieldChart } from './limiter.js'
import {tube,releasePlot} from './dropdata.js'
import { probePlot } from './probes.js'
import { shotPlot } from './gunneryplot.js'
import { highlights, useText } from './systemroles.js'

const branches={
  bombBay:'炸弹与防卫发射器',limiter:'拦截场发生器',massCoil:'零点减质器',sphereBay:'拦截探针发射器',radialPulse:'范围震波器',
  xlGun:'超大型炮塔',xlRack:'重型发射器',furnace:'核心与阵列',foldKit:'跳跃与克隆',capitalRepair:'修复与牵引',pike:'干扰长矛',solar:'战略武器',
  realmField:'天象发生器',remotePulse:'脉冲投射器',commandHead:'指挥脉冲',millHead:'工业压缩机',mandate:'主权接管链',nullifier:'反拦截器',stabilizer:'跃迁核心稳定器',
}
const fit = m => go('ship','常规装配',{tab:'outfit',item:m.hull},'small')
const skilled = (b,a) => !a.need?.some(([id,n])=>(b.ranks?.[id]||0)<n)
const held = (b,a) => (b.stock?.[a.id]||0)+(b.cargo?.[a.id]||0)
export const seat = (m,a,wanted=-1) => {
  const r=a.stats.rack-1
  const candidates=Array.from({length:m.width[r]},(_,i)=>r*8+i)
  return candidates.includes(wanted)?wanted:
    (candidates.find(i=>Math.abs(m.slots[i])===a.id)??candidates.find(i=>!m.slots[i]&&!m.base[i])??candidates.find(i=>!m.base[i])??candidates[0]??-1)
}
export function bank(s,v,b){
  const m=b.pages.instruments
  const all=s.products.articles.filter(capital)
  const local=all.filter(a=>carriers(a,m.hull))
  const installed=m.slots.map(k=>item(s,Math.abs(k))).filter(capital)
  const ammo=item(s,v.sysAmmo)
  const match=x=>fitsCharge(x,ammo)||!!ammo&&(ammo.branch==='orderAmmo'?x.stats.chargeType===ammo.flight.family:ammo.id===x.stats.fuelItem)
  const a=all.find(x=>x.id===v.product)||installed.find(match)||local.find(match)||all.find(match)||installed[0]||local[0]||all[0]
  const slot=seat(m,a,v.sysSlot)
  const restrict=field(v,'sysClass',local.includes(a)?'ready':'all')
  const kind=field(v,'sysKind','')
  const q=field(v,'sysSearch','').trim().toLocaleLowerCase()
  const group=restrict==='ready'?local:restrict==='fitted'?all.filter(x=>installed.includes(x)):restrict==='mine'?all.filter(x=>held(b,x)):all
  const list=group.filter(x=>(!kind||x.branch===kind)&&(kind!=='radialPulse'||ringMatches(v,x))&&(!q||[x.name,x.id,branches[x.branch],useText(x)].join(' ').toLocaleLowerCase().includes(q)))
  return {m,a:mountedPrism(a,m.pieces?.[slot]),slot,all,local,list,restrict,kind,installed:Math.abs(m.slots[slot])===a.id}
}
function socket(s,m,i,slot){
  const id=m.slots[i],legacy=m.base[i]&127,unit=mountedPrism(item(s,Math.abs(id)),m.pieces?.[i]),part=s.catalog.hardware[legacy]
  const run=at(s,i),off=id<0||m.base[i]>=128,label=labelOf(i)+' · '+(unit?.name||(legacy?part?.name:'空槽'))
  const cls=(unit?.piece?' ps-seat':'')+(i===slot?' selected':'')+(off?' dark':'')+(run?' lit':'')+(!legacy&&!unit?' free':'')
  const state=off?'离线':run?phase(run)+' '+clockText(run.delay||run.left||run.cool):''
  const art=unit?plate(unit,'',false):legacy?tile(legacy):icon('plus',13)
  const title=label+'　'+hotkey(i)+(state?' · '+state:'')
  const cmd=legacy?'base':unit&&!capital(unit)?unit.group==='electronic'?'electronic':'survey':'socket'
  return `<button type="button" class="ss-seat${cls}" data-key="mount-${i}-${id}-${legacy}" data-do="ct" data-cmd="socket" data-meta="${esc(JSON.stringify({i,cmd,product:unit?.id||0}))}" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${i===slot}" style="--progress:${duration(run,unit,m.hull)*100}%">${art}<span>${i%8+1}</span>${off?'<i>停</i>':''}</button>`
}
function fitDelta(s,m,a,slot,b) {
  const prior=m.slots[slot]>0?mountedPrism(item(s,m.slots[slot]),m.pieces?.[slot]):null
  const old=instrumentUse(s,m.hull,prior,b.ranks)
  const next=instrumentUse(s,m.hull,a,b.ranks)
  return k=>{
    const save=Math.max(.1,1-.01*(s.brief?.mind?.[k==='cpu'?'cpuSave':'gridSave']||0))
    return ((next[k]||0)-(old[k]||0))*save
  }
}
export function counterInstall(s,m,a,slot,b) {
  if(slot<0||!['stabilizer','nullifier','bombBay','defenseBay','sphereBay'].includes(a.role))return {}
  const occupied=m.slots.findIndex((id,i)=>i!==slot&&id&&item(s,Math.abs(id))?.role===a.role)
  if(occupied>=0)return {physical:'同系列限装 1 件。请先卸下或替换'+labelOf(occupied)+'的设备'}
  const delta=fitDelta(s,m,a,slot,b)
  const cpu=m.usedCPU+delta('cpu')-m.cpu
  const power=m.usedPG+delta('mw')-m.pg
  if(cpu>.005)return {electrical:'上线还需 '+dots(cpu,2)+' tf CPU'}
  if(power>.005)return {electrical:'上线还需 '+dots(power,2)+' MW 电网'}
  return {}
}
function bars(s,m,a,slot,installed,b){
  const inc=(installed&&m.slots[slot]>0)||slot<0||m.base[slot]||!carriers(a,m.hull)?null:fitDelta(s,m,a,slot,b)
  const bar=(name,k,total,n)=>{
    const delta=inc?inc(k):0
    const warn=n+delta>total
    const diff=delta?' <em>'+((delta>0?'+':'')+dots(delta))+'</em>':''
    return `<div class="ss-balance${warn?' ss-low':''}">${pair(name,dots(n)+diff+' / '+dots(total))}${meter(pct(n+delta,total),warn?'ct-gold':'')}</div>`
  }
  return bar('CPU · tf','cpu',m.cpu,m.usedCPU)+bar('电网 · MW','mw',m.pg,m.usedPG)
}
export function mounts(s,b,{m,slot,a,installed}){
  const r=readings(s)
  const banks=m.width.map((n,k)=>{
    const cells=Array.from({length:n},(_,x)=>socket(s,m,k*8+x,slot))
    const used=cells.reduce((c,_,i)=>c+ +(!!(m.slots[k*8+i]||m.base[k*8+i])),0)
    return `<section>${title(slots[k],used+' / '+n)}<div class="ss-rack">${cells.join('')||'<small>无槽位</small>'}</div></section>`
  }).join('')
  const spec=bars(s,m,a,slot,installed,b)
  const f=s.catalog.frames[m.hull]
  const mounts=f?(f.turrets?pair('炮塔挂点',num(m.turrets||0)+' / '+num(f.turrets)):'')+
    (f.launchers?pair('发射器挂点',num(m.launchers||0)+' / '+num(f.launchers)):''):''
  const signals=r?pair('锁定通道',num(r.channels)+' · '+dots(r.reach)+' km')+pair('扫描分辨率',num(r.resolution)+' mm')+pair('指挥脉冲上限',num(r.links)):''
  const site=s.self.citadel?'城塞私人仓库':b.docked?'本站机库':b.service?.title||'需要附近维护舱'
  return `<aside class="ss-side ss-fittings" data-key="layout-${m.hull}">${banks}<section>${title('装配资源',m.fitted?'已启用':'待启用')}${spec}${mounts}${signals}</section>
    <section>${pair('装配地点',esc(site))}${pads(fit(m),jump('electronic','电子战',{},'small'),jump('survey','勘探',{signalPane:'gear'},'small'))}</section></aside>`
}
export function catalogue(s,v,b,{a,m,list,restrict,kind,local}){
  const filter=option(v,'sysClass',[['ready','适配本舰 · '+local.length],['fitted','本舰已装'],['mine','库存与货舱'],['all','全部舰型']],restrict,'舰型筛选')
  const group=option(v,'sysKind',{'':'所有用途',...branches},kind,'设备用途')
  const rows=list.map(x=>{
    const n=held(b,x),idx=m.slots.findIndex(k=>Math.abs(k)===x.id)
    const status=idx>=0?labelOf(idx):!carriers(x,m.hull)?'不适配':!skilled(b,x)?'待训练':n?'持有 '+num(n):credit(x.price)
    const tone=idx>=0?'ct-good':!carriers(x,m.hull)||!skilled(b,x)?'ct-gold':''
    return tab('device',plate(x)+`<span><b>${esc(x.name)}</b><small>${ring(x)?ringCard(x):slots[x.stats.rack-1]+' · '+branches[x.branch]}<em class="${tone}">${status}</em></small></span>`,{product:x.id},'ss-entry'+(x===a?' selected':''))
  }).join('')
  return `<aside class="ss-catalog"><div>${title('设备目录',num(list.length)+' 款')}${input(v,'sysSearch','','搜索设备或用途','type="search" maxlength="48"')}<div class="ss-filter">${filter}${group}</div>${kind==='radialPulse'?ringFilter(v):''}</div>
    <div class="ss-scroll" data-key="catalog-${esc(restrict)}-${esc(kind)}">${rows||empty('没有符合条件的设备','tune','切换到全部舰型，或更改用途。')}</div></aside>`
}


function fitting(s,v,b,{m,a,slot,installed}){
  const ticket=s.self.citadel||0
  const canBuy=b.docked&&!ticket&&!a.field
  const rack=slots[a.stats.rack-1], skillOK=skilled(b,a)
  const conflict=slot>=0&&(m.base[slot]&127)
  const limits=counterInstall(s,m,a,slot,b)
  // The private sensor feed can arrive before the next character sheet.
  // Use the same slot receipt as the ammunition controls for dismantling.
  const oldUnit = item(s,Math.abs(m.slots[slot] || 0))
  const reading = readUnit(s,slot)
  const ready = reading?.gun && reading.unit===oldUnit?.id && readings(s)?.revision===m.revision
  const wear=reading?.ring?.wear||s.brief?.career?.equipment?.wear?.[m.hull]?.[slot]||0
  const loaded = wear?'请先在舰船装配中维修热损伤':!chamberDevice(oldUnit)?'':!ready?'请等待弹仓同步':reading.gun.units?generator(oldUnit)?'请先卸下聚焦脚本':'请先清空弹仓':''
  const why=!m.fitted?'请先在常规装配启用槽位':!carriers(a,m.hull)?'当前舰型无法使用此设备':slot<0?'当前舰船没有'+rack:
    conflict?'请在常规装配中先卸下'+esc(s.catalog.hardware[conflict].name):
    !installed&&m.pieces?.[slot]?.serial?'请先按序号卸下重构设备':
    !installed&&limits.physical?limits.physical:
    !installed&&loaded?loaded:
    b.docked?'':b.service?esc(b.service.blocked||''):'请停靠或靠近授权的维护舱至 2,500 m 内'
  const toggle=m.slots[slot]>0
  const mode=b.stock?.[a.id]&&b.docked?'vault':b.cargo?.[a.id]?'cargo':canBuy?'buy':null
  const loc=slot<0?rack:labelOf(slot)
  const action=(caption,act,cls='',blocked='',src)=>quote(caption,act,{slot,ticket,mode:src},a.id,cls,why||blocked)
  const enough=skillOK?(limits.electrical||''):'技能不足，暂时只可离线安装'
  const installedUI=()=>{
    if(b.docked || b.service) return pads(
      action(toggle?'设为离线':'上线',toggle?'rackOff':'rackOn',toggle?'small':'small primary',toggle?'':wear>=100?'先维修热损伤':enough),
      a.piece?quote(b.docked?'卸入机库':'卸入货舱','prismRemove',{slot,ticket,profile:a.piece.serial,profileRevision:m.revision,mode:b.docked?'vault':'cargo'},a.id,'small',why||loaded):action(b.docked?'卸入机库':'卸入货舱','rackLeave','small',loaded),learn(a.id,'市场','small'))
    return pads(learn(a.id,'市场','small'),tab('pan','现场维护',{to:'bay'},'small'))
  }
  const installUI=()=>{
    const operation=m.slots[slot]?'替换':'安装'
    const choices=[]
    if(b.docked&&b.stock?.[a.id])choices.push(action('机库'+operation,'rackMount','small primary',enough,'vault'))
    if(b.cargo?.[a.id])choices.push(action('货舱'+operation,'rackMount','small'+(mode==='cargo'?' primary':''),enough,'cargo'))
    if(canBuy)choices.push(action('购入并'+operation,'rackMount','small'+(mode==='buy'?' primary':''),enough,'buy'))
    if(mode)choices.push(action(mode==='buy'?'购入并离线安装':'离线安装','rackDark','small','',mode))
    choices.push(learn(a.id,'市场',mode?'small':'small primary'))
    if(why&&!carriers(a,m.hull))choices.push(go('ship','适配舰型',{tab:'fleet',item:a.flight.ships[0]},'small'))
    else if(why&&conflict)choices.push(fit(m))
    return pads(...choices)
  }
  const shortage=!mode&&!installed?(ticket?'私人仓库和货舱中无此设备，需先运入。':'请先将此设备装入货舱。'):''
  const existing=m.slots[slot]&&!installed?item(s,Math.abs(m.slots[slot]))?.name:''
  const info=existing?'将卸下 '+esc(existing):installed?(toggle?'已上线':'已离线'):'可用 '+num(held(b,a))+' · '+credit(a.price)
  return `<section class="ss-fit">${title(loc,info)}${wear?pair('热损伤',wear+'%','ct-gold')+pads(go('ship','前往维修',{tab:'outfit',item:m.hull},'small')):''}${installed?installedUI():installUI()}${note(installed&&!b.docked&&!b.service?'':why||shortage||(!toggle||!installed?enough:''),'ct-gold')}</section>`
}
export function casting(s,v,b,k){
  const {m,a,slot,installed}=k
  const u=installed&&readUnit(s,slot)?.unit===a.id?readUnit(s,slot):null
  const r=at(s,slot),spec=a.stats
  const shield=fieldSettings(a,m.hull)
  const timing=ring(a)?[['周期',dots((u?.ring?.cycle||spec.cycleMS)/1000,3)+' s'],['能耗',dots(spec.drawGJ)+' GJ']]:[[shield?'生效':'周期',sec(u?.steps??shield?.steps??spec.cycleMS/200)],['能耗',num(u?.draw??spec.drawGJ??0)+' GJ']]
  if(u?.delay)timing.push(['预热',sec(u.delay)])
  if(u?.cool||spec.recastMS)timing.push(['冷却',sec(u?.cool||shield?.cool||spec.recastMS/200)])
  if(u?.reach||spec.reachM)timing.push(['范围',reach(u?.reach||spec.reachM)])
  if(u?.loss||spec.lossM)timing.push(['失准',reach(u?.loss||spec.lossM)])
  if(u?.gain){
    const unit=a.role==='powerRelay'?' GJ':' HP'
    timing.push(['标称单轮',num(u.gain)+unit],['标称每秒',dots(u.gain*5/u.steps,1)+unit])
  }
  if(u?.riders)timing.push(['常规舰',num(u.riders)+' 艘'],['旗舰',num(u.capitals||0)+' 艘'])
  if(u?.buff)timing.push(['效果',sec(u.buff)])
  const caps=Array.from(new Set(a.flight.ships.map(id=>s.catalog.hulls[id]?.family).filter(Boolean)))
  const head=installed?(m.slots[slot]>0?phase(r):'离线'):carriers(a,m.hull)?'适配本舰':'其他舰型'
  const mount=`<div class="ss-scope">
    <div class="ct-casting" data-key="mount-${a.id}" data-casting="1" data-inspect="1" data-model="-1" data-equipment="${10000+a.art}" data-explode="${Number(!!v.explode)}" data-reset="${v.sysReset||0}" data-role="" data-solo="0" data-persist aria-label="${esc(a.name)} 三维检视">${plate(a,'',false)}</div>
    <div class="ss-cross"></div><small>${branches[a.branch]}　/　${a.id}</small>
    ${pads(modify(v.explode?'合拢':'拆解',{explode:!v.explode},'small'),modify('复位',{sysReset:(v.sysReset||0)+1},'small'))}</div>`
  const values=highlights(a,m.hull)
  const cost=instrumentUse(s,m.hull,a,b.ranks)
  const base=[slots[spec.rack-1],dots(cost.cpu)+' tf',dots(cost.mw)+' MW',cubic(a.volume)]
  const d=readings(s)
  const plot=tube(a)?releasePlot(s,a,u&&d?.revision===m.revision?u:null,b.ranks,m.hull):generator(a)||coil(a)?fieldChart(s,a,u&&d?.revision===m.revision?u:null,b.ranks):ring(a)?ringPlot(a,u&&d?.revision===m.revision?u:null):a.role==='sphereBay'?probePlot(s,a,u&&d.revision===m.revision?u.gun:null):u?.gun&&d.revision===m.revision?shotPlot(a,u.gun,d.target&&d.target===s.selected):''
  return `<article class="ss-cast" data-key="details-${a.id}">
    <header><h3>${esc(a.name)}</h3><span class="${installed&&m.slots[slot]>0?'ct-good':''}">${head}</span></header>${mount}
    <div class="ss-bill">${base.join('<i></i>')}</div>
    ${fitting(s,v,b,k)}${a.piece?modify('核对重构属性　#'+a.piece.serial,{sysTab:'prism',psMode:'vault',psId:a.piece.serial,request:true},'small ps-link'):ring(a)&&s.products.articles.some(x=>x.pattern?.accepted.includes(a.id))?modify('查看适配的重构剂',{sysTab:'prism',psMode:'make',psBase:a.id,psOnly:a.id,psDose:0,request:true},'small ps-link'):''}${plot}
    <div class="ss-spec">
      <p>${esc(useText(a,u))}</p>
      <div class="ss-stats">${timing.map(([name,value])=>pair(name,value)).join('')}</div>
      <div class="ss-features">${values.map(x=>'<span>'+esc(x)+'</span>').join('')}</div>
      ${title('技能要求',shield?.enhanced?'已计入折线舰体加成':u?'已计入技能与舰体加成':'基础参数')}${preflight(s,b,a)}
      <p><small>适用舰型　${esc(caps.join(' / '))}</small></p>
    </div></article>`
}
export function rackAction(op,x,c){
  const {s,v,refresh}=c
  const b=v.board,k=bank(s,v,b),m=k.m
  if(op==='socket'){
    if(x.cmd==='base')return c.open('ship',{tab:'outfit',item:m.hull})
    if(x.cmd==='survey'||x.cmd==='electronic') return c.open(x.cmd==='survey'?'scan':'ship',{tab:x.cmd==='survey'?'signal':'radio',signalPane:'gear',product:x.product,kitSlot:x.i})
    const fit=a=>a.stats.rack===1+(x.i>>3)
    const pick=x.product||(fit(k.a)?k.a:k.local.find(fit)||k.all.find(fit))?.id
    if(!pick)return c.open('ship',{tab:'outfit',item:m.hull})
    v.sysSlot=x.i
    v.product=pick
    v.sysMode=x.product&&(!b.docked||chamberDevice(item(s,x.product)))?'control':'browse'
    if(x.product&&!k.list.some(a=>a.id===pick))Object.assign(v.fields??={}, {sysKind:'',sysSearch:'',sysClass:'ready'})
  }else if(op==='device'){
    const a=item(s,x.product)
    v.product=x.product
    v.sysSlot=seat(m,a,m.slots[v.sysSlot]||m.base[v.sysSlot]?-1:v.sysSlot)
  }else return
  v.explode=false
  refresh()
}
