import { esc, field, option, number, qty, num, dots, credit, tab, pair, title, note, pads, meter, jump, learn, item, names, quote } from './chartkit.js'
import {tube,guard,dropTip} from './dropdata.js'
import { generator,coil,fieldActions,fieldConfirm } from './limiter.js'
import { ring,ringCaution,scopeCheck,ringActions,ringMeter } from './projectors.js'
import { relayPlate } from './claimline.js'
import { labelOf, hotkey } from './fitdata.js'
import { plate } from './batchcard.js'
import { headCharges, bridge, heavy, assist, aimed, needLock, riskText, permits, readings, fleetData, readUnit, at, phase, clockText, remaining, duration, sec, point, cycle, stock } from './shipdevices.js'
import { battery, crystal, chamberDevice, probeDescription } from './gunstock.js'
import { magazine } from './magazine.js'
import { useText, effectList } from './systemroles.js'
import { glide, rangeLabel, tonnes } from './propulsion.js'
import { speedMetres } from './vectorhelm.js'

export const capacitor=(s,d)=>((s.self.energy||0)+(s.self.cellFraction||0))*(d?.capacity||0)/100
export function supplies(s,v,b,a,burn=1,k='rounds'){
  if(!a)return ''
  const d=readings(s),onShip=d?stock(d,a.id):b.cargo?.[a.id]||0
  const stored=b.stock?.[a.id]||0, ticket=s.self.citadel||0
  const unit=k==='pump'?'次':'轮',lens=a.branch==='drillGlass'||a.branch==='xlStock'||a.branch==='bombRound'||a.branch==='sphereRound'||a.branch==='focusScript'
  const budget=burn>0&&!lens&&(k!=='pump'||burn>1)
  const need=Math.max(0,burn-onShip)
  const units=Math.min(10000,Math.max(1,need||burn))
  const key=k+a.id,n=number(v,key,units,1,10000)
  const details=budget?pair('每'+unit+'消耗',num(burn)+' 件')+
    (need?pair('仍缺',num(need)+' 件','ct-gold'):pair('可用',num(Math.floor(onShip/burn))+' '+unit)):''
  const controls=()=>{
    const list=[
      qty(v,key,units,10000),
      !ticket&&!a.field?quote('采购','dealer',{count:n,price:a.price},a.id,'small'):'',
      quote('装船',ticket?'yardTake':'load',{count:n,ticket},a.id,'small primary',stored<n?'可用库存不足':''),
      quote('入库',ticket?'yardKeep':'store',{count:n,ticket},a.id,'small',(b.cargo?.[a.id]||0)<n?'随舰货舱库存不足':''),
    ]
    return pads(...list)+pair(ticket?'私人仓库':'本站机库',num(stored)+' 件')+
      (!ticket&&!a.field?pair('采购金额',credit(a.price*n)):'')+
      (burn>10000?note('单笔限 10,000 件，可分批装船。'):'')
  }
  return `<section class="ss-feed"><div class="ss-oil">${plate(a)}<div><b>${esc(a.name)}</b><small>随舰 ${num(onShip)} 件</small></div>${learn(a.id,'市场','small')}</div>${details}${b.docked?controls():''}</section>`
}
function dosage(s,v,a,u){
  if(a.branch!=='commandHead')return {id:0,html:''}
  const set=headCharges(s,a),key='charge'+a.id
  const preferred=set.find(x=>x.id===v.sysAmmo)||set.find(x=>stock(readings(s),x.id))||set[0]
  const x=set.find(y=>y.id===+field(v,key,0))||preferred
  if(!x)return {id:0,html:note('无匹配装药')}
  const html=option(v,key,set.map(y=>[y.id,y.name.split(' · ').at(-1)+'  × '+stock(readings(s),y.id)]),x.id,'脉冲装药')
  return {id:x.id,html:`<div class="ss-staging">${html}<small>${esc(effectList(x,u?.scale||1).join('　'))}</small></div>`}
}
export function routeControl(v,d){
  const list=d?.destinations?.routes||[]
  const link=list.find(x=>x.id===Number(field(v,'destination',0)))
  const html=list.length?option(v,'destination',[[0,'选择目的信标'],...list.map(r=>[r.id,r.place+' · '+r.name+'　'+dots(r.range)+' ly'+(r.reason?' · 不可用':'')])],0,'目的信标'):''
  const blocked=!d?'读取信标中':!list.length?'尚未发现可访问的信标':!link?'请选择目的信标':link.reason||''
  return {link,blocked,html:html+(link?pair(esc(link.place),dots(link.range)+' ly'):'')+(blocked?note(esc(blocked),'ct-gold'):'')}
}
function entities(s){
  const tracks=s.self.sensors?.tracks||[]
  return s.entities.filter(e=>e.id!==s.id&&!e.docked&&e.action!=='cross'&&e.id&&e.name).map(e=>{
    const t=tracks.find(t=>t?.id===e.id)
    return [e.id,(t?t.waiting?'等待 · ':t.left?'锁定中 · ':'已锁定 · ':'')+e.name+'　'+dots(e.distance,1)+' km']
  })
}
function direction(s,v,a,d,u){
  const focus=generator(a)&&!!u?.focus?.charge
  const must=focus||needLock(a)||a.role==='sweep'||a.branch==='remotePulse'
  const effect=heavy(a)&&a.role!=='daystar'||a.role==='leapField'
  const guide=focus||aimed(a)
  const tracks=s.self.sensors?.tracks||[]
  const list=guide?entities(s):[]
  const nameKey=guide&&list.some(([id])=>id===s.selected)?s.selected:''
  const target=guide&&(must||field(v,'beamFrom','target')==='target')?nameKey:''
  const entity=s.entities.find(e=>e.id===target)
  const t=tracks.find(t=>t?.id===target),require=focus||needLock(a)
  const lockOK=!!t&&!t.left&&!t.waiting&&d?.locked&&d?.target===target
  const aim=target&&d?.target===target
  const risk=aim&&assist(a)?d.aid:aim&&(focus||a.role==='daystar'||battery(a))?d.strike:''
  const mode=risk||effect&&field(v,'zoneRisk','')||''
  let html='',why='',end=''
  if(guide){
    if(!must)html+=option(v,'beamFrom',[['target','以目标为方向参照'],['nose','沿舰首方向']],'target','瞄准方式')
    if(must||field(v,'beamFrom','target')==='target'){
      html+=option({fields:{aimSystem:nameKey}},'aimSystem',[['','选择当前航区的目标'],...list],nameKey,'目标')
      if(!target)why='请选择目标'
      else if(!aim)why='等待服务器核对目标'
      if(require&&target){
        html+=pads(tab('link',t?'解除锁定':'锁定目标',{id:target,unlock:!!t},'small'),`<small>${lockOK?'已锁定':t?.waiting?'等待进入锁定距离':t?.left?'剩余 '+sec(t.left):'需要稳定锁定'}</small>`)
        if(!lockOK)why=why||'完成锁定后可启动'
      }
      if(battery(a) && aim && u?.siege){
        const x=u.siege
        if(x.banner)html+=pair('驻防军团',esc(x.banner))
        if(x.left&&lockOK)html+=pair(x.layer+'剩余',num(x.left))
        html+=pair('每秒承伤上限',num(x.rate))+note('所有攻击共享上限。进入强化后无法继续打击。')
      }
      if(a.role==='sweep'){
        const other=list.filter(([id])=>id!==target)
        end=other.find(([id])=>id===field(v,'sweepEnd',''))?.[0]||''
        html+=option(v,'sweepEnd',[['','选择扫掠终点'],...other],end,'扫掠终点')
        if(!end)why=why||'请选择不同的扫掠终点'
      }
    }
  }
  if(effect){
    html+=option(v,'zoneRisk',[['','仅作用于合法目标'],['suspect','允许触发嫌疑'],['criminal','允许触发刑事追缉']],'','交战许可')
  }else if(risk)html+=note(riskText(risk),'ct-gold')
  if(mode&&!permits(s,mode))why=mode==='blocked'?'目标受保护或不接受支援':'当前安全等级禁止此行为'
  const second=s.entities.find(e=>e.id===end)
  const text=(entity?entity.name:guide?'沿舰首方向':'')+(second?' → '+second.name:'')
  return {why,html:html?'<section class="ss-staging">'+html+'</section>':'',data:{target,mode,note:end},text}
}
function aidPreview(a,u,d,aim) {
  if(!u?.service||u.unit!==a.id||assist(a)&&d?.target!==aim.data.target)return ''
  const energy=a.role==='powerRelay'
  const remote=assist(a)
  const {coverage,delivered,applied}=u.service
  const unit=energy?' GJ':' HP'
  if(!coverage)return note('当前距离超出后勤设备作用范围','ct-gold')
  const stage=energy?'预计传输':remote?'预计修复':'预计恢复'
  const now=energy?'受援舰最多充至满电。':
    (['bulkPlate','armorRelay','hullRelay'].includes(a.role)?'周期结束':'周期开始')+'时结算，按届时的实际缺口修复。'
  return `<div class="ht-aid">
    <div><span>${stage}</span><strong>${num(applied)}${unit}</strong></div>
    ${remote?pair('距离系数',dots(coverage*100,1)+'%'):''}
    ${!energy?pair('舰体换算后上限',num(delivered)+unit):''}
    <small>${now}</small></div>`
}
export function plan(s,v,k,pulse,heated=false){
  const {a,slot,installed}=k
  const d=readings(s),u=installed?readUnit(s,slot):null,r=at(s,slot)
  const dose=dosage(s,v,a,u)
  const fuel=dose.id||u?.fuel||a.stats.fuelItem
  const burn=u?.count||a.stats.fuelCount||+(!!dose.id)
  const need=u?.ring?.cost??u?.draw??a.stats.drawGJ??0
  const course=bridge(a)?routeControl(v,fleetData(s)):null
  const aim=direction(s,v,a,d,u)
  const gun=chamberDevice(a)
  const out=gun&&a.role==='tideGun'&&u?.gun?.target?.range>u?.gun?.reach
  const far=generator(a)&&u?.focus?.charge&&s.entities.find(e=>e.id===aim.data.target)?.distance*1000>u.reach+1
  const missing=far?'目标超出聚焦范围':gun&&!generator(a)&&!u?.gun?.units?'请先装填弹药':out?'目标已离开递增炮最佳射程':''
  const why=!installed?'请先安装设备':s.self.docked?'请离港后启用':!u||u.unit!==a.id||d.revision!==k.m.revision?'正在同步装配':
    u.block||(ring(a)&&!u.ring?'正在读取高槽状态':heated&&!(u.ring?.hot||u.focus?.allowed)?'超载需要热力学 I':'')||course?.blocked||missing||aim.why||(need>capacitor(s,d)+1e-6?'电容不足':burn&&stock(d,fuel)<burn?'随舰燃料或装药不足':'')
  const args=cycle(s,slot,a,{...aim.data,charge:gun?u?.gun?.id:dose.id,trade:course?.link?.id||0,pulse})
  if(ring(a)){
    args.mode='radial'
    args.note=heated?'hot':''
    aim.text=(heated?'超载 · ':'普通 · ')+dots(((heated?u?.ring?.fast:u?.ring?.cycle)||a.stats.cycleMS)/1000,3)+' 秒'
  }
  if(generator(a))args.note=heated?'hot':''
  if(generator(a)||tube(a)||a.role==='sphereBay')args.price=u?.gun?.units||0
  if(a.role==='mandate'&&u?.link?.intent)args.note=u.link.intent
  const warn=generator(a)||coil(a)||heavy(a)||bridge(a)||['furnace','commandHead','foldKit','realmField','mandate'].includes(a.branch)||args.mode||pulse===2
  const summary=[labelOf(slot),aim.text,course?.link?.place,pulse===2?'自动重复，直至停止或补给不足':'单次运行'].filter(Boolean).join(' · ')
  const packet=gun&&item(s,args.charge)
  const bill=[packet&&!generator(a)&&!crystal(packet)?packet.name+' × 1':'',need?dots(need)+' GJ':'',burn?item(s,fuel)?.name+' × '+num(burn):''].filter(Boolean).join('、')
  const posture=a.role==='mandate'?u?.link?.intent||'':''
  const side=battery(a)&&u?.siege?
    (u.siege.banner||'驻港设施')+' · '+u.siege.layer+'剩余 '+num(u.siege.left)+'，所有攻击共用每秒 '+num(u.siege.rate)+' 点上限。':
    posture.startsWith('guard-')?'本盟防守，收复指挥权。':posture.startsWith('attack-')?'以进攻方接入。即使是友军，外盟接入也会削弱守方。':''
  const body=[side,summary+(bill?'。每轮消耗 '+bill:'')+'。',generator(a)||coil(a)?fieldConfirm(a,u,heated):useText(a,u),ring(a)?ringCaution(a,u?.ring,heated):args.mode?riskText(args.mode)+'，可能引来执法舰队或其他驾驶员的攻击。':''].join(' ')
  return {a,slot,u,r,d,why,args,warn,body,aim,course,dose,fuel,burn}
}


function running(s,a,r){
  const head=r.target?s.entities.find(e=>e.id===r.target)?.name:''
  return `<section class="ss-onair">${title(phase(r),clockText(remaining(r)))}${meter(duration(r,a,s.self.class)*100,r.cold?'ct-gold':'')}
  ${head?pair('目标',esc(head)):''}${r.charge?pair('装药',names(s,r.charge)):''}
  ${r.cool&&r.left&&!r.cold?pair('结束后冷却',sec(r.cool)):''}
  ${r.repeat?tab('fire','本轮后停止',{pulse:3,id:r.id,slot:r.slot,key:r.key},'primary'):note(r.cold?'正在恢复，当前无法再次启动。':r.left?'本轮不可提前中止。':'正在冷却。')}</section>`
}
export function effects(s){
  const x=s.self.systems
  if(!x)return ''
  const caps=[['snare','长矛干扰'],['anchor','舰体固定'],['arrest','微跳扰频'],['exhaust','跳跃受限']]
  const blocks=caps.filter(([k])=>x[k]).map(([k,text])=>pair(text,clockText(x[k]),'ct-gold')).join('')
  const boosts=(x.buffs||[]).map(f=>{
    const b=item(s,f.id)
    return `<div>${pair(esc(b?.name||'作战加成'),clockText(f.left))}<small>${esc(effectList(b,f.scale).join(' · '))}</small></div>`
  }).join('')
  return blocks||boosts?`<section class="ss-perks">${title('当前效果') }${blocks}${boosts}</section>`:''
}
export function control(s,v,b,k){
  const {m,a,slot,installed}=k
  const {u,r,why,aim,course,dose,fuel,burn}=plan(s,v,k,1)
  const run=r?.id===a.id&&installed?r:null
  const step=(pulse,text,cls,heated=false)=>tab('fire',text,{pulse,id:a.id,slot,revision:m.revision,
    ...(generator(a)?{heated,target:aim.data.target,charge:u?.gun?.id||0,price:u?.gun?.units||0,mode:aim.data.mode}:ring(a)?{heated,scope:scopeCheck(u?.ring)}:tube(a)||a.role==='sphereBay'?{charge:u?.gun?.id||0,price:u?.gun?.units||0}:a.role==='daystar'?{target:aim.data.target,mode:aim.data.mode}:a.role==='mandate'?{target:aim.data.target,intent:u?.link?.intent||''}:battery(a)?{target:aim.data.target,charge:u?.gun?.id||0,mode:aim.data.mode,banner:u?.siege?.banner||''}: {})},cls,why)
  const mag=chamberDevice(a)?magazine(s,v,b,k):null
  const ops=()=>{
    if(!installed)return note('选择空槽安装，或从左侧点选已装配的设备。')
    if(s.self.docked)return note('停靠期间可以备货和装配，离港后才可启动。')
    if(generator(a))return fieldActions(s,a,u,aim,why,step)
    if(ring(a))return ringActions(u?.ring,why,step)
    if(tube(a))return note(esc(dropTip(item(s,u?.gun?.id)||a)))+note(guard(a)?'空扫也会重启，不消耗导弹':'沿当前舰首方向发射 · 波及本舰和友军','ct-gold')+pads(step(1,guard(a)?'搜索并拦截':'投放炸弹','primary'))+note(esc(why),'ct-gold')
    if(a.role==='sphereBay')return note(esc(probeDescription(item(s,u?.gun?.id))))+note('原地发射 · 本舰与友军也受影响','ct-gold')+pads(step(1,'发射探针','primary'))+note(esc(why),'ct-gold')
    if(a.role==='mandate')return `${aim.html}${pads(step(2,u?.link?.intent?.startsWith('attack-')?'校准并进攻':u?.link?.intent?'校准并防守':'校准并连续接管','primary'))}${note(esc(why),'ct-gold')}`
    return `${aim.html}${course?.html||''}${pads(step(1,mag?'单次开火':'启动一轮','primary'),u?.canRepeat?step(2,mag?'连续射击':'连续运行',''): '')}${note(esc(why),'ct-gold')}`
  }
  const links=[]
  if(bridge(a))links.push(tab('pan','舰队通道',{to:'team'},'small'))
  if(a.role==='cloneLine')links.push(tab('pan','克隆舱管理',{to:'bay'},'small'))
  if(a.role==='core'||a.branch==='millHead')links.push(tab('pan','压缩作业',{to:'industry'},'small'))
  if(a.branch==='commandHead')links.push(jump('holds','专用舱',{},'small'))
  const supply=run?.charge||fuel
  const target=s.entities.find(e=>e.id===(run?.target||aim.data.target))
  const signal=a.role==='mandate'?relayPlate(s,target?.chain,run):''
  return `<aside class="ss-side ss-control" data-key="ops-${slot}-${a.id}">
    <section>${title('设备操作',installed?labelOf(slot)+' · '+hotkey(slot):'未装配')}${signal}${mag?.head||''}${!run?dose.html:''}${run?running(s,a,run):ops()}
    ${!s.self.docked?aidPreview(a,u,readings(s),aim):''}${links.length?pads(...links):''}</section>${ring(a)&&installed?ringMeter(u?.ring):''}
    ${mag?mag.html+supplies(s,v,b,mag.round,mag.missing||mag.size,'ordnance'):supply?supplies(s,v,b,item(s,supply),burn):''}
    ${effects(s)}
    <section>${title('本舰系统',num(s.self.systems?.runs?.length||0)+' 个周期')}
    ${(s.self.systems?.runs||[]).map(l=>tab('socket',pair(hotkey(l.slot)+' · '+names(s,l.id),phase(l)+' '+clockText(remaining(l))),{cmd:'socket',i:l.slot,product:l.id},'ss-active')).join('')||'<small>所有设备均在待命。</small>'}</section>
    </aside>`
}
// While a pilot reads the confirmation, a capital can still accelerate.
// Sample real motion at the panel's normal polling interval. No steering,
// cost or server command is derived from this optional preview.
function confirmCycle(s,p,confirm,launch,submit) {
  const scale=p.a.flight?.flags?.siegeMassMultiplier
  if (!(scale>1) || !(p.u?.steps>0) || !s.brief?.stats?.drive) {
    return confirm('启动 '+p.a.name,p.body,launch,submit)
  }
  const card=document.createElement('section')
  card.className='ss-inertial'
  card.innerHTML=`<p></p>
    <dl><dt>推进锁定</dt><dd>本轮 ${p.u.steps/5} 秒</dd>
    <dt>运行质量 ×${scale}</dt><dd></dd>
    <dt>当前航速</dt><dd></dd>
    <dt>预计滑行</dt><dd></dd></dl>
    <small>按单轮、途中无碰撞估算，续燃会延长滑行。启动后按 Alt+A 查看实时停点。</small>`
  card.querySelector('p').textContent=p.body
  const [,mass,velocity,coast]=card.querySelectorAll('dd')
  function update(){
    const d=s.brief?.stats?.drive
    if (!d || !s.self || s.self.docked || s.self.helm?.ballast || p.u.unit!==p.a.id) {
      mass.textContent=velocity.textContent=coast.textContent='—'
      return
    }
    const hotMass=Math.round(d.mass*scale)
    const speed=speedMetres(s.self)
    const distance=glide({...d,hotMass},speed,(p.u.steps-1)/5).metres
    mass.textContent=tonnes(hotMass)
    velocity.textContent=speed.toFixed(2)+' m/s'
    coast.textContent=rangeLabel(distance)
  }
  update()
  return confirm('启动 '+p.a.name,card,launch,submit,update)
}

export function controlAction(op,x,c,k){
  const {s,v,toast,send,confirm}=c
  if(op==='link'){
    if(x.id===s.selected)send(x.unlock?'unlock':'lock',{target:x.id,...point(s)})
    return
  }
  if(op!=='fire')return
  const {a,slot}=k
  if(x.id!==a.id||x.slot!==slot||!k.installed)return toast('设备或槽位已变更，请重新确认',false)
  if(x.pulse===3){
    if(at(s,slot)?.key===x.key)send('systemCycle',cycle(s,slot,a,{pulse:3}))
    return
  }
  const p=plan(s,v,k,x.pulse,x.heated)
  if(p.why||p.r||p.args.ref!==x.revision)return toast(p.why||'设备状态已经改变',false)
  const matches=()=>a.role==='daystar'?(()=>{
    const next=plan(s,v,k,1)
    return !next.why&&!next.r&&s.selected===x.target&&p.args.target===x.target&&next.args.target===x.target&&
      next.args.mode===x.mode
  })():generator(a)?(()=>{
    const next=plan(s,v,k,x.pulse,x.heated)
    return !next.why&&!next.r&&next.args.charge===x.charge&&next.args.price===x.price&&next.args.target===x.target&&next.args.mode===x.mode&&(!x.charge||s.selected===x.target)
  })():ring(a)?x.scope===scopeCheck(readUnit(s,slot)?.ring)&&!readUnit(s,slot)?.block&&readUnit(s,slot)?.unit===a.id&&readUnit(s,slot).ring?.cost<=capacitor(s,readings(s))+1e-6:tube(a)||a.role==='sphereBay'?x.charge===readUnit(s,slot)?.gun?.id&&x.price===readUnit(s,slot)?.gun?.units&&!readUnit(s,slot)?.block:a.role==='mandate'?
    (x.target===s.selected&&p.args.target===x.target&&String(x.intent||'')===(p.args.note||'')&&String(x.intent||'')===(readUnit(s,slot)?.link?.intent||'')&&readings(s)?.target===x.target&&readings(s).locked&&
      s.self.sensors?.tracks?.some(t=>t.id===x.target&&!t.left&&!t.waiting)&&!readUnit(s,slot)?.block):!battery(a)||(x.target===s.selected&&p.args.target===x.target&&
    x.charge===readUnit(s,slot)?.gun?.id&&x.mode===(readings(s)?.strike||'')&&
    !readUnit(s,slot)?.block&&(readUnit(s,slot)?.siege?.banner||'')===x.banner&&
    readings(s)?.target===x.target&&readings(s).locked&&permits(s,x.mode))
  const launch=()=>{
    if(!matches())return toast(ring(a)?'波及范围、电容或安全许可已变化，请重新核对':a.role==='mandate'?'接管目标或锁定状态已改变，请重新核对':'弹药、目标或安全许可已改变，请重新核对',false)
    if(at(s,slot)||readings(s)?.revision!==p.args.ref)return toast('设备状态已经改变',false)
    const sent=send('systemCycle',p.args)
    v.lastSystems=0
    if(v.fields)delete v.fields.zoneRisk
    if(sent!==false&&battery(a)&&p.u?.siege)c.close?.()
  }
  if(p.warn)return confirmCycle(s,p,confirm,launch,generator(a)?(x.heated?'超载':'启动')+(x.pulse===2?'并重复':'一轮'):ring(a)?(x.heated?'确认超载':'确认释放')+(x.pulse===2?'并重复':'一次'):x.pulse===2?'开始循环':'确认启动')
  launch()
}
