import { dist, icon, escapeHTML as esc, num } from './icons.js'
import { objectiveGuard } from './mandate.js'

export function operationPulse(s, send) {
  const field = s.scene?.rift?.objective
  if (!field || !s.features?.operations || s.self?.docked) return
  if (field.outcome && s.operationStatus?.id===field.id && s.operationStatus.settled) return
  const now = performance.now()
  if (s.operationTimer > now && s.operationKey === field.id && !!field.outcome===s.operationEnded) return
  s.operationTimer = now + 1750
  s.operationKey = field.id
  s.operationEnded = !!field.outcome
  send('operations', { mode:'status', ref:field.id })
}

export function operationPacket(s, mode, args={}) {
  const site = s.scene.sector
  return {origin:site.id+1, item:site.orbit||0, slot:s.self.class||0, mode, ...args}
}
const labels = {
  light:'巡游', heavy:'护卫', snare:'牵制', sapper:'破袭', medic:'维修', captain:'指挥',
  node:'节点', core:'主目标', anchor:'母体', rare:'稀有', drain:'中和', runner:'运输',
  ally:'友方', crate:'转运', relay:'信号', ore:'矿壳', drive:'记录仪', bank:'储能', charger:'中继',
  cargo:'待检', clear:'放行', wanted:'通缉',
}
export const impactRole = (role) => labels[role] || '目标'
export const isService = (m) => ['ally','crate','relay','ore','drive','bank','cargo','clear'].includes(m.role)
export const roleRank = {
  runner:1, captain:2, sapper:3, drain:4, medic:5, rare:5, core:6, node:7, snare:8, anchor:9,
  heavy:10, light:11, crate:12, relay:13, ore:14, ally:15, wanted:1, charger:2, cargo:6, bank:7, drive:8, clear:16
}
const extras = new Set(['load','deliver','link','charge','repair','decode','inspect','invert'])
export function sceneMarks(s, field) {
  const contact = new Map(s.entities.map(e=>[e.id,e]))
  return (field.marks||[]).flatMap(m=>{
    const e=contact.get(m.id)
    return e ? [{...m,e}] : []
  }).sort((a,b)=>!!b.act-!!a.act || (roleRank[a.role]||99)-(roleRank[b.role]||99) || a.id.localeCompare(b.id))
}
// The card, brackets and camera must agree on a subject. Reading the list
// never selects a contact and never issues an order.
export function priorityMark(s, rows) {
  return rows.find(m=>m.id===s.selected)
    || rows.find(m=>m.id===s.self?.fire)
    || rows.find(m=>m.id===s.self?.sensors?.fire)
    || rows.find(m=>m.role==='node'&&m.act==='attack')
    || rows.find(m=>['runner','sapper','drain','wanted','charger'].includes(m.role))
    || rows.find(m=>['crate','ore','drive','cargo'].includes(m.role)||m.role==='bank'&&m.step>=20||m.role==='relay'&&m.act)
    || rows.find(m=>!isService(m))
    || rows[0]
}
const contact = (s,id) => s.self?.sensors?.tracks?.find(u=>u.id===id)
const lockState = t => !t ? 'none' : (t.left||t.waiting) ? 'acquiring' : 'ready'
export function missionLock(s,id) {
  return lockState(contact(s,id))
}
// Only the pilot's actual 5 Hz sensor channel advances this indicator.
// Waiting for range has no completion time until acquisition starts.
function lockButton(btn,t,small) {
  if (!t) return btn('lock',(small?icon('target',14):'')+'锁定')
  if (t.waiting) return btn('lock','接近中','','进入锁定距离后开始扫描')
  if (!t.left) return btn('release','解除锁定','op-release')
  const time=(t.left/5).toFixed(1)+' s'
  const fraction=Math.max(0,1-t.left/Math.max(1,t.total||t.left))
  const label=small?icon('lock',12):'锁定中'
  return btn('lock',`${label}<span style="--op-scan:${(100*fraction).toFixed(1)}%">${time}</span>`,'op-scanning','锁定剩余 '+time)
}
export function orderInSpace(d,ctx) {
  const {s,send,act,select,toast,refresh}=ctx
  const q=s.scene?.rift?.objective
  if (!q || q.id!==Number(d.opId)) return toast('现场已更新', false)
  const op=d.opAction
  const m=q.marks?.find(a=>a.id===d.opTarget)
  if (op==='camera') {
    if (!s.tactical && !q.outcome) s.engagement?.choose(s,d.opCamera)
    return refresh()
  }
  if (op==='desk') return ctx.open('tasks',{tab:'operations',opPlan:q.plan,opFamily:q.family,opReading:true})
  if (op==='return') {ctx.close?.();return act(s.catalog?.hulls?.[s.self.class]?.capital===2?'returnXL':'dock')}
  if (op==='mark') {
    const pin=fieldPin(s)
    if(pin>=0) return ctx.open('map',{tab:'bookmarks',pin})
    if(!q.outcome) return toast('战斗结束后可保存回收航标',false)
    return send('operations',operationPacket(s,'mark',{ref:q.id}))
  }
  if (op==='salvage') {
    const nearest=nearbyWreck(s)
    if (!nearest) return toast('附近已无可回收的残骸',false)
    select(nearest.id,true)
    return act('salvage')
  }
  if (!m || !s.entities.some(e=>e.id===m.id)) return toast('目标已离场',false)
  if (op==='release') {
    if (missionLock(s,m.id)==='ready') s.releaseLock?.(m.id)
    return
  }
  if (op==='view') {
    ctx.close?.()
    select(m.id,true)
    return act('focusTarget')
  }
  if (op==='recoverDrive' && m.role==='drive') {
    select(m.id,true)
    return act('salvage')
  }
  if (op==='select') {
    select(m.id,true)
    return refresh()
  }
  if (['approach','lock','attack','mine','stop','orbit'].includes(op)) {
    if (op==='mine' && m.act!==op) return toast('目标状态已变化',false)
    if (op==='attack' && m.act!==op && !(d.opOrder==='stop' && s.primaryTarget?.()===m.id))
      return toast('目标状态已变化',false)
    if (op==='lock'&&missionLock(s,m.id)!=='none') return
    // Never turn a late cancellation into a fresh attack (or vice versa).
    if (op==='attack' && d.opOrder && s.primaryTarget &&
        (d.opOrder==='stop') !== (s.primaryTarget()===m.id)) return refresh()
    if (op!=='lock'&&op!=='stop')ctx.close?.()
    select(m.id,true)
    act(op)
    return refresh()
  }
  if (!extras.has(op)) return
  if (op==='link'&&!ctx.confirm) return ctx.open('tasks',{tab:'operations',opFamily:q.family,opPlan:q.plan,opConfirm:true})
  const dispatch=()=>{
    if (s.scene?.rift?.objective?.id!==q.id||!s.scene.rift.objective.marks?.some(t=>t.id===m.id)) return toast('目标状态已变化',false)
    const args={target:m.id,value:q.plan,ref:q.id}
    if (op==='decode') {args.pulse=Number(d.opPulse);args.lane=Number(d.opLane)}
    send('operations',operationPacket(s,op,args))
  }
  if (op==='link') return ctx.confirm('连接分析信标','消耗一次个人密钥，并增加本星系的信号干扰。连接舰将固定 300 秒，不能移动、跃迁、隐形或系留。其间仍可攻击。',dispatch,'连接并固定')
  dispatch()
}
function shortTime(t) {
  const seconds=Math.max(0,Math.ceil(t))
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
export function fieldButton(q,m,op,label,cls='',why='',lane=0,attrs='') {
  const key=op+'-'+(m?.id||q.id)+'-'+lane
  return `<button type="button" class="op-act ${cls}" data-do="ct" data-cmd="fieldAction" ${attrs} data-key="${esc(key)}" data-op-action="${op}" data-op-id="${q.id}" data-op-target="${esc(m?.id||'')}" ${lane?`data-op-lane="${lane}" data-op-pulse="${m.pulse}"`:''} ${why?`disabled title="${esc(why)}"`:''}>${label}</button>`
}

const bands = ['','短波','中波','长波']
export function taskTools(s,q,m,small=false) {
  const btn=(op,name,cls='',why='',lane)=>fieldButton(q,m,op,name,cls,why,lane)
  const track=contact(s,m.id)
  const ready=lockState(track)==='ready'
  const main=s.primaryTarget ? s.primaryTarget() : s.self?.fire||s.self.sensors?.fire
  const firing=main===m.id
  const pinned=(s.operationStatus?.id===q.id?s.operationStatus:null)
  const captain=pinned?.creator||q.owner
  const seconds=Math.max(0,Math.ceil((pinned?.personal?.cool||0)-(s.now?.()||pinned?.now||0)))
  const movement=btn('approach','接近')
  const acquiring=lockButton(btn,track,small)
  const unit=m.e
  if (m.role==='drive') return btn('recoverDrive','打开打捞','op-sky')+(!small?movement+acquiring:'')
  if (m.role==='clear') return btn('select','已放行','','守法商船，擅自攻击会触发执法')
  if (m.role==='cargo' && m.step) return btn('inspect','查验中 '+(m.step/5).toFixed(1)+'s','','保持锁定与 10 km 距离')
  if (m.role==='ore') return btn('mine',s.self.target===m.id&&s.self.action==='mine'?'采集中':'开始采矿','op-sky')+(!small?movement+acquiring:'')
  if (!isService(m)) {
    const action=firing ? ready?'停火':'取消攻击' : main?'主组转火':s.self.sensors?.runs?.includes(m.id)?'主组攻击':'攻击'
    const guard=objectiveGuard(q,unit)
    const order=(firing || (m.act==='attack'&&!guard)) ? fieldButton(q,m,'attack',(small?icon(firing?'cease':'attack',14):'')+action,firing?'op-cease':'op-attack','',0,
      'data-op-order="'+(firing?'stop':'start')+'"') : btn('attack','防护中','',guard?.reason||'先解除保护')
    return order+acquiring+btn('orbit',(small?icon('orbit',14):'')+'环绕')+(small?'':movement)
  }
  if (!m.act) return btn('select','已破解','','本轮已接通')
  const lockRequired=!['load','deliver','link'].includes(m.act)
  const km=m.act==='inspect'?10:lockRequired?6:2.5
  let bar=''
  const approach=unit.distance>km+.0001
  if (approach||!small) bar+=movement
  if (lockRequired&&(!ready||!small)) bar+=acquiring
  const reason=approach?'靠近至 '+dist(km)+' 后可用':lockRequired&&!ready?'等待锁定完成':''
  if (reason&&small) return bar
  if (m.act==='link') {
    if (!captain) return bar+btn('link','仅部署者可连接','','与连接舰协同保护信标')
    const driving=s.self.action!=='idle'
    const privateView=pinned || (s.operations?.local?.id===q.id ? s.operations : null)
    const moving=driving||(s.self.speed||0)>1||!privateView?.linkReady
    if (driving) bar+=btn('stop','停车')
    const hint=reason||(q.contact?'锚定中':moving?'等待停稳至 1 m/s 或以下':'')
    const label=q.contact?'锚定 '+shortTime(q.contact):!approach&&moving&&!driving?'等待停稳':'连接信标'
    return bar+btn('link',label,'op-sky',hint)
  }
  if (m.act==='inspect') return bar+btn('inspect','查验货舱','op-sky',reason)
  if (m.act==='load') return bar+btn('load','取回 '+m.units+' m³','op-sky',reason)
  if (m.act==='deliver') return bar+btn('deliver','交付物资','op-sky',reason)
  const cool=seconds?'冷却 '+seconds+'s':''
  const wait=reason||cool
  if (m.act==='invert') return bar+btn('invert',cool||'反向放电','op-sky',wait||(!m.step?'储能器已放空':''))
  if (m.act==='decode') {
    if (cool) return bar+btn('decode',cool,'',cool)
    return bar+`<span class="op-match">匹配${bands[m.key]}</span>`+
      [1,2,3].map(k=>btn('decode',bands[k],'op-wave',wait,k)).join('')
  }
  if (m.act==='charge') bar+=btn('charge',cool||'应急输电','op-sky',wait||(q.count>=100?'主炮已充满':''))
  if (m.act==='repair'||unit.hp<unit.maxHp) bar+=btn('repair',cool||'应急维修','op-sky',wait||(unit.hp>=unit.maxHp?'友军完好':''))
  return bar
}

export function progressFraction(q) {
  if (!q.total) return 0
  if (['sweep','duel','head','swarm'].includes(q.rule)) return 100*Math.max(0,q.count-1)/q.total
  return Math.min(100,100*q.count/q.total)
}
export function progressText(q) {
  if (q.outcome) return '撤场中'
  if(!q.wave&&q.next) return '等待接敌'
  if (q.rule==='charge') return q.count+'%'
  if (q.rule==='guard' && q.plan===12 || q.rule==='research') return q.count+'/'+q.total+' s'
  if (q.rule==='recover'||q.rule==='haul') return q.count+'/'+q.total+' m³'
  if (q.rule==='hack'&&q.window) return q.window+' s'
  if (q.total===q.waves && !['relay','mother','bastion','mine','hack'].includes(q.rule)) return '第 '+q.wave+'/'+q.waves+' 波'
  return q.count+' / '+q.total
}
const lensModes = [
  ['duel','交战','跟随当前行动目标，保留本舰在画面中'],
  ['field','全场','从本舰上方查看全部行动目标，按住 Ctrl 拖框锁定多艘舰船'],
  ['free','自由','关闭自动取景，拖动旋转，滚轮缩放'],
]
function fieldCameras(s,q) {
  if (s.tactical || !s.engagement) return ''
  const mode=s.engagement.current(s)
  return '<div role="group" aria-label="战场取景" class="op-camera">'+lensModes.map(([key,text,hint])=>
    '<button type="button" data-op-action="camera" data-op-camera="'+key+'" data-op-id="'+q.id+
    '" aria-pressed="'+(key===mode)+'" title="'+hint+'">'+text+'</button>').join('')+'</div>'
}

function markButton(s,q,m,chosen,rows) {
  const e=m.e
  const hp=e.maxHp?Math.round(e.hp*100/e.maxHp):null
  const work=m.role==='bank'?(m.step||0)+'%':m.role==='cargo'&&m.step?(m.step/5).toFixed(1)+'s':
    m.role==='drive'?'#'+m.step:m.role==='relay'?(m.step||0)+'/3':m.units?m.units+' m³':''
  const peers=rows.filter(t=>t.role===m.role)
  const number=e.name.match(/ ([0-9]+)$/)?.[1]
  const suffix=number || (peers.length>1?String(peers.indexOf(m)+1):'')
  const role=impactRole(m.role)
  const track=contact(s,m.id)
  const channel=track ? s.self.sensors.tracks.indexOf(track)+1 : 0
  const firing=s.self?.sensors?.runs?.includes(m.id) || s.self?.fire===m.id || s.self?.sensors?.fire===m.id
  const intent=track ? track.waiting?'等待锁距':track.left?(firing?'锁定中 · 武器待发':'锁定中'):firing?'交战中':'已锁定' : ''
  const signal=track ? track.waiting?'waiting':track.left?'search':'ready' : ''
  const progress=!track||track.waiting?0:track.left?Math.max(0,1-track.left/Math.max(1,track.total||track.left)):1
  const recent=s.operationLayout?.side()&&s.incoming?.recent(m.id)
  const who=[e.name,role,dist(e.distance),work,e.shield!=null?'护盾 '+e.shield:'',hp!=null?'耐久 '+hp+'%':'',intent,recent?'近 5 秒击中过本舰':''].filter(Boolean).join(' · ')
  const state=(chosen?'is-active ':'')+(isService(m)?'op-safe':'op-hostile')+(track?' in-channel':'')+(recent?' op-incoming':'')
  const detail=s.operationLayout?.side()
    ? '<span class="op-contact-label">'+esc(e.name.split(' · ').at(-1))+'</span>'+
      '<span class="op-contact-state">'+esc(track?.left?(track.left/5).toFixed(1)+' s':work||(
        m.role==='core'&&!m.act?'受保护':firing?'交战':track?.waiting?'接近中':track?'已锁定':role))+'</span><small>'+dist(e.distance)+'</small>'
    : '<span>'+role+(suffix?'<b>'+suffix+'</b>':'')+'</span><small>'+esc(work||dist(e.distance))+'</small>'
  const health=hp!=null?'<i class="op-durability"><i style="width:'+Math.max(0,Math.min(hp,100))+'%"></i></i>':''
  const thumb='<span aria-hidden="true" class="op-portrait">'+(s.contactPortrait?.(e)||'')+'</span>'
  const slot=track ? '<em aria-hidden="true" class="op-channel" '+(s.fireControl?.directed()===e.id?'data-aimed ':'')+'style="--advance:'+(100*progress).toFixed(1)+'%">'+channel+'</em>' : ''
  return fieldButton(q,m,'select',thumb+detail+health+slot,state,'',0,
    'data-signal="'+signal+'" data-armed="'+!!firing+'" data-shootable="'+(m.act==='attack')+'" title="'+esc(who)+' · Ctrl 锁定 · Ctrl + Shift 解锁" aria-label="'+esc(who)+'" aria-pressed="'+chosen+'"')
}

export function contactPage(rows, chosen, limit=4) {
  if (!rows.length) return null
  const at=Math.max(0,rows.indexOf(chosen))
  const first=Math.min(Math.floor(at/limit)*limit, Math.max(0,rows.length-limit))
  return {at, items:rows.slice(first,first+limit), prev:rows[(at+rows.length-1)%rows.length], next:rows[(at+1)%rows.length]}
}

function markStrip(s,q,rows,chosen) {
  const page=contactPage(rows,chosen,s.operationLayout?.limit())
  if (!page) return ''
  const cycle=(mark,forward)=>{
    if (rows.length<=(s.operationLayout?.side()?1:4)) return ''
    const title=(forward?'下一个':'上一个')+'行动目标 · '+mark.e.name+' · 仅选择'
    return fieldButton(q,mark,'select',icon('left',14),'op-cycle'+(forward?' op-next':''),'',0,
      'title="'+esc(title)+'" aria-label="'+esc(title)+'"')
  }
  const buttons=page.items.map(m=>markButton(s,q,m,m===chosen,rows)).join('')
  const controls=s.operationLayout?.side()?'<div class="op-contacts-head">'+fieldCameras(s,q)+
    '<span>'+ (page.at+1)+' / '+rows.length+'</span></div>':''
  return controls+'<div class="op-pins" role="group" aria-label="行动目标">'+cycle(page.prev,false)+buttons+cycle(page.next,true)+'</div>'
}
function nearbyWreck(s) {
  let best
  for (const e of s.entities) {
    if (e.kind==='wreck' && (e.livery&4) && (!best||e.distance<best.distance)) best=e
  }
  return best
}
export function debrief(s,q) {
  const status=s.operationStatus?.id===q.id?s.operationStatus:null
  if (!status?.settled) return '<span class="op-personal">正在核对个人记录…</span>'
  const r=status.receipt
  if (!r) return `<span class="op-personal">${esc(status.pending||'未参与本次结算')}</span>`
  const income=r.income?'+'+num(r.income)+' CR':''
  const loyalty=r.lp?(q.family==='front'?'战役暂存 ':'+')+num(r.lp)+' LP':''
  const tally=[income,loyalty].filter(Boolean).join('　')
  return `<span class="op-personal"><b>${esc(r.status)}</b>${tally?'　'+tally:r.points?'　贡献 '+num(r.points):''}</span>`
}
export function fieldPin(s,star=s.scene.sector.id,way=s.scene.sector.orbit) {
  return (s.brief?.career?.markers||[]).findIndex(m=>m.id===star&&m.orbit===way)
}
export function salvageButton(s,q) {
  if (!nearbyWreck(s)) return ''
  const saved=fieldPin(s)>=0
  return fieldButton(q,null,'salvage','查看残骸')+fieldButton(q,null,'mark',saved?'打开航标':'保存航标',saved?'op-sky':'')
}
// An operation is a public combat grid, not a private probe result. Only
// the status message matching this exact grid can describe this pilot.
function fieldClock(s,r) {
  return Number.isFinite(r.time) ? r.time/5 : r.objective.limit-s.now()
}
export function operationTracker(s) {
  const r=s.scene.rift, q=r?.objective
  if (!q) {
    const wrecks=s.entities.filter(e=>e.kind==='wreck' && (e.livery&4))
    return wrecks.length ? {
      kind:'wreck', title:'行动回收区', label:wrecks.length+' 处',
      detail:'现场仍有残骸，可查看回收条件', progress:0,
      op:'opRecovery', hint:'查看残骸', key:''
    } : {
      kind:'battle', title:'行动坐标', label:'',
      detail:'当前没有进行中的行动', progress:0,
      op:'opArchive', hint:'行动记录', key:''
    }
  }
  const status=s.operationStatus?.id===q.id?s.operationStatus:null
  const age=fieldClock(s,r)
  const common={kind:'battle',title:r.name,label:shortTime(age),op:'opWatch',key:'Shift + Y'}
  if (q.outcome) return {
    ...common, detail:q.outcome,
    extra:'撤场倒计时　·　'+(status?.settled ? status.receipt?.status||status.pending||'未参与结算' : '正在核对个人记录'),
    progress:Math.min(100,Math.max(0,age*100/60)), hint:'查看战果'
  }
  const credit=status?.pending || (status?.personal ? '贡献 '+num(status.personal.points||0) : '')
  const danger=status?.personal?.sabotage || age<60
  return {
    ...common, detail:q.phase+'　·　'+progressText(q),
    extra:[q.next?'接敌倒计时 '+(q.next/5).toFixed(1)+' s':r.remaining?'敌方 '+r.remaining+' 艘':'',credit].filter(Boolean).join('　·　'),
    progress:progressFraction(q), critical:!!danger, hint:'行动详情'
  }
}
export function fieldConsole(s,r,hazard) {
  const q=r.objective, rows=sceneMarks(s,q)
  const personal=s.operationStatus?.id===q.id?s.operationStatus.personal:null
  const age=fieldClock(s,r)
  const isAtRisk=personal?.sabotage||age<60&&!q.outcome
  const head=fieldButton(q,null,'desk',`${icon('battle',15)}<strong>${esc(r.name)}</strong><span>${esc(q.phase)}</span><time>${shortTime(age)}</time>`,'op-hud-title')
  if (q.outcome) return `<div class="echo-bridge op-hud complete" data-key="op-${q.id}">${head}
    <div class="op-done"><span>${esc(q.outcome)}</span>${salvageButton(s,q)}${fieldButton(q,null,'return','返港','op-sky')}</div>${debrief(s,q)}</div>`
  const chosen=priorityMark(s,rows)
  const targets=markStrip(s,q,rows,chosen)
  const side=s.operationLayout?.side()
  const count=!side&&rows.length>4?'<span class="op-slot">'+(rows.indexOf(chosen)+1)+'/'+rows.length+'</span>':''
  const counter=q.next?(q.wave?'增援 ':'首批 ')+(q.next/5).toFixed(1)+'s':r.remaining?'敌舰 '+r.remaining:''
  const hint=q.contact&&q.keyed?`连接舰固定 ${q.contact} s`:counter
  const actions=chosen?taskTools(s,q,chosen,true):''
  const status=s.operationStatus?.id===q.id?s.operationStatus:null
  const earned=status?.pending||'贡献 '+num(personal?.points||0)
  const direction=s.fireControl?.strip()||''
  const eta=`<div class="op-eta"><span>${esc(hint)}${hint?'　':''}${esc(earned)}</span><span>Shift + Y · 行动详情</span></div>`
  const who=!chosen?'':side
    ? fieldButton(q,chosen,'view',icon('locate',14)+'查看','op-who','',0,'title="镜头转向 '+esc(chosen.e.name)+'"')
    : fieldButton(q,chosen,'select',`<span>${esc(chosen.e.name.split(' · ').at(-1))}</span><small>${dist(chosen.e.distance)}</small>`,'op-who')
  return `<div class="echo-bridge op-hud ${isAtRisk?'op-danger':''}" data-key="op-${q.id}">
    <div class="op-action-bar">${head}${side&&chosen?'':fieldCameras(s,q)}</div><i class="op-meter"><i style="width:${progressFraction(q)}%"></i></i>
    <div class="op-goal"><span>${esc(q.instruction)}</span><b>${progressText(q)}</b></div>
    ${targets}
    ${chosen?`<div class="op-quick">${count}${who}${actions}</div>`:''}
    ${side ? eta+direction : direction||eta}${hazard}
  </div>`
}
