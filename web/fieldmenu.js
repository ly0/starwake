// The context menu reads the same objective, range and sensor channel as
// the cockpit. Existing command handlers retain ownership of every order.
import { icon, dist, escapeHTML as esc } from './icons.js'
import { warrant } from './mandate.js'
import { impactRole } from './operationflight.js'
import { layerTitle, reserve } from './plating.js'
import { pilotingPod } from './capspec.js'

const assignText = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
const button = (op, label, graphic, key = '', disabled = false) =>
  '<button type="button" data-context="' +
  esc(op) +
  '"' +
  (disabled ? ' disabled' : '') +
  '>' +
  icon(graphic || op, 16) +
  '<span>' +
  esc(label) +
  '</span>' +
  (key ? '<kbd>' + esc(key) + '</kbd>' : '') +
  '</button>'
const target = (s, id) => s.entities.find((e) => e.id === id && !e.docked && e.action !== 'cross')
const name = (e) => e.name.split(' · ').at(-1)
export const fieldSubject = (s, id) => {
  if (!s.fireControl?.inOperation() || pilotingPod(s)) return
  const q = s.scene.rift.objective
  const e = target(s, id)
  const m = q.marks?.find((a) => a.id === id)
  if (!e || !m || (m.act !== 'attack' && m.role !== 'core')) return
  const law = warrant(s, e)
  if (!law || law.risk || !['pirate', 'warden', 'raider'].includes(e.kind)) return
  const { sector } = s.scene
  const guard = law.protection
  const scope = [s.id, s.self.class, sector.id, sector.orbit, q.id, id].join('/')
  return { q, m, e, guard, scope, law }
}
const explanation = (q, m) => {
  if (m.role === 'core') return q.rule === 'hack' ? '防护解除 · 剩余 ' + q.window + ' s' : '防护已解除'
  if (m.role === 'node') return '供能节点 · 全部摧毁后可攻击主目标'
  return '行动目标 · ' + impactRole(m.role)
}
const indicators =
  '<span class="fm-layers" hidden>' +
  ['护盾', '装甲', '结构'].map((label) => '<i aria-label="' + label + '"></i>').join('') +
  '</span>'
function header(s, state) {
  const { e, m, q, guard } = state
  // Keep the cells in place as nodes fall. Hacking emitters can become
  // mandatory again, even if the menu was opened during the damage window.
  const relays = m.role === 'core' && q.rule === 'hack'
  const ports = (relays ? q.marks.filter((o) => o.role === 'relay') : guard?.prerequisites || [])
    .map((m) => {
      const gate = target(s, m.id)
      if (!gate) return ''
      return (
        '<button type="button" data-context="fieldStep" data-step="' +
        esc(m.id) +
        '" title="选中 ' +
        esc(gate.name) +
        ' · 不开火"><strong>' +
        esc(name(gate)) +
        '</strong><small></small></button>'
      )
    })
    .join('')
  return (
    '<div class="fm-head"><span class="fm-portrait">' +
    s.contactPortrait(e) +
    '</span><div class="fm-subject"><b>' +
    esc(e.name) +
    '</b><small></small></div>' +
    '<div class="fm-scan"><span></span>' +
    indicators +
    '<em></em></div></div>' +
    '<div class="fm-status"><span></span>' +
    (ports ? '<small>选中</small><div class="fm-steps">' + ports + '</div>' : '') +
    '</div>'
  )
}

export function fieldMenu(s, { targets, select, toast }) {
  const root = document.getElementById('context')
  const at = (q) => root.querySelector(q)
  let session, press
  function open(e, options) {
    session = press = null
    const state = fieldSubject(s, e.id)
    if (!state) return false
    const available = new Map(options.map((o) => [o[0], o]))
    const take = (op, text, glyph, key) => {
      const entry = available.get(op)
      if (!entry) return ''
      available.delete(op)
      return button(op, text || entry[1], glyph || entry[2], key, entry[3])
    }
    const pair = (a, b) => (a || b ? '<section class="fm-pair">' + a + b + '</section>' : '')
    const actions =
      pair(take('lock', '锁定目标', 'target', 'L'), take('focusTarget', '查看目标', 'focus', 'V')) +
      pair(take('attack', '主组攻击', 'attack', '1'), take('cycle', '保持航向开火', 'target')) +
      pair(
        take('approach', '接近至 1 km', 'approach', 'Q'),
        take('orbit', '环绕 ' + (s.orbit || 5) + ' km', 'orbit', 'W'),
      ) +
      pair(
        take('hold', '保持 ' + (s.hold || 8) + ' km', 'hold', 'E'),
        take('distance', '设置距离', 'tune'),
      ) +
      pair(
        take('rangeDial', s.rangeDial?.active() ? '关闭航迹盘' : '航迹盘', 'rangeDisc', '⇧G'),
        take(
          'followSight',
          document.getElementById('sight-follow')?.getAttribute('aria-pressed') === 'true'
            ? '停止跟镜'
            : '跟随视线',
          'chase',
          '⇧C',
        ),
      ) +
      take('opWatch', '现场行动 · ' + s.scene.rift.name, 'battle', 'A') +
      take('cease', '全部停火', 'stop')
    root.innerHTML =
      header(s, state) +
      actions +
      [...available.values()]
        .map(([op, label, glyph, disabled]) => button(op, label, glyph, '', disabled))
        .join('')
    session = { id: e.id, scope: state.scope, head: at('.fm-head') }
    refresh()
    return true
  }
  const active = () => session && session.head.parentNode === root
  const read = () => {
    if (!active() || root.dataset.id !== session.id) return
    const state = fieldSubject(s, session.id)
    if (state?.scope !== session.scope) return
    const track = targets.track(session.id)
    const main = s.primaryTarget?.()
    return { ...state, track, main, issued: main === session.id }
  }
  function refresh() {
    if (!active()) return false
    const state = read()
    if (!state) {
      root.hidden = true
      session = press = null
      return true
    }
    const { q, e, m, guard, law, track, main, issued } = state
    const scan = at('.fm-scan')
    const waiting = track?.waiting || track?.left
    assignText(
      at('.fm-subject small'),
      dist(e.distance) + '　' + impactRole(m.role) + (issued ? ' · 主组已指派' : ''),
    )
    assignText(
      scan.firstElementChild,
      track ? track.channel + '　' + (waiting ? targets.countdown(track) : '已锁定') : '未锁定',
    )
    scan.toggleAttribute('data-pending', !!waiting)
    scan.lastElementChild.hidden = !track?.total || !track.left || !!track.waiting
    if (!scan.lastElementChild.hidden)
      scan.lastElementChild.style.width = 100 * (1 - track.left / track.total) + '%'
    const bands = at('.fm-layers'),
      layers = !waiting && track?.layers
    bands.hidden = !layers?.max?.some(Boolean)
    if (!bands.hidden) {
      bands.title = layerTitle(layers)
      for (let j = 0; j < 3; j++) {
        const n = bands.children[j],
          max = layers.max[j]
        n.hidden = !max
        if (max) n.style.setProperty('--left', reserve(layers.left[j], max) + '%')
      }
    }
    const status = at('.fm-status')
    const why = law.blocked || (m.act !== 'attack' ? '目标状态已变化' : '')
    status.toggleAttribute('data-protected', !!why)
    assignText(status.firstElementChild, guard ? guard.reason : why || explanation(q, m))
    const steps = status.querySelectorAll('[data-step]')
    if (steps.length)
      assignText(status.querySelector('small'), guard?.prerequisites.length ? '选中' : '')
    for (const n of steps) {
      const id = n.dataset.step
      const step = guard?.prerequisites.find((a) => a.id === id)
      const gate = step && target(s, id)
      n.disabled = !gate
      assignText(
        n.lastElementChild,
        gate
          ? (q.rule === 'hack' ? (step.step || 0) + '/3 · ' : '') + dist(gate.distance)
          : q.rule === 'hack'
            ? '已接通'
            : '已摧毁',
      )
    }
    const cease = at('[data-context=cease]')
    if (cease) {
      cease.disabled = !(s.self.fire || s.self.sensors?.fire)
      cease.title = '停止全部武器组'
    }
    const lock = at('[data-context=lock]')
    assignText(lock.querySelector('span'), targets.label(e.id))
    lock.title = targets.hint(e.id)
    for (const op of ['attack', 'cycle']) {
      const b = at('[data-context=' + op + ']')
      if (!b) continue
      const stop = issued && op === 'attack'
      b.disabled = !stop && !!why
      b.toggleAttribute('data-stop', stop)
      if (op === 'attack')
        assignText(
          b.querySelector('span'),
          stop ? (waiting ? '撤销攻击' : '主组停火') : main ? '主组转火' : '主组攻击',
        )
      b.title = b.disabled
        ? why
        : stop
          ? '只停主武器组'
          : op === 'cycle'
            ? '保持当前机动并开火'
            : '主武器组自动交战'
    }
    return true
  }
  // A scan may complete normally during a click, but an unlock cannot
  // turn into a fresh lock. A press on a protected control cannot fire
  // if a teammate removes the last node before the button comes up.
  function intent(b, state) {
    if (!state || !b || b.disabled) return ''
    const op = b.dataset.context
    if (op === 'fieldStep') {
      return state.guard?.prerequisites.some((m) => m.id === b.dataset.step) && target(s, b.dataset.step)
        ? b.dataset.step
        : ''
    }
    if (op === 'lock') return state.track ? 'unlock' : 'lock'
    if (op === 'attack' || op === 'cycle') {
      if (op === 'attack' && state.issued) return 'stop'
      if (state.law.blocked || state.m.act !== 'attack') return ''
      return op + '/' + (state.main || '')
    }
    return op
  }
  root.addEventListener(
    'pointerdown',
    (ev) => {
      if (!active()) return
      const b = ev.target.closest('[data-context]')
      press = ev.button === 0 ? { button: b, intent: intent(b, read()) } : null
    },
    true,
  )
  root.addEventListener('pointercancel', () => {
    press = null
  })
  // Keep the source row in view and give the pointer a small dead zone.
  function place(ev) {
    if (!active()) return false
    const anchor = ev.target?.closest?.(
      '.op-pins button,.row[data-select],#locks [data-contact],.marker,#contact-stack [data-select]',
    )
    const r = anchor?.isConnected ? anchor.getBoundingClientRect() : null
    const portrait = anchor?.matches('#locks [data-contact]')
    const width = root.offsetWidth
    const height = root.offsetHeight
    const x = r?.x ?? ev.clientX
    const right = r?.right ?? x
    let left = right + 6
    let top = ev.clientY || r?.y || 6
    if (portrait && r.bottom + height + 16 <= innerHeight) {
      left = r.left + r.width / 2 - width / 2
      top = r.bottom + 6
    } else if (left + width + 8 > innerWidth && x >= width + 14) left = x - width - 6
    root.style.left = Math.max(6, Math.min(innerWidth - width - 8, left)) + 'px'
    root.style.top = Math.max(6, Math.min(innerHeight - height - 8, top)) + 'px'
    return true
  }
  // Keep Enter and Space on the focused button instead of opening chat or
  // issuing the flight stop command. Esc is handled by the targeting layer.
  document.addEventListener(
    'keydown',
    (ev) => {
      if (
        root.hidden ||
        !active() ||
        ev.isComposing ||
        ev.altKey ||
        ev.ctrlKey ||
        ev.metaKey ||
        ev.defaultPrevented ||
        ev.target.closest?.('input,textarea,select,[contenteditable],dialog')
      )
        return
      const key = ev.key
      const focused = root.contains(document.activeElement) ? document.activeElement : null
      if (focused && (key === 'Enter' || key === ' ')) {
        ev.stopPropagation()
        if (ev.repeat) ev.preventDefault()
        else press = { button: focused, intent: intent(focused, read()) }
        return
      }
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'].includes(key))
        return
      ev.stopPropagation()
      ev.preventDefault()
      const list = [...root.querySelectorAll('button:enabled')]
      if (!list.length) return
      const back = key === 'ArrowUp' || key === 'ArrowLeft' || (key === 'Tab' && ev.shiftKey)
      const index = list.indexOf(focused)
      const end = list.length - 1
      const next =
        key === 'Home'
          ? 0
          : key === 'End'
            ? end
            : index < 0
              ? back
                ? end
                : 0
              : (index + (back ? -1 : 1) + list.length) % list.length
      press = null
      list[next].focus()
    },
    true,
  )
  function intercept(b) {
    if (!active() || !root.contains(b)) return false
    const current = intent(b, read())
    const late = press && (press.button !== b || press.intent !== current)
    press = null
    if (!current || late) {
      root.hidden = true
      toast('目标状态已变化，请重新选择指令', false)
      return true
    }
    if (b.dataset.context !== 'fieldStep') return false
    root.hidden = true
    select(current, true)
    return true
  }
  return { open, refresh, intercept, place, handles: (id) => !!fieldSubject(s, id) }
}
