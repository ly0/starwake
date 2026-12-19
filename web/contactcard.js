// A recommendation is a view of the mission ledger. It must never
// silently become the selection used by a movement or weapon shortcut.
import { icon, dist, escapeHTML as esc } from './icons.js'
import { priorityMark, sceneMarks, impactRole, isService } from './operationflight.js'
import { reserve, layerTitle } from './plating.js'
import { missionTarget } from './designation.js'
import { objectiveGuard } from './mandate.js'
import { rosePrediction } from './roseorders.js'
import { updateDOM } from './controls.js'

const manoeuvres = { approach: '接近', orbit: '环绕', hold: '保持' }
const modes = {
  orbit: { name: '环绕', key: 'W', pref: 'swOrbit' },
  hold: { name: '保持距离', key: 'E', pref: 'swHold' },
}
const clip = (name) => name.split(' · ').at(-1)
const distance = (km) => Math.min(24, Math.max(1, Math.round(km)))
const current = (s) => s.fireControl?.inOperation() && !s.landing && s.scene?.rift?.objective
function courseRef(s, e) {
  const site = current(s)
  return site && e && !e.docked && s.selected === e.id && site.marks?.some((m) => m.id === e.id)
    ? [s.id, s.self.class || 0, s.scene.sector.id, s.scene.sector.orbit || 0, site.id, e.id].join('/')
    : null
}
function currentCourse(m, id) {
  if (m.target !== id || !manoeuvres[m.action]) return ''
  return manoeuvres[m.action] + (m.action === 'approach' ? '中' : ' ' + m.orbitKm + ' km')
}
function channel(t) {
  if (!t) return ''
  const number = '<strong>' + t.channel + '</strong>'
  if (t.waiting) return number + '等待进入锁距'
  if (t.left) return number + '锁定中 <time>' + (t.left / 5).toFixed(1) + ' s</time>'
  return number + '已锁定'
}
function scan(t) {
  if (!t?.left || t.waiting || !t.total) return ''
  return (
    '<i class="cc-meter" data-meter="' + esc(t.id) + '" style="--done:' +
    Math.max(0, Math.min(100, 100 - (100 * t.left) / t.total)).toFixed(1) +
    '%"></i>'
  )
}
function defenses(t) {
  const b = t?.layers
  if (!b || t.waiting || t.left || !b.max?.some(Boolean)) return ''
  const caption = esc(layerTitle(b))
  const lanes = b.max
    .map((v, i) =>
      v ? '<i data-layer="' + i + '" style="--hp:' + reserve(b.left[i], v) + '%"></i>' : '',
    )
    .join('')
  return (
    '<span class="cc-bands" role="img" aria-label="' +
    caption +
    '" title="' +
    caption +
    '">' +
    lanes +
    '</span>'
  )
}
function inspect(s, mark, t, guard) {
  const id = mark.id
  const motion = currentCourse(s.self, id)
  const aim = s.fireControl.directed() === id
  const assigned = s.primaryTarget?.() === id
  const aimLabel = assigned ? '主组' : aim ? '火控' : ''
  const aimHTML = aimLabel ? '<b>' + icon('target', 12) + aimLabel + '</b>' : ''
  const fleet = motion ? '<span class="cc-move">' + motion + '</span>' : ''
  const state = channel(t) || (guard || (!isService(mark) && !mark.act) ? '受保护' : '未锁定')
  const q = s.scene.rift.objective
  const window = mark.role === 'core' && q.rule === 'hack' && q.window
  const status = guard
    ? '<span class="cc-guard" title="' + esc(guard.reason) + '">' + esc(guard.short) + '</span>'
    : window ? '<span class="cc-window">可攻击 ' + q.window + ' s</span>' : ''
  return (
    '<div class="cc-state"' +
    (t?.left || t?.waiting ? ' data-scan' : '') +
    '>' +
    '<span class="cc-channel">' +
    state +
    '</span>' +
    aimHTML +
    status +
    fleet +
    defenses(t) +
    scan(t) +
    '</div>'
  )
}
function recommend(s, mark, t) {
  const { id, e } = mark
  const hot = missionTarget(s, id)
  const waiting = hot && document.body.hasAttribute('data-assigning')
  const name = esc(clip(e.name))
  const mode = waiting ? '指定攻击' : '选中'
  const action =
    '<button type="button" class="cc-pick" data-select="' +
    esc(id) +
    '" data-key="' +
    esc(id) +
    '"' +
    ' title="' +
    mode +
    ' · ' +
    esc(e.name) +
    '" aria-label="' +
    mode +
    ' ' +
    name +
    '">' +
    '<span class="cc-image">' +
    s.contactPortrait(e) +
    '</span><span class="cc-name"><b>' +
    name +
    '</b>' +
    '<small>' +
    impactRole(mark.role) +
    '<i></i>' +
    dist(e.distance) +
    '</small></span>' +
    '<span class="cc-mode">' +
    mode +
    icon('right', 12) +
    '</span></button>'
  const lock = t
    ? '<div class="cc-existing">' + channel(t) + scan(t) + '</div>'
    : hot
      ? '<button type="button" class="cc-lock" data-lock-only="' +
        esc(id) +
        '" data-key="lock-' +
        esc(id) +
        '" title="只锁定此目标 · 不开火" aria-label="只锁定 ' +
        name +
        '">' +
        icon('target', 18) +
        '锁定</button>'
      : ''
  return '<div class="cc-suggest"' + (waiting ? ' data-armed' : '') + '>' + action + lock + '</div>'
}

export function combatSubject(s, { targets, act, select, toast }) {
  const tray = document.querySelector('#overview .selection')
  const commands = tray.querySelector('#commands')
  const title = [...tray.querySelector('.heading').childNodes].find(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim() === '选中对象',
  )
  const card = document.createElement('section')
  card.id = 'mission-contact'
  card.hidden = true
  commands.before(card)
  let suggestion = ''
  const tools = courseSettings(s, commands, act, toast)
  function mode(value) {
    if ((tray.dataset.contactMode || '') === value) return
    if (value) tray.dataset.contactMode = value
    else delete tray.dataset.contactMode
    card.hidden = !value
    if (title) title.textContent = value === 'suggest' ? '行动建议' : '选中对象'
  }
  function clear() {
    suggestion = ''
    mode('')
    tools.close()
  }
  function present(e) {
    const q = current(s)
    if (!q) {
      clear()
      return false
    }
    if (!e) {
      tools.close()
      const lead = priorityMark(s, sceneMarks(s, q))
      if (!lead || lead.e.docked || lead.id === s.id) {
        clear()
        return false
      }
      suggestion = lead.id
      mode('suggest')
      updateDOM(card, recommend(s, lead, targets.track(lead.id)))
      return false
    }
    suggestion = ''
    const item = q.marks?.find((m) => m.id === e.id)
    if (!item || e.docked) {
      clear()
      return false
    }
    mode('selected')
    const guard = objectiveGuard(q, e)
    updateDOM(card, inspect(s, item, targets.track(e.id), guard))
    return { shielded: !!guard || (!isService(item) && !item.act) }
  }
  card.addEventListener('click', (ev) => {
    const key = ev.target.closest('button[data-lock-only]')?.dataset.lockOnly
    if (!key) return
    ev.preventDefault()
    ev.stopPropagation()
    if (s.target() || key !== suggestion || !missionTarget(s, key)) return
    select(key, true)
    if (s.selected === key) targets.pin(key)
  })
  function update(e) {
    tools.update(e)
    for (const button of commands.children) {
      const op = button.dataset.act
      if (!manoeuvres[op]) continue
      const on = s.self.action === op && s.self.target === e.id
      button.toggleAttribute('data-steering', on)
      if (button.getAttribute('aria-pressed') !== String(on))
        button.setAttribute('aria-pressed', String(on))
      if (!modes[op]) continue
      const text = modes[op].name + ' ' + s[op] + ' km [' + modes[op].key + '] · 右键或 ↓ 调整距离'
      if (button.title !== text) {
        button.title = text
        button.setAttribute('aria-label', text)
        button.setAttribute('aria-haspopup', 'dialog')
        button.setAttribute('aria-controls', 'course-settings')
      }
    }
  }
  return { present, clear, update }
}

// The range menu is transient. Bind it to the current pilot, hull,
// pocket and exact contact. Saving a default never sends a flight order.
function courseSettings(s, commands, act, toast) {
  const panel = document.createElement('section')
  panel.id = 'course-settings'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'cc-title')
  panel.innerHTML =
    '<header><b id="cc-title"></b><button type="button" data-route-key="close" aria-label="关闭">' +
    icon('close', 15) +
    '</button></header>' +
    '<div class="cc-for"><span></span><small></small></div>' +
    '<div class="cc-ranges">' +
    [1, 3, 5, 8, 12, 16, 20, 24]
      .map((d) => '<button type="button" data-route-km="' + d + '">' + d + '</button>')
      .join('') +
    '</div>' +
    '<div class="cc-tune"><input aria-label="距离滑杆" type="range" min="1" max="24" step="1"><label><input aria-label="距离公里数" type="number" min="1" max="24" step="1" required>km</label></div>' +
    '<div class="cc-prediction"></div>' +
    '<footer><button type="button" data-route-key="save" title="只更新下次点击或键盘命令使用的距离"></button>' +
    '<button type="button" data-route-key="fly"></button></footer>'
  document.body.append(panel)
  const slider = panel.querySelector('input[type=range]')
  const number = panel.querySelector('input[type=number]')
  const save = panel.querySelector('[data-route-key=save]')
  const fly = panel.querySelector('[data-route-key=fly]')
  const title = panel.querySelector('#cc-title')
  const prediction = panel.querySelector('.cc-prediction')
  const name = panel.querySelector('.cc-for span')
  const gap = panel.querySelector('.cc-for small')
  const presets = [...panel.querySelectorAll('[data-route-km]')]
  let active
  function close(restore = false) {
    if (!active) return
    const button = active.button
    active = null
    button.setAttribute('aria-expanded', 'false')
    panel.hidden = true
    if (restore && button.isConnected) button.focus({ preventScroll: true })
  }
  function valid() {
    return (
      active &&
      active.ref === courseRef(s, s.target()) &&
      commands.contains(active.button) &&
      commands.closest('[data-contact-mode=selected]') &&
      !s.minimal &&
      !document.querySelector('dialog[open]:not(.folded)')
    )
  }
  const text = (n, value) => {
    if (n.textContent !== value) n.textContent = value
  }
  function update(e) {
    if (!active) return
    if (!valid()) return close()
    const { op } = active
    const km = number.valueAsNumber
    const accepted = number.validity.valid && Number.isInteger(km) && km === distance(km)
    save.disabled = fly.disabled = !accepted
    text(fly, !accepted ? '本次执行' : manoeuvres[op] + ' ' + km + ' km')
    text(gap, dist(e.distance))
    text(
      prediction,
      accepted ? rosePrediction(s, { local: e }, { op, range: true }, km) : '请输入 1 至 24 的整数',
    )
    if (accepted && slider.valueAsNumber !== km) slider.valueAsNumber = km
    const fraction = ((100 * (slider.valueAsNumber - 1)) / 23).toFixed(2) + '%'
    if (slider.style.getPropertyValue('--course') !== fraction)
      slider.style.setProperty('--course', fraction)
    for (const b of presets) {
      const on = accepted && Number(b.dataset.routeKm) === km
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on))
    }
  }
  function open(button) {
    const e = s.target(),
      op = button.dataset.act,
      ref = courseRef(s, e)
    if (!ref || !modes[op]) return
    close()
    active = { op, ref, button }
    text(name, clip(e.name))
    text(title, modes[op].name + ' · ' + modes[op].key)
    text(save, '设为默认')
    number.valueAsNumber = distance(s[op])
    for (const b of presets) b.toggleAttribute('data-current', Number(b.dataset.routeKm) === s[op])
    button.setAttribute('aria-expanded', 'true')
    panel.hidden = false
    update(e)
    if (!active) return
    const r = button.getBoundingClientRect(),
      w = panel.offsetWidth,
      h = panel.offsetHeight
    panel.style.left = Math.round(Math.max(6, Math.min(r.right - w * 0.65, innerWidth - w - 8))) + 'px'
    panel.style.top =
      Math.round(
        Math.max(
          6,
          r.bottom + h + 12 <= innerHeight
            ? r.bottom + 5
            : r.top > h + 12
              ? r.top - h - 5
              : innerHeight - h - 6,
        ),
      ) + 'px'
    slider.focus({ preventScroll: true })
  }
  function commit(mode) {
    if (!valid() || !number.validity.valid) return close()
    const km = number.valueAsNumber
    if (!Number.isInteger(km) || km !== distance(km)) return
    const { op } = active
    close(true)
    if (mode === 'save') {
      localStorage.setItem(modes[op].pref, String(km))
      s[op] = km
      return toast('默认' + manoeuvres[op] + '距离已设为 ' + km + ' km')
    }
    if (mode === 'fly') act(op, undefined, km)
  }
  function request(ev) {
    const button = ev.target.closest('button')
    if (!button || !modes[button.dataset.act] || !commands.closest('[data-contact-mode=selected]'))
      return
    ev.preventDefault()
    ev.stopPropagation()
    open(button)
  }
  commands.addEventListener('contextmenu', request)
  commands.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10'))
      request(ev)
  })
  panel.addEventListener('input', (ev) => {
    if (ev.target === slider) number.value = slider.value
    update(s.target())
  })
  panel.addEventListener('click', (ev) => {
    ev.stopPropagation()
    const b = ev.target.closest('button')
    if (!b || b.disabled || !active) return
    if (b.dataset.routeKm) {
      number.value = b.dataset.routeKm
      return update(s.target())
    }
    if (b.dataset.routeKey === 'close') return close(true)
    commit(b.dataset.routeKey)
  })
  const away = (ev) => {
    if (active && !panel.contains(ev.target)) close()
  }
  window.addEventListener('pointerdown', away, true)
  document.addEventListener('focusin', away, true)
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!active) return
      if (ev.key === 'Escape') {
        ev.preventDefault()
        ev.stopImmediatePropagation()
        return close(true)
      }
      if (!panel.contains(ev.target)) return
      ev.stopImmediatePropagation()
      if (ev.key === 'Enter' && ev.target.matches('input')) {
        ev.preventDefault()
        if (!fly.disabled) commit('fly')
      }
    },
    true,
  )
  for (const event of ['blur', 'resize', 'pagehide']) window.addEventListener(event, () => close())
  document.addEventListener('visibilitychange', () => close())
  return { close, update }
}
