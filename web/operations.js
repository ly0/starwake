import { tab, jump, go, icon, esc, num, credit, grade, remaining, stamp, empty, stars } from './chartkit.js'
import { dist } from './icons.js'
import { readRallies, takeRallies, actionRally, seekRally, rallyDesk } from './operationrally.js'
import { intelligence } from './operationintel.js'
import { region } from './operationregion.js'
import { portrait } from './ui.js'
import { action as batteryAction, resupply } from './resonators.js'
import { exitPath } from './signalroom.js'
import {
  operationPacket, sceneMarks, orderInSpace, fieldButton, impactRole, isService, taskTools,
  progressFraction, progressText, missionLock, debrief, salvageButton, fieldPin,
} from './operationflight.js'

const families = {
  alert:['信号清剿','battle','开放异常'],
  agent:['安保委托','tasks','代理人'],
  rescue:['协作救援','rescue','小队'],
  front:['星座入侵','fleet','共同战役'],
  beacon:['旗舰信标','beacon','远场分析'],
  rally:['舰队招募','fleet','公开集结'],
  nearby:['附近战况','map','星门五跳内'],
  survey:['深空探索','scan','已知信号'],
  journal:['行动记录','log','本驾驶员'],
}
const scenes = {
  sweep:'清剿', head:'斩首', relay:'破阵', duel:'截击', swarm:'蜂群', bastion:'攻坚', guard:'护航', charge:'输电',
  hack:'入侵', haul:'截货', mine:'采掘', recover:'回收', mother:'母舰战', research:'信标防卫',
  drives:'搜证', balance:'控能', inspect:'查验',
}
const expeditions = [
  ['死亡空间','rail','先从探针阵列扫描战斗信号，查阅舰船准入条件和密钥，再经加速轨道进入下一室。','survey','scan'],
  ['虫洞与未知星系','hole','解析两端通道，核对剩余质量和寿命。入洞后保存返程位置。','soundchart',''],
  ['深渊远征','breach','携带通行耗材，核对允许的舰型、天气与时限，连续通过三个区域并返回。','survey','abyss'],
  ['升级远征','flag','检查已触发的后续地点和失效时间，在期限内赶往目标星系。','survey','trail'],
  ['数据与遗迹','archive','装配分析器和探针发射器。定位信号、靠近容器并破解，货物会进入随舰货舱。','survey','scan'],
  ['残骸打捞','remnant','在作战后锁定残骸，用打捞器或无人机分离材料。先核对货权。','survey','recovery'],
  ['航路护航','convoy','沿港口航路保护民用船只，击退拦截舰。','tasks','convoy'],
  ['鲸灯搜救','rescue','响应搜救信号，带回遇险者并交给港内医疗队。','tasks','rescue'],
]
const travel = ['cross','slip','jump','spool','align']
const opStar = x => esc(stars[x]?.name || '未知航区')
const photo = n => 'media/operations/'+String(n).padStart(2,'0')+'.webp'
const stampOf = s => [s.id,s.scene.sector.id,s.scene.sector.orbit||0,s.self.class||0,!!s.self.docked].join('/')
const same = (s,b) => b && b.star===s.scene.sector.id && b.way===(s.scene.sector.orbit||0) && b.hull===(s.self?.class||0)
const active = (s,b) => same(s,b) && b.local && s.scene.rift?.objective?.id===b.local.id
const clock = (s,b) => s.now?.()||b.now
const gov = n => (n/100).toFixed(2)
const modeName = x => families[x]?.[0] || '行动'
const rangeText = n => n===0?'0 m':n+' km'
const approachRanges=[0,10,30]
function nav(view,b) {
  const ticket=b.journal.ticket?.id?b.journal.ticket:null
  const picked=b.rows.find(r=>r.id===+view.opPlan)
  const family=families[view.opFamily]?view.opFamily:picked?.family||b.local?.family||(ticket?'agent':'alert')
  const options=b.rows.filter(r=>r.family===family)
  const current=options.find(r=>r===picked) || options.find(r=>r.id===b.local?.plan) ||
    options.find(r=>r.id===ticket?.plan)||options.find(r=>!r.need)||options[0]
  return {ticket,family,current,options}
}
export function need(c) {
  const {v,s}=c
  if (!s.features?.operations || !s.self || !s.scene) return
  v.requested=performance.now()
  v.stamp=stampOf(s)
  if(v.opFamily==='rally')readRallies(c)
  c.send('operations',{mode:v.opFamily==='nearby'?'region':'list'})
}
export function poll(c) {
  const {v,s}=c
  const t=performance.now()
  if(v.rallyBusy&&t-v.rallyBusy>8000){v.rallyBusy=0;v.problem='未收到招募回执，请刷新名单'}
  if(v.opSending && t-v.opSending>8000) {v.opSending=0;v.problem='未收到回执，请核对行动记录'}
  if (!v.opSending && (v.stamp!==stampOf(s) || t-(v.requested||0)>(s.scene.rift?.objective?1650:4500))) need(c)
  c.refresh()
}
export function receive(c,m) {
  if (m.type==='rally') return takeRallies(c,m)
  if (m.type!=='operations') return
  const {s,v}=c
  if (!same(s,m)) return
  v.board=m
  if (m.done!=='list' && m.done!=='region') {
    v.opSending=0
    v.problem=m.message || ''
    if (['deploy','launch','link'].includes(m.done)) {c.close();return}
    if (['accept','cancel','return','cash'].includes(m.done)) {
      const text={accept:'委托已接受，离港后前往现场',cancel:'委托已结束',return:'委托已交付，款项已入账',cash:'战役忠诚点已到账'}[m.done]
      v.receipt={time:performance.now(),text}
    }
  }
  c.refresh()
  if (v.opConfirm && active(s,m)) {
    v.opConfirm=false
    const target=m.local.marks?.find(k=>k.act==='link')
    if (target) orderInSpace({opAction:'link',opTarget:target.id,opId:m.local.id},c)
  }
}
export function action(cmd,x,c,ev) {
  const {s,v}=c
  if (cmd.startsWith('rally'))return actionRally(cmd,x,c)
  if (cmd==='fieldAction') {
    // Opening a view can detach the original button. Keep the event in
    // this dialog so the global flight controls cannot toggle it twice.
    ev.stopPropagation()
    return orderInSpace(ev.target.closest('button').dataset,c)
  }
  if (cmd==='opTab'||cmd==='opPick') {
    v.opPlan=x.plan||0;v.opFamily=x.family;v.problem='';v.receipt=null
    v.opReading=cmd==='opPick'
    if (x.family==='rally'){v.rallyDraft=false;v.rallyChoose=false;readRallies(c)}
    if (x.family==='nearby'){
      v.opReport=false;v.opTrace=''
      need(c)
    }
    v.opConfirm=false
    c.refresh()
    return
  }
  if (cmd==='opSupply') {
    const need = s.self.docked && stampOf(s) === x.origin &&
      resupply(s).find(n => n.id === x.core && n.order === x.order && n.spec.pack === x.price)
    if (!need || s.self.credits < need.spec.pack) return c.refresh()
    return batteryAction('resonance', { core: need.id, mode: 'supply' }, c)
  }
  if (cmd==='opIntel'){v.opIntel=!v.opIntel;c.refresh();return}
  if (cmd==='opIndex'){v.opReading=false;c.refresh();return}
  if (cmd==='opRange'){v.opRange=x.distance;c.refresh();return}
  if (cmd==='opDock'){c.close();return c.act(s.catalog?.hulls[s.self.class||0]?.capital===2?'returnXL':'dock')}
  if (cmd==='opFlight'){c.close();return}
  if (cmd==='opLeave'){c.act('undock');return}
  if (cmd!=='operate') return
  const b=v.board
  if (!same(s,b)||v.opSending) {need(c);return}
  const mode=x.mode
  const {notice,submit,...args}=x
  const packet=operationPacket(s,mode,args)
  const run=()=>{
    if (v.opSending) return
    if (!same(s,b)) {v.problem='航区或舰船已变，请重选行动';need(c);return}
    if (mode==='deploy'||mode==='launch') c.route.interrupt()
    if (c.send('operations',packet)) {v.opSending=performance.now();c.refresh()}
  }
  if (notice) return c.confirm(mode==='cancel'?'结束委托':'部署分析信标',notice,run,submit)
  run()
}
function groups(s,b,family,ticket) {
  const fc=b.front
  const list=Object.entries(families).map(([key,[name,ico,hint]])=>{
    const rows=b.rows.filter(x=>x.family===key)
    if(key==='rally'&&!s.features?.rally)return ''
    const total=key==='rally'?(s.rally?.star===b.star?s.rally.records.length:'›'):key==='nearby'?(b.nearby?.match??'›'):key==='survey'?expeditions.length:key==='journal'?(b.journal.history||[]).filter(x=>x.id).length:rows.length
    const dot=key==='rally'&&s.rally?.records.some(x=>x.aboard)||key===b.local?.family||key==='agent'&&ticket||key==='front'&&fc.redeem
    return tab('opTab',`${icon(ico,18)}<span><b>${name}</b><small>${hint}</small></span><em>${dot?'●':total}</em>`,{family:key},'op-group '+(key===family?'on ':'')+(dot?'unread':''))
  }).join('')
  return `<aside class="op-rail"><div class="op-rail-title">行动类别</div>${list}
    <div class="op-rail-end">${go('wallet',icon('flag',14)+' 忠诚点商店',{tab:'loyalty'},'op-shop')}<span>Shift + Y</span></div></aside>`
}
function level(x){
  return `<span class="op-grade gr-${x.grade}" title="难度 ${grade[x.grade]}">${grade[x.grade]}</span>`
}
function state(s,b,r,ticket) {
  if (r.id===ticket?.plan) return ticket.complete?'待交付':ticket.failed?'任务失败':'已接受'
  if (r.id===b.local?.plan) return b.local.outcome?'已结束':'所在现场'
  if (r.ally) return '舰队协助'
  if (r.ref&&!r.need) return '正在进行'
  return r.need?'受限':r.family==='agent'?'可受理':'可参加'
}
function selection(s,b,g) {
  const {ticket,options,family,current}=g
  const all=options.map(r=>{
    const tag=state(s,b,r,ticket)
    return tab('opPick',`<img src="${photo(r.id)}" alt=""> <span><strong>${esc(r.name.split(' · ').at(-1))}</strong>
      <small>${level(r)} ${scenes[r.rule]} <em>·</em> ${r.team===1?'单人':r.team+' 人'}</small>
      <small class="op-payment ${r.premium?'bonus':''}">${credit(r.pay+(r.premium||0))}${r.premium?' · 加酬':''}</small></span><em class="${tag==='受限'?'off':r.ref||r.id===ticket?.plan?'active':''}">${tag}</em>`,
      {plan:r.id,family},'op-item '+(current===r?'on':''))
  }).join('')
  return `<section class="op-choice"><div class="op-choice-title"><b>${modeName(family)}</b><span>${options.length} 个地点</span></div>
    <div class="op-items" data-key="items-${family}">${all}</div>
    <div class="op-list-foot">${icon('info',14)}<span>${{alert:'开放现场，同一星系的驾驶员可加入',agent:'仅委托人和舰队可查看坐标',rescue:'支持火力、后勤、运输与采矿分工',front:'进度与星座内所有星系共享',beacon:'广播后，其他驾驶员可抵达现场'}[family]}</span></div>
    </section>`
}
function campaign(s,b,r) {
  const f=b.front, now=clock(s,b)
  const wait=f.complete?f.complete+3600-now:f.until?f.until-now:0
  const steps=['侦察','前锋','突击','指挥','母舰'].map((n,i)=>`<li class="${i<f.cleared?'done':i===f.cleared?'on':''}"><i></i>${n}</li>`).join('')
  const memberNames=f.members.map(n=>stars[n]?.name).filter(Boolean).join(' · ')
  return `<div class="op-front"><div><b title="${esc(memberNames)}">${esc(f.group)} · ${f.members.length} 个星系</b><span>${wait>0?(f.complete?'休整 ':'剩余 ')+remaining(wait):'首战后 24 小时'}</span></div>
    <ol>${steps}</ol><div><span>敌方控制率 <b>${f.influence}%</b></span><span>个人暂存 <b>${num(f.reserve)} LP</b></span></div>
    ${f.redeem?tab('operate','领取 '+num(f.redeem)+' LP',{mode:'cash',ref:f.redeem},'op-primary'):''}</div>`
}
function requirements(s,b,r,ticket) {
  const log=b.journal
  const now=clock(s,b)
  if (r.family==='front') return campaign(s,b,r)
  if (r.family==='agent') {
    const active=ticket?.plan===r.id
    const bonus=active&&ticket.bonus>now
    return `<div class="op-data-line"><span>守备队声望 <b>${gov(log.trust||0)}</b></span>
    <span>${r.required?'要求 '+gov(r.required):'不设声望门槛'}</span><span>${active?opStar(ticket.home||0)+' 受理':'港内受理'}</span></div>
    ${active&&!ticket.failed?`<div class="op-timebox">交付 ${remaining(ticket.due-now)} <b>${bonus?'时限奖励 +'+credit(Math.floor(r.pay/4))+'　'+remaining(ticket.bonus-now):'时限奖励已过期'}</b></div>`:''}`
  }
  if (r.family==='beacon') return `<div class="op-data-line op-keys"><span>可用密钥 <b>${b.charges} / 3</b></span><span>${b.noise>now?'干扰 '+remaining(b.noise-now):'信道可用'}</span><span>${r.ref?'已架设':b.price?'租用 '+credit(b.price):'货舱分析台 × 1'}</span></div>`
  if (r.rule==='drives') return '<div class="op-data-line"><span>高安星系</span><span>高槽打捞器或打捞无人机</span><span>6 份记录仪</span></div>'
  if (r.rule==='balance') return '<div class="op-data-line"><span>高安星系</span><span>反向放电 6 km</span><span>消耗 10% 电容 · 冷却 3 秒</span></div>'
  if (r.rule==='inspect') return '<div class="op-data-line"><span>高安星系</span><span>查验 10 km · 4 秒</span><span>消耗 4% 电容 · 单目标</span></div>'
  if (r.family==='rescue') return `<div class="op-data-line"><span>${['haul','recover'].includes(r.rule)?'货舱预留 '+(r.rule==='haul'?'24':'8')+' m³':'应急通道 6 km'}</span><span>${r.rule==='mine'?'矿机或采矿无人机':r.rule==='hack'?'数据分析器可延长窗口':'维修与输电需要锁定'}</span></div>`
  return ''
}


function destination(s,b,v,r,ticket,live){
  const own=ticket?.plan===r.id
  if (live) return `<footer class="op-buttons">${tab('opFlight','返回飞行视图',{},'op-primary')}${tab('opDock','返港')}</footer>`
  const lease=r.family==='beacon'&&!r.ref
  const want=r.family==='agent'&&!r.ref&&!own
  const docked=s.self.docked
  const busy=v.opSending?'等待回执':travel.includes(s.self.action)?'航行中':''
  const distance=v.opRange||0
  const value=r.id
  const stop=own&&!ticket.complete?tab('operate',ticket.failed?'关闭失败记录':'放弃委托',
    {mode:'cancel',ref:ticket.id,value,price:1,...(!ticket.failed?{notice:'结束未完成的委托会降低曙光守备队声望，队友也将失去该地点。',submit:'放弃委托'}:{})},'op-cancel',busy):''
  let controls='', warning=''
  if (own&&ticket.failed) warning='委托已失败，关闭后可重新受理。'
  else if (own&&(ticket.home||0)!==b.star) {
    warning='委托登记在 '+opStar(ticket.home||0)
    controls=go('map','规划返程',{tab:'planner',item:ticket.home||0},'op-primary')
  } else if (own&&ticket.complete) controls=docked?
    tab('operate','交付委托',{mode:'return',ref:ticket.id,value},'op-primary',busy):
    tab('opDock','返港交付',{},'op-primary',busy)
  else if (r.need) {
    warning=esc(r.need)
    const home=exitPath(s)?.at(-1)
    if (r.family==='front'&&r.ref&&r.at!==b.star) controls=go('map','规划航线',{tab:'planner',item:r.at||0},'op-primary')
    else if (home!=null&&r.need.includes('学区')) controls=go('map','前往 '+opStar(home),{tab:'planner',item:home},'op-primary')
    else if (r.need.includes('低安')||r.need.includes('零安')) controls=go('map','查找星系',{tab:'planner'})
    else if (r.need.includes('声望')) controls=tab('opPick','查看 I 级',{family:'agent',plan:7})
    else if (r.need.includes('委托')&&ticket) controls=tab('opPick','当前委托',{family:'agent',plan:ticket.plan})
    else if (r.need.includes('舰')||r.need.includes('登舰')) controls=go('ship','舰船库',{tab:'fleet'})
  } else if (want) {
    controls=docked?tab('operate','接受安保委托',{mode:'accept',value},'op-primary',busy):
      tab('opDock','返港受理',{},'op-primary',busy)
  } else if (docked) {
    controls=tab('opLeave','离港',{},'op-primary',busy)
    warning='离港后可选择跃迁落点'
  } else {
    const opts={mode:lease?'deploy':'launch',ref:r.ref||0,value,rangeKm:distance}
    if(r.family==='front') opts.runId=b.front.id||0
    if(lease){
      opts.price=b.price
      opts.notice=(b.price?'租用分析台，立即支付 '+credit(b.price):'从随舰货舱消耗一座白沙远场分析台')+'。位置会公开，架设后不退还。抵达并锚定后可自行决定何时连接。'
      opts.submit='部署并跃迁'
    }
    const range=approachRanges.map(n=>tab('opRange',rangeText(n),{distance:n},n===distance?'on':'',busy)).join('')
    controls=`<div class="op-range" aria-label="跃迁落点">${range}</div>`+
      tab('operate',lease?'部署并跃迁':r.ref?'跃迁至现场':'跃迁至信号',opts,'op-primary',busy)
  }
  return `<footer class="op-buttons">${warning?`<span>${warning}</span>`:''}${stop}${controls}</footer>`
}
function controlDisplay(q,marks) {
  if (q.rule==='balance') return `<div class="op-indicators op-banks">${marks.filter(m=>m.role==='bank').map(m=>
    `<span class="${(m.step||0)<20?'ok':'running'}"><b>${esc(m.e.name)}　${m.step||0}%</b><i style="width:${m.step||0}%"></i></span>`).join('')}</div>`
  if (q.rule==='inspect') return `<div class="op-indicators op-lane">${marks.filter(m=>['cargo','clear','wanted'].includes(m.role)).map(m=>
    `<span class="${m.role==='clear'?'ok':m.role==='wanted'?'urgent':'running'}"><b>${esc(m.e.name.split(' ').at(-1))}　${impactRole(m.role)}</b><i style="width:${m.role==='cargo'?(m.step?100-5*m.step:0):100}%"></i></span>`).join('')}</div>`
  return ''
}
function fieldPanel(s,b,q){
  const marks=sceneMarks(s,q)
  const me=s.operationStatus?.id===q.id?s.operationStatus.personal:b.personal
  const points=me?.points||0
  const km=dist((b.local?.meters||0)/1000)
  const status=s.operationStatus?.id===q.id?s.operationStatus:b
  const flags=status.pending?esc(status.pending):'距中心 '+km+' · 符合结算条件'
  if(q.outcome) return `<div class="op-clear">${icon('flag',21)}<div>${esc(q.outcome)}${debrief(s,q)}</div>${salvageButton(s,q)}</div>`
  const render=m=>{
    const e=m.e
    const fix=missionLock(s,e.id), track=fix==='none'?'':fix==='ready'?'已锁定':'锁定中'
    const hp=e.maxHp?`${Math.round(100*(e.hp||0)/e.maxHp)}%`:''
    const status=m.role==='bank'?('功率 '+(m.step||0)+'%'):m.role==='cargo'?(m.step?'查验中':'受保护'):m.role==='clear'?'受保护':m.role==='relay'?(m.step||0)+'/3':m.role==='crate'||m.role==='ore'?m.units+' m³':e.immortal&&!isService(m)?'防护中':hp
    const who=fieldButton(q,m,'select',`<b>${impactRole(m.role)}</b><span>${esc(e.name)}</span><span>${dist(e.distance)}</span>`,'op-focus')
    return `<div class="op-contact ${m.id===s.selected?'tracked':''} ${isService(m)?'friendly':'hostile'}" data-key="entity-${esc(e.id)}">
       <div>${who}<small>${track} ${status}</small>${s.tactical?'':fieldButton(q,m,'view',icon('focus',13)+'查看','op-view')}</div><div class="op-tools">${taskTools(s,q,m)}</div></div>`
  }
  const services=marks.filter(isService),hostile=marks.filter(m=>!isService(m))
  const clock=s.scene.rift?.time
  return `<section class="op-local">
    <div class="op-live"><span>${esc(q.phase)}　${progressText(q)}</span><time>${remaining(clock/5)}</time></div>
    <i class="op-meter"><i style="width:${progressFraction(q)}%"></i></i>
    <div class="op-instruction">${esc(q.instruction)}</div>
    ${controlDisplay(q,marks)}
    <div class="op-credit-line"><span>${flags}</span><span>贡献 ${num(points)}　后勤 ${num(me?.logistics||0)}　作业 ${num(me?.duties||0)}</span></div>
    ${services.length?`<section class="op-mark-set">${services.map(render).join('')}</section>`:''}
    ${services.some(m=>m.role==='ally')?`<p>应急维修或输电消耗 14% 电容，共享 5 秒冷却。专用设备按装配属性工作。</p>`:''}
    ${hostile.length?`<div class="op-sort">敌方舰船　${hostile.length} <span>第 ${q.wave}/${q.waves} 波</span></div>${hostile.map(render).join('')}`:''}
    ${!marks.length&&q.next?`<p>预计 ${(q.next/5).toFixed(1)} 秒接敌</p>`:''}
  </section>`
}
function ammunition(s) {
  return resupply(s).map(({id, order, slots, blocked, spec, stock, packs}) => {
    const message = blocked ? '主组无法齐射' : stock ? '备舱不足以装满' : '备舱已空'
    const buy = s.self.docked ? tab('opSupply', '补给 ×' + spec.magazine + ' · ' + credit(spec.pack),
      {core:id, order, price:spec.pack, origin:stampOf(s)}, 'op-restock', s.self.credits < spec.pack ? '余额不足' : '') : ''
    const extra = !s.self.docked ? ' · 请返港补给' : s.self.credits < spec.pack ? ' · 余额不足' :
      packs > 1 ? ' · 装满需 ' + packs + ' 包' : ''
    return `<div class="op-supply" data-key="supply-${id}">
      <div><b>${esc(slots)} 空匣 · ${message}</b><small>${esc(spec.name)}　备舱 ${num(stock)}${extra}</small></div>
      ${buy}
    </div>`
  }).join('')
}
function detail(s,b,v,g){
  const {ticket,family,current:r}=g
  const live=active(s,b)&&b.local.plan===r.id
  const q=live?s.scene.rift.objective:null
  const agent=s.catalog.agents[r.agent]
  const subtitle=r.family==='agent'?'委托代理人':'行动联络人'
  const place=opStar(r.at??b.star)
  const supply=r.family==='agent'&&r.ally?'协助者分享三分之一基础奖励':r.family==='front'?'击毁母舰后可领取暂存 LP':'按有效参与结算'
  const footer=destination(s,b,v,r,ticket,live)
  return `<article class="op-detail" data-key="detail-${r.id}-${live?'live':'view'}">
    <div class="op-detail-body">
      <div class="op-hero ${live?'live':''}">
        <img src="${photo(r.id)}" alt="">
        <div class="op-overline"><span>${icon(families[family][1],14)}${modeName(family)}　/　${scenes[r.rule]}</span><span>${state(s,b,r,ticket)}</span></div>
        <div class="op-heading"><h2>${esc(r.name)}</h2>
        <div>${level(r)} <span>${place}</span> <span>${r.team===1?'单人可完成':'推荐 '+r.team+' 人'}</span> <span>${r.minutes} 分钟</span></div></div>
      </div>
      ${live?fieldPanel(s,b,q):''}
      <div class="op-copy">
        ${live ? '' : ammunition(s)}
        <div class="op-bounty"><div><small>${r.premium?'含增援加酬':r.ally?'委托人基础报酬':'基础报酬'}</small><b>${credit(r.pay+(r.premium||0))}</b></div>
          <div><small>${esc(r.office)}</small><b>${num(r.lp)} LP</b></div>
          <div><small>增援上限</small><b>${r.waves} 波</b></div></div>
        ${r.premium?`<div class="op-premium">增援奖励　+${credit(r.premium)}　${r.through?'剩余 '+remaining(r.through-clock(s,b))+'，限本时段出发':'本场已确认加酬'}</div>`:''}
        ${requirements(s,b,r,ticket)}
        ${intelligence(s,b,r,v.opIntel)}
        <div class="op-brief">${portrait(agent?.portrait??r.agent,subtitle)}<div><small>${esc(r.contact)} <em>·</em> ${esc(r.office)}</small><p>${esc(r.story)}</p></div></div>
        <div class="op-directive">${icon('flag',16)}<div><b>行动目标</b><p>${esc(r.objective)}</p></div></div>
        <div class="op-directive">${icon('ship',16)}<div><b>出航准备</b><p>${esc(r.advice)}</p></div></div>
        <div class="op-rules">${supply}。结束时需在中心 45 km 内，保持在舰、可见并有战斗、维修或作业贡献。超出推荐人数时均分奖励池。攻击任务友军会失去资格。</div>
        <div class="op-links">${seekRally(s,r)}${go('ship','舰船装配',{tab:'outfit'})}${jump('systems','舰载系统') }${go('fleet','舰队') }${go('wallet','忠诚点',{tab:'loyalty'})}</div>
      </div>
    </div>
    ${footer}
  </article>`
}
function journal(s,b) {
  const j=b.journal, list=(j.history||[]).filter(x=>x.id)
  const t=j.ticket
  const lines=list.map(h=>{
    const r=b.rows[h.plan-1]
    const way=b.salvage?.[h.id], pin=way?fieldPin(s,h.star,way):-1
    const row=tab('opPick',`<time>${stamp(h.when)}</time><span><b>${esc(r.name)}</b><small>${opStar(h.star)} · ${esc(h.status)}</small></span><span>${num(h.points)} 贡献</span><span><b>${credit(h.income)}</b><small>${h.lp} LP</small></span>`,{family:r.family,plan:r.id},'op-row')
    if(pin<0||list.find(x=>x.id===h.id)!==h)return row
    return row+`<div class="op-saved-site">${icon('flag',14)}<span>${esc(s.brief.career.markers[pin].name)} · 残骸自生成起最多保留 2 小时</span>${go('map','回收航标',{tab:'bookmarks',pin},'small')}</div>`
  }).join('')
  return `<section class="op-wide"><div class="op-wide-title"><h2>行动记录</h2><span>最近六条</span>${go('wallet','资金流水',{tab:'ledger'})}</div>
  <div class="op-tiles">${(j.won||[0,0,0,0,0]).map((n,i)=>`<div><small>${modeName(Object.keys(families)[i])}</small><b>${n}</b></div>`).join('')}<div><small>失败与失格</small><b>${j.lost||0}</b></div></div>
  ${t?.id?tab('opPick','返回委托　'+esc(b.rows[t.plan-1].name),{family:'agent',plan:t.plan},'op-journal-ticket'):''}
  ${lines||empty('还没有结算记录。先从信号清剿中选择一处地点。','log')}
  </section>`
}
function links() {
  return `<section class="op-wide"><div class="op-wide-title"><h2>深空探索</h2><span>探测 · 遭遇 · 回收</span></div>
  <div class="op-guides">${expeditions.map(([title,ico,advice,desk,slot])=>{
    const name=`${icon(ico,23)}<span><b>${title}</b><small>${advice}</small></span>${icon('right',14)}`
    return desk==='tasks'?go(desk,name,{tab:slot},'op-guide'):jump(desk,name,slot?{signalPane:slot,fromOperations:true}:{},'op-guide')
  }).join('')}</div></section>`
}
export function render(s,v){
  const b=v.board
  if(!same(s,b)) return `<div class="ct-desk op-center">${empty('正在读取作战信号','battle')}${tab('refresh','重新连接')}</div>`
  const g=nav(v,b)
  const banner=v.problem||(v.receipt && performance.now()-v.receipt.time<4800?v.receipt.text:'')
  const star=stars[b.star]
  const alert=b.local&&!b.local.outcome?b.rows[b.local.plan-1]:null
  const current=alert||b.rows[(g.ticket?.plan||0)-1]
  const special=['journal','survey','nearby','rally'].includes(g.family)
  const tag=star.security>=.5?'high':star.security>0?'low':'outer'
  return `<div class="ct-desk op-center" data-key="ops">
    <div class="op-heading-bar">
      <span>${icon('battle',19)}<b>作战行动</b><small>${opStar(b.star)} <i class="${tag}">${star.security.toFixed(1)}</i></small></span>
      ${current?tab('opPick',(alert?'现场　':'委托　')+esc(current.name),{family:current.family,plan:current.id},'op-jump'):''}
      ${go('industry',icon('silo',15)+' 试剂仓',{tab:'estates',yardTab:'schedules'},'small op-silos')}
      ${tab('refresh',icon('scan',14)+' 同步',{},'op-refresh')}
    </div>
    <div class="op-main ${special?'special':''} ${v.opReading||b.local&&!v.opFamily?'reading':''}">
      ${groups(s,b,g.family,g.ticket)}
      ${special?(g.family==='rally'?rallyDesk(s,b,v,clock(s,b),photo):g.family==='survey'?links():g.family==='nearby'?region(s,b,v,clock(s,b),photo):journal(s,b)) : selection(s,b,g)+`<div class="op-read">${tab('opIndex','‹　返回列表',{},'op-back')}${detail(s,b,v,g)}</div>`}
    </div>
    ${banner?`<div role="status" class="op-banner ${v.problem?'warning':''}">${esc(banner)}</div>`:''}
  </div>`
}

// Keep the selected site visible when reopening a live assignment at
// another window size. A refresh must never undo the pilot's own scroll.
export function after({v}) {
  for (const [parent,active,memo] of [['.op-items','.op-item.on','opTargetShown'],['.op-rail','.op-group.on','opGroupShown']]) {
    const list=document.querySelector('.op-center '+parent)
    const button=list?.querySelector(active)
    if (!button || !button.offsetWidth || !list.clientHeight) {v[memo]=null;continue}
    const key=[button.dataset.meta,list.clientWidth,list.clientHeight].join('/')
    if (v[memo]===key) continue
    const r=button.getBoundingClientRect(), b=list.getBoundingClientRect()
    if (r.bottom>b.bottom||r.top<b.top) list.scrollTop+=r.top-b.top-(b.height-r.height)*.4
    if (r.left<b.left||r.right>b.right) list.scrollLeft+=r.left-b.left-(b.width-r.width)/2
    v[memo]=key
  }
}

