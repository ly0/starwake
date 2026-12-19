import { escapeHTML as esc, icon, kinds, dist } from './icons.js'
import { contactHull, modelMark, hullIndex, roles, formatLength } from './fleetmarks.js'
import { shipModel } from './shipkeys.js'
import { vesselPortrait } from './vessels.js'
import { hullPlates } from './hullplates.js'
import { ports, admits, ratingText } from './dockratings.js'

const setting = 'swOverview.identification'
const yours = (s) => modelMark(s.catalog, shipModel(s.self?.class || 0))
const current = (s) =>
  contactHull(
    s,
    s.entities.find((e) => e.id === s.selected),
  )
const button = (key, name, glyph = '') =>
  `<button type="button" data-identify="${key}">${glyph ? icon(glyph, 15) : ''}${name}</button>`
const sub = (n) => Number(n.toPrecision(3)).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
export const comparison = (a, b) => {
  const x = a.hull.length,
    y = b.hull.length
  return x === y
    ? '等长'
    : x > y
      ? '目标长约为参照的 ' + sub(x / y) + ' 倍'
      : '参照长约为目标的 ' + sub(y / x) + ' 倍'
}

function shell() {
  return `<header>${icon('watchWindows', 19)}<strong id="identify-title">舰型识别</strong>
    <small class="fi-total"></small><span class="grow"></span>${button('close', '关闭', 'close')}</header>
    <div class="fi-command">
      <label>${icon('search', 15)}<input type="search" placeholder="查找舰级、舰名、职责或编号" maxlength="48" autocomplete="off" aria-label="查找舰型"></label>
      <div class="fi-modes">${button('all', '全部') + button('near', '本地') + button('pilot', '玩家') + button('npc', 'NPC')}</div>
      <span class="grow"></span>${button('selected', '选中目标', 'target') + button('own', '本舰', 'ship')}
    </div>
    <div class="fi-desk">
      <section class="fi-types" aria-label="舰级图例">
        <div class="fi-heading">舰级图例 <span class="grow"></span><small>舰型数</small></div>
        <div class="fi-scroll fi-roles"></div>
      </section>
      <section class="fi-models" aria-label="舰型列表">
        <div class="fi-heading"><span class="fi-found" aria-live="polite"></span><span class="grow"></span>${button('order', '全长 ↓')}</div>
        <div class="fi-scroll fi-choices"></div>
      </section>
      <section class="fi-reading" aria-label="舰体对照">
        <div class="fi-picture"></div>
        <div class="fi-sizebar">
          <strong>舰体对照</strong><span class="grow"></span>
          <div class="fi-modes">${button('side', '侧视') + button('top', '俯视')}</div>
          <div class="fi-modes">${button('match', '同一比例') + button('fit', '分别放大')}</div>
        </div>
        <div class="fi-drawing">
          <canvas role="img"></canvas><span class="fi-state"></span>
        </div>
        <div class="fi-compare"><span class="fi-ratio"></span><span class="grow"></span>
          ${button('pin', '以此舰为参照') + button('reset', '改回本舰')}</div>
        <div class="fi-docks"></div>
      </section>
    </div>
    <footer><span>${icon('p:frigate', 16)}驾驶员</span><span>${icon('n:frigate', 16)}右上短线 · NPC</span>
      <span>${icon('v:frigate', 16)}空心 · 无人驾驶</span>
      <span class="grow"></span><label><input type="checkbox" id="identify-tip"> 悬停舰标显示识别卡</label>
    </footer>`
}
const facilities = (v) => {
  if (v.npc)
    return `<p>${esc(v.hull.tactic || v.hull.memo || v.hull.role)}</p><small>NPC 舰船由服务端调度，不能作为玩家舰船登舰。</small>`
  const labels = ['受限', '匹配', '单向']
  return `<div class="fi-capacity">${ports
    .map((port) => {
      const grade = admits(port, v.hull)
      const label = port.facility + ' ' + port.mark
      return `<span class="fi-grade-${grade}" title="${label} · ${ratingText[grade]}" aria-label="${label} · ${ratingText[grade]}">
      ${port.item ? port.mark + ' ' + port.facility : port.facility}<b>${labels[grade]}</b></span>`
    })
    .join(
      '',
    )}</div><small>泊位按舰型判断。单向表示仅新造舰出港。${v.hull.capital ? '高安禁止旗舰入港。' : ''}进港还需满足准入与计时要求。</small>`
}

export function fleetGuide(s) {
  const dlg = document.createElement('dialog')
  dlg.id = 'fleet-guide'
  dlg.setAttribute('aria-labelledby', 'identify-title')
  document.body.append(dlg)
  const tip = makeHint(s)
  const el = (q) => dlg.querySelector(q)
  const control = (k) => el('[data-identify="' + k + '"]')
  const compact = matchMedia('(max-width: 805px)')
  let data = [],
    source,
    currentModel,
    reference,
    orient = false,
    enlarged = false,
    order = -1
  let mode = 'all',
    role = '',
    plates,
    contacts = new Map(),
    ids = '',
    lastSelf
  function local() {
    const next = new Map()
    for (const e of s.entities) {
      if (e.docked || e.id === s.id || e.action === 'cross') continue
      const v = contactHull(s, e)
      if (v) next.set(v.model, (next.get(v.model) || 0) + 1)
    }
    contacts = next
    return [...contacts].sort((a, b) => a[0] - b[0]).join(';')
  }
  function update() {
    tip.refresh()
    if (!dlg.open || !s.self || !s.catalog) return
    control('selected').disabled = !current(s)
    const tag = local()
    if (tag !== ids) {
      ids = tag
      list(false)
    }
    const self = yours(s)
    if (self && self !== lastSelf) {
      lastSelf = self
      if (!reference) detail()
    }
  }
  function choices() {
    const text = el('input[type=search]').value.trim().toLowerCase()
    const found = data.filter(
      (v) =>
        (mode === 'all' || (mode === 'near' ? contacts.has(v.model) : v.npc === (mode === 'npc'))) &&
        (!text ||
          [v.hull.name, v.hull.code, v.hull.family, v.hull.role, v.hull.maker, v.hull.group]
            .join(' ')
            .toLowerCase()
            .includes(text)),
    )
    return found.sort((a, b) => order * (a.hull.length - b.hull.length) || a.model - b.model)
  }
  function press(names, key) {
    for (const name of names) control(name).setAttribute('aria-pressed', String(key === name))
  }
  function list(reset, reveal = false) {
    press(['all', 'near', 'pilot', 'npc'], mode)
    const matches = choices()
    const own = !reset && el('.fi-choices button:focus')
    const groups = el('.fi-roles')
    if (!groups.childElementCount)
      groups.innerHTML = [['', '全部舰级'], ...roles]
        .map(
          ([key, label]) =>
            `<button type="button" data-rolemark="${key}" title="${label}">${icon(key ? (!data.some((v) => v.role === key && !v.npc) ? 'n:' : 'p:') + key : 'overview', 18)}
          <span>${label}</span><small></small></button>`,
        )
        .join('')
    for (const b of groups.children) {
      const key = b.dataset.rolemark
      const count = key ? matches.filter((v) => v.role === key).length : matches.length
      b.setAttribute('aria-pressed', String(role === key))
      b.disabled = !count && !!key && key !== role
      b.lastElementChild.textContent = count
    }
    const rows = matches.filter((v) => !role || v.role === role)
    const box = el('.fi-choices')
    el('.fi-found').textContent = rows.length + ' 种舰型'
    control('order').textContent = '全长 ' + (order > 0 ? '↑' : '↓')
    box.innerHTML =
      rows
        .map((v) => {
          const count = contacts.get(v.model)
          const note = count ? `<i>本地 ${count}</i>` : ''
          return `<button type="button" data-idmodel="${v.model}" title="${esc(v.label)}">
        ${icon(v.glyph, 17)}<span>${esc(v.hull.name)}${note}<small>${esc(v.hull.family)}</small></span>
        <b>${formatLength(v.hull.length)}</b></button>`
        })
        .join('') || '<p>没有匹配的舰型。</p>' + button('clear', '清除筛选')
    if (reset && rows.length && !rows.includes(currentModel)) {
      currentModel = rows[0]
      detail()
    }
    if (reset) box.scrollTop = 0
    if (own) box.querySelector('[data-idmodel="' + own.dataset.idmodel + '"]')?.focus({ preventScroll: true })
    selectRow(reveal)
  }
  function selectRow(reveal) {
    const prev = el('[data-idmodel][aria-current]')
    const row = el('[data-idmodel="' + currentModel.model + '"]')
    if (prev !== row) {
      prev?.removeAttribute('aria-current')
      row?.setAttribute('aria-current', 'true')
    }
    if (row && reveal) row.scrollIntoView({ block: 'nearest' })
  }
  function scale() {
    press(['match', 'fit'], enlarged ? 'fit' : 'match')
    press(['side', 'top'], orient ? 'top' : 'side')
    plates.view(orient, enlarged)
    const both = [currentModel, reference || yours(s)]
    el('canvas').setAttribute(
      'aria-label',
      (enlarged ? '分别放大' : '同一比例') +
        ' · ' +
        (orient ? '俯视' : '侧视') +
        ' · ' +
        both.map((v) => v.label).join(' 与 '),
    )
    el('.fi-ratio').textContent = comparison(...both)
  }
  function detail() {
    const v = currentModel
    const h = v.hull
    const link = v.npc
      ? ''
      : `<a target="_blank" rel="noopener" href="/showroom.html#${encodeURIComponent(h.code)}/5334/ship/2/0/tour" title="在新标签页查看三维舰体">三维巡览 ${icon('right', 13)}</a>`
    el('.fi-picture').innerHTML = `<img alt="" src="${vesselPortrait(v.model)}">
      <div><small>${icon(v.glyph, 20)}${esc(h.code)} · ${esc(h.family)}</small>
      <strong>${esc(h.name)}</strong><span>${esc(h.role)}</span><b>全长 ${h.length.toLocaleString('zh-CN')} m</b></div>${link}`
    el('.fi-docks').innerHTML = facilities(v)
    control('reset').disabled = !reference
    control('pin').disabled = v === (reference || yours(s))
    scale()
    plates.show([v, reference || yours(s)])
  }
  function choose(v, reset) {
    if (!v) return
    if (reset) {
      mode = 'all'
      role = ''
      el('input[type=search]').value = ''
      el('.fi-roles').scrollTop = 0
    }
    currentModel = v
    if (reset) list(true, true)
    else selectRow(false)
    detail()
    if (compact.matches && !reset) el('.fi-reading').scrollIntoView({ block: 'start' })
  }
  function activate(ev) {
    ev.stopPropagation()
    const b = ev.target.closest('button:enabled')
    if (!b) return
    const { identify: key, rolemark, idmodel } = b.dataset
    if (idmodel !== undefined) return choose(modelMark(s.catalog, +idmodel), false)
    if (rolemark !== undefined) {
      role = rolemark
      return list(true)
    }
    switch (key) {
      case 'close':
        return dlg.close()
      case 'pin':
        reference = currentModel
        return detail()
      case 'reset':
        reference = undefined
        return detail()
      case 'side':
      case 'top':
        orient = key === 'top'
        return scale()
      case 'fit':
      case 'match':
        enlarged = key === 'fit'
        return scale()
      case 'order':
        order *= -1
        return list(true)
      case 'selected':
        return choose(current(s), true)
      case 'own':
        return choose(yours(s), true)
      case 'clear':
        return choose(currentModel, true)
      default:
        mode = key
        role = ''
        return list(true)
    }
  }
  function setup() {
    dlg.innerHTML = shell()
    plates = hullPlates(el('canvas'), el('.fi-state'))
    dlg.onclick = activate
    const toggle = el('#identify-tip')
    toggle.checked = tip.enabled()
    toggle.onchange = () => tip.enable(toggle.checked)
    el('input[type=search]').oninput = () => {
      role = ''
      list(true)
    }
    dlg.onclose = () => plates.clear()
  }
  function open() {
    if (dlg.open || !s.catalog || !s.self) return
    if (!plates) setup()
    tip.hide()
    if (s.catalog !== source) {
      source = s.catalog
      data = hullIndex(source)
    }
    lastSelf = yours(s)
    reference = undefined
    orient = enlarged = false
    order = -1
    ids = local()
    control('selected').disabled = !current(s)
    el('.fi-total').textContent = roles.length + ' 类图标 · ' + data.length + ' 种舰型'
    dlg.showModal()
    choose(current(s) || lastSelf, true)
    el('.fi-desk').scrollTop = 0
    control('close').focus({ preventScroll: true })
  }
  for (const key of ['keydown', 'keyup'])
    window.addEventListener(
      key,
      (ev) => {
        if (dlg.open) ev.stopImmediatePropagation()
      },
      true,
    )
  return { open, update }
}

function makeHint(s) {
  let on = true
  try {
    on = localStorage.getItem(setting) !== 'off'
  } catch {}
  const card = document.createElement('aside')
  card.id = 'fleet-hint'
  card.setAttribute('role', 'tooltip')
  card.hidden = true
  document.body.append(card)
  let owner, entry, timer
  function hide() {
    clearTimeout(timer)
    owner?.removeAttribute('aria-describedby')
    owner = null
    entry = null
    card.hidden = true
  }
  function refresh() {
    if (!owner || timer) return
    if (
      !owner.isConnected ||
      !owner.matches(':hover') ||
      document.querySelector('dialog[open],#overview-menu:not([hidden])')
    )
      return hide()
    const id = owner.closest('[data-select]')?.dataset.select
    const e = s.entities.find((a) => a.id === id)
    const v = contactHull(s, e)
    const own = yours(s)
    if (!v || !own || v.model !== Number(owner.dataset.model)) return hide()
    if (entry !== v || card.dataset.own !== String(own.model)) {
      entry = v
      card.dataset.own = own.model
      card.innerHTML = `<img alt="" src="${vesselPortrait(v.model)}"><div>
        <small>${esc(v.hull.family)} · ${esc(v.hull.code)}</small><b>${esc(v.hull.name)}</b>
        <span>全长 ${formatLength(v.hull.length)}</span></div>
        <div class="fi-compare-bars"></div><small></small>`
      const span = Math.max(own.hull.length, v.hull.length)
      card.querySelector('.fi-compare-bars').innerHTML = [v, own]
        .map(
          (p, i) =>
            `<span>${i ? '本舰' : '目标'}<i><b style="width:${(p.hull.length / span) * 100}%"></b></i>${formatLength(p.hull.length)}</span>`,
        )
        .join('')
      owner.setAttribute('aria-describedby', card.id)
    }
    card.lastElementChild.textContent = [kinds[e.kind], e.docked ? '已停靠' : dist(e.distance), v.hull.role]
      .filter(Boolean)
      .join(' · ')
    card.hidden = false
    const r = owner.closest('.row').getBoundingClientRect()
    const left = r.left - card.offsetWidth - 8
    const x = left >= 5 ? left : r.right + 8
    if (x + card.offsetWidth > innerWidth - 5) return hide()
    card.style.left = Math.round(x) + 'px'
    card.style.top =
      Math.max(
        5,
        Math.min(
          innerHeight - card.offsetHeight - 5,
          Math.round(r.top + r.height / 2 - card.offsetHeight / 2),
        ),
      ) + 'px'
  }
  document.addEventListener('pointerover', (ev) => {
    const target = ev.target.closest?.(':is(#rows,.aux-rows) .row[data-select] > i[data-model]')
    if (owner === target) return
    hide()
    if (!on || !target || ev.buttons || ev.pointerType !== 'mouse') return
    owner = target
    timer = setTimeout(() => {
      timer = null
      refresh()
    }, 330)
  })
  document.addEventListener('pointerout', (ev) => {
    if (owner && owner.contains(ev.target) && !owner.contains(ev.relatedTarget)) hide()
  })
  for (const key of ['pointerdown', 'dragstart', 'scroll', 'keydown', 'blur', 'resize'])
    window.addEventListener(key, hide, true)
  return {
    hide,
    refresh,
    enabled: () => on,
    enable(value) {
      on = value
      if (!on) hide()
      try {
        localStorage.setItem(setting, on ? 'on' : 'off')
      } catch {}
    },
  }
}
