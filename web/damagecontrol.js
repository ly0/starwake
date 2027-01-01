import { capsuleClass, capsuleHull } from './capspec.js'
import { icon } from './icons.js'
import { vitals } from './vitals.js'
import { lowReserve, reserveNumber } from './health.js'
import { chart } from './breakchart.js'
import { bands, guards, levels, settings, tracks, voices } from './damagefeed.js'
import { serviceLeft, shoreReading } from './tether.js'

const labels = ['shield', 'armor', 'hull', 'energy']
const colors = ['#81daf7', '#e1eaf0', '#ff9869', '#ffcf79']
const text = (el, t) => {
  if (el.textContent !== t) el.textContent = t
}
const pressed = (el, p) => el.setAttribute('aria-pressed', String(p))
const left = (n) => (n ? (n / 5).toFixed(1) + ' s' : '')
const badge = (i) => `<span>${icon(labels[i], 15)}${bands[i]}</span>`
const meter = (i) => `<div class="dc-reading" style="--band:${colors[i]}">
  ${badge(i)}<b></b><small></small><em></em><div><i></i></div>
</div>`
const preference = (i) => `<div class="dc-watch" style="--band:${colors[i]}">
<label><input type="checkbox" aria-label="${bands[i]}告警">${badge(i)}</label>
<input type="range" min="1" max="99" step="1" aria-label="${bands[i]}告警阈值">
<output></output><button data-test="${i}" type="button" title="试听${bands[i]}告警" aria-label="试听${bands[i]}告警">${icon('sound', 15)}</button></div>`
const template = `
<header><b>${icon('repair', 17)}舰体损管</b><span></span>
<button type="button" data-dc="mini" aria-label="折叠" aria-expanded="true" title="折叠">${icon('minus', 15)}</button>
<button type="button" data-dc="close" aria-label="关闭损管" title="关闭 [Esc]">${icon('close', 15)}</button></header>
<div class="dc-scroll">
<div class="dc-tabs" role="group" aria-label="损管视图"><button type="button" data-dc="ship">舰况</button>
<button type="button" data-dc="watch">告警</button>
<small></small></div>
<div class="dc-ship">
  <div class="dc-hull"><b></b><span></span>
    <button type="button" data-dc="side">侧视</button><button type="button" data-dc="top">俯视</button></div>
  <div class="dc-plate"><canvas role="img"></canvas>
  <div title="菱形标记本次在本舰模型上观察到的命中，圆点是依据耐久推算的位置。均不表示独立部件损坏。"><span></span><em></em></div></div>
  <div class="dc-levels">${bands.map((_, i) => meter(i)).join('')}</div>
  <section class="dc-job"><div><b></b><span></span><strong></strong></div><p></p><small></small></section>
</div>
<div class="dc-alarms" hidden>
  <b>剩余量告警</b><p>从上方降至设定值时提示一次。回升到阈值以上 3 个百分点或充满后，可再次触发。同一项至少间隔 4 秒。</p>
  ${bands.map((_, i) => preference(i)).join('')}
  <aside></aside><p>每次同时触发多项时只播放最紧急的声音，全部记录在航行日志中。设置保存在本机，按飞行员分别记忆。</p>
  <button type="button" data-dc="defaults">恢复默认值</button>
</div>
<footer><span role="status"></span><button type="button" data-dc="log">${icon('battle', 15)}战斗记录</button></footer>
</div>`

export function damageDesk(s, { audio, battle, line, panel, toast }) {
  const open = document.getElementById('dc-open')
  const root = document.createElement('section')
  root.id = 'damage-desk'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', '舰体损管')
  root.tabIndex = -1
  root.hidden = true
  root.innerHTML = template
  document.body.append(root)
  const part = (sel) => root.querySelector(sel)
  const cmd = (k) => part('[data-dc="' + k + '"]')
  const status = part('footer span')
  const jobs = part('.dc-job')
  const picture = chart(part('canvas'), part('.dc-plate span'))
  const readings = [...root.querySelectorAll('.dc-reading')]
  const rules = [...root.querySelectorAll('.dc-watch')]
  const watch = guards()
  const hud = vitals(s)
  let serviced = '',
    servicedGear = false
  let id = '',
    settingsKey = '',
    alarms = settings(),
    saved = true,
    ship = -1,
    observed = [],
    value = null
  let isTop = false,
    preferences = false,
    prior = null,
    anchored = null,
    drag = null,
    lastWarning = '',
    resume = false
  const hint = () => text(status, !saved ? '本机设置未保存' : lastWarning || 'Alt + S  ·  损管')
  const silent = () => !s.sound || !audio.levels.effects
  function syncControls() {
    for (const [i, row] of rules.entries()) {
      const [enabled, range] = row.querySelectorAll('input')
      const { level, enabled: on } = alarms[i]
      enabled.checked = on
      range.value = level
      range.disabled = !on
      range.setAttribute('aria-valuetext', level + '%')
      text(row.querySelector('output'), level + '%')
      row.classList.toggle('dc-off', !on)
    }
    updateSound()
    hint()
  }
  function updateSound() {
    text(
      part('.dc-alarms aside'),
      silent()
        ? '当前已静音，文字提示仍生效。'
        : '告警音量跟随「操作、推进与战斗」 · ' + audio.levels.effects + '%',
    )
  }
  function save() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(alarms))
      saved = true
    } catch {
      saved = false
    }
    syncControls()
    if (value) {
      hud.receive(value, alarms)
      render()
    }
  }
  function bind(next) {
    watch.reset()
    hud.clear()
    observed = []
    ship = -1
    value = null
    lastWarning = ''
    serviced = ''
    servicedGear = false
    if (id !== next) {
      resume = false
      close()
      id = next
      settingsKey = 'sw.alert.1.' + next
      try {
        alarms = settings(localStorage.getItem(settingsKey))
        saved = true
      } catch {
        alarms = settings()
        saved = false
      }
      picture.clear()
      anchored = null
      syncControls()
    }
  }
  function disconnect() {
    resume = !root.hidden
    close()
    watch.reset()
    hud.clear()
    observed = []
    value = null
    open.hidden = true
  }
  function sample() {
    const v = s.self
    if (!v || !id) return
    if (open.hidden) open.hidden = false
    const index = v.class ?? 0
    const fresh = index !== ship
    ship = index
    if (fresh || v.docked || !v.tether?.active || v.tether.source !== serviced) {
      serviced = ''
      servicedGear = false
    }
    if (!v.docked && v.tether?.active && v.tether.repair) {
      serviced = v.tether.source
      if (v.tether.work?.gear) servicedGear = true
    }
    value = levels(s, v)
    if (fresh || v.docked || v.optics?.device || s.scene?.reception?.[s.id]) {
      observed = []
      lastWarning = ''
    } else if (observed.some((m) => value.left[m.core ? 2 : 1] >= value.max[m.core ? 2 : 1])) {
      observed = observed.filter((m) => value.left[m.core ? 2 : 1] < value.max[m.core ? 2 : 1])
    }
    const alerts = watch.sample(v, value, alarms, performance.now())
    hud.receive(value, alarms)
    if (alerts.length) {
      const names = alerts.map((a) => bands[a.index] + ' ' + a.percent + '%')
      lastWarning = '上次告警 · ' + names[0]
      line('log', '告警', names.join(' · '))
      if (!silent()) audio.cue(voices[alerts[0].index])
      if (
        root.hidden &&
        !document.querySelector('dialog[open]') &&
        !document.hidden &&
        !document.body.classList.contains('cinema')
      ) {
        if (!hud.alert(alerts, names)) toast('舰体告警 · ' + names.join('　'), false)
      }
      // Non-modal and static for reduced motion.
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
        open.animate([{ boxShadow: 'inset 0 0 25px #f97543' }, { boxShadow: 'none' }], 1100)
      }
    }
    if (resume) {
      resume = false
      show(preferences)
    } else render()
  }
  function observe(marks) {
    // Match exact coordinates before copying. No retained render nodes,
    // other pilots' history, or camera-space coordinates in the instrument.
    if (
      !value ||
      (marks.length === observed.length &&
        marks.every(({ hit, core }, i) => {
          const p = observed[i].point
          return (
            observed[i].core === core && p[0] === hit.point.x && p[1] === hit.point.y && p[2] === hit.point.z
          )
        }))
    )
      return
    observed = marks.map(({ hit, core }) => ({ core, point: [hit.point.x, hit.point.y, hit.point.z] }))
    render()
  }
  function render() {
    if (root.hidden || !value) return
    const v = s.self
    const h = ship === capsuleClass ? capsuleHull : s.catalog?.hulls?.[ship]
    const t = v.tether
    const work = t?.active && t.repair && !v.docked ? t.work : null
    const duration = serviceLeft(work)
    const short = duration
      ? '约 ' + left(duration)
      : value.percent
          .slice(0, 3)
          .map((n) => n + '%')
          .join(' / ')
    text(part('header span'), short)
    if (root.classList.contains('dc-mini')) return
    hint()
    text(part('.dc-tabs small'), h?.code || '')
    if (preferences) {
      updateSound()
      return
    }
    const shore = shoreReading(s)
    text(part('.dc-hull b'), h?.name || '当前舰体')
    text(part('.dc-hull span'), h?.length ? h.length.toLocaleString('en-US') + ' m' : '')
    picture.update(ship, value, observed, work, isTop)
    text(
      part('.dc-plate em'),
      work?.frame
        ? '结构焊补'
        : work?.plate
          ? '装甲焊补'
          : value.percent[2] < 100
            ? '结构受损'
            : value.percent[1] < 100
              ? '装甲受损'
              : '',
    )
    part('.dc-plate em').classList.toggle('dc-welding', !!(work?.frame || work?.plate))
    for (const [i, row] of readings.entries()) {
      const pct = value.percent[i]
      const has = value.max[i] > 0
      const steps = work?.[tracks[i]]
      const queued = i === 1 && steps && work.frame && work.frame < steps
      text(row.children[1], reserveNumber(value, alarms, i))
      text(
        row.children[2],
        has ? value.left[i].toLocaleString('en-US') + ' / ' + value.max[i].toLocaleString('en-US') : '无此层',
      )
      text(row.children[3], (queued ? '待 ' : '') + left(steps))
      row.title = steps ? (queued ? '先修复结构，预计 ' : '预计 ') + left(steps) + ' 后完成' : ''
      row.classList.toggle('dc-low', lowReserve(value, alarms, i))
      row.style.setProperty('--amount', pct + '%')
      row.style.setProperty('--guard', alarms[i].level + '%')
      row.classList.toggle('dc-set', has && alarms[i].enabled)
      if (has && alarms[i].enabled)
        row.title += (row.title ? ' · ' : '') + bands[i] + '告警阈值 ' + alarms[i].level + '%'
    }
    const damaged = value.left.slice(0, 3).some((x, i) => x < value.max[i])
    const active = !!shore && !!t.active
    const name = shore?.site?.name || ''
    const ready = v.docked ? '已停泊' : shore?.title || '未系留'
    jobs.dataset.state = active ? 'active' : shore || damaged ? 'pending' : 'idle'
    text(jobs.querySelector('b'), ready)
    text(jobs.querySelector('span'), name)
    text(jobs.querySelector('strong'), duration ? '约 ' + left(duration) : shore?.range || '')
    const message = v.docked
      ? '离港前可在机库检查舰体和装配。'
      : !shore
        ? '靠近有停泊权限的城塞，满足条件后可系留维修。'
        : active && t.repair
          ? work?.frame && work?.plate
            ? '先修结构，再修装甲。分项时间含等待。'
            : '实际用时受回充和在途操作影响。'
          : active && serviced
            ? '本次系留的维修已结束。主动锁定会解除保护。'
            : active
              ? '已获得系留保护。主动锁定或飞出边界会解除保护。'
              : shore.note
    text(jobs.querySelector('p'), message)
    const extras = []
    if (work?.gear) extras.push('装备 ' + work.modules + ' 件 ' + left(work.gear))
    if (work?.bay) extras.push('机舱 ' + work.groups + ' 组 ' + left(work.bay))
    if (servicedGear && !work?.gear) extras.push('热损伤已修复。停用的装备需手动上线。')
    text(jobs.querySelector('small'), extras.join('　'))
    jobs.title = work?.gear ? '烧毁的装备修复后仍需手动上线。' : shore?.note || ''
  }
  function place(position = anchored) {
    if (root.hidden) return
    const w = root.offsetWidth,
      h = root.offsetHeight
    const box = document.getElementById('radio').getBoundingClientRect()
    const x = innerWidth < 790 ? (innerWidth - w) / 2 : Math.max(58, Math.min(innerWidth * 0.16, box.left))
    const y =
      innerWidth < 790
        ? Math.max(8, (innerHeight - h) * 0.24)
        : Math.max(69, Math.min(innerHeight * 0.27, (box.top || innerHeight * 0.81) - h - 9))
    root.style.left = Math.round(Math.max(4, Math.min(innerWidth - w - 4, position?.x ?? x))) + 'px'
    root.style.top = Math.round(Math.max(4, Math.min(innerHeight - h - 4, position?.y ?? y))) + 'px'
  }
  function choose(watch) {
    preferences = watch
    part('.dc-ship').hidden = watch
    part('.dc-alarms').hidden = !watch
    pressed(cmd('ship'), !watch)
    pressed(cmd('watch'), watch)
    pressed(cmd('side'), !isTop)
    pressed(cmd('top'), isTop)
    if (watch) syncControls()
    part('.dc-scroll').scrollTop = 0
    render()
    place()
  }
  function minimize(small) {
    root.classList.toggle('dc-mini', small)
    const button = cmd('mini')
    button.title = small ? '展开' : '折叠'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-expanded', String(!small))
    button.innerHTML = icon(small ? 'expand' : 'minus', 15)
    render()
    place()
  }
  function show(tab = false) {
    if (!value || !id) return
    hud.dismiss()
    if (root.hidden) prior = document.activeElement
    root.hidden = false
    open.setAttribute('aria-expanded', 'true')
    if (root.classList.contains('dc-mini')) minimize(false)
    choose(tab)
    root.focus({ preventScroll: true })
  }
  function close() {
    if (root.hidden) return
    const refocus = root.contains(document.activeElement)
    root.hidden = true
    open.setAttribute('aria-expanded', 'false')
    drag = null
    if (refocus && prior?.isConnected) prior.focus({ preventScroll: true })
    prior = null
  }
  function toggle() {
    if (root.hidden) show()
    else close()
  }
  function key(ev) {
    if (
      !value ||
      ev.defaultPrevented ||
      ev.isComposing ||
      document.querySelector('dialog[open],.ct-veil') ||
      document.body.classList.contains('cinema')
    )
      return false
    const input = ev.target?.closest?.('input,textarea,select,[contenteditable]')
    if (ev.key === 'Escape' && !root.hidden && (!input || root.contains(input))) close()
    else if (ev.code === 'KeyS' && ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !input) {
      if (!ev.repeat) toggle()
    } else return false
    ev.preventDefault()
    ev.stopPropagation()
    return true
  }
  open.addEventListener('click', toggle)
  document.querySelector('.vitals .stats').addEventListener('contextmenu', (ev) => {
    ev.preventDefault()
    ev.stopPropagation()
    show()
  })
  root.addEventListener('keydown', (ev) => {
    if (key(ev)) return
    if (ev.target.matches('input') || ['Space', 'Enter'].includes(ev.code)) ev.stopPropagation()
  })
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    if (ev.detail) b.blur()
    const a = b.dataset.dc
    if (a === 'close') return close()
    if (a === 'mini') return minimize(!root.classList.contains('dc-mini'))
    if (a === 'watch' || a === 'ship') return choose(a === 'watch')
    if (a === 'top' || a === 'side') {
      isTop = a === 'top'
      return choose(false)
    }
    if (a === 'defaults') {
      alarms = settings()
      save()
      return
    }
    if (a === 'log') {
      close()
      if (!battle.isOpen()) battle.toggle()
      return
    }
    if (b.hasAttribute('data-test')) {
      if (silent()) return toast('主音频已关闭或效果音量为零')
      audio.cue(voices[+b.dataset.test])
    }
  })
  root.addEventListener('input', (ev) => {
    const row = ev.target.closest('.dc-watch')
    const i = rules.indexOf(row)
    if (i < 0) return
    if (ev.target.type === 'checkbox') alarms[i].enabled = ev.target.checked
    else alarms[i].level = +ev.target.value
    save()
  })
  for (const type of ['wheel', 'dblclick', 'contextmenu'])
    root.addEventListener(type, (e) => e.stopPropagation())
  root.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('header') || e.target.closest('button') || e.button !== 0) return
    const b = root.getBoundingClientRect()
    drag = { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top }
    root.setPointerCapture(e.pointerId)
    e.preventDefault()
  })
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return
    anchored = { x: e.clientX - drag.x, y: e.clientY - drag.y }
    place()
  })
  root.addEventListener('lostpointercapture', () => {
    drag = null
  })
  new ResizeObserver(() => place()).observe(root)
  window.addEventListener('resize', () => place())
  return {
    bind,
    sample,
    observe,
    key,
    disconnect,
    general(layer) {
      if (!layer) audio.cue('bridgeClear')
      else if (!silent() && alarms[layer].enabled && !document.hidden)
        audio.cue('bridgeAlarm', layer)
    },
    updateSound,
    settings() {
      panel.close()
      show(true)
    },
  }
}
