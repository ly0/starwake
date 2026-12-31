import { gunMap, battery } from './gunstock.js'
import { shipModel } from './shipkeys.js'
import { icon, escapeHTML as esc } from './icons.js'
import { items } from './ui.js'
import { foundation } from './workshop.js'
import { carried, carriedAt, slots, rackSlots, labelOf, idOf, hotkey, off, partNo, sizes } from './fitdata.js'
import { fmt, modeName, roleLabels } from './fitphysics.js'
import {
  mountIcon,
  rackTints,
  iconBtn,
  choice,
  description,
  specimen,
  tile,
  teammates,
  feed,
} from './fitmedia.js'

const arcs = [
  [-53, 53],
  [53, 139],
  [139, 237],
  [237, 307],
]
function point(a, r = 213) {
  const t = (a * Math.PI) / 180
  return [250 + r * Math.sin(t), 250 - r * Math.cos(t)].map((v) => Number(v.toFixed(3)))
}
function arc(a, b, r) {
  return `M${point(a, r)}A${r} ${r} 0 ${+(b - a > 180)} 1 ${point(b, r)}`
}
const stack = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
// Marks remain fixed while the ship moves. Each sector carries a
// different symbol and bar, so slot type does not depend on hue.
function reticle() {
  return `<svg class="ft-grid" viewBox="0 0 500 500" fill="none" aria-hidden="true">
 <g stroke="#aad8eb" stroke-opacity=".18">
 <circle cx="250" cy="250" r="244"/><circle cx="250" cy="250" r="177"/>
 <circle cx="250" cy="250" r="149" stroke-dasharray="1 4"/>
 <path d="${stack(144, (i) => `M${point(i * 2.5, i % 6 ? 174 : 168)}L${point(i * 2.5, 178)}`)}"/>
 <path d="${stack(8, (i) => `M${point(i * 45, 135)}L${point(i * 45, 159)}`)}"/>
 <path stroke-opacity=".65" stroke-dasharray="2 7" d="M27 250H473M250 27V473"/>
 </g>
 ${arcs
   .map(
     ([a, b], r) => `<g stroke="${rackTints[r]}">
 <path d="${arc(a + 1, b - 1, 214)}" stroke-width="54" stroke="#04111b" opacity=".74"/>
 <path d="${arc(a + 1, b - 1, 242)}" stroke-width="2" opacity=".46"/>
 <path d="${arc(a + 1, b - 1, 184)}" stroke-width="2" opacity=".5"/>
 <path d="${arc(a + 1, b - 1, 213)}" stroke-dasharray="2 5" opacity=".27"/>
 <path d="${arc(a + 1, b - 1, 191)} ${arc(a + 1, b - 1, 235)}" stroke-width=".6" opacity=".16"/>
 <path d="M${point(a, 182)}L${point(a, 244)}" stroke-width="2" opacity=".46"/>
 <path d="${arc(a + 2, a + 7, 242)} ${arc(b - 7, b - 2, 242)}" stroke-width="3" opacity=".75"/>
 </g>`,
   )
   .join('')}
 </svg>`
}
const face = reticle()
function gauge(label, used, max, unit, cls) {
  const pct = Math.min(100, (100 * used) / Math.max(1, max)),
    over = used > max
  return `<div class="ft-gauge ${cls}${over ? ' over' : ''}" title="${esc(label)} · ${over ? '超出' : '剩余'} ${fmt(Math.abs(max - used))} ${unit}">
 <span>${label} <b>${fmt(used)} <em>/ ${fmt(max)} ${unit}</em></b></span>
 <div><i style="width:${pct}%"></i></div></div>`
}
function mounting(a, n, max) {
  return `<div class="ft-hard ${n > max ? 'over' : ''}" title="已使用 ${n} / ${max} 个${a}挂点">${a} <i>${stack(Math.max(n, max), (i) => `<b class="${i < n ? 'used' : ''}"></b>`)}</i> <span>${n}/${max}</span></div>`
}
function device(s, w, i, pos) {
  const id = carried(s, w.plan.hull)[i]
  const a = carriedAt(s, w.plan.hull, i)
  const n = esc(a?.name || '勘探仪器')
  const state = id > 0 ? '在线' : '离线'
  const picture = a ? `<img src="/art/mill/${a.art}.webp" alt="">` : icon('scan', 23)
  const title = `${labelOf(i)} · ${n} · ${state} · 编辑${a?.group==='electronic'?'电子战设备':a?.group==='capital'?'舰载系统':'勘探设备'}`
  const common = `type="button" data-do="ftInstruments" data-pos="${i}" data-key="gear-${i}" aria-label="${title}" title="${title}"`
  if (pos == null)
    return `<div class="ft-row-seat"><button ${common}><span>${hotkey(i)}</span>${picture}<b>${n}</b><em>${state}</em></button></div>`
  return `<button ${common} class="ft-socket has ${id > 0 ? 'online' : 'offline'}" style="--tone:${rackTints[i >> 3]};--damage:0%;${pos}">${picture}<span class="slot-index">${(i % 8) + 1}</span><i class="ft-bulb"></i></button>`
}
function seat(s, v, w, r, i, pos) {
  if (!w.plan.slots[i] && carried(s, w.plan.hull)[i]) return device(s, w, i, pos)
  const { plan, fig, mode, rank, phys } = w
  const raw = plan.slots[i],
    id = idOf(raw),
    g = s.catalog.hardware[id],
    key = hotkey(i),
    ready = mode[i],
    status = modeName(g, ready)
  const group = id && phys ? teammates(s, plan, i) : [i]
  const line = labelOf(i) + (key ? ' · ' + key : '')
  const name = id ? g.name : '空槽'
  const wear = phys ? s.brief.career.equipment?.wear?.[plan.hull]?.[i] || 0 : 0
  const reason = fig.issues.filter((z) => z.i === i).map((z) => z.text)
  const tip = id
    ? [
        name + ' · ' + status,
        ...description(s, plan, id, rank, i, fig),
        ...reason,
        key,
        v.sim ? '单击切换状态 · Shift 反向 · 右键菜单' : '单击查看 · 右键操作 · 拖动调整位置',
      ]
    : [line + ' · 空槽', '点击筛选对应装备 · 拖入安装']
  const label = esc
  const state = ready === 3 ? 'hot' : ready === 2 ? 'active' : off(raw) ? 'offline' : 'online'
  const pack = partNo(id) >= 0 && s.catalog.emitters[partNo(id)].magazine
  const count = pack && (phys ? feed(s, plan, i).rounds : pack)
  return `<button type="button" class="ft-socket ${id ? 'has ' + state : 'vacant'} ${i === v.focus ? 'focus' : ''} ${reason.length || wear >= 100 ? 'bad' : ''}" data-do="ftSlot" data-pos="${i}" data-well="${r}" data-key="seat-${i}" draggable="${!!id}" style="--tone:${rackTints[r]};--damage:${wear}%;${pos}" aria-label="${label(line + ' · ' + name + (id ? ' · ' + status : ''))}" title="${label(tip.filter(Boolean).join('\n'))}">
 ${id ? tile(id) : mountIcon(r, 21)}
 <span class="slot-index">${r === 4 ? 'D' : (i % 8) + 1}</span>
 ${id && r < 3 ? '<i class="ft-bulb"></i>' : ''}
 ${(count !== false && count !== 0) || (phys && pack) ? `<b class="ft-ammo">${count}</b>` : ''}
 ${group.length > 1 ? `<span class="ft-group">${String.fromCharCode(64 + s.self.rack.groups[plan.hull][i])}</span>` : ''}
 ${plan.primary === i + 1 ? '<span class="ft-primary">◆</span>' : ''}
 </button>`
}
function band(s, v, w, r) {
  const [a, b] = arcs[r],
    sl = rackSlots(w.frame, r),
    occupied = sl.filter((i) => w.plan.slots[i] || carried(s, w.plan.hull)[i]).length
  const delta = Math.min(22, (b - a) / sl.length)
  return `<div data-band="${r}" class="ft-rack" style="--tone:${rackTints[r]}">
 <button type="button" data-do="ftBand" class="ft-band" data-index="${r}" title="筛选${slots[r]} · ${r === 3 ? sizes[w.frame.size] + '改装件' : '点击空槽选择安装位置'}">
 ${mountIcon(r, 16)}<span>${slots[r]}</span><b>${occupied}/${sl.length}</b></button>
 ${sl
   .map((i, j) => {
     const angle = (a + b) / 2 + (j - (sl.length - 1) * 0.5) * delta
     const [x, y] = point(angle)
     return seat(s, v, w, r, i, `left:${x / 5}%;top:${y / 5}%`)
   })
   .join('')}</div>`
}
function scene(s, v, w) {
  const { plan: p, frame: f, hull: h } = w
  const paint = s.brief.career.paints?.[p.hull] || 0
  const id = v.preview
  const live = id ? s.catalog.hardware[id] : null
  const points = p.slots.slice(0, 8).flatMap((raw, i) => {
    const part = idOf(raw)
    return battery(carriedAt(s, p.hull, i)) || (part >= 21 && part <= 24) ? [i] : []
  })
  const close = !id && v.gunHull === p.hull && points.includes(v.gunSeat)
  const seat = close ? v.gunSeat : points.includes(v.focus) ? v.focus : points[0]
  const target = close && carriedAt(s, p.hull, seat)
  const heavy = battery(target)
  const inspected = close && (heavy ? target : s.catalog.hardware[idOf(p.slots[seat])])
  const powered = heavy ? carried(s, p.hull)[seat] > 0 : !off(p.slots[seat])
  const abeam = v.gunSide === -1 ? -1 : 1
  const holder = id
    ? specimen(id, v)
    : `<div class="model-holder" data-persist data-key="vessel" data-model="${shipModel(p.hull)}" data-fit="${p.core}" data-hardpoints="${p.slots.slice(0, 8).join(',')}" data-swivels="${gunMap(s, p.hull)}" data-aim-seat="${close ? seat : v.focus}" data-optic="${close ? 1 : 0}" data-side="${abeam}" data-vessel-km="${h.length / 1000}" data-paint="${paint}" style="--portrait:url('media/hulls/${shipModel(p.hull)}.webp')"></div>`
  const title = close ? hotkey(seat) + ' · ' + inspected.name : live ? live.name : h.code + ' · ' + h.family
  const cap = close
    ? (abeam === 1 ? '背部炮位' : '腹部炮位') + ' · ' + (powered ? '在线' : '离线')
    : live
      ? live.category
      : f.role && roleLabels[f.role]
        ? roleLabels[f.role] + ' +' + f.bonus + '%'
        : h.role + ' · ' + h.length + ' m'
  const caption = close
    ? `<button type="button" class="ft-subline ft-enlarge" title="展开炮位全景" aria-haspopup="dialog">${esc(cap)} ${icon('expand', 13)}展开</button>`
    : `<span class="ft-subline">${esc(cap)}</span>`
  const sub = id
    ? `<div class="ft-return">${choice('ftExplode', v.explode ? '合拢' : '拆解')}${choice('ftBody', '舰船')}</div>`
    : ''
  const overlay = v.list ? listSeats(s, v, w) : ''
  const shortcut =
    s.features?.workshop && p.hull === s.brief.career.active && !id && !v.list
      ? choice(
          'ftSystems',
          icon('tune', 14) + (heavy ? '操作与补给' : '舰载系统'),
          heavy ? `data-pos="${seat}" title="操作与补给"` : 'title="舰载系统 · Shift + F"',
          false,
          '',
          'ft-tools',
        )
      : ''
  const control =
    !id && !s.saver && !v.list && points.length
      ? `
    ${choice('ftOptic', icon(close ? 'ship' : 'target', 14) + (close ? '全舰' : '炮位近看'), `title="${close ? '全舰' : '炮位近看'}" data-pos="${close ? -1 : seat}"`, !!close, '', 'ft-sight')}
    ${close ? choice('ftFlank', icon('orbit', 14) + (abeam === 1 ? '看舰腹' : '看舰背'), 'title="切换成对炮座"', false, '', 'ft-flank') : ''}
    ${
      close && points.length > 1
        ? choice(
            'ftOptic',
            hotkey(points[(points.indexOf(seat) + 1) % points.length]) + icon('right', 14),
            `title="下一组武器" data-pos="${points[(points.indexOf(seat) + 1) % points.length]}"`,
            false,
            '',
            'ft-next-gun',
          )
        : ''
    }`
      : ''
  return `<div class="ft-scene ${id ? 'specimen' : ''}" data-zone="model">
 <div class="ft-circle" data-key="disk">
 ${face}
 <div class="ft-well${close ? ' ft-gun-close' : ''}">
 <span class="ft-callout" title="${esc(title)}">${esc(title)}</span>${caption}
 ${holder}
 ${sub}
 </div>
 ${[0, 1, 2, 3].map((r) => band(s, v, w, r)).join('')}
 </div>
 ${shortcut}${control}
 <div class="ft-readout" ${v.list ? '' : 'hidden'}>${overlay}</div>
 </div>`
}
function listSeats(s, v, w) {
  return [0, 1, 2, 3, 4]
    .map(
      (
        r,
      ) => `<div class="ft-section-title" style="color:${rackTints[r]}">${mountIcon(r, 14)} ${slots[r]}</div>
 ${rackSlots(w.frame, r)
   .map((i) => {
     if (!w.plan.slots[i] && carried(s, w.plan.hull)[i]) return device(s, w, i)
     const raw = w.plan.slots[i],
       id = idOf(raw),
       g = s.catalog.hardware[id]
     return `<div class="ft-row-seat ${v.focus === i ? 'chosen' : ''}">
 <button type="button" data-do="ftSlot" data-pos="${i}" data-well="${r}" draggable="${!!raw}" title="${labelOf(i)}"><span>${hotkey(i) || (i % 8) + 1}</span>${id ? tile(id) : mountIcon(r, 18)}<b>${id ? g.name : '空槽'}</b>
 <em>${id ? modeName(g, w.mode[i]) : '＋'}</em></button>
 ${raw ? iconBtn('ftRemove', '卸下', 'close', `data-index="${i}"`) : ''}</div>`
   })
   .join('')}`,
    )
    .join('')
}
function bay(s, v, w) {
  const { plan: p, fig: n, frame: f } = w
  const used = p.slots[27] ? 15 : 0
  return `<div class="ft-bay">
 <div class="ft-hardpoints">${mounting('炮台', n.turrets, f.turrets)}${mounting('发射器', n.launchers, f.launchers)}</div>
 <div class="ft-holds">
 <button type="button" data-do="ftCargo" title="打开舰船货舱">${icon('cargo', 18)} 货舱 <b class="${items(s.self) > n.hold ? 'loss' : ''}">${fmt(items(s.self))} / ${fmt(n.hold)} m³</b></button>
 <div class="ft-bay-drone">${seat(s, v, w, 4, 27, '')}<button type="button" data-do="ftBand" data-index="4" title="无人机挂舱 · 带宽 ${used}/${n.band} Mbit/s">无人机 <b>${used} / ${f.bay} m³</b></button></div>
 </div>
 </div>`
}
export function dial(s, v, w) {
  const { plan: p, hull: h, fig: n, frame: f } = w
  const core = foundation[p.core]
  const hot = !!v.sim
  return `<section class="ft-deck" data-key="ft-deck">
 <div class="ft-head">
 <div class="ft-vessel">
 <button type="button" data-do="ftHulls" title="切换舰船" class="ft-hull-name">${esc(h.name)} ${icon('down', 15)}</button>
 <button type="button" data-do="ftCore" title="${esc(core[1])}">${core[0]} ${icon('right', 11)}</button>
 </div>
 <span class="grow"></span>
 ${s.features?.workshop && p.hull === s.brief.career.active && f.slots[1] ? iconBtn('ftElectronic','舰载电子战 · 装配中槽设备','battle') : ''}
 ${s.features?.workshop && p.hull === s.brief.career.active ? iconBtn('ftInstruments', '勘探设备 · 高槽与中槽', 'scan') : ''}
 ${iconBtn('ftList', v.list ? '环形装配' : '槽位列表', v.list ? 'orbit' : 'overview', '', '', v.list ? 'chosen' : '')}
 ${iconBtn('ftUndo', '撤销 · Ctrl+Z', 'left', '', v.undo.length ? '' : '没有可撤销的操作')}
 ${iconBtn('ftRedo', '重做 · Ctrl+Y', 'right', '', v.redo.length ? '' : '没有可重做的操作')}
 ${choice('ftSim', icon('ship', 16) + (hot ? '退出模拟' : '模拟装配'), 'title="试装装备和模拟激活不会操作实舰"', hot, '', 'ft-sim')}
 </div>
 ${scene(s, v, w)}
 ${bay(s, v, w)}
 <div class="ft-gauges">${gauge('CPU', n.usedCPU, n.cpu, 'tf', 'cpu')}${gauge('能量栅格', n.usedPG, n.pg, 'MW', 'pg')}${gauge('校准值', n.calibration, f.calibration, '', 'cal')}</div>
 </section>`
}
