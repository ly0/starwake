// Shared, original signal glyphs for the market, fitting desk, module rack
// and the receiver strip. Public product data describes an ideal pulse.
// Everything in flight (including chance and time left) comes from Self.
import { escapeHTML as esc } from './icons.js'

import {ripples} from './rippledata.js'
const glyphs = {
  focusPoint: 'M2 6l6 6-6 6m20-12-6 6 6 6M7 12h10M12 3v5m0 8v5',
  focusBrake: 'M2 7l4 5-4 5m20-10-4 5 4 5M9 4v16m6-16v16',
  interdict: 'M3 12h18M12 3l-5 9 5 9m0-18 5 9-5 9M4 5l16 14',
  shackle: 'M4 4v5l4 3-4 3v5M20 4v5l-4 3 4 3v5M9 3l6 18M9 21l6-18',
  web: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l18 10M21 7 3 17M12 2v20M6 9l6-3 6 3v6l-6 3-6-3z',
  illuminate: 'M2 12h6m8 0h6M12 2v6m0 8v6M12 5a7 7 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0',
  dampen: 'M4 7a10 10 0 0 0 0 10M20 7a10 10 0 0 1 0 10M8 9a6 6 0 0 0 0 6M16 9a6 6 0 0 1 0 6M18 3 6 21',
  distort: 'M3 4h9l-3 5 9 6-3 5h6M2 20l8-7m4-3 8-6',
  shear: 'M4 4l6 6-6 6M20 8l-6 6 6 6M14 3l-4 18',
  decoy: 'M5 19l5-5m4-4 5-5M3 10h5V5M16 19v-5h5M4 4l16 16',
  jammer: 'M2 12h4l2-6 3 13 3-15 3 12 2-4h3M3 3l18 18',
  resolve: 'M3 11a9 9 0 0 1 18 0M6 11a6 6 0 0 1 12 0M12 11v10M8 21h8M10 12a2 2 0 1 1 4 0',
  surge: 'M4 18l8-6 8 6M4 10l8-6 8 6M12 16v5',
}
const areaRoles={rippleIlluminate:'illuminate',rippleWeb:'web',rippleDistort:'distort',rippleDampen:'dampen',rippleJammer:'jammer'}
export const emitterRoles = {
 rippleIlluminate:ripples[5365],rippleWeb:ripples[5366],rippleDistort:ripples[5367],rippleDampen:ripples[5368],rippleJammer:ripples[5369],
  focusPoint: ['聚焦干扰','#ff975d','阻止跃迁，核心稳定器无法抵消。'],
  focusBrake: ['聚焦扰断','#ff6353','阻止跃迁，并切断微曲、微跳与微跳力场。'],
  interdict: ['折航扰断', '#ff996e', '累加扰断点数。超过目标的核心稳定值即可阻止折航。目标仍可接近星门或泊位。'],
  shackle: ['近距扰频', '#ff7768', '扰断折航并切断微型跃迁和微型折跃推进器。加力推进器可继续工作。'],
  web: ['停滞缠绕', '#79dbfa', '压低速度上限，舰船按质量与惯性减速。多束缠绕叠加时效果递减。'],
  illuminate: ['目标标记', '#ffc86a', '放大目标的信号半径。友军新建锁定更快，部分武器更容易命中。'],
  dampen: ['感应抑制', '#af9aff', '同步压低锁定距离和扫描分辨率。超出新距离的锁定会丢失。'],
  distort:['复合武器扰断','#ed9ec1','炮台射程、失准与跟踪速度下降。导弹飞行时间、速度和爆炸效果也会受到影响。'],
  shear: ['炮台扰乱', '#f599da', '削弱炮台射程与横向追踪能力。对制导武器无效。'],
  decoy: ['制导扰乱', '#90baff', '缩短制导武器的有效距离，降低对小型、高速目标的伤害。'],
  jammer: ['多频干扰', '#f987a7', '每轮尝试一次，成功率取决于干扰强度与目标感应强度。受干扰的飞行员仍能锁定干扰源。'],
  resolve: ['感应增强', '#71e2c7', '提升本舰锁定距离、扫描分辨率和抗干扰能力。每舰限装一台。'],
  surge: ['折跃推进', '#78c8ff', '按推力与热态质量加速，同时放大信号半径。不能和其他推进器同时启动。每舰限装一台。'],
}
export const onboard = (a) => a.role === 'resolve' || a.role === 'surge'
export const waveRun = (m,i) => m.waves?.out?.find(x=>x.slot===i)
export const waveItem = (s,id) => s.products?.articles?.[id-5000]
export const moduleMarks = {
  web:'速度上限', illuminate:'信号半径', dampen:'锁定距离与分辨率', distort:'炮台射程与追踪', shear:'炮台射程与追踪', decoy:'射程与制导效能',
  resolve:'锁定距离与分辨率', reject:'感应强度', surge:'推力加成', bloom:'信号半径', points:'折航扰断强度',
  jammer:'干扰强度', reach:'最佳作用距离', draw:'每轮电容',
}
export const signOf = (key) => ['dampen','decoy','web','shear','distort'].includes(key)?'−':'+'
export const period = (ticks) => (ticks / 5).toFixed(1) + ' s'
export function waveUnit(k,n){
  k=areaRoles[k]||k
  if (k==='points') return n+' 点'
  if (k==='jammer') return n.toFixed(1)
  if (k==='reach'||k==='falloff') return n/1000+' km'
  if (k==='draw') return n+' GJ'
  if (moduleMarks[k]) return signOf(k)+n+'%'
}
export function glyph(role,w=18){
  return `<svg width="${w}" height="${w}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[areaRoles[role]||role]||glyphs.jammer}"/></svg>`
}
export const waveMetric = a=> a.stats.points ? waveUnit('points',a.stats.points) : waveUnit(a.role,a.stats[a.role])
export function waveDetail(a){
  const [title,color,help]=emitterRoles[a.role]
  const x=a.stats
  const reach=x.reach/1000,tail=(x.falloff||0)/1000
  const metric = waveMetric(a)
  const range=onboard(a)?'仅限本舰':reach+' km'+(tail?' + '+tail+' km':'')
  const graph=tail?rangeCurve(reach,tail,color):''
  return `<section class="ew-spec" style="--tone:${color}">
    <header>${glyph(a.role,22)}<strong>${title}</strong><b>${metric}</b></header>
    <div><span>${range}</span><span>${x.draw} GJ</span><span>${x.cycle/1000} 秒 / 轮</span></div>
    ${graph}<p>${help}</p></section>`
}
function rangeCurve(opt,tail,color){
  const end=opt+2*tail
  const path=Array.from({length:65},(_,i)=>{
    const f=Math.max(0,(end*i/64-opt)/tail)
    return (i?'L':'M')+(i*4)+' '+(40-34*2**(-f*f)).toFixed(2)
  }).join('')
  const bands=[opt,opt+tail,end].map(x=>x*256/end)
  return `<div class="ew-curve" title="在最佳距离内保持完整强度，超出两段衰减距离时中断投射">
    <svg viewBox="0 0 256 42" preserveAspectRatio="none" aria-hidden="true">
      <path d="${path} V41 H0Z" fill="${color}" opacity=".09"/>
      <path d="M0 40H256 M0 23H256 M${bands[0]} 0v42 M${bands[1]} 0v42" stroke="currentColor" stroke-opacity=".4" stroke-dasharray="2 4"/>
      <path d="${path}" stroke="${color}" fill="none" stroke-width="1.8"/>
      ${bands.map((x,i)=>`<circle cx="${x}" cy="${[6,23,37.875][i]}" r="2.5" fill="${color}"/>`).join('')}
    </svg><small><span>${opt} km　100%</span><span>${opt+tail} km　50%</span><span>${end} km　6.25%</span></small></div>`
}

export function waveCell(s,i,raw,a,key,label){
  const m=s.self, r=waveRun(m,i), x=a.stats
  const [role,tint,help]=emitterRoles[a.role]
  const active=r&&r.state!=='cooling'
  const pending=r?.state==='acquire'
  const track=pending&&m.sensors?.tracks?.find(t=>t.id===r.target)
  const aim=r?.target&&s.entities.find(e=>e.id===r.target)
  const left=track?track.left:r?.left
  const total=track?track.total:r?.span
  const delay=left>0 ? (left/5).toFixed(left>=50?0:1) : ''
  const arc=total?(1-left/total)*360:0
  const scram=a.role==='surge'&&m.waves?.scram
  const report=r?pending?'锁定中':r.state==='miss'?'干扰未命中':!active?'冷却中':!r.repeat?'本轮结束后关闭':'循环中':scram?'推进受阻':''
  const state=raw<0?'离线':report||role
  const verb=m.docked||raw<0?'打开装配':pending?'取消待机':r?active&&r.repeat?'本轮结束后关闭':state:onboard(a)?'启动':'锁定并启动'
  const tip=[
    label+' · '+a.name+' ['+key+']',
    state+(aim?' · '+aim.name:'')+(delay?' · '+delay+' s':''),
    [waveMetric(a),x.reach?x.reach/1000+' km'+(x.falloff?' + '+x.falloff/1000+' km':''):'本舰',x.cycle/1000+' 秒 / 轮',(r?.cost||x.draw)+' GJ'].join(' · '),
    r&&a.role==='jammer'&&!pending&&active?'本轮成功率 '+r.power+'%':'',
    help,verb+'　·　右键查看选项',
  ].filter(Boolean).join('\n')
  const cls=[raw<0&&'offline',r&&'executing',r&&'ew-'+r.state,r&&!r.repeat&&'ew-last',scram&&'ew-blocked'].filter(Boolean).join(' ')
  return `<button type="button" class="fc-cell fc-lab fc-wave ${cls}" data-key="wave-${i}-${raw}" data-flight="${i}" data-gear-type="${a.role}" style="--arc:${arc.toFixed(2)}deg;--wave:${tint}" aria-keyshortcuts="${key}" title="${esc(tip)}" aria-label="${esc(a.name+' · '+verb)}" aria-pressed="${!!active}">
  <img class="fit-pic" src="/art/mill/${a.art}.webp" alt="" draggable="false"><i class="fc-bezel"></i><kbd>F${i%8+1}</kbd>
  <i class="ew-kind">${glyph(a.role,13)}</i>${raw<0||r||scram?`<em>${raw<0?'停':scram?'禁':pending?'锁':r.state==='miss'?'失':r.state==='cooling'?'冷':''}${r?delay:''}</em>`:''}</button>`
}

