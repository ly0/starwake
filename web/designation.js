// On an operation grid inspecting an unlocked bracket is independent of
// the firing solution. A designation may reference a channel that is still
// scanning. The owner snapshot alone tells us when a gun starts cycling.
import { dist, icon, escapeHTML as esc } from './icons.js'
import { objectiveGuard, warrant } from './mandate.js'
import { bandReader, envelope } from './firebands.js'

const designation = (s) => s.scene?.rift?.objective
const mark = (s, id) => designation(s)?.marks?.find((m) => m.id === id)
const contact = (s, id) => s.entities.find((e) => e.id === id)
const short = (name) => name.split(' · ').at(-1)
const activeSite = (s) => {
  const q = designation(s)
  return (
    q &&
    !q.outcome &&
    s.features?.operations &&
    s.self &&
    !s.self.docked &&
    !['slip', 'cross', 'jump', 'dock', 'castoff'].includes(s.self.action)
  )
}
export function missionTarget(s, id) {
  if (!id || !activeSite(s) || mark(s, id)?.act !== 'attack') return
  const e = contact(s, id)
  if (!e || e.id === s.id || e.immortal || !['raider', 'pirate', 'warden'].includes(e.kind)) return
  const legal = warrant(s, e)
  if (legal && !legal.blocked && !legal.risk) return e
}

// Keep no commands or automatically released volleys. A group only receives
// an order synchronously on a deliberate function key or a plain target click.
export function missionGuns(s, { gun, start, local, select, redraw, cue }) {
  const reports = bandReader((packet) => s.readBands?.(packet), 2 ** 48)
  const waiting = new Map()
  // A sensor request is not a lock. Only look for the requested IDs in a
  // fresh owner report on this grid. This list never carries a gun order.
  const scans = new Map()
  let current = '',
    site = '',
    end = 0,
    expiry,
    handledClick,
    rejected
  const scope = () =>
    activeSite(s)
      ? [s.id, s.self.class || 0, s.scene.sector.id, s.scene.sector.orbit || 0, designation(s).id].join(
          '/',
        )
      : ''
  const unavailable = () =>
    !local() ||
    !!document.querySelector(
      'dialog[open],#disconnected:not([hidden]),#context:not([hidden]),.fc-menu',
    ) ||
    document.body.matches('.cinema,.vista-open,.quay-open,.light-training') ||
    s.scope?.active() ||
    s.panSearch?.active() ||
    s.lightDesk?.active() ||
    s.pointHelm?.active() ||
    s.commandRose?.active() ||
    s.soundings?.current() ||
    s.wayGlass?.active()
  function clear() {
    if (!waiting.size) return
    clearTimeout(expiry)
    reports.clear()
    waiting.clear()
    document.body.removeAttribute('data-assigning')
  }
  function cancel() {
    if (!waiting.size) return
    clear()
    redraw()
  }
  function reset() {
    clear()
    scans.clear()
    site = current = ''
    rejected = handledClick = null
  }
  function sync() {
    const key = scope()
    if (key !== site) {
      reset()
      site = key
    }
    if (!site) return
    if (
      waiting.size &&
      (performance.now() >= end ||
        unavailable() ||
        [...waiting.values()].some((x) => {
          const live = gun(x.slot)
          return live?.slot !== x.slot || live?.stamp !== x.stamp
        }))
    )
      clear()
    if (current && (!s.sensorTrack(current) || !missionTarget(s, current))) current = ''
    return current
  }
  function choose(id) {
    sync()
    if (!site || !s.sensorTrack(id)) return
    scans.clear()
    current = missionTarget(s, id) ? id : ''
  }
  function requested(ids) {
    sync()
    if (!site || current || waiting.size) return
    const until = performance.now() + 3000
    for (const id of ids) {
      if (!s.sensorTrack(id) && missionTarget(s, id)) scans.set(id, until)
    }
  }
  function acquired(added) {
    sync()
    if (!site) return
    const now = performance.now()
    for (const [id, until] of scans) if (until < now || !missionTarget(s, id)) scans.delete(id)
    if (!added.length || waiting.size) return
    const selected = s.selected
    const direct = added.includes(selected) && missionTarget(s, selected)
    const aiming = s.self.sensors
    // An attack from the contact card can start a lock of its own. A
    // Ctrl-click on an inspected, untracked row must not steal the reticle
    // from another channel, even if that row was already selected.
    if (
      direct &&
      (aiming?.runs?.includes(selected) || aiming?.fire === selected || s.self.fire === selected)
    )
      return choose(selected)
    if (current) return
    const first = [...scans.keys()].find((id) => added.includes(id))
    if (first) choose(first)
  }
  function stopEvent(e) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  function activate(i) {
    if (!activeSite(s)) return false
    const group = gun(i)
    if (!group) return false
    const active = sync()
    rejected = null
    if (unavailable()) {
      cancel()
      return true
    }
    if (!waiting.size && active) {
      const e = missionTarget(s, active)
      if (e) start(group, e)
      return true
    }
    // F1 and F2 may belong to the same group. One toggle owns the
    // complete group; pressing either shortcut again disarms it.
    if (waiting.has(group.slot)) {
      if (waiting.size === 1) cancel()
      else {
        waiting.delete(group.slot)
        redraw()
      }
      return true
    }
    waiting.set(group.slot, group)
    end = performance.now() + 15000
    clearTimeout(expiry)
    expiry = setTimeout(cancel, 15000)
    document.body.setAttribute('data-assigning', '')
    cue('select')
    redraw()
    return true
  }
  function assign(id, ev) {
    if (!waiting.size) return false
    if (ev.button !== 0 || ev.detail > 1 || ev.defaultPrevented) return false
    sync()
    if (!waiting.size) return true
    const target = missionTarget(s, id)
    const guns = [...waiting.values()]
    clear()
    handledClick = { id, at: performance.now() }
    if (!target) {
      const reason = objectiveGuard(designation(s), contact(s, id))?.reason || '请选择行动中的可攻击目标'
      rejected = { reason, until: performance.now() + 2800 }
      redraw()
      return true
    }
    select(id, true)
    if (s.selected === id)
      for (const group of guns) {
        if (!start(group, target)) break
      }
    redraw()
    return true
  }
  function consumeDouble(id) {
    return id === handledClick?.id && performance.now() - handledClick.at < 550
  }
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!waiting.size || ev.repeat) return
      if (ev.key === 'Escape') stopEvent(ev)
      if (!/^F[1-8]$/.test(ev.code) || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) cancel()
    },
    true,
  )
  for (const event of ['blur', 'pagehide', 'pointercancel', 'dragstart'])
    window.addEventListener(event, cancel)
  document.addEventListener('visibilitychange', cancel)
  document.addEventListener('focusin', (ev) => {
    if (ev.target.closest('input,textarea,[contenteditable],select,dialog')) cancel()
  })
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (!waiting.size) return
      if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return cancel()
      if (
        !ev.target.closest(
          '#viewport,#contact-stack,#stack-count,#rows [data-select],.aux-rows [data-select],#locks .subject,#underfire [data-select],#receivers [data-source],#incident .op-pins [data-op-target]:not(.op-cycle),#incident .op-who[data-op-action=select],#modules [data-act=attack],#incident [data-gun-cancel],#mission-contact [data-select]',
        )
      )
        cancel()
    },
    true,
  )
  window.addEventListener(
    'click',
    (ev) => {
      const button = ev.target.closest('button')
      if (button?.hasAttribute('data-gun-cancel')) {
        stopEvent(ev)
        cancel()
      } else if (button?.dataset.gunFocus) {
        stopEvent(ev)
        const id = button.dataset.gunFocus
        if (sync() === id) select(id, true)
      }
    },
    true,
  )
  function pickHint() {
    const b = document.querySelector(
      '#rows [data-select]:hover,.aux-rows [data-select]:hover,#contact-stack [data-select]:hover,#underfire [data-select]:hover,#markers [data-entity]:hover,#incident .op-pins [data-op-target]:not(.op-cycle):hover,#incident .op-who[data-op-action=select]:hover,#locks .subject:hover,#receivers [data-source]:hover,#mission-contact [data-select]:hover',
    )
    const id = b && (b.dataset.select || b.dataset.entity || b.dataset.opTarget || b.dataset.source)
    const raw = id && contact(s, id)
    const e = raw && missionTarget(s, id)
    if (!e) {
      reports.clear()
      if (!raw) return '<span>点选敌方目标</span>'
      return (
        '<span class="gun-avoid">' +
        (objectiveGuard(designation(s), raw)?.reason || '不可用作行动靶标') +
        '</span>'
      )
    }
    const name = short(e.name)
    const data = reports.read(s, id, performance.now())
    const ranges = []
    if (data?.target === id) {
      for (const group of waiting.values()) {
        const band = data.bands?.find((b) => b.slot === group.slot)
        if (!band) continue
        const measure = envelope(band, { contact: { target: e, range: e.distance } }, data, s.self)
        if (measure.state === '锁距外') return '<span class="gun-avoid">超出锁距</span>'
        const warning = measure.warn || !measure.active || band.reload || band.empty
        ranges.push({
          key: group.key,
          warning,
          text: warning ? measure.note : '射程 ' + dist(measure.optimal),
        })
      }
    }
    const critical = ranges.find((x) => x.warning)
    const value = critical || ranges[0]
    const tip = value ? (waiting.size > 1 ? value.key + ' ' : '') + value.text : ''
    return (
      '<span class="gun-subject">' +
      esc(name) +
      '</span><small class="gun-distance">' +
      dist(e.distance) +
      '</small>' +
      (tip
        ? '<small class="gun-range' + (critical ? ' gun-avoid' : '') + '">' + esc(tip) + '</small>'
        : '')
    )
  }
  function strip() {
    const id = sync()
    if (!id && rejected && performance.now() < rejected.until)
      return (
        '<div role="status" class="gun-aim gun-pick" data-key="gun-reject">' +
        icon('target', 15) +
        '<b>已取消待命</b><span>' +
        rejected.reason +
        '</span></div>'
      )
    if (waiting.size) {
      const keys = [...waiting.values()].map((x) => x.key).join(' · ')
      return (
        '<div class="gun-aim gun-pick" data-key="gun-pick" role="status">' +
        icon('target', 15) +
        '<b title="' +
        keys +
        '">' +
        keys +
        '</b>' +
        pickHint() +
        '<button type="button" data-gun-cancel title="撤销武器待命 [Esc]">Esc 取消</button></div>'
      )
    }
    if (!id) return ''
    const t = s.sensorTrack(id),
      e = contact(s, id)
    const brief = t.waiting
      ? '等待进入锁距'
      : t.left
        ? '扫描 ' + (t.left / 5).toFixed(1) + ' s'
        : '锁定完成'
    const who = short(e.name)
    return (
      '<button type="button" class="gun-aim gun-directed" data-key="gun-' +
      esc(id) +
      '" data-gun-focus="' +
      esc(id) +
      '" title="' +
      esc('新启动的高槽武器指向 ' + e.name + ' · ' + brief + ' · 单击选中。已运行的武器保持原目标') +
      '">' +
      icon('target', 15) +
      '<span>火控</span><b>' +
      t.channel +
      '</b><strong>' +
      esc(who) +
      '</strong><small>' +
      (s.selected !== id ? '返回目标' : dist(e.distance)) +
      '</small></button>'
    )
  }
  return {
    track: sync,
    choose,
    requested,
    acquired,
    aimsAt: (id) => current === id && !!s.sensorTrack(id) && !!missionTarget(s, id),
    inOperation: () => !!activeSite(s),
    directed: () => (current && s.sensorTrack(current) && missionTarget(s, current) ? current : ''),
    reset,
    strip,
    activate,
    assign,
    consumeDouble,
    primed: (slot) => waiting.has(slot),
    receive: (m) => reports.receive(m, performance.now()),
  }
}
