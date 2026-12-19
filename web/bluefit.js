import { shipModel } from './shipkeys.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { own, has, device, pads, items, roman, shipImg, $ } from './ui.js'
import { herePort, portName } from './galaxy.js'
import { button, go, pick, recipeFor } from './controls.js'
import { installed, insert, readyMade, quote, codeOf, decode } from './drawings.js'
import { foundation } from './workshop.js'
import { report } from './yardplot.js'
import { driveCard, mobileParts as propulsion } from './drivecard.js'

function initialize(s, v) {
  if (v.paper) return
  v.captain = s.id
  v.paper =
    (v.pattern && decode(s, v.pattern)) ||
    installed(s, s.catalog.hulls[v.item] ? v.item : s.brief.career.active)
  v.before = []
  v.after = []
  v.slot = Math.max(0, Math.min(v.slot || 0, s.catalog.hulls[v.paper.hull].sockets - 1))
  v.rack ||= 'parts'
  v.zone ||= 'bench'
  v.family ||= 'all'
}
const tab = (label, state, chosen) => pick(label, state, chosen ? 'bf-now' : '')
function parts(s, v) {
  const { modules } = s.catalog,
    { slots } = v.paper
  const c = s.brief.career
  const filter = `<div class="bf-filters">
 ${tab('全部', { family: 'all' }, v.family === 'all')}
 ${tab('动力', { family: 'drive' }, v.family === 'drive')}
 ${tab('已取得', { family: 'own' }, v.family === 'own')}
 <span>装入 ${pads(v.slot + 1)}</span>
 </div>`
  const list = modules
    .map((m, i) => {
      const known = has(c, i)
      if (!i || (v.family === 'drive' && !propulsion.includes(i)) || (v.family === 'own' && !known)) return ''
      const at = slots.indexOf(i),
        where =
          at === v.slot
            ? '在此槽'
            : at >= 0
              ? '交换 ' + pads(at + 1)
              : known
                ? '已有'
                : m.cost
                  ? num(m.cost)
                  : '制造'
      const label =
        at === v.slot
          ? '查看'
          : at >= 0
            ? '与槽位 ' + pads(v.slot + 1) + ' 交换'
            : '试装到 ' + pads(v.slot + 1)
      return `<button type="button" draggable="true" class="bf-piece ${at >= 0 ? 'equipped' : ''} ${v.focus === i ? 'bf-looking' : ''}" data-do="bfPart" data-part="${i}" title="${label} · ${m.text}">
  ${device(i, m.name)}<span><b>${m.name}</b><small>${m.family} · ${m.power} MW</small></span>
  <em class="${known ? 'gain' : ''}">${where}</em></button>`
    })
    .join('')
  return (
    filter +
    `<div class="bf-shelf" data-key="parts-${v.family}">${list || '<div class="bf-help">尚未取得设备，可在「全部」中试装并核价。</div>'}</div>`
  )
}
function books(s, v, q) {
  const saved = s.brief.career.designs || []
  const entry = (name, code, id) => {
    const plan = decode(s, code)
    if (!plan) return ''
    const h = s.catalog.hulls[plan.hull]
    return `<div class="bf-record" data-key="${id || code}">
 <button type="button" class="bf-piece ${code === q.code ? 'bf-looking' : ''}" data-do="bfUse" data-code="${code}" title="${esc(name)} · ${
   plan.slots
     .filter(Boolean)
     .map((n) => s.catalog.modules[n].name)
     .join('、') || '空载'
 }">
 ${shipImg(plan.hull)}<span><b>${esc(name)}</b><small>${h.name} · ${plan.slots.filter(Boolean).length} 件</small></span>${icon('right', 14)}</button>
 ${id ? button('bfDrop', icon('close', 13), { id }, 'bf-drop') : ''}</div>`
  }
  return `<div class="bf-shelf" data-key="book"><div class="bf-label"><span>我的方案</span><span>${saved.length} / 12</span></div>
 ${saved.map((a) => entry(a.name, a.code, a.id)).join('') || '<div class="bf-help">点「保存」将当前试装加入方案库。</div>'}
 <div class="bf-label"><span>船厂推荐</span><span>点击试装</span></div>
 ${readyMade(s)
   .map((a) => entry(a.name, a.code))
   .join('')}</div>`
}
function share(s, v, q) {
  const all = s.brief.career.designs || [],
    match = all.find((a) => a.code === q.code)
  const state = !s.features?.designs
    ? '旧版主机暂不能保存'
    : match
      ? '已保存'
      : all.length >= 12
        ? '方案库已满'
        : ''
  const hint = v.paste ? decode(s, v.paste) : null
  return `<div class="bf-shelf bf-share" data-key="share">
 <form data-form="bfSave">
 <label for="bfName">${match ? '方案已入库' : '保存到我的方案'}</label>
 ${match ? `<div class="bf-caption">${esc(match.name)}</div>` : `<input id="bfName" autocomplete="off" placeholder="方案名 · 最多 20 字" value="${esc(v.name || '')}" maxlength="40">`}
 ${button('bfSave', state || '保存当前试装', {}, 'primary', state)}
 </form>
 <div><label for="bfCode">分享方案码</label><input id="bfCode" readonly data-key="${q.code}" value="${q.code}">
 ${button('bfCopy', icon('link', 15) + ' 复制方案码')}
 <small>粘贴到频道后，对方可点开试装。仅含舰型、核心和槽位。</small></div>
 <form data-form="bfImport">
 <label for="bfPaste">导入方案码</label>
 <input id="bfPaste" value="${esc(v.paste || '')}" autocomplete="off" placeholder="SW1-00-000000-…" maxlength="64" spellcheck="false">
 ${button('bfImport', hint ? '试装 · ' + s.catalog.hulls[hint.hull].name : '导入试装', {}, '', hint ? '' : '请核对 16 位方案码')}
 <small class="${v.paste && !hint ? 'loss' : ''}">${v.paste && !hint ? '方案码无效，请检查字符及校验位。' : '导入后仅在工作台预览。'}</small></form>
 </div>`
}

function library(s, v, q) {
  return `<aside class="bf-library"><div role="group" aria-label="选择配装资料" class="bf-segs">${[
    ['parts', '设备'],
    ['books', '方案库'],
    ['share', '保存 / 导入'],
  ]
    .map(([rack, label]) => tab(label, { rack }, rack === v.rack))
    .join('')}</div>
 ${v.rack === 'books' ? books(s, v, q) : v.rack === 'share' ? share(s, v, q) : parts(s, v)}</aside>`
}

const swatch = ['#b4e7f2', '#5ac9cf', '#bcacfc', '#91cc9c', '#ecae66', '#db8772']
function energy(s, v, q) {
  const type = q.spec
  const fill = v.paper.slots
    .map((id, i) => {
      if (!id) return ''
      const m = s.catalog.modules[id]
      return `<div style="width:${(100 * m.power) / type.power}%;background:${swatch[i]}" title="${m.name} · ${m.power} MW"></div>`
    })
    .join('')
  return `<div class="bf-energy ${q.over ? 'over' : ''}">
 <div>${icon('energy', 15)}<span>功率</span><b>${type.draw} / ${type.power} MW</b></div>
 <div class="bf-wire" role="meter" aria-label="供电占用" aria-valuemin="0" aria-valuemax="${type.power}" aria-valuenow="${Math.min(type.power, type.draw)}">${fill}</div>
 <span>${q.over ? '超出 ' + q.over : '余量 ' + (type.power - type.draw)} MW</span>
 </div>`
}
function disc() {
  let marks = ''
  for (let j = 0; j < 96; j++) {
    const t = (j / 48) * Math.PI,
      radius = j % 8 ? 148 : 143
    const at = (r) => (162 + r * Math.cos(t)).toFixed(2) + ' ' + (162 + r * Math.sin(t)).toFixed(2)
    marks += 'M' + at(151) + 'L' + at(radius)
  }
  return `<svg viewBox="0 0 324 324" class="bf-disc" fill="none" aria-hidden="true">
  <circle cx="162" cy="162" r="139"/><circle cx="162" cy="162" r="111" stroke-dasharray="1.4 5.5"/>
  <path d="${marks}"/><path d="M5 162h91m132 0h91M162 5v37m0 240v37" />
  <path stroke-width="2" d="M39.3 96.5A139 139 0 0 1 82.3 48.1M284.7 227.5A139 139 0 0 1 241.7 275.9"/>
 </svg>`
}
const rose = disc()
function hullScene(s, v, q) {
  const { hull, core } = v.paper,
    c = s.brief.career,
    h = q.spec
  return `<div class="bf-scene" style="--bf-tint:${h.palette}">
 ${rose}
 <div class="bf-skyline"><div>${h.code}　/　${h.family}</div><b>${h.name}</b><small>${h.role}</small></div>
 <div class="bf-scale"><b>${num(h.length)} m</b><span>${hull === c.active ? '当前舰型' : own(c, hull) ? '已入库' : '未取得'}</span></div>
 <div data-persist data-model="${shipModel(hull)}" data-fit="${core}" data-paint="${c.paints?.[hull] || 0}" class="model-holder" style="--portrait:url('media/hulls/${shipModel(hull)}.webp')"></div>
 ${button('bfSee', '插槽 ' + icon('down', 13), {}, 'bf-low')}
 <div class="bf-stamp">${icon('tune', 14)} ${q.code}</div></div>`
}
function bay(s, v, q) {
  const { modules } = s.catalog
  const sockets = v.paper.slots.slice(0, q.spec.sockets)
  const occupied = sockets.filter(Boolean).length,
    slot = v.slot
  const buttons = sockets
    .map((id, i) => {
      const m = modules[id]
      return `<button type="button" style="--bf-ink:${id ? swatch[i] : '#72889b'}" data-do="bfSlot" data-slot="${i}" aria-pressed="${i === slot}" title="${id ? m.name + ' · ' + m.power + ' MW' : '选中空槽位'}">
  <span><em>${pads(i + 1)}</em>${device(id, m.name)}</span>
  <b>${id ? m.name : '待装配'}</b>
 </button>`
    })
    .join('')
  const mod = sockets[slot]
  const focus = v.focus || mod,
    part = modules[focus]
  return `<div class="bf-bay">
  <div class="bf-label"><span>通用插槽　${occupied} / ${q.spec.sockets}</span>
  ${button('bfClear', '清空', {}, 'bf-unit', occupied ? '' : '插槽已空')}</div>
  <div class="bf-sockets" data-count="${sockets.length}" style="--bf-cols:${sockets.length}">${buttons}</div>
  <div class="bf-fine">${
    focus
      ? `${driveCard(focus, part.name)}
   <div><b>${part.name}</b><small>　${part.power} MW　${has(s.brief.career, focus) ? '已取得' : part.cost ? num(part.cost) + ' CR' : '需制造'}</small>
   <p>${part.text}</p></div>
   ${button('bfRemove', '取下', { index: sockets.indexOf(focus) }, 'small')}`
      : `${icon('info', 20)}<div><b>为槽位 ${pads(slot + 1)} 选择设备</b><p>点击设备试装，再点已装设备可交换位置。试装不消耗资金。</p></div>`
  }</div>
 </div>`
}

function control(s, v, q) {
  const c = s.brief.career,
    { hull, core } = v.paper
  const hulls = s.catalog.hulls
    .map(
      (h, i) =>
        `<option value="${i}" ${i === hull ? 'selected' : ''}>${h.name} · ${i === c.active ? '在用' : own(c, i) ? '库内' : h.family}</option>`,
    )
    .join('')
  const cores = foundation
    .map(
      ([name], i) =>
        `<option value="${i}" ${core === i ? 'selected' : ''}>${name}${s.self.blueprints & (1 << i) ? '' : ' · 未取得'}</option>`,
    )
    .join('')
  const sel = (field, title, opts, value, tip = '') =>
    `<label class="bf-choose"><span>${title}</span><select id="${field}" title="${tip}" data-selected="${value}" aria-label="${title}">${opts}</select></label>`
  return `<section class="bf-controls">
 ${sel('bfHull', '舰型', hulls, hull)}
 ${sel('bfCore', '核心 ' + roman[s.self.level], cores, core, foundation[core][1])}
 <div class="bf-history">
 ${button('bfPrev', icon('left', 15) + ' 撤回', {}, 'bf-undo', v.before.length ? '' : '无更早的试装')}
 ${button('bfNext', '重做 ' + icon('right', 15), {}, 'bf-redo', v.after.length ? '' : '无可重做的试装')}
 ${button('bfReset', icon('reset', 14) + ' 本舰', {}, 'bf-back', q.current === q.code ? '已在本舰配置' : '')}
 ${button('bfShare', icon('link', 15) + ' 保存', {}, 'bf-keep')}
 </div></section>`
}
function footer(s, v, q) {
  const { hull, core } = v.paper
  const c = s.brief.career
  const obstacle = !own(c, hull)
    ? go('ship', '查看舰型', { item: hull, tab: 'fleet' }, 'small')
    : !(s.self.blueprints & (1 << core))
      ? go('ship', '查看阵列', { tab: 'core', fit: core }, 'small')
      : q.locked.length
        ? go(
            'industry',
            '制造 · ' + s.catalog.modules[q.locked[0]].name,
            { item: recipeFor(s, 'module', q.locked[0]) },
            'small',
          )
        : q.shortage
          ? go('cargo', '整理货舱', {}, 'small')
          : ''
  const budget = q.total ? '授权 ' + q.needed.length + ' 件' : '新增授权'
  return `<footer class="bf-footer"><div class="bf-hold ${q.shortage ? 'loss' : ''}">${icon('cargo', 16)}<span>随舰</span> ${num(items(s.self))} / ${num(q.spec.hold)} m³</div>
 <div class="bf-total" title="${q.names.join('、')}"><span>${budget}</span> <b>${num(q.total)} CR</b></div>
 <div class="bf-bill">
 ${obstacle}
 ${button('bfTrial', icon('boost', 16) + ' 动力试航', {}, 'bf-try', q.spec.drive && q.baseline.drive ? '' : '缺少动力资料')}
 ${button('bfApply', q.blocked || (hull === c.active ? '核对换装' : '核对换乘'), {}, 'primary bf-apply', q.blocked)}
 </div></footer>`
}
export function render(s, v) {
  initialize(s, v)
  const q = quote(s, v.paper)
  return `<div class="bf" data-zone="${v.zone}">
 ${control(s, v, q)}
 <div class="bf-mobile">
 ${tab('舰船', { zone: 'bench' }, v.zone === 'bench')}
 ${tab('设备与方案', { zone: 'library' }, v.zone === 'library')}
 ${tab('性能对比', { zone: 'report' }, v.zone === 'report')}
 </div>
 <div class="bf-space">${library(s, v, q)}
 <section class="bf-bench">${hullScene(s, v, q)}${energy(s, v, q)}${bay(s, v, q)}</section>
 <aside class="bf-report">${report(s, v, q)}</aside>
 </div>
 ${footer(s, v, q)}</div>`
}

function revise(ctx, paper, more = {}) {
  const { s, v, update } = ctx
  const same = codeOf(paper) === codeOf(v.paper)
  const empty = paper.slots.slice(0, s.catalog.hulls[paper.hull].sockets).indexOf(0)
  update({
    paper,
    before: same ? v.before : [...v.before.slice(-23), v.paper],
    after: same ? v.after : [],
    slot: empty < 0 ? 0 : empty,
    focus: 0,
    zone: 'bench',
    name: same ? v.name : '',
    ...more,
  })
}
function equip(ctx, i, id) {
  const { s, v } = ctx
  const count = s.catalog.hulls[v.paper.hull].sockets
  if (i < 0 || i >= count || !s.catalog.modules[id]) return
  const paper = insert(v.paper, i, id)
  let next = i
  if (id && v.paper.slots[i] !== id) {
    for (let n = 1; n < count; n++)
      if (!paper.slots[(n + i) % count]) {
        next = (n + i) % count
        break
      }
  }
  revise(ctx, paper, { focus: id, slot: next, reveal: true })
}
function check(ctx) {
  const { s, v, confirm, commit, toast } = ctx,
    q = quote(s, v.paper)
  if (q.blocked) return toast(q.blocked, false)
  const { hull, core, slots } = q.plan
  const purchase = q.needed
    .map((i) => s.catalog.modules[i].name + ' ' + num(s.catalog.modules[i].cost) + ' CR')
    .join('、')
  const modules = slots.filter(Boolean).map((id) => s.catalog.modules[id].name)
  const leaving = s.brief.career.active !== hull
  const price = q.total
    ? '新增授权 ' +
      purchase +
      '。总计 ' +
      num(q.total) +
      ' CR，预计剩余 ' +
      num(s.self.credits - q.total) +
      ' CR。'
    : '无新增授权，本次费用为 0 CR。'
  const notice =
    (leaving ? '换乘' : '重装') +
    q.spec.name +
    '，采用' +
    foundation[core][0] +
    '。' +
    (modules.length ? '目标设备为' + modules.join('、') + '。' : '将卸下全部设备。') +
    '随船货物 ' +
    num(items(s.self)) +
    ' / ' +
    num(q.spec.hold) +
    ' m³。' +
    price
  confirm(
    portName(herePort(s)) + ' · 确认' + (leaving ? '换乘' : '换装'),
    notice,
    () => {
      const live = quote(s, v.paper)
      if (s.id !== v.captain || live.blocked || JSON.stringify(q.packet) !== JSON.stringify(live.packet))
        return toast('装配或报价有变，请重新确认', false)
      commit(q.packet)
    },
    q.total ? '支付 ' + num(q.total) + ' CR 并换装' : leaving ? '确认换乘' : '确认换装',
  )
}

export function action(op, data, ctx) {
  const { s, v, update, toast, confirm, commit } = ctx
  if (!v.paper || v.captain !== s.id) return
  const q = quote(s, v.paper)
  switch (op) {
    case 'inspectDrive': {
      const id = +data.drive
      const at = v.paper.slots.indexOf(id)
      if (at === -1 || !propulsion.includes(id)) return
      return ctx.inspectPart({
        ...v.paper,
        slot: at,
        id,
        full: true,
        use: (part, slot) => equip(ctx, slot, part),
      })
    }
    case 'bfSee':
      return revealSockets()
    case 'bfSlot':
      return update({ slot: +data.slot, focus: 0, zone: 'library', rack: 'parts' })
    case 'bfPart':
      return equip(ctx, v.slot, +data.part)
    case 'bfRemove':
      return equip(ctx, +data.index, 0)
    case 'bfClear':
      return revise(ctx, { ...v.paper, slots: Array(6).fill(0) })
    case 'bfUse': {
      const plan = decode(s, data.code)
      if (plan) revise(ctx, plan)
      break
    }
    case 'bfReset':
      return revise(ctx, installed(s))
    case 'bfPrev':
    case 'bfNext': {
      const [src, dst] = op === 'bfPrev' ? ['before', 'after'] : ['after', 'before']
      if (!v[src].length) return
      return revise(ctx, v[src].at(-1), { [src]: v[src].slice(0, -1), [dst]: [...v[dst], v.paper] })
    }
    case 'bfTrial':
      return s.trialDesk.show({
        trialHull: v.paper.hull,
        trial: JSON.stringify(q.spec.drive),
        caption: '整套试装 · ' + q.code,
        warning: q.blocked && q.current !== q.code ? q.blocked + '，仅供模拟。' : '',
      })
    case 'bfApply':
      return check(ctx)
    case 'bfShare':
      update({ rack: 'share', zone: 'library' })
      $('#bfName')?.focus({ preventScroll: true })
      return
    case 'bfCopy': {
      const code = $('#bfCode')
      code.focus()
      code.select()
      const manual = () => toast('已选中方案码，可手动复制')
      if (!navigator.clipboard?.writeText) return manual()
      return navigator.clipboard.writeText(q.code).then(() => toast('方案码已复制'), manual)
    }
    case 'bfImport': {
      const plan = decode(s, v.paste)
      if (!plan) return toast('请核对方案码', false)
      return revise(ctx, plan, { rack: 'parts', paste: '' })
    }
    case 'bfSave': {
      if (!s.features?.designs) return
      const name = (v.name || '').trim()
      if ((s.brief.career.designs || []).some((a) => a.code === q.code)) return
      if (!name || Array.from(name).length > 20 || /[\p{Cc}\p{Cf}]/u.test(name)) {
        $('#bfName')?.focus()
        return toast('请填写 1 至 20 字的方案名', false)
      }
      return commit({ op: 'design', mode: 'save', target: q.code, note: name })
    }
    case 'bfDrop': {
      const saved = s.brief.career.designs?.find((a) => a.id === +data.id)
      if (!saved || !s.features?.designs) return
      confirm(
        '移除方案',
        '从方案库移除「' + saved.name + '」？舰上设备会保留。',
        () => {
          if (s.id === v.captain)
            commit({ op: 'design', mode: 'drop', target: saved.code, note: saved.name, ref: saved.id })
        },
        '移除',
      )
      return
    }
  }
}
export function submit(form, ctx) {
  if (form === 'bfSave' || form === 'bfImport') action(form, {}, ctx)
}
export function input(el, ctx, event) {
  const { s, v, update } = ctx
  if (el.id === 'bfName') v.name = el.value
  if (el.id === 'bfPaste') update({ paste: el.value })
  if (event !== 'change') return
  if (el.id === 'bfHull' && s.catalog.hulls[+el.value]) revise(ctx, installed(s, +el.value))
  if (el.id === 'bfCore' && foundation[+el.value])
    revise(ctx, { ...v.paper, core: +el.value }, { slot: v.slot, focus: v.focus })
}

// Pointer drag is an optional shortcut. Keyboard / touch use socket and
// equipment buttons and follow the exact same swap and history path.
function revealSockets() {
  const area = $('.bf-bench'),
    slots = $('.bf-sockets')
  if (!area?.clientHeight || !slots) return
  const gap = slots.getBoundingClientRect().top - area.getBoundingClientRect().top
  area.scrollTop += gap - Math.max(0, Math.min(72, area.clientHeight - slots.offsetHeight))
}
export function after(ctx) {
  const root = $('#content .bf')
  if (!root) return
  for (const el of root.querySelectorAll('select')) el.value = el.dataset.selected
  for (const el of root.querySelectorAll('.bf-drop')) el.setAttribute('aria-label', '移除方案')
  if (ctx.v.reveal) {
    revealSockets()
    ctx.v.reveal = false
  }
  if (root._dragOwner === ctx.v) return
  root._dragOwner = ctx.v
  let drag
  const clear = () => {
    for (const el of root.querySelectorAll('.bf-drag')) el.classList.remove('bf-drag')
  }
  root.ondragstart = (e) => {
    const source = e.target.closest('[data-do=bfPart]')
    if (!source) return
    drag = +source.dataset.part
    e.dataTransfer.setData('text/plain', ctx.s.catalog.modules[drag].name)
    e.dataTransfer.effectAllowed = 'copy'
  }
  root.ondragover = (e) => {
    const target = e.target.closest('[data-do=bfSlot]')
    if (!drag || !target) return clear()
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    clear()
    target.classList.add('bf-drag')
  }
  root.ondragend = () => {
    drag = null
    clear()
  }
  root.ondrop = (e) => {
    const target = e.target.closest('[data-do=bfSlot]')
    if (!drag || !target) return
    e.preventDefault()
    clear()
    const id = drag
    drag = null
    equip(ctx, +target.dataset.slot, id)
  }
}
