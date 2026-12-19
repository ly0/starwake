import { esc as escapeHTML } from './chartkit.js'
import { icon, num } from './icons.js'
import { pick, go } from './controls.js'
import { shipImg } from './ui.js'
import { vehicleSpec, capsuleClass } from './capspec.js'
import { systemOf, stars, gradeTint } from './galaxy.js'
import { ports, classes, gradeOf, admits, ratingText, commission } from './dockratings.js'

const badges = ['—','✓','↑']
const labelOf = (h) => h.name + '　·　' + h.code
const sign = (x) => x.mark+' '+x.facility
function localSites(s,h,id,port){
  const sector=s.scene.sector.id, star=stars[sector]
  const noTransit=h.capital && star.security>=.5
  const sites=(s.brief.citadels||[]).filter(x=>systemOf(x.port)===sector &&
    ports.some(p=>p.item===port.item && (p.item===x.variant || x.variant>=5332 && x.variant<=5340 && p.item===5330+x.size)))
  if(noTransit) return '本星系为高安，旗舰不可驶入。'
  if(!port.item) return h.capital===2?'本站无法接收超级旗舰。':'请在总览选择常规空间站，查看本舰停靠许可。'
  if(!sites.length)return '当前星系没有可见的同级设施。'
  return sites.slice(0,5).map(x=>{
    const reason=x.restricted?'无访问权限':(admits(port,h)!==1?ratingText[admits(port,h)]:
      id===s.self.class&&x.reason?x.reason:x.status||'查看停靠许可')
    return `<span>${escapeHTML(x.name)}　·　${escapeHTML(reason)}</span>`
  }).join('') + (sites.length>5?'　等 '+sites.length+' 座':'')
}
const card = (h) => [
  ['舰长', num(h.length)+' m'],['普通货舱',num(h.hold||0)+' m³'],
  ...[['舰船维护舱',h.hangar],['舰队机库',h.cargoAux],['矿物舱',h.miningHold],
     ['基础设施舱',h.infrastructure],['舰载机舱',h.fighterBay]].filter(([,n])=>n>0).map(([k,n])=>[k,num(n)+' m³'])
].map(([k,n])=>`<span>${k} <b>${n}</b></span>`).join('')

export function dockGuide(s,v){
  const list = s.catalog.hulls.map((h,i)=>({i,h})).concat({i:capsuleClass,h:vehicleSpec(s.catalog,capsuleClass)})
  const selected=list[v.berthShip]||list[s.self.class]||list[0]
  const {h,i}=selected
  const group=gradeOf(h)
  const col=ports[v.dockCol]?v.dockCol:h.capital===2?3:h.line==='CI'?8:0
  const x=ports[col], state=admits(x,h)
  const hero=h.capital===2?'仅可常规停靠获准的 XL 城塞':h.capital?'禁入高安 · 须满足设施访问权限':h.line==='JF'?'可经星门进高安 · 跳跃目的地有限制':'常规泊位 · 需满足访问权限'
  const cells=classes.map(([name],k)=>{
    const {i:id,h:model}=k===group?selected:list.find(y=>gradeOf(y.h)===k)
    const heads=pick(name,{berthShip:id},'dg-left'+(k===group?' current':''))
    return heads + ports.map((p,j)=>{
      const r=admits(p,model)
      const desc=name+' · '+sign(p)+' · '+ratingText[r]
      return `<button type="button" class="dg-cell dg-${r} ${k===group?'dg-row':''} ${j===col?'dg-col':''}" data-do="pick" data-changes='${JSON.stringify({berthShip:id,dockCol:j})}' data-rating="${r}" aria-label="${desc}" title="${desc}" aria-pressed="${j===col && k===group}">${badges[r]}</button>`
    }).join('')
  }).join('')
  const options=classes.map(([name],k)=>{
    const rows=list.filter(x=>gradeOf(x.h)===k)
    return `<optgroup label="${name} · ${rows.length}">${rows.map(({i:id,h:model})=>`<option value="${id}" ${i===id?'selected':''}>${escapeHTML(labelOf(model))}</option>`).join('')}</optgroup>`
  }).join('')
  const star=stars[s.scene.sector.id]
  const build=commission(x,h)
  return `<div class="dg-guide">
    <header class="dg-header">
      <label><span>查询舰型</span><select data-dockship data-ct aria-label="查询舰型">${options}</select></label>
      ${pick('当前舰船',{berthShip:s.self.class},'small')}
      <div class="dg-legend">${ratingText.map((t,j)=>`<span><b class="dg-${j}">${badges[j]}</b> ${t}</span>`).join('')}</div>
    </header>
    <div class="dg-layout"><div class="dg-chart">
      <div class="dg-grid"><span>舰型 / 设施</span>
        ${ports.map((p,j)=>pick(`<em>${p.facility}</em><b>${p.mark}</b>`,{dockCol:j},'dg-top'+(col===j?' current':''))).join('')}
        ${cells}
      </div>
      <div class="dg-rule">箭头表示设施可交付该级新舰。离港后无法驾该舰返泊。点击格子查看建造条件与本地设施。</div>
      <div class="dg-local"><strong>${escapeHTML(star.name)}　<span style="color:${gradeTint(star.security)}">${star.security.toFixed(1)}</span>　·　${sign(x)}</strong><small>${localSites(s,h,i,x)}</small></div>
    </div>
    <aside class="dg-detail">
      <div class="dg-cover">${shipImg(i)}<div><small>${escapeHTML(h.code)}　/　${escapeHTML(h.family)}</small><strong>${escapeHTML(h.name)}</strong></div></div>
      <div class="dg-data">${card(h)}</div>
      <div class="dg-port">${x.item?`<img src="art/mill/${x.item}.webp" alt="">`:icon('station',57)}
        <div><small>${sign(x)}</small><strong class="dg-${state}">${ratingText[state]}</strong></div></div>
      <p>${hero}。${build?build+'。':''}</p>
      <div class="dg-links">
        <button type="button" class="small dg-compare" data-do="comparePort" data-hull="${i}" data-port="${x.item}" title="按同一把标尺查看所选舰船与设施">${icon('ruler',15)}同尺对照</button>
        ${i<capsuleClass?go('ship','查看舰船',{tab:'fleet',item:i},'small primary'):''}
        ${build?go('market','船台建造',{tab:'supply',keel:i},'small'):''}
        ${x.item?go('market','设施市场',{tab:'supply',product:x.item},'small'):''}
      </div>
    </aside></div>
  </div>`
}
