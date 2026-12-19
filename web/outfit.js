import { openTrial } from './fitmotion.js'
import { icon, escapeHTML as esc, num } from './icons.js'
import { $, own } from './ui.js'

import {
  slots,
  carried,
  rackSlots,
  rackOf,
  idOf,
  partNo,
  pack,
  fitted,
  fittedKey,
  actual,
  readFit,
  readList,
  writeList,
  copyFit,
  chooseHead,
  emptyFit,
  bill,
  switchPacket,
  currentFrame,
  wearFee,
  incompatibility,
} from './fitdata.js'
import { queuedRanks } from './education.js'
import { numbers, initialModes } from './fitphysics.js'
import { qualificationPaths } from './fitcourses.js'
import { choice, iconBtn, liveMode, groupable, shiftSlots } from './fitmedia.js'
import { library, inspect } from './fitlibrary.js'
import { dial } from './fitdial.js'
import { figures } from './fitfigures.js'

const isHome = (s, v) => v.plan?.hull === s.brief.career.active
function bindShip(s, v) {
  const h = s.brief.career.active
  const prev = v.plan
  v.gunSeat = -1
  v.plan = actual(s, h)
  v.source = fittedKey(s, h)
  v.mode = initialModes(s, v.plan)
  v.sim = false
  v.allSkills = false
  v.preview = 0
  v.menu = null
  v.details = false
  v.awaited = ''
  v.focus = v.plan.slots.findIndex(Boolean)
  v.onSlot = v.focus >= 0
  v.part = idOf(v.plan.slots[v.focus]) || 21
  v.name = ''
  v.subscribed = s.brief.career.equipment?.order || 0
  v.oldKey = s.self.rack?.order || 0
  if (!prev || prev.hull !== h || v.renew) {
    v.undo = []
    v.redo = []
  }
  v.renew = false
}
function initialize(s, v) {
  if (v.captain !== s.id || !v.plan) {
    Object.assign(v, {
      captain: s.id,
      undo: [],
      redo: [],
      band: -1,
      fold: {},
      collapsed: {},
      find: '',
      pane: 'desk',
      querySerial: 0,
      pagelet: 'gear',
      preview: 0,
    })
    bindShip(s, v)
    if (v.pattern || (v.item !== undefined && v.item !== s.brief.career.active && s.catalog.hulls[v.item])) {
      const proposed = v.pattern ? readFit(s, v.pattern) : actual(s, v.item)
      if (proposed) setDraft(s, v, proposed)
    }
    if (v.fromControls && v.focusSlot >= 0) {
      const i = v.focusSlot,
        id = idOf(v.plan.slots[i])
      touchSlot(v, i, id)
      if (!id) {
        v.band = rackOf(i)
        v.pane = 'browser'
      } else if (window.matchMedia('(pointer: coarse)').matches || innerWidth < 1000) v.details = true
    }
    if (v.equipment && s.catalog.hardware[v.equipment]) {
      v.part = +v.equipment
      v.onSlot = false
      v.focus = -1
      v.band = s.catalog.hardware[v.part].position
      v.find = s.catalog.hardware[v.part].name
      v.pane = 'browser'
    }
  } else {
    const h = s.brief.career.active,
      code = fittedKey(s, h),
      order = s.brief.career.equipment?.order || 0
    if (v.awaited && v.awaited === code) {
      v.renew = true
      bindShip(s, v)
      v.pane = 'desk'
      v.pagelet = 'gear'
    } else if (
      !v.sim &&
      (code !== v.source || order !== v.subscribed || v.oldKey !== (s.self.rack?.order || 0))
    ) {
      const { focus, part, onSlot, preview } = v
      const same = h === v.plan.hull
      bindShip(s, v)
      if (same && (!onSlot || idOf(v.plan.slots[focus]) === part))
        Object.assign(v, { focus, part, onSlot, preview })
    }
  }
}
function setDraft(s, v, plan, more = {}) {
  const focus = plan.slots.findIndex(Boolean)
  Object.assign(v, {
    plan,
    mode: initialModes(s, plan, true),
    focus,
    part: idOf(plan.slots[focus]) || 21,
    onSlot: focus >= 0,
    sim: true,
    allSkills: false,
    preview: 0,
    menu: null,
    details: false,
    awaited: '',
    pane: 'desk',
    name: '',
    ...more,
  })
}
function profile(s, v) {
  const { plan: p } = v
  const hull = s.catalog.hulls[p.hull],
    frame = currentFrame(s, p.hull)
  const real = s.brief.career.ranks
  const rank = v.allSkills === 'queue' ? queuedRanks(s) : v.allSkills ? real.map(() => 5) : real
  const phys = !v.sim && isHome(s, v) && fitted(s) === pack(p)
  const mode = v.sim ? v.mode : phys ? p.slots.map((_, i) => liveMode(s, p, i)) : initialModes(s, p)
  // A fitted ship shows potential output and nominal costs. Simulation
  // can instead switch individual modules and measure the resulting deltas.
  const estimates = v.sim
    ? mode
    : initialModes(s, p, true).map((m, i) => {
        if (m < 2) return m
        const verb = s.catalog.hardware[p.slots[i]].active
        if (['repair', 'shield', 'link', 'flare', 'barrier', 'boost'].includes(verb))
          return mode[i] >= 2 ? mode[i] : 1
        return mode[i] === 3 ? 3 : m
      })
  const fig = numbers(s, p, estimates, rank, v.allSkills)
  const original = v.allSkills ? numbers(s, p, estimates, real) : fig
  const home = actual(s)
  const baseline = v.sim
    ? numbers(
        s,
        home,
        initialModes(s, home, true).map((m, i) =>
          m >= 2 && !['emitter', 'mine'].includes(s.catalog.hardware[home.slots[i]].active) ? 1 : m,
        ),
      )
    : fig
  const q = bill(s, p, original)
  return { plan: p, hull, frame, rank, fig, mode, phys, original, q, baseline }
}
function freeze(v) {
  const { plan, mode, sim, name, focus, part, onSlot, allSkills } = v
  return { plan: copyFit(plan), mode: mode.slice(), sim, name, focus, part, onSlot, allSkills }
}
function remember(v) {
  v.undo.push(freeze(v))
  if (v.undo.length > 60) v.undo.shift()
  v.redo = []
  v.awaited = ''
  v.menu = null
  v.details = false
}
function rewind(s, v, dir) {
  const a = dir ? v.redo : v.undo,
    b = dir ? v.undo : v.redo
  if (!a.length) return
  b.push(freeze(v))
  const before = a.pop()
  if (!before.sim && v.source !== fittedKey(s, s.brief.career.active)) before.sim = true
  Object.assign(v, before, { menu: null, details: false, preview: 0, awaited: '' })
}
function begin(s, v) {
  remember(v)
  if (!v.sim) v.mode = initialModes(s, v.plan, true)
  v.sim = true
  v.plan = copyFit(v.plan)
}
function error(ctx, why) {
  ctx.toast(why, false)
}
function touchSlot(v, i, id) {
  Object.assign(v, { gunSeat:-1,focus: i, onSlot: !!id, part: id || v.part, preview: 0, menu: null, details: false })
}
function addPart(ctx, id, requested = -1, dup = false) {
  const { s, v, refresh } = ctx,
    p = v.plan,
    g = s.catalog.hardware[id]
  const wrong = incompatibility(s, p.hull, id)
  if (wrong) return error(ctx, wrong)
  const candidates = rackSlots(currentFrame(s, p.hull), g.position).filter(i=>!carried(s,p.hull)[i])
  let i = requested
  const group = g.series || id
  const relatives = candidates.filter(
    (j) => (s.catalog.hardware[idOf(p.slots[j])]?.series || idOf(p.slots[j])) === group,
  )
  if (i < 0 && g.limit === 1 && relatives.length && idOf(p.slots[relatives[0]]) !== id) i = relatives[0]
  if (i < 0) {
    if (!dup && candidates.includes(v.focus) && !p.slots[v.focus]) i = v.focus
    else i = candidates.find((j) => !p.slots[j])
  }
  if (i == null) return error(ctx, slots[g.position] + '已满，可拖至指定槽位替换')
  if (!candidates.includes(i)) return error(ctx, '请放入' + slots[g.position])
  if (p.slots[i] === id) return
  if (g.limit && relatives.filter((j) => j !== i).length >= g.limit)
    return error(ctx, g.name + ' 同系列最多装配 ' + g.limit + ' 件')
  begin(s, v)
  v.plan.slots[i] = id
  chooseHead(v.plan)
  v.mode[i] = g.active ? 2 : 1
  if (g.active === 'boost')
    for (let j = 8; j < 16; j++)
      if (i !== j && s.catalog.hardware[v.plan.slots[j]]?.active === 'boost') v.mode[j] = 1
  touchSlot(v, i, id)
  v.pane = 'desk'
  refresh()
}
function remove(ctx, i) {
  const { v, s, refresh } = ctx
  if (!v.plan.slots[i]) return
  begin(s, v)
  v.plan.slots[i] = 0
  v.mode[i] = 0
  chooseHead(v.plan)
  touchSlot(v, i, 0)
  refresh()
}
function relocate(ctx, i, j, duplicate, link = false) {
  const { v, s, refresh } = ctx
  if (i === j || !v.plan.slots[i]) return
  if(carried(s,v.plan.hull)[j])return error(ctx,'目标槽位已被占用')
  if (
    link &&
    !v.sim &&
    i < 8 &&
    j < 8 &&
    v.plan.slots[i] === v.plan.slots[j] &&
    groupable(s.catalog.hardware[v.plan.slots[i]] || {})
  ) {
    ctx.commit({ ...switchPacket(s, i, 'combine'), value: j })
    return
  }
  if (duplicate) return addPart(ctx, idOf(v.plan.slots[i]), j, true)
  if (rackOf(i) !== rackOf(j)) return error(ctx, '仅可移动到同类槽位')
  begin(s, v)
  const p = v.plan
  ;[p.slots[i], p.slots[j]] = [p.slots[j], p.slots[i]]
  ;[v.mode[i], v.mode[j]] = [v.mode[j], v.mode[i]]
  if (p.primary === i + 1) p.primary = j + 1
  else if (p.primary === j + 1) p.primary = i + 1
  touchSlot(v, j, idOf(p.slots[j]))
  refresh()
}
function cycle(ctx, i, back = false) {
  const { v, s, refresh } = ctx
  const raw = v.plan.slots[i],
    id = idOf(raw),
    g = s.catalog.hardware[id]
  if (!raw || (i >= 24 && i < 27)) return
  begin(s, v)
  const length = i === 27 ? 2 : g.active ? 4 : 2
  const offset = i === 27 ? 1 : 0
  const m = ((v.mode[i] - offset + (back ? -1 : 1) + length) % length) + offset
  v.mode[i] = m
  v.plan.slots[i] = id + (m ? 0 : 128)
  if (g.active === 'boost' && m >= 2)
    for (let j = 8; j < 16; j++)
      if (j !== i && v.mode[j] >= 2 && s.catalog.hardware[v.plan.slots[j]]?.active === 'boost') v.mode[j] = 1
  chooseHead(v.plan)
  touchSlot(v, i, id)
  refresh()
}
function massState(ctx, mode) {
  const { v, s, refresh } = ctx
  begin(s, v)
  const p = v.plan
  for (let i = 0; i < 24; i++) if (p.slots[i]) p.slots[i] = idOf(p.slots[i]) + (mode === 0 ? 128 : 0)
  chooseHead(p)
  v.mode = initialModes(s, p, mode >= 2)
  if (mode === 3) v.mode = v.mode.map((m, i) => (m === 2 && i < 24 ? 3 : m))
  refresh()
}
function issues(s, v, w) {
  const { q, plan: p } = w
  const changed = v.sim && fittedKey(s, s.brief.career.active) !== v.source
  if (changed) return '实舰配置已变化，请重新核对当前装配'
  if (q.lost.length) return '拆除将损毁 ' + q.lost.length + ' 件改装件'
  if (p.revisit?.length) return '待检查 · ' + p.revisit.map((i) => s.catalog.hardware[i].name).join('、')
  if (q.blocked && q.blocked !== '已是当前装配') return q.blocked
  if (v.sim) return q.code === q.current ? '与实舰装配相同' : '模拟中 · 未改动实舰'
  return !w.phys
    ? '原装设备已映射至槽位，确认后启用'
    : '当前舰船 · ' + (p.slots.filter(Boolean).length+carried(s,p.hull).filter(Boolean).length) + ' 件装备'
}
function footer(s, v, w) {
  const { q, plan: p, phys } = w,
    owned = own(s.brief.career, p.hull)
  const canBuy = !owned
  const help = issues(s, v, w)
  const blocked = canBuy ? '' : q.blocked
  const fee = phys ? wearFee(s, p.hull) : 0
  const txt = canBuy ? '机库与采购' : fee ? '维修热损伤' : !v.sim && !phys ? '启用槽位' : '装配舰船'
  const cart = s.features?.equipmentMarket && !fee && (q.needed.length || q.locked.length)
  const warning = q.lost.length || (blocked && blocked !== '已是当前装配' && s.self.docked)
  return `<div class="ft-footer" data-key="foot">
 <div class="ft-receipt ${warning ? 'warning' : ''}">${icon(warning ? 'info' : v.sim ? 'tune' : 'check', 15)}<span title="${esc(help)}">${esc(help)}</span></div>
 <span class="grow"></span>
 <${cart ? 'button type="button" data-do="ftCart"' : 'div'} class="ft-total" title="${esc(q.needed.map((x) => x.name + ' ×' + x.n + ' · ' + num(x.cost) + ' CR').join('\n') || '没有需要购买的装备')}"><small>${cart ? icon('market', 13) + ' 采购清单' : fee ? '维修' : '需支付'}</small> <b>${q.locked.length && cart ? '缺 ' + q.locked.length + ' 种' : num(fee || q.total) + ' CR'}</b></${cart ? 'button' : 'div'}>
 ${iconBtn('ftHome', '恢复当前舰船', 'repeat')}
 ${choice('ftShare', '保存 / 分享')}
 ${choice(canBuy ? 'ftBuyHull' : fee ? 'ftService' : 'ftApply', txt, '', false, fee ? (s.self.docked ? '' : '仅可停靠维修') : blocked, 'accent ft-submit')}
 </div>`
}
function simBar(s, v, w) {
  const select = `<div class="ft-all">${['停用', '启用', '激活', '超载'].map((label, i) => choice('ftMass', label, `data-index="${i}" title="模拟全部${label}"`)).join('')}</div>`
  return `<div class="ft-tip" data-key="tip">
 ${
   v.sim
     ? `<span>全部装备</span>${select}<span class="grow"></span>${choice('ftBlank', '全部卸下')}`
     : `<span>${icon('info', 13)} <span class="ft-mouse">双击或拖入试装 · 右键查看操作</span><span class="ft-touch">点空槽选装备 · 点已装图标查看操作</span></span><span class="grow"></span>${choice('ftBlank', '空船模拟')}`
 }
 </div>`
}
export function render(s, v) {
  initialize(s, v)
  const w = profile(s, v)
  const pop = v.details || v.menu
  return `<div class="outfit ${v.sim ? 'simulation' : ''}" data-key="ft-${esc(s.id)}" data-pane="${v.pane}" data-live="${+w.phys}" data-code="${w.q.code}">
 <div class="ft-mobile" data-key="mobile">${[
   ['desk', '装配'],
   ['browser', '装备与方案'],
   ['report', '属性'],
 ]
   .map(([key, name]) => choice('ftPane', name, `data-name="${key}"`, v.pane === key))
   .join('')}</div>
 <div class="ft-content" data-key="workspace">
 ${library(s, v, w)}
 <div class="ft-center" data-key="ship">${dial(s, v, w)}${simBar(s, v, w)}</div>
 ${figures(s, v, w)}</div>
 ${footer(s, v, w)}
 <div class="ft-backdrop" data-key="detail" ${pop ? '' : 'hidden'}>
 ${
   pop
     ? `<div class="ft-pop" role="dialog" aria-label="装备操作" style="--at-x:${v.menu?.x || 0}px;--at-y:${v.menu?.y || 0}px">
 ${iconBtn('ftDismiss', '关闭', 'close', '', '', 'ft-dismiss')}${inspect(s, v, w, true)}</div>`
     : ''
 }
 </div>
 </div>`
}
function confirmApply(ctx) {
  const { s, v, confirm, commit } = ctx,
    w = profile(s, v),
    { q, plan: p } = w
  if (q.blocked) return error(ctx, q.blocked)
  const words = [
    !isHome(s, v) ? '切换至 ' + w.hull.name + ' 并转移货舱。' : '将装配写入当前舰船。',
    !fitted(s, p.hull) ? '此舰将启用独立槽位，已有设备许可保留，旧方案可导入模拟。' : '',
    q.needed.length
      ? (s.features?.equipmentMarket ? '本港市场采购　' : '采购　') +
        q.needed.map((x) => x.name + ' ×' + x.n + '（' + num(x.cost) + ' CR）').join('、')
      : '',
    q.repair ? '修复热损伤　' + num(q.repair) + ' CR' : '',
    q.lost.length ? '以下改装件将永久摧毁，无法收回　' + q.lost.join('、') : '',
    !p.primary ? '未选择交战装备。' : '',
    !w.fig.miners ? '未装配可用的采矿器。' : '',
    !w.fig.ab && !w.fig.mwd ? '未装配可用的推进器。' : '',
    v.allSkills ? '实装将使用你的真实技能等级。' : '',
    '总计 ' + num(q.total) + ' CR',
  ]
  confirm(
    '装配 ' + w.hull.name,
    words.filter(Boolean).join('\n'),
    () => {
      if (s.id !== v.captain || q.code !== pack(v.plan)) return
      v.awaited = q.code
      commit(q.packet)
    },
    q.lost.length ? '摧毁并装配' : q.total ? '购买并装配' : '确认装配',
  )
}
function use(ctx, plan, more = {}) {
  const { v, s, refresh } = ctx
  if (!plan) return error(ctx, '未能读取装配方案')
  remember(v)
  setDraft(s, v, plan, more)
  refresh()
}
function switchGear(ctx, i, mode) {
  const { s, v, confirm, commit, refresh } = ctx
  if (v.sim || !fitted(s) || pack(v.plan) !== fitted(s)) return error(ctx, '请回到当前舰船')
  const packet = switchPacket(s, i, mode)
  const name = s.catalog.hardware[idOf(v.plan.slots[i])]?.name
  v.details = false
  v.menu = null
  refresh()
  if (mode === 'online' && !s.self.docked) {
    if (s.self.energy < 95) return error(ctx, '太空中启用装备需要至少 95% 电容')
    return confirm(
      '启用 ' + name,
      '将消耗 95 GJ 电容，现有 ' + s.self.energy + ' GJ。',
      () => commit(packet),
      '启用',
    )
  }
  return commit(packet)
}
function page(ctx, name) {
  const { v, refresh } = ctx
  Object.assign(v, { pagelet: name, pane: 'browser', details: false, menu: null })
  refresh()
}
function filter(ctx, r) {
  const { v } = ctx
  v.band = r
  v.collapsed[r] = false
  v.find = ''
  v.querySerial++
  page(ctx, 'gear')
}
function sharing(ctx) {
  page(ctx, 'share')
  $('#ftName')?.focus({ preventScroll: true })
}
function save(ctx) {
  const { s, v, commit } = ctx,
    name = ($('#ftName')?.value || v.name || '').trim()
  if (!name || Array.from(name).length > 20 || /[\p{Cc}\p{Cf}]/u.test(name))
    return error(ctx, '请输入 1 至 20 字的方案名')
  const target = pack(v.plan)
  if (s.brief.career.designs?.some((d) => d.code === target)) return
  v.name = name
  commit({ op: 'design', mode: 'save', target, note: name })
}
function copy(ctx, listing) {
  const { s, v, toast } = ctx
  const area = $(listing ? '#ftList' : '#ftCode')
  const text = listing ? writeList(s, v.plan, $('#ftName')?.value || v.name) : pack(v.plan)
  area.value = text
  area.focus()
  area.select()
  const manual = () => toast('已选中，可使用系统复制命令')
  if (!navigator.clipboard?.writeText) return manual()
  return navigator.clipboard
    .writeText(text)
    .then(() => toast(listing ? '已复制装配清单' : '已复制方案码'), manual)
}

export function action(op, d, ctx, ev = {}) {
  const { s, v, open, refresh, confirm, commit } = ctx
  const p = v.plan,
    i = +(d.index ?? v.focus),
    id = v.part
  switch (op) {
    case 'ftSystems': {
      if(!isHome(s,v)) return error(ctx,'请先换乘该舰船')
      const at=Number(d.pos ?? v.focus)
      const found=Math.abs(carried(s,p.hull)[at])
      const product=s.products?.articles?.[found-5000]?.group==='capital'?found:undefined
      return open('ship',{tab:'shipSystems',product,sysSlot:at>=0&&at<24?at:undefined})
    }
    case 'ftOptic':
      v.gunSeat=Number(d.pos)
      v.gunHull=p.hull
      if(v.gunSeat<0)v.gunSide=1
      break
    case 'ftFlank':
      v.gunSide=v.gunSide===-1 ? 1 : -1
      break
    case 'ftElectronic': {
      if (!isHome(s,v)) return error(ctx,'请先换乘该舰船')
      const mount=carried(s,p.hull)
      const picked=mount.slice(8,16).find(id=>s.products?.articles?.[Math.abs(id)-5000]?.group==='electronic')
      const selected=v.focus>=8&&v.focus<16&&!p.slots[v.focus]?v.focus:undefined
      const k=selected===undefined?picked:mount[selected]
      const product=s.products?.articles?.[Math.abs(k)-5000]?.group==='electronic'?Math.abs(k):7340
      return open('ship',{tab:'radio',kitSlot:selected,product})
    }
    case 'ftInstruments': {
      if(!isHome(s,v))return error(ctx,'请先换乘该舰船')
      const n=Number(d.pos)
      const id=Math.abs(carried(s,p.hull)[n])
      if (s.products?.articles?.[id-5000]?.group==='capital')return open('ship',{tab:'shipSystems',product:id,sysSlot:n})
      if (s.products?.articles?.[id-5000]?.group==='electronic') return open('ship',{tab:'radio',kitSlot:n,product:id})
      return open('scan',{tab:'signal',signalPane:'gear',kitSlot:n,product:Math.abs(carried(s,p.hull)[n])||0})
    }
    case 'ftTrial': {
      const spec = profile(s, v)
      const caption =
        v.allSkills === 'queue'
          ? '按队列完成后技能'
          : v.allSkills
            ? '按全技能 V'
            : v.sim
              ? '整套模拟装配'
              : '已装配舰船'
      return openTrial(s, p, spec.fig, caption, d.scenario)
    }
    case 'ftCompare':
      v.menu = null
      v.details = false
      return open('market', {
        tab: 'parts', item: id, launchComparison: true, seat: i,
        comparePattern: v.sim || p.hull !== (s.self.class || 0) ? pack(p) : undefined,
      })
    case 'ftMarket':
      v.menu = null
      v.details = false
      return open('market', { tab: 'parts', item: id })
    case 'ftCart': {
      const q = profile(s, v).q
      const ids = [...q.locked, ...q.needed.map((x) => x.id)]
      if (!ids.length) return refresh()
      return open('market', { tab: 'parts', item: ids[0], basket: pack(p), view: 'basket' })
    }
    case 'ftPage':
      return page(ctx, d.name)
    case 'ftPane':
      v.pane = d.name
      break
    case 'ftSim':
      if (v.sim) {
        remember(v)
        bindShip(s, v)
      } else begin(s, v)
      break
    case 'ftHome':
      remember(v)
      bindShip(s, v)
      v.pane = 'desk'
      break
    case 'ftUndo':
      rewind(s, v, false)
      break
    case 'ftRedo':
      rewind(s, v, true)
      break
    case 'ftList':
      v.list = !v.list
      break
    case 'ftFold':
      v.fold[d.name] = !v.fold[d.name]
      break
    case 'ftFoldAll': {
      const fold = !v.fold.cap
      for (const key of ['cap', 'defense', 'power', 'motion', 'target', 'work', 'penalty']) v.fold[key] = fold
      break
    }
    case 'ftDraw':
      v.draw = !v.draw
      break
    case 'ftStudy':
      return open('skills', { tab: 'queue', item: +d.index || 0 })
    case 'ftRanks':
      begin(s, v)
      v.allSkills =
        v.allSkills === 'queue' ? true : v.allSkills ? false : s.brief.career.study?.length || s.brief.career.institute?.queue?.length ? 'queue' : true
      break
    case 'ftAdvanced':
      v.advanced = !v.advanced
      break
    case 'ftFilter':
      v[d.name] = !v[d.name]
      break
    case 'ftCategory':
      v.collapsed[i] = !v.collapsed[i]
      break
    case 'ftClear':
      v.have = v.mounted = v.hangar = v.space = v.unfit = v.trained = false
      v.collapsed = {}
      return filter(ctx, -1)
    case 'ftBand':
      return filter(ctx, i)
    case 'ftSelect':
      v.part = +d.part
      v.preview = v.preview ? v.part : 0
      v.onSlot = false
      if (ev.detail === 2) return addPart(ctx, v.part)
      break
    case 'ftSlot': {
      const pos = +d.pos,
        a = idOf(p.slots[pos])
      touchSlot(v, pos, a)
      if (!a) return filter(ctx, rackOf(pos))
      if (
        v.sim &&
        (pos < 24 || pos === 27) &&
        !ev.altKey &&
        ev.pointerType !== 'touch' &&
        !window.matchMedia('(pointer: coarse)').matches
      )
        return cycle(ctx, pos, ev.shiftKey)
      if (v.pagelet !== 'gear') v.pagelet = 'gear'
      if (
        window.matchMedia('(pointer: coarse)').matches ||
        ev.altKey ||
        ev.detail === 2 ||
        $('#dialog').clientWidth < 940
      )
        v.details = true
      break
    }
    case 'ftAdd':
      return addPart(ctx, +(d.id || id))
    case 'ftDuplicate':
      return addPart(ctx, id, -1, true)
    case 'ftRemove':
      return remove(ctx, i)
    case 'ftMass':
      return massState(ctx, i)
    case 'ftCycle':
      return cycle(ctx, i)
    case 'ftReverse':
      return cycle(ctx, i, true)
    case 'ftLead':
      begin(s, v)
      v.plan.primary = i + 1
      break
    case 'ftBlank':
      return use(ctx, emptyFit(p.hull, p.core))
    case 'ftHulls':
    case 'ftCore':
      page(ctx, 'ships')
      if (op === 'ftCore') $('.ft-ship[data-do=ftArray]')?.scrollIntoView({ block: 'center' })
      return
    case 'ftArray':
      begin(s, v)
      v.plan.core = i
      v.pane = 'desk'
      break
    case 'ftHull':
      return use(ctx, actual(s, i))
    case 'ftCargo':
      return open('cargo', { tab: 'hold' })
    case 'ftMakeCore':
      return open('ship', { tab: 'core', item: p.hull })
    case 'ftBuyHull':
      return open('ship', { tab: 'fleet', item: p.hull })
    case 'ftBattery':
      return open('ship', { tab: 'battery', item: p.hull })
    case 'ftLens':
      begin(s, v)
      v.plan.lens = +d.lens
      break
    case 'ftUse':
      return use(ctx, readFit(s, d.code), { name: d.name })
    case 'ftShare':
      return sharing(ctx)
    case 'ftCopy':
    case 'ftCopyList':
      return copy(ctx, op === 'ftCopyList')
    case 'ftSave':
      return save(ctx)
    case 'ftDelete': {
      const saved = s.brief.career.designs?.find((a) => a.id === +d.id)
      if (!saved) return
      return confirm(
        '移除装配方案',
        '移除「' + saved.name + '」？已经装配的舰船会保留。',
        () => {
          if (s.id === v.captain)
            commit({ op: 'design', mode: 'drop', ref: saved.id, target: saved.code, note: saved.name })
        },
        '移除',
      )
    }
    case 'ftImport': {
      const a = readList(s, $('#ftPaste')?.value || v.paste || '')
      if (a.error) return error(ctx, a.error)
      return use(ctx, a.plan, { name: a.name || '', paste: '', pagelet: 'gear' })
    }
    case 'ftDetail':
      v.details = true
      break
    case 'ftDismiss':
      v.details = false
      v.menu = null
      break
    case 'ftModel':
      v.preview = v.preview === id ? 0 : id
      v.explode = false
      v.menu = null
      v.details = false
      v.pane = 'desk'
      v.list = false
      break
    case 'ftBody':
      v.preview = 0
      break
    case 'ftExplode':
      v.explode = !v.explode
      break
    case 'ftSkill':
      return open('skills', { tab: 'queue', item: s.catalog.hardware[id].requires?.[0] || 0 })
    case 'ftMissing': {
      const options = qualificationPaths(s, p)
      if (!options.length) return error(ctx, '装配或技能队列已变化，请重新核对')
      const goals = options[0]
      const rank = queuedRanks(s)
      const item = (goals.find((g) => rank[g.skill] < g.rank) || goals[0]).skill
      return open('skills', {
        tab: 'plans',
        item,
        goals,
        fromShip: pack(p),
        routes: options,
        planName: s.catalog.hulls[p.hull].name + ' · 装配',
      })
    }
    case 'ftSwitch':
      return switchGear(ctx, i, d.mode)
    case 'ftRefill':
      return switchGear(
        ctx,
        p.slots.findIndex((a, i) => !!a && rackOf(i) !== 3),
        'refillAll',
      )
    case 'ftApply':
      return confirmApply(ctx)
    case 'ftService': {
      const price = wearFee(s, p.hull),
        packet = switchPacket(s, 0, 'service', price)
      return confirm(
        '维修热损伤',
        '维修全舰装备共需 ' + num(price) + ' CR。已烧毁的装备维修后仍需手动启用。',
        () => commit(packet),
        '维修',
      )
    }
    case 'ftSupply': {
      const g = s.catalog.emitters[i],
        packet = {
          op: 'battery',
          mode: 'supply',
          origin: s.scene.sector.id + 1,
          item: s.scene.sector.orbit || 0,
          value: s.self.class || 0,
          ref: s.self.rack?.order || 0,
          price: g.pack,
          slot: i,
        }
      return confirm(
        '购入补给',
        g.name + ' ×' + g.magazine + ' · ' + num(g.pack) + ' CR，优先补齐已装配的同型装备。',
        () => commit(packet),
        '购入',
      )
    }
    default:
      return
  }
  refresh()
}
export function submit(op, ctx) {
  if (op === 'ftSave') save(ctx)
}
export function input(el, { v, s, refresh }, event) {
  if (event !== 'input') return
  if (el.id === 'ftFind') {
    v.find = el.value
    if (v.find) v.collapsed = {}
    refresh()
  }
  if (el.id === 'ftName') {
    v.name = el.value
    const a = $('#ftList')
    if (a) a.value = writeList(s, v.plan, v.name)
  }
  if (el.id === 'ftPaste') v.paste = el.value
}
export function dismiss(ctx) {
  if (ctx.v.menu || ctx.v.details) {
    action('ftDismiss', {}, ctx)
    return true
  }
  if (ctx.v.preview) {
    action('ftBody', {}, ctx)
    return true
  }
  return false
}
export function key(ev) {
  const root = $('.outfit')
  if (
    !root ||
    $('#dialog').classList.contains('folded') ||
    !$('#checkAction')?.hidden ||
    ev.target.closest?.('input,textarea,select,[contenteditable]')
  )
    return false
  const ctx = root._fit
  if (!ctx) return false
  const { v } = ctx
  const shortcut = ev.ctrlKey || ev.metaKey
  if (shortcut && ev.code === 'KeyZ') action(ev.shiftKey ? 'ftRedo' : 'ftUndo', {}, ctx)
  else if (shortcut && ev.code === 'KeyY') action('ftRedo', {}, ctx)
  else if (shortcut && ev.code === 'KeyS') action('ftShare', {}, ctx)
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && v.onSlot) remove(ctx, v.focus)
  else if (ev.key === 'Enter' && ev.target?.classList?.contains('ft-part'))
    addPart(ctx, +ev.target.dataset.part)
  else return false
  ev.preventDefault()
  return true
}
function popup(root, ev, item) {
  const { v, refresh } = root._fit
  if (item.hasAttribute('data-pos')) {
    const i = +item.dataset.pos
    if (!v.plan.slots[i]) return filter(root._fit, rackOf(i))
    touchSlot(v, i, idOf(v.plan.slots[i]))
  } else {
    v.part = +item.dataset.part
    v.onSlot = false
  }
  const b = root.getBoundingClientRect()
  v.menu = { x: ev.clientX - b.left, y: ev.clientY - b.top }
  refresh()
}
function attach(root) {
  shiftSlots(
    root,
    'data-pos',
    () => pack(root._fit.v.plan),
    (i, j) => relocate(root._fit, i, j, true, true),
  )
  const match = (ev) => ev.target.closest('[data-part],[data-pos],[data-lens]')
  let src
  const clear = () => {
    src = null
    delete root.dataset.drag
    for (const el of root.querySelectorAll('.ft-drop')) el.classList.remove('ft-drop')
  }
  root.addEventListener('contextmenu', (ev) => {
    const item = match(ev)
    if (!item || item.hasAttribute('data-lens')) return
    ev.preventDefault()
    popup(root, ev, item)
  })
  root.addEventListener('click', (ev) => {
    if (ev.target.classList.contains('ft-backdrop')) action('ftDismiss', {}, root._fit)
  })
  root.addEventListener('dragstart', (ev) => {
    const a = match(ev)
    if (!a || !a.draggable || !ev.dataTransfer) return
    const { v, s } = root._fit
    const i = a.hasAttribute('data-pos') ? +a.dataset.pos : -1
    const id = i < 0 ? +a.dataset.part : idOf(v.plan.slots[i])
    const lens = a.hasAttribute('data-lens') ? +a.dataset.lens : -1
    if (!id && lens < 0) return
    src = {
      i,
      id,
      copy: !!ev.shiftKey,
      code: pack(v.plan),
      lens,
      r: lens >= 0 ? 0 : s.catalog.hardware[id].position,
    }
    root.dataset.drag = src.r
    ev.dataTransfer.effectAllowed = 'copyMove'
    ev.dataTransfer.setData(
      'text/plain',
      lens >= 0 ? s.catalog.lenses[lens].name : s.catalog.hardware[id].name,
    )
  })
  root.addEventListener('dragover', (ev) => {
    if (!src) return
    const a = ev.target.closest('[data-pos],[data-zone]')
    if (!a) return
    for (const el of root.querySelectorAll('.ft-drop')) if (el !== a) el.classList.remove('ft-drop')
    if (a.dataset.pos != null && +a.dataset.well !== src.r && !(src.lens >= 0 && +a.dataset.well === 4))
      return
    ev.preventDefault()
    a.classList.add('ft-drop')
    ev.dataTransfer.dropEffect = src.i < 0 || src.copy || ev.shiftKey ? 'copy' : 'move'
  })
  root.addEventListener('dragend', clear)
  root.addEventListener('drop', (ev) => {
    const a = ev.target.closest('[data-pos],[data-zone]')
    if (!src || !a) return clear()
    ev.preventDefault()
    const ctx = root._fit
    const { i, id, copy, code, lens } = src
    clear()
    if (code !== pack(ctx.v.plan)) return
    const at = a.dataset.pos == null ? -1 : +a.dataset.pos
    if (a.dataset.zone === 'library') {
      if (i >= 0) remove(ctx, i)
      return
    }
    if (lens >= 0) {
      if (at >= 0 && partNo(ctx.v.plan.slots[at]) < 0) return error(ctx, '请将频段拖至交战装备')
      return action('ftLens', { lens }, ctx)
    }
    if (i < 0) return addPart(ctx, id, at)
    if (at >= 0) return relocate(ctx, i, at, copy || ev.shiftKey, copy || ev.shiftKey)
    if (copy || ev.shiftKey) return addPart(ctx, id, -1, true)
  })
}
export function after(ctx) {
  const root = $('.outfit')
  if (!root) return
  if (!root._fit) attach(root)
  root._fit = ctx
  const popup = $('.ft-pop', root)
  if (popup) {
    const x = ctx.v.menu?.x ?? (root.clientWidth - popup.offsetWidth) / 2
    const y = ctx.v.menu?.y ?? (root.clientHeight - popup.offsetHeight) / 2
    popup.style.left = Math.max(6, Math.min(x, root.clientWidth - popup.offsetWidth - 7)) + 'px'
    popup.style.top = Math.max(6, Math.min(y, root.clientHeight - popup.offsetHeight - 7)) + 'px'
  }
}
