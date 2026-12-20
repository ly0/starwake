import {shipSensor} from './receiverbands.js'
import { escapeHTML as esc, icon } from './icons.js'
import { updateDOM } from './controls.js'
import { glyph, emitterRoles, period, waveItem, waveUnit } from './waves.js'

const priority=['focusBrake','focusPoint','shackle','interdict','jammer','rippleJammer','web','rippleWeb','dampen','rippleDampen','distort','rippleDistort','shear','decoy','illuminate','rippleIlluminate']
const strength=x=>x.effect==='focusBrake'||x.effect==='focusPoint'?'强度 ∞':['jammer','rippleJammer'].includes(x.effect)?'命中':waveUnit(['interdict','shackle'].includes(x.effect)?'points':x.effect,x.power)
const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:1})
const km=n=>number(n/1000)+' km'
const groupByEffect=incoming=>{
  const groups=[]
  for(const role of priority){
    const sources=incoming.filter(x=>x.effect===role)
    if(!sources.length)continue
    const lead=sources.reduce((a,b)=>a.left>b.left?a:b)
    groups.push({role,sources,lead})
  }
  return groups
}
function head(w,active){
  if(w.focus)return [w.in?.some(x=>x.effect==='focusBrake')?'聚焦扰断':'聚焦干扰','∞ × '+w.focus,'alert']
  if(w.held&&w.points>(w.core||0))return ['折航受阻',w.points+' 点','alert']
  if(w.blind)return ['范围阻塞','失锁','alert']
  if(w.jammed)return ['感应干扰','可反锁','alert']
  if(w.scram)return ['推进受阻','扰频','alert']
  if(w.wash)return ['减速探针','−'+w.web+'% · '+period(w.wash),'warn']
  if(w.web)return ['停滞缠绕','−'+w.web+'%','warn']
  if(w.wingPoints)return ['中队干扰',w.wingPoints+' 点','warn']
  if(w.count)return ['受到干扰',w.count+' 路','warn']
  if(w.boost)return ['折跃推进',number(w.speed)+' m/s','hot']
  if(active.some(a=>a.state==='miss'))return ['干扰未命中','等待下轮','warn']
  if(active.some(a=>a.state==='acquire'))return ['锁定中','等待投射','wait']
  if(active.every(a=>a.state==='cooling'))return ['设备冷却',period(Math.max(...active.map(a=>a.left))),'wait']
  return ['阵列在线',active.length+' 路','hot']
}
function rows(s,w,groups) {
  const outgoing=(w.out||[]).map(r=>{
    const a=waveItem(s,r.item)
    if(!a)return ''
    const [name,color]=emitterRoles[a.role]
    const target=r.target?s.entities.find(x=>x.id===r.target)?.name||'信号消失':'本舰'
    const pending=r.state==='acquire'
    const label=pending?'锁定中':r.state==='cooling'?'冷却':r.state==='miss'?'未命中':!r.repeat?'末轮':'运行'
    const odds=a.role==='jammer'&&!pending&&r.state!=='cooling'?' · '+r.power+'%':''
    const track=pending&&s.sensorTrack?.(r.target)
    return `<div data-key="out-${r.slot}" class="ew-row" style="--ink:${color}" title="${esc(a.name+' · 中槽 '+(r.slot-7)+' · 每轮 '+r.cost+' GJ')}">
      ${glyph(a.role)}<span><b>${name}</b><small>${esc(target)}</small></span>
      <span><b>${label}${odds}</b><small>Alt + F${r.slot-7}</small></span>
      <time>${pending&&!track?'—':period(track?track.left:r.left)}</time>
    </div>`
  }).join('')
  const incoming=groups.map(({role,sources})=>{
    const [name,color]=emitterRoles[role]
    return sources.map((r,j)=>{
      const seen=s.entities.some(e=>e.id===r.id)
      const selected=s.selected===r.id
      return `<button type="button" data-source="${esc(r.id)}" data-key="${role}-${esc(r.id)}-${j}" class="ew-row" style="--ink:${color};--left:${100*r.left/r.span}%" ${seen?'':'disabled'} aria-pressed="${selected}" title="选择干扰源 · ${w.blind?'阻塞期间不可锁定':w.jammed&&role!=='jammer'?'干扰期间仅可锁定定向干扰源':'Ctrl 锁定 · Ctrl + Shift 解锁'} · ${esc(r.name)}">
        ${glyph(role)}<span><b>${name}</b><small>${esc(r.name)}</small></span>
        <span><b>${strength(r)}</b><small>${selected?'已选中':seen?'选中来源':'失去信号'}</small></span>
        <time>${period(r.left)}</time></button>`
    }).join('')
  }).join('')
  return `${w.wash?`<div class="ew-row" data-key="wash" style="--ink:#efbd7c;--left:${100*w.wash/150}%">
        ${glyph('web')}<span><b>减速探针</b><small>一次脉冲</small></span><span><b>航速 −20%</b><small>同类刷新</small></span><time>${period(w.wash)}</time></div>`:''}${incoming?`<h4>接收　·　${w.count} 路<small>${w.blind?'仅可选中':w.jammed?'可反锁定向干扰源':'点击选中 · Ctrl 锁定'}</small></h4>${incoming}`:''}
    ${w.count>(w.in?.length||0)?'<p>仅列出部分来源，合计效果已全部计入。</p>':''}
    ${outgoing?`<h4>本舰　·　${w.out.length} 路<small>点击中槽控制</small></h4>${outgoing}`:''}`
}

function instruments(s,w){
  const receiver=shipSensor(s,s.self?.class)
  const cells=[['速度上限',number(w.speed)+' m/s'],['锁定距离',km(w.range)],['信号半径',number(w.signature)+' m'],
  ['扫描分辨率',w.resolution+' mm'],[receiver?receiver.name+'感应强度':'感应强度',w.strength.toFixed(1)],['扰断 / 稳定',(w.focus?'∞':w.points||0)+' / '+(w.core||0)]]
  if(w.wingPoints)cells.push(['中队扰断',w.wingPoints+' 点'],['最久剩余',period(w.wingLeft)])
  if(w.shear)cells.push(['炮台效能','−'+w.shear+'%'])
  if(w.decoy)cells.push(['制导效能','−'+w.decoy+'%'])
  return `<div class="ew-tel">${cells.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`
}

// Also available on a hull without electronic equipment. The report only
// selects. Explicit modifier orders on a local source use targeting.js.
export function receiverStrip(s,select){
  const root=document.getElementById('receivers')
  let open=false,scope=''
  const close=()=>{if(open){open=false;refresh()}}
  function refresh(){
    const m=s.self,w=m?.waves
    const local=s.id+'-'+s.scene?.sector?.id+'-'+s.scene?.sector?.orbit
    if(scope!==local){scope=local;open=false}
    if(!w||m.docked||!w.wash&&!w.count&&!w.wingPoints&&!w.out?.length){
      root.hidden=true
      open=false
      if(root.firstChild)updateDOM(root,'')
      return
    }
    const grouped=groupByEffect(w.in||[])
    const active=w.out||[]
    const [name,metric,tone]=head(w,active)
    const badges=grouped.map(({role,sources,lead})=>{
      const [kind,color]=emitterRoles[role]
      const tip=kind+' · '+sources.map(x=>x.name+' '+strength(x)+'　'+period(x.left)).join('\n')
      return `<i data-key="${role}" title="${esc(tip)}" style="--wave:${color};--how:${360*lead.left/lead.span}deg">${glyph(role)}${sources.length>1?`<b>${sources.length}</b>`:''}</i>`
    }).join('')
    const gap=(w.points||0)-(w.core||0)
    const advice=[w.wash&&'脉冲已命中，离开原位置不会清除减速。',w.blind?'范围阻塞期间不能锁定目标，干扰源也包括在内。':w.jammed&&'可锁定干扰源反击。其余目标的锁定已中断。',w.focus?'聚焦无法用稳芯器抵消。可脱离作用距离或使来源失锁。':gap>0?'核心稳定还差 '+gap+' 点。可接近星门或泊位。':w.points>0&&'核心已抵消当前扰断点数。',w.scram&&'微型推进器已停机。可使用加力推进器。'].filter(Boolean).join('')
    const body=open?`<section id="ew-report" data-key="report">
    <header>${icon('battle',18)}<b>电子战监视</b><button type="button" data-toggle-wave aria-label="收起电子战监视">${icon('close',15)}</button></header>
    ${instruments(s,w)}${advice?`<p>${advice}</p>`:''}<div class="ew-stream">${rows(s,w,grouped)}</div></section>`:''
    root.hidden=false
    root.dataset.tone=tone
    updateDOM(root,`<button id="ew-summary" data-key="summary" type="button" data-toggle-wave aria-expanded="${open}" aria-label="电子战监视 · ${name} · ${metric}" title="电子战监视 · 查看设备周期、干扰来源与实时舰况">
      <span>${icon('battle',18)}<b>${name}</b><small>${metric}</small></span>${badges}${icon(open?'down':'up',14)}</button>${body}`)
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-toggle-wave')) {open=!open;refresh();return}
    if(b.dataset.source && s.self?.waves?.in?.some(x=>x.id===b.dataset.source)){
      select(b.dataset.source)
      refresh()
    }
  })
  window.addEventListener('keydown',e=>{
    if(open&&e.key==='Escape'&&!document.querySelector('dialog[open]')){
      e.preventDefault()
      e.stopPropagation()
      close()
      root.querySelector('#ew-summary')?.focus({preventScroll:true})
    }
  },true)
  document.addEventListener('pointerdown',e=>{if(open&&!root.contains(e.target)&&!e.target.closest('#core-stabilizer,#field-screen'))close()})
  return refresh
}
