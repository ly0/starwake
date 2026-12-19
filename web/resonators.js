import { pilotingPod } from './capspec.js'
import { icon, num } from './icons.js'
import { empty, button, pick, go } from './controls.js'
import { price, shipImg } from './ui.js'
import { orderGrid } from './mandate.js'
import { records } from './jurisdiction.js'
import { unpack, fitted, labelOf, headOf, partNo } from './fitdata.js'
import { feed, teammates, groupLoad } from './fitmedia.js'
import {numbers} from './fitphysics.js'
import { simulate } from './workshop.js'
const time = (ticks) => (ticks / 5).toFixed(1) + ' s'
const image = (id) => `<img class="res-image" draggable="false" alt="" src="media/resonance/${id}.webp">`
const draw = (d, lens) => Math.ceil((d.draw * lens.draw) / 100)
export function activeCore(s) {
  if (pilotingPod(s)) return
  const m = s.self
  if (!s.features?.emitters || !s.catalog?.emitters || !m) return
  const fit=s.features?.equipment&&s.brief?.career&&unpack(s,fitted(s))
  if(fit&&!fit.primary)return
  const rack = m.rack || {},
    hull = m.class || 0,
    id = rack.head?.[hull] || 0,
    lens = rack.lens?.[hull] || 0
  const spec = s.catalog.emitters[id],
    band = s.catalog.lenses[lens]
  if (!spec || !band) return
  if (fit && (fit.hull !== hull || headOf(fit) !== id)) return
  const group = fit ? teammates(s, fit, fit.primary - 1) : []
  const load = fit ? groupLoad(s, fit, group) : {
    loaded: rack.loaded?.[hull] || 0,
    loading: rack.loading?.[hull] || 0,
    empty: [],
  }
  return {
    rack,
    fit,
    hull,
    id,
    lens,
    band,
    spec,
    combat: m.combat || {},
    group,
    ...load,
    tuning: rack.tuning?.[hull] || 0,
    stock: rack.stock?.[id] || 0,
  }
}
// Show a warning for an empty magazine, never for an empty reserve alone.
// Packs are shared per weapon type. One invoice fills online mounts in
// channel order (sim/battery.go), it cannot be aimed at an arbitrary slot.
export function resupply(s) {
  const c = activeCore(s)
  if (!c || s.brief?.career?.active !== c.hull) return []
  const { fit, rack, hull } = c
  if (s.features.equipment && fitted(s) && !fit) return []
  const needs = []
  for (const [id, spec] of s.catalog.emitters.entries()) {
    if (!spec.magazine || !owns(c, id) || (id === 4 && c.combat.flying)) continue
    let missing = 0
    const empty = []
    if (fit) {
      fit.slots.forEach((raw, i) => {
        // partNo rejects powered-down equipment.
        if (partNo(raw) !== id) return
        const { rounds, ticks } = feed(s, fit, i)
        missing += spec.magazine - rounds
        if (!rounds && !ticks) empty.push(i)
      })
    } else if (id === c.id && !c.loaded && !c.loading) {
      missing = spec.magazine
      empty.push(-1)
    }
    const stock = rack.stock?.[id] || 0
    if (!empty.length || missing <= stock) continue
    const primary = !fit || empty.some((i) => c.group.includes(i))
    const blocked = !stock && primary && c.group.length > 1
    const packs = Math.ceil((missing - stock) / spec.magazine)
    needs.push({
      id, hull, spec, primary, blocked, stock, packs,
      order: rack.order || 0,
      slots: fit ? empty.map(labelOf).join('、') : '主回路',
    })
  }
  return needs.sort((a, b) => Number(b.primary) - Number(a.primary))
}
function phase(s, c) {
  const m = s.self,
    { combat: q, loaded, stock, spec: d, loading, tuning, band } = c
  if (tuning) return ['调频', time(tuning), 1 - tuning / 10]
  if (loading) return ['装填', time(loading), 1 - loading / d.reload]
  if (q.returning) return ['返航', q.returning + ' 架', 1]
  if (q.flying) return ['离舰', q.flying + ' 架', 1]
  if (d.magazine > 0 && loaded < 1 && !stock)
    return ['耗尽', m.docked ? '请补给' : '返港补给', 0]
  const j=c.fit?.primary===28?8:c.fit?.primary-1
  const running=c.fit?m.sensors?.runs?.[j]:m.fire
  const cooldown=c.fit?m.rack?.switches?.cycles?.[j]:m.cooldown
  const track=c.fit&&running&&m.sensors?.tracks?.find(t=>t.id===running)
  if(track?.waiting||track?.left)return ['锁定中',track.waiting?'接近中':time(track.left),1-track.left/Math.max(1,track.total)]
  if (running && m.energy < draw(d, band))
    return ['回充', m.energy + ' / ' + draw(d, band), m.energy / draw(d, band)]
  if (cooldown) return ['循环', time(cooldown), Math.max(0, 1 - cooldown / d.cycle)]
  if (!c.fit && m.sensors?.fire) return ['锁定中', '等待信号', 0]
  if (running) return ['追踪', m.reach + ' km', 1]
  return ['待命', d.magazine ? loaded + ' / ' + d.magazine : '电容供能', 1]
}

export function quickCircuit(s, c, tip) {
  const { id, spec: d, band, loaded, stock } = c
  const [action, info, rate] = phase(s, c)
  if (tip)
    return [
      d.name,
      band.name,
      '射程 ' + s.self.reach + ' km',
      '周期 ' + time(d.cycle),
      draw(d, band) + ' 电容',
      action + ' ' + info,
      c.group.length > 1 && d.magazine && '可齐射 ' + loaded + ' 轮',
      d.magazine && '备舱 ' + stock,
      s.self.docked ? '点击整备' : s.self.fire || s.self.sensors?.fire ? '点击停火' : '启动主回路',
      c.fit?'右键或长按槽位查看操作':'右键或 Shift+F1 查看主回路',
    ]
      .filter(Boolean)
      .join(' · ')
  const count = d.magazine > 0 ? loaded : ''
  return `<span class="res-module" style="--res:${d.tone};--cycle:${rate}turn" data-pulse="${id}" data-phase="${action}">${image(id)}<small>${count}</small></span>`
}
export function statusLine(s) {
  const c = activeCore(s)
  if (!c) return ''
  const { spec: d, combat: q } = c
  const [action, info] = phase(s, c)
  const phaseText =
    c.loading || c.tuning || q.flying || action === '回充' || action === '耗尽'
      ? action + ' ' + info
      : q.queued
        ? '在途 ' + q.queued
        : q.focus
          ? '聚束 ' + q.focus + '/4'
          : q.last
            ? '生效 ' + q.last
            : ''
  return ` <button type="button" class="res-status" data-act="battery" title="${c.fit?'弹药与频段 · 主组 '+labelOf(c.fit.primary-1):'查看主回路 · Shift+F1'}" style="color:${d.tone}">${d.role}${phaseText ? ' · ' + phaseText : ''}</button>`
}
function rackOrder(s, c, id, mode, quote) {
  return {
    ...orderGrid(s),
    op: 'battery',
    mode,
    slot: id,
    value: c.hull,
    ref: c.rack.order || 0,
    price: quote,
  }
}
export function action(op, data, { s, confirm, commit, act, close }) {
  if (op === 'practice') {
    close()
    return act('offerDuel')
  }
  if (op !== 'resonance') return
  const c = activeCore(s),
    id = Number(data.core),
    d = s.catalog.emitters?.[id]
  if (!c || !d) return
  const mode = data.mode,
    cost = mode === 'supply' ? d.pack : mode === 'license' ? d.price : 0
  const packet = rackOrder(s, c, id, mode, mode === 'tune' ? Number(data.band) : cost)
  if (!cost) {
    commit(packet)
    return
  }
  const supply = mode === 'supply',
    header = supply ? '采购补给' : '授权与装配'
  const note = supply
    ? '购入 ' + d.magazine + ' 份补给，按槽位顺序补充同型装备，余量进入备舱。'
    : '立即装上本舰，全部舰体可在港口共用授权。' +
      (d.magazine ? '含 ' + d.magazine * 2 + ' 份初始补给。' : '')
  confirm(
    header + ' · ' + d.name,
    note + '本次支付 ' + num(cost) + ' CR，余额 ' + num(s.self.credits - cost) + ' CR。',
    () => commit(packet),
    supply ? '确认采购' : '购买并装配',
  )
}
function panelButton(id, mode, text, why = '', cls = '', extra = {}) {
  return button('resonance', text, { mode, core: id, ...extra }, 'res-ctl ' + cls, why)
}
const owns = (c, i) => !i || !!(c.rack.owned & (1 << i))
function library(s, v, c, id) {
  return `<aside class="res-library"><div class="res-heading"><b>回路序列</b><small>0${s.catalog.emitters.filter((d, i) => owns(c, i)).length} / 06</small></div>
 <div class="res-items">${s.catalog.emitters
   .map((d, i) => {
     const on = c.id === i
     const note = on ? c.fit?'主组':'已装配' : c.fit?.slots.includes(i+21)?'已装配': owns(c, i) ? '已授权' : num(d.price) + ' CR'
     return `<button type="button" data-do="pick" data-changes='{"core":${i},"preview":null,"apart":false}' data-res="${i}" aria-pressed="${i === id}" style="--tone:${d.tone}">${image(i)}<span><b>${d.name}</b><small class="${on ? 'res-on' : ''}">${note}</small></span><em>${d.role}</em></button>`
   })
   .join('')}</div></aside>`
}
function measures(s, c, id, b) {
  const d = s.catalog.emitters[id],
    lens = s.catalog.lenses[b],
    m = s.self
  const stats = s.brief.stats,
    range = c.fit?numbers(s,c.fit).reach:simulate(s,c.hull,s.brief.career.installed[c.hull]).range
  const reach = id === c.id && b === c.lens ? m.reach : Math.round((range * d.span * lens.span) / 1000) / 10
  const damage = Math.max(1, Math.floor((stats.damage * d.strength * lens.strength) / 10000))
  return {
    reach,
    damage,
    cost: draw(d, lens),
    rate: ((5 * damage) / d.cycle).toFixed(1),
    effective: Math.min(reach, stats.receiver?.range || reach),
  }
}
function details(s, v, c, id, b) {
  const d = s.catalog.emitters[id],
    on = c.id === id,
    owned = owns(c, id),
    m = s.self
  const live = measures(s, c, c.id, c.lens),
    preview = measures(s, c, id, b)
  const port = m.docked ? '' : '请先停靠空间站'
  const reason =
    m.action === 'slip' || m.action === 'cross'
      ? '跃迁中不可操作'
      : c.tuning || c.loading
        ? '正在调整主回路'
        : c.combat.flying
          ? '请先召回机群'
          : ''
  const funds = (cost) => port || (m.credits < cost ? '余额不足' : '')
  const salvo = on && d.magazine && c.group.length > 1
    ? (c.empty.length ? c.empty.map(labelOf).join('、') + ' 空匣。' : '') +
      '每轮齐射消耗 ' + c.group.length + ' 发，按组内余量最少的武器计。'
    : ''
  const full = c.loaded >= d.magazine,
    store = c.rack.stock?.[id] || 0
  const lens = s.catalog.lenses[b]
  const row = (label, was, value, unit, inverse = false) => {
    const delta = Math.round((Number(value) - Number(was)) * 10) / 10
    return `<div class="res-measure"><small>${label}</small><b>${value} <span>${unit}</span></b><em class="${delta === 0 ? '' : delta > 0 !== inverse ? 'gain' : 'loss'}">${delta ? (delta > 0 ? '+' : '') + delta : '—'}</em></div>`
  }
  const tune = on && b !== c.lens
  return `<section class="res-details"><div class="res-heading"><b>本舰试算</b><small>${!on || tune ? '对比当前装配' : '当前装配'}</small></div>
 <div class="res-grid">
 ${row('标称射程', live.reach, preview.reach, 'km')}
 ${row('激活周期', (c.spec.cycle / 5).toFixed(1), (d.cycle / 5).toFixed(1), 's', true)}
 ${row('基础强度', live.damage, preview.damage, '点')}
 ${row('每次耗能', live.cost, preview.cost, '点', true)}
 </div>
 <div class="res-span"><div>锁定上限 <b>${s.brief.stats.receiver.range} km</b>　可用距离 <b>${preview.effective} km</b></div>
 <div class="res-range" title="彩色段为可用距离，白线为锁定上限"><i style="width:${(100 * preview.effective) / Math.max(preview.reach, s.brief.stats.receiver.range)}%"></i><u style="left:${(100 * s.brief.stats.receiver.range) / Math.max(preview.reach, s.brief.stats.receiver.range)}%"></u></div></div>
 <div class="res-heading"><b>频段</b><small>${on && !m.docked ? '在航切换 · 停火 2 秒' : '本舰共用 · ' + c.band.name}</small></div>
 <div class="res-band">${s.catalog.lenses.map((x, j) => pick(x.name + (j === c.lens ? ' •' : ''), { preview: j }, (b === j ? 'res-choice ' : '') + 'res-signature')).join('')}</div>
 <p class="res-band-data">强度 ${lens.strength}%　射程 ${lens.span}%　耗能 ${lens.draw}%</p>
 <div class="res-stores">
 ${d.magazine ? `<span>${on && c.group.length > 1 ? '齐射' : '装载'} <b>${on ? c.loaded : Math.min(store, d.magazine)}/${d.magazine}</b>　备舱 <b>${store}</b></span><small>补充 ${time(d.reload)}</small>` : '<span>电容直供</span><small>无需补给品</small>'}
 </div>
 <div class="res-operations">
 ${!on && c.fit ? go('ship','选择槽位',{tab:'outfit',equipment:id+21},'res-ctl primary'):!on ? (owned ? panelButton(id, 'mount', '装到本舰', port, 'primary') : panelButton(id, 'license', '购买并装配　' + price(d.price), funds(d.price), 'primary')) : ''}
 ${tune ? panelButton(id, 'tune', '切换至' + lens.name, reason, 'primary', { band: b }) : ''}
 ${(c.fit?id===4:on) && !tune && c.combat.flying ? panelButton(id, 'recall', '召回机群', c.combat.returning ? '正在返航' : '', 'primary') : on && !tune && d.magazine ? panelButton(id, 'reload', c.loading ? '装填中' : full ? '已装满' : '重新装填', reason || (full ? '已装满' : !store ? '备舱已空' : ''), 'primary') : ''}
 ${owned && d.magazine ? panelButton(id, 'supply', '补给 ×' + d.magazine + '　' + price(d.pack), funds(d.pack)) : ''}
 ${on && !tune && !d.magazine ? '<span class="res-mounted">已装配 · ' + c.band.name + '</span>' : ''}
 </div>
 <p class="res-foot">${c.fit&&!on?'换装时可在装配窗口选择一个空槽，保留已有装备。':!on && port ? '在航仅供预览，停靠后可采购与换装。' : !on && b !== c.lens ? '装配时保留' + c.band.name + '频段，装好后可再调频。' : !on && !owned && m.credits < d.price ? '余额不足，还差 ' + num(d.price - m.credits) + ' CR。' : !owned && d.magazine ? '含 ' + d.magazine * 2 + ' 份补给，授权可在舰体间共用。' : tune && reason ? reason : on && d.magazine ? salvo || '用尽自动装填，补给在各舰体间共用。' : '强度为未计入目标特性和增效的首轮理论值。'}</p>
 </section>`
}

export function render(s, v) {
  if (pilotingPod(s)) return v.records ? records(s,v) : empty('太空舱没有武器槽', '登上舰船后才能使用交战设备。',go('ship','查看私人机库',{tab:'fleet'})+pick('交战规约',{records:true}),'ship')
  const c = activeCore(s)
  if(!c&&s.brief?.stats?.equipment&&!s.brief.stats.equipment.group){
     if(v.records)return records(s,v)
     return empty('未启用交战装备','选择高槽或无人机挂舱，装配并启用一个交战回路。',go('ship','前往装配',{tab:'outfit'})+pick('交战规约',{records:true}),'ship')
  }
  if (!c || s.brief?.career?.active !== c.hull || !s.brief?.stats?.receiver) return empty('正在同步装配')
  const id = v.core ?? c.id,
    d = s.catalog.emitters[id],
    b = v.preview ?? c.lens
  const [status, detail, rate] = phase(s, c)
  const q = c.combat,
    m = s.self
  const current = s.catalog.hulls[c.hull]
  const flags = [
    q.jam && '干扰 ' + time(q.jam),
    q.last && '上次生效 ' + q.last,
    q.applied && '耦合 ' + q.applied + '%',
    q.focus && '聚束 ' + q.focus + '/4',
    q.queued && '在途 ' + q.queued,
  ].filter(Boolean)
  const art = `<div class="res-canvas" data-model="-1" data-persist data-resonator="${id}" data-explode="${+!!v.apart}" data-key="${id}">${image(id + (v.apart ? '-open' : ''))}</div>`
  return `<article class="res-bench" style="--res:${d.tone}">
 <header class="res-mast">${shipImg(c.hull)}<div><b>${current.name}</b><small>${c.fit?labelOf(c.fit.primary-1):'F1'}　${c.spec.name} · ${c.band.name}</small></div>
 <div class="res-docket">${pick(icon('tune', 16) + ' 主回路', { records: false }, !v.records ? 'res-choice' : '')}${pick(icon('shield', 16) + ' 交战规约', { records: true }, v.records ? 'res-choice' : '')}</div>
 </header>
 ${
   v.records
     ? records(s, v)
     : `<div class="res-main">
 ${library(s, v, c, id)}
 <section class="res-table">
 <div class="res-plate">
 <div class="res-reticle" aria-hidden="true"></div>
 ${art}
 <div class="res-grade"><span>0${id + 1}　/　06</span><b>${d.role}</b></div>
 <div class="res-strip">${pick(icon('tune', 15) + (v.apart ? ' 组合' : ' 分解'), { apart: !v.apart }, 'res-split')}</div>
 <small class="res-gesture">拖动旋转　·　滚轮缩放　·　双击复位</small></div>
 <div class="res-desc"><div><h2>${d.name}</h2><span>${id === c.id ? '本舰当前装备' : owns(c, id) ? '已授权' : '未授权'}</span></div><p>${d.detail}</p></div>
 </section>
 ${details(s, v, c, id, b)}
 </div>`
 }
 <footer class="res-telemetry" style="--tone:${c.spec.tone}">
 <div class="res-meter"><b>${status}</b><span>${detail}</span><i><u style="width:${rate * 100}%"></u></i></div>
 <span>${flags.length ? flags.join('　') : '电容 ' + m.energy + '　·　射程 ' + m.reach + ' km'}</span>
 <small>${c.fit?'右键或长按槽位可切换主组':'右键 F1 模块　/　Shift + F1'}</small>
 ${m.fire || m.sensors?.fire ? button('fly', '停火', { action: 'cease' }, 'res-stop') : go('ship','装配模拟',{tab:s.features?.equipment?'outfit':'fitting'})}</footer></article>`
}
