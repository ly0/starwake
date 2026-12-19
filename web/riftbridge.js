import { fieldConsole } from './operationflight.js'
import { claimStrip, homeStrip } from './claimband.js'
import { pulseCourse, pulseTrial } from './pulsecourse.js'
import { range3 } from './spatial.js'
import { dist, icon, escapeHTML as esc } from './icons.js'
import { roman, seconds } from './ui.js'
import { reachKind } from './reach.js'

// Keep the ship buttons bound to stable ids as the formation crosses.
// The pilot's overview filter, lock and selected object are independent.
function contact(s, e) {
  const repair = e.variant === 3
  const selected = e.id === s.selected
  const role = repair ? '修复' : e.kind === 'warden' ? '守望者' : '来袭'
  const name = esc(e.name),
    id = esc(e.id)
  const str = dist(e.distance),
    hull = Math.max(0, Math.min(100, (100 * e.hp) / e.maxHp))
  const title = `${name} · ${role}　${str}　护盾 ${e.shield || 0}　舰体 ${e.hp}/${e.maxHp}`
  return `<button type="button" data-key="${id}" data-rift-contact="${id}" class="echo-vessel${repair ? ' mender' : ''}" aria-pressed="${selected}" aria-label="${title}" title="${title}">${icon(repair ? 'repair' : e.kind, 15)}<span><strong>${e.kind === 'warden' && !s.scene?.rift?.reef ? '寂海守望者' : name}</strong><small>${str}</small></span><i style="width:${hull.toFixed(1)}%"></i></button>`
}
const gap = (m) => dist(Math.abs(m) / 1000)
function warning(s, r) {
  if (!r.pulse) return ''
  const plan = pulseCourse(s)
  const inside = plan?.now ?? (range3(s.me, r) - r.radius) * 1000
  const hot = inside <= 0
  const margin = plan?.margin
  const fringe = Math.max(1, plan?.precision ?? Math.sqrt(75))
  const now = Math.abs(inside) <= fringe ? '临界' : (hot ? '圈内差 ' : '圈外 ') + gap(inside)
  const atEnd =
    plan?.cut ||
    (margin == null
      ? ''
      : Math.abs(margin) <= fringe
        ? '全速临界'
        : '预计' + (margin <= 0 ? '差 ' : '余 ') + gap(margin))
  const hint =
    '立即以 100% 推力向外巡航，替换当前航向。按现速、惯性和已开启的增压估算结算时的余量，未计网络延迟和其他舰船的挤碰。空格停止推进。'
  return `<div class="hazard echo-pulse${hot ? ' hot' : ''}" data-key="surge">
  ${icon('flare', 18)}<span><b>脉冲 ${(r.pulse / 5).toFixed(1)} s</b><small>${now}</small></span>
  ${plan?.axis ? `<button type="button" data-act="turnOut" title="${hint}" aria-label="向外全速巡航">${icon('boost', 16)}向外全速</button>` : ''}
  <span class="escape-readout" title="${hint}"><b>${atEnd}</b>${plan?.axis ? `<small>${margin <= 0 && !s.self.boost ? '可尝试按 3 增压' : '按全速估算'}</small>` : ''}</span>
  <i style="width:${Math.min(100,100*r.pulse/(r.objective?24:21)).toFixed(1)}%"></i></div>`
}

export function interference(m,write) {
 const view=document.getElementById('distortions')
 if(!view)return
 const x=m.distortion||{}, rows=[]
 const row=(name,value,left)=>{
  if (left>0) rows.push(`<span data-key="${name}"><small>${name}</small><strong>${value}</strong><time>${(left/5).toFixed(1)} s</time></span>`)
 }
 if(!m.docked){
  row('跃迁','受阻',x.tether)
  if(m.combat?.jam)row('电容','回充受抑',m.combat.jam)
  for(const [key,tag,sign] of [['slow','推进','−'],['sensor','锁定距离','−'],['attenuation','设备射程','−'],['signature','信号半径','+']]){
   if(x[key])row(tag,sign+x[key][0]+'%',x[key][1])
  }
 }
 if(!rows.length && view.hidden)return
 view.hidden=!rows.length
 write(view,rows.join(''))
}

export function waveConsole(s) {
  const r = s.scene.rift
  if (!r || s.self.docked || !s.me) return ''
  if (r.objective) return fieldConsole(s,r,warning(s,r))
  const live = s.entities
    .filter((e) => ['raider', 'warden'].includes(e.kind) && e.hp > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1))
  const first = live.reduce((nearest, e) => (!nearest || e.distance < nearest.distance ? e : nearest), null)
  const label = r.next
    ? (r.wave ? '增援 ' : '集结 ') + (r.next / 5).toFixed(1) + ' 秒'
    : `${r.wave} / ${r.post?s.self.antenna?.waves||r.wave:r.waves||3}　敌舰 ${r.remaining}`
  const unit = first?.id || r.id
  const k=reachKind(s.scene.sector.orbit)
  const title=r.post?r.name:k===11?'深渊 · 第 '+((s.scene.sector.orbit&7)+1)+' 层':k?r.name:r.name+' '+roman[r.level]
  return `<div class="echo-bridge" data-key="${esc(r.id)}">
    <button type="button" class="echo-clock" data-key="echo-${esc(unit)}" data-rift-contact="${esc(unit)}" title="${first ? '选中最近的来袭舰船' : k?'选中当地设施':'选中观测站'}">${icon('breach')}<b>${esc(title)}</b><span>${label}</span><time>${seconds(r.time / 5)}</time></button>
    ${claimStrip(s)}
    <div class="echo-contacts" role="group" aria-label="${s.nearArray || k || r.post ? '本波舰船' : '回航'}">${s.nearArray || k || r.post ? live.map((e) => contact(s, e)).join('') : homeStrip(s)}</div>
    ${s.nearArray ? warning(s, r) : ''}
  </div>`
}

// Distances share one linear scale. The gold rule denotes the radius,
// even when neither line clears it. Text describes the signed margin.
export function pulseStudy(s, level) {
  const study = pulseTrial(s.brief?.stats?.drive, level)
  if (!study) return ''
  const { radius, free, boost, cost } = study
  const scale = 97 / Math.max(radius, free.metres, boost.metres)
  const row = (label, p) => {
    const value = (p.metres * 0.001).toFixed(2) + ' km'
    const gap =
      Math.abs(p.margin) < 1
        ? '临界'
        : (p.margin > 0 ? '余 ' : '差 ') + Math.round(Math.abs(p.margin)).toLocaleString('zh-CN') + ' m'
    return `<div class="escape-example ${p.margin > 0 ? 'outside' : ''}"><span>${label}</span><div><i style="width:${(p.metres * scale).toFixed(2)}%"></i></div><b>${value}</b><small>${gap}</small></div>`
  }
  const hint = free.margin > 0 ? '全速巡航可脱离' : boost.margin > 0 ? '起步时需增压' : '请提前带速进入第三波'
  return `<div class="pulse-study" style="--perimeter:${(radius * scale).toFixed(2)}%" aria-label="守望者脉冲离场试算">
    <div>${icon('flare', 16)}<strong>脉冲避险</strong><span>静止起步 · 4.2 秒</span><em>半径 ${(radius / 1000).toFixed(1)} km</em></div>
    ${row('全速', free)}
    ${row('全速＋3', boost)}
    <footer>${hint}　·　增压耗能 ${cost}${s.self.energy < cost ? '（当前不足）' : ''}</footer>
  </div>`
}
