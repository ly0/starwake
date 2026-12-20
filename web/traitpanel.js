import { esc, dots, num, note, learn, jump, modify, tab, grade, go } from './chartkit.js'
import { shipKey, shipModel } from './shipkeys.js'
import { shipImg } from './ui.js'
import { body, readings } from './shipdevices.js'
import { factorOf, traitsOf, coreBonuses, nativeStrength } from './traitmath.js'
import { gunMap } from './gunstock.js'

const terms={
  armorOrder:'装甲指挥强度与时长',shieldOrder:'护盾指挥强度与时长',scanOrder:'信息指挥强度与时长',
  speedOrder:'机动指挥强度与时长',mineOrder:'采矿指挥强度与时长',mineRadius:'采矿指挥半径',
  burstPower:'指挥脉冲电网占用',burstCPU:'指挥脉冲 CPU 占用',
  armorLoss:'装甲承受的伤害',shieldLoss:'护盾承受的伤害',
  relayOptimal:'远程护盾最佳射程',armorRelayPower:'远程装甲维修电网占用',
  armorRelayAmount:'远程装甲维修量',powerRelayAmount:'远程电容传输量',shieldRelayAmount:'远程护盾回充量',
  armorRelayCycle:'远程装甲维修周期',shieldRelayCycle:'远程护盾回充周期',
  bulkShieldAmount:'本舰旗舰护盾回充量',bulkPlateAmount:'本舰旗舰装甲维修量',
  aidOutput:'后勤无人机维修量',aidLife:'后勤无人机耐久',droneDamage:'无人机伤害',droneLife:'无人机耐久',
  coreFuel:'工业核心燃料消耗',cargoHold:'基础货舱容积',mineralHold:'采矿舱容积',oreYield:'采矿无人机采集量',iceCycle:'采冰无人机作业周期',
  fighterDamage:'舰载机伤害',fighterShield:'舰载机护盾',fighterSpeed:'舰载机速度',
  fighterBlast:'舰载机爆炸半径',fighterExpansion:'舰载机爆炸速度',
  supportShield:'支援舰载机护盾',supportSpeed:'支援舰载机速度',
  drainRange:'支援中队电容干扰范围',jamRange:'支援中队信号压制范围',snareRange:'支援中队减速网范围',
  displaceRange:'支援中队跃迁扰动范围',drainStrength:'支援中队电容干扰强度',jamStrength:'支援中队信号压制强度',
  snareStrength:'支援中队减速网强度',rushStrength:'支援中队突进速度增幅',
  microSpool:'微跳设备蓄能时间',microRiders:'微跳力场常规舰名额',conduit:'集群跳跃名额',
  castDampCycle:'投射感应抑制周期',castDisruptCycle:'投射武器干扰周期',castPaintCycle:'投射目标标记周期',
  castBlindCycle:'投射信号压制周期',castWebStrength:'投射减速网强度',
}
const roleLabel={
  armor:'装配后船体强度',shield:'装配后护盾容量',velocity:'航行速度',mine:'常规采矿装置产量',
  resolution:'扫描分辨率',range:'主武器射程',hold:'货舱总容积',support:'常规远程护盾回充量',
  strength:'主武器伤害',wing:'舰载机基础伤害',
}
const percent = n => (n>0?'+':n<0?'−':'')+dots(Math.abs(n),2)+'%'
const boost = x => percent(Math.round((x-1)*1e6)/1e4)
const round = n => Math.floor(n + .500000001)
const roman=['0',...grade.slice(1,6)]

export function trainingPlan(s,v,b,h) {
  const traits=traitsOf(s,h),ranks=b.ranks
  const core=coreBonuses(s,h)
  const courses=Array.from(new Set(traits.map(t=>t.course).concat(core.map(([id])=>id)).filter(Boolean))).sort((a,b)=>a-b)
  const draft=v.comparison?.hull===h?v.comparison.ranks:{}
  const level=k=>draft[k]??ranks[k]
  const change=(k,rank)=>({comparison:{hull:h,ranks:{...draft,[k]:rank}}})
  const actual=stat=>factorOf(s,h,stat,ranks)
  const prediction=stat=>factorOf(s,h,stat,level)
  return {traits,courses,ranks,draft,level,change,actual,prediction,core,preview:courses.some(k=>level(k)!==ranks[k])}
}
function list(s,h,active,ships){
  const fleet=s.catalog.hulls
  let group=''
  const select=(i,cls='')=>{
    const x=fleet[i]
    return modify(shipImg(i)+`<span><strong>${esc(x.name)}</strong><small>${esc(x.code)}${i===active?'　·　本舰':''}</small></span>`,
      {traitHull:i,comparison:null},'ht-pick '+cls+(h===i?' selected':''))
  }
  return `<aside class="ht-library"><header><strong>舰型检索</strong><small>${ships.length} 艘</small></header>
    ${!ships.includes(active)?select(active,'ht-home'):''}
    <div class="ht-vessels" data-key="trait-roster-${active}">${ships.map(i=>{
      const family=fleet[i].family
      const start=group!==family?`<h5>${esc(family)}</h5>`:''
      group=family
      return start+select(i)
    }).join('')}</div></aside>`
}
function classCard(s,k,plan) {
  const c=s.products.courses[k],chosen=plan.level(k)
  const trained=plan.ranks[k]
  const data=s.brief?.career?.institute
  const state=trained===5?'已掌握':data?.queue?.some(([id])=>id===k)?'队列中':data?.injected?.[k]||trained?'已注入':'未注入'
  const controls=roman.map((label,i)=>modify(label,plan.change(k,i),'ht-step'+(chosen===i?' selected':'')+(i===trained?' ht-trained':''))).join('')
  return `<section class="ht-class" data-course="${k}">
   <div><strong>${esc(c.name)}</strong><span>当前 ${roman[trained]}　${state}</span></div>
   <div class="ht-grade" role="group" aria-label="预览${esc(c.name)}等级">${controls}</div>
   <footer><small>训练倍率 × ${c.factor}</small>${learn(c.item,'技能书','text small') }${jump('course','训练计划',{course:k},'text small')}</footer>
  </section>`
}

function exhibit(s,v,b,h,plan) {
  const x=s.catalog.hulls[h], own=h===body(s), model=shipModel(h)
  const reset=modify('当前等级',{comparison:null},'small'+(plan.preview?'':' selected'))
  const full=modify('全部 V',{comparison:{hull:h,ranks:Object.fromEntries(plan.courses.map(k=>[k,5]))}},'small')
  const fit=own?s.self.fit||0:0
  const wardrobe=s.brief?.career?.paints?.[h]||0
  return `<article class="ht-lab" data-key="trait-lab-${h}">
    <div class="ht-photo" style="--hull-color:${x.palette||'#86ceea'}">
      <div class="ht-grid"></div>
      <div data-persist data-key="trait-view-${h}" data-model="${model}" data-fit="${fit}" data-paint="${wardrobe}" data-swivels="${gunMap(s,h)}" class="model-holder" style="--portrait:url('media/hulls/${model}.webp')" aria-label="${esc(x.name)} 三维预览"></div>
      <div class="ht-caption"><div><small>${esc(x.code)}　/　${esc(x.family)}</small><h3>${esc(x.name)}</h3></div><span>${own?'驾驶中':'对比舰型'}</span></div>
      <div class="ht-scale"><i></i><small>全长　${num(x.length)} m</small><i></i></div>
    </div>
    <div class="ht-open">${own?tab('pan','查看设备',{to:'rack'},'small'):modify('回到本舰',{traitHull:body(s),comparison:null},'small')}
      ${shipKey(h)?go('market','舰船行情',{tab:'parcel',parcelKey:shipKey(h)},'small'):''}</div>
    ${plan.courses.length?`<header><strong>训练模拟</strong><div>${reset}${full}</div></header>
    ${plan.courses.map(k=>classCard(s,k,plan)).join('')}
    <p>点击等级预览变化。下划线标记已学等级，预览不会更改训练队列。</p>`:''}
  </article>`
}

function figures(s,h,plan,ship,frame){
  const {actual,prediction,ranks,level,traits}=plan
  const use = h===body(s) && !plan.preview
  const board = use && readings(s)
  const add=(name,value,detail='')=>`<div class="ht-figure"><small>${esc(name)}</small><b>${value}</b><span>${esc(detail)}</span></div>`
  const has=stat=>traits.some(t=>t.stat===stat)
  const x = []
  if (has('aidOutput')) {
    x.push(add('维修无人机','× '+dots(prediction('aidOutput')),'每轮维修量'))
    if(has('aidLife'))x.push(add('机体耐久','× '+dots(prediction('aidLife')),'仅维修无人机'))
    else if(has('armorRelayCycle'))x.push(add('远程维修周期',boost(prediction('armorRelayCycle')),'装甲维修'))
    else {
      const armor=has('armorRelayAmount')
      x.push(add('远程维修量',boost(prediction(armor?'armorRelayAmount':'shieldRelayAmount')),armor?'装甲维修':'护盾回充'))
    }
  } else if(has('microRiders')){
    const field=s.products.articles.find(a=>a.role==='leapField'&&a.flight.ships.includes(h))?.flight?.flags
    if(field)x.push(add('微跳同行',round(field.mjdShipJumpCap*prediction('microRiders'))+' 艘','另可携带 '+field.mjdCapitalShipJumpCap+' 艘旗舰'))
    const seats=s.products.systems.cells[h-8][9]+5*(ranks[178]||0)
    x.push(add('集群跳跃',num(round(seats*prediction('conduit')))+' 艘','按已学集群技能'))
  } else if(has('relayOptimal')){
    const relay=s.products.articles.find(a=>a.role==='shieldRelay')
    if(relay)x.push(add('远程护盾',dots(relay.stats.reachM*prediction('relayOptimal')/1000)+' km','仅计算船体射程'))
    x.push(add('采矿机产量',boost(prediction('oreYield')),'不含工业核心'))
  } else {
    if(has('fighterDamage'))x.push(add('舰载机伤害',boost(prediction('fighterDamage')),'随专精叠加'))
    if(ship.tubes)x.push(add('舰载发射管',num(ship.tubes)+' 具',num(ship.fighterBay)+' m³ 机舱'))
  }
  const innate=nativeStrength(s,h,k=>ranks[k])
  const simulated=nativeStrength(s,h,level)
  if (plan.core.length) x.unshift(add('核心稳定',simulated+' 点','舰体与已选专精'))
  if (x.length<2)x.push(add('槽位布局',frame.slots.slice(0,3).join(' / '),'高槽　中槽　低槽'))
  if (x.length<2)x.push(add('基础货舱',num(ship.hold)+' m³','装配前'))
  const name=frame.role && roleLabel[frame.role]
  const role=name?`<div class="ht-row ht-inherent"><span>${name}</span><b>${percent(frame.bonus)}</b></div>`:''
  const grouped=new Map()
  for(const t of traits){
    if (!grouped.has(t.stat)) grouped.set(t.stat,[])
    grouped.get(t.stat).push(t)
  }
  const lines = skill=>Array.from(grouped).sort(([,a],[,b])=>a[0].course-b[0].course).map(([stat,list])=>{
    if(list.some(t=>!!t.course)!==skill)return ''
    const current=actual(stat),calc=prediction(stat)
    if(!skill)return `<div class="ht-row ht-inherent" data-stat="${stat}"><span>${terms[stat]}</span><b>${boost(current)}</b></div>`
    const sources=list.map(t=>t.course ?
      `${esc(s.products.courses[t.course].name)}　${roman[level(t.course)]} × ${percent(t.percent)}`:
      '舰体自带　'+percent(t.percent)).join('<br>')
    return `<div class="ht-row" data-stat="${stat}">
      <span>${terms[stat]}<small>${sources}</small></span><b>${boost(current)}</b>
      <b class="${current!==calc?'ht-diff':''}">${boost(calc)}</b></div>`
  }).join('')
  let permanent=role+lines(false),strategic=lines(true)
  if (plan.core.some(([id])=>id)){
    const source=plan.core.map(([id,points])=>esc(s.products.courses[id].name)+'　'+roman[level(id)]+' × '+points+' 点').join('<br>')
    strategic=`<div class="ht-row" data-stat="stability">
      <span>跃迁核心稳定<small>${source}</small></span><b>${innate} 点</b>
      <b class="${innate!==simulated?'ht-diff':''}">${simulated} 点</b></div>`+strategic
  }else if(plan.core.length)permanent+=`<div class="ht-row ht-inherent" data-stat="stability"><span>跃迁核心稳定</span><b>+${innate} 点</b></div>`
  const header=type=>`<div class="ht-label"><strong>${type}</strong><span>已学</span><span>试算</span></div>`
  const ops=(board?.slots||[]).filter(u=>!u.offline&&(u.gain||u.riders||u.scale))
  const summary=ops.map(u=>{
    const a=s.products.articles[u.unit-5000]
    const value=u.gain?num(u.gain)+(a.role==='powerRelay'?' GJ':' HP'):u.riders?u.riders+' + '+(u.capitals||0)+' 艘':dots(u.reach/1000,1)+' km'
    return tab('socket',`<span>${esc(a.name)}</span><b>${value}</b>`,{i:u.slot,product:u.unit},'ht-instrument')
  }).join('')
  return `<article class="ht-matrix" data-key="traits-${h}">
    <header><strong>${esc(ship.role)}</strong><span class="${plan.preview?'ht-diff':''}">${plan.preview?'模拟等级':use?'当前驾驶员':'按已学等级'}</span></header>
    <div class="ht-figures">${x.join('')}</div>
    ${permanent?'<div class="ht-label ht-inherent"><strong>固定加成</strong><span>舰体自带</span></div>'+permanent:''}
    ${strategic?header('技能加成')+strategic:''}
    ${summary?`<header><strong>已装配设备</strong><span>标称单轮参数</span></header>${summary}`:''}
    ${plan.core.length?`<p>核心稳定点数相加。单体干扰必须超过稳定值才能阻止起跳。稳芯器的临时加成另计，区域牵滞与扰频器的推进压制仍然有效。</p>`:''}
    ${traits.length?`<p>同项百分比加成相乘。这里列出船体与专精的影响，设备、植入体和临时效果请在装备页查看。</p>`:plan.core.length?'':
    note('此舰没有额外的指挥或后勤专精。选取其他舰型可查看其特性。')}
  </article>`
}

export function features(s,v,b){
  const ships=Object.keys({...s.products?.systems?.traits,...s.products?.systems?.stability}).map(Number)
  const active=body(s)
  const h=ships.includes(v.traitHull)?v.traitHull:active
  const ship=s.catalog.hulls[h],frame=s.catalog.frames[h]
  const plan=trainingPlan(s,v,b,h)
  return `<div class="ht-body" data-key="trait-${active}" data-trait="${h}">
    ${list(s,h,active,ships)}${exhibit(s,v,b,h,plan)}${figures(s,h,plan,ship,frame)}
  </div>`
}
