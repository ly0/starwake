// The rack reads the private firing solution. It has no command callback,
// sensor-selection setter, or way to reserve a channel.
import { icon, escapeHTML as esc } from './icons.js'
import { bandReader, envelope } from './firebands.js'
import { spanText } from './rangeframe.js'
import { centerRange, rim } from './spatial.js'
import { labelOf, hotkey, carried, carriedAt, idOf, partNo, off } from './fitdata.js'
import { feed, teammates, groupLoad, activeVerbs } from './fitmedia.js'
import { fmt, loadNumber, timeNumber } from './fitphysics.js'
import { at, phase, needLock, remaining } from './shipdevices.js'
import { item } from './chartkit.js'
import { crystal } from './gunstock.js'
import { waveRun, onboard, waveMetric } from './waves.js'
import { updateDOM } from './controls.js'

const sec = (ticks) => fmt(ticks / 5, 1) + ' s'
const groupKey = (group) => group.map(hotkey).filter(Boolean).join(' · ')
const contact = (s, id) =>
  id && s.entities.find((e) => e.id === id && e.id !== s.id && !e.docked && e.action !== 'cross')
const marker = (kind, title, amount) =>
  '<div class="rm-' + kind + '"><dt>' + esc(title) + '</dt><dd>' + esc(amount) + '</dd></div>'
const badge = (text, cls = '') => '<span class="' + cls + '">' + esc(text) + '</span>'

// An assigned group has priority over the fire director and the selection.
// A failed lookup (dead, docked, warped out) must not silently substitute
// the next entity occupying the old channel.
export function rackContact(s, slot, active, assigned, blocked) {
  if (assigned) return { intent: '指派', target: contact(s, assigned) }
  if (blocked || s.self.docked) return {}
  if (active === 'emitter' && slot < 8 && s.fireControl?.inOperation?.()) {
    const current = s.fireControl.directed()
    if (current) return { intent: '火控', target: contact(s, current) }
  }
  return { intent: '测距', target: contact(s, s.selected) }
}
export function magazine(s, v, group, d) {
  if (!d?.magazine) return null
  const summary = groupLoad(s, v, group)
  return {
    ...summary,
    capacity: d.magazine,
    reload: d.reload,
    mounts: group.map((slot) => ({ slot, ...feed(s, v, slot) })),
  }
}

function watch(s, v, slot, reading, blocked) {
  const raw = v.slots[slot]
  const extra = carried(s, v.hull)[slot]
  const group = extra ? [slot] : teammates(s, v, slot)
  const unit = extra ? carriedAt(s, v.hull, slot) : s.catalog.hardware[idOf(raw)]
  if (!unit || (!extra && (!raw || group[0] !== slot))) return
  const active = extra ? unit.group : unit.active
  const gun = active === 'emitter' ? s.catalog.emitters[partNo(idOf(raw))] : null
  const offline = extra ? extra < 0 : off(raw)
  const wave = extra && active === 'electronic' ? waveRun(s.self, slot) : null
  const device = extra && active === 'capital' ? at(s, slot) : null
  const state = extra ? null : reading(s, v, slot, group)
  const assigned = state?.target || device?.target || wave?.target
  const canAim = extra
    ? active === 'electronic'
      ? !onboard(unit)
      : active === 'capital'
        ? needLock(unit)
        : !!unit.stats?.reach
    : ['mine', 'emitter', 'link'].includes(active)
  const { target, intent } = canAim && !offline ? rackContact(s, slot, active, assigned, blocked) : {}
  const id = extra ? Math.abs(extra) : idOf(raw)
  const burning = group.some((i) => i < 24 && !!(s.self.rack?.switches?.hot & (1 << i)))
  const worn = Math.max(...group.map((j) => s.brief?.career?.equipment?.wear?.[v.hull]?.[j] || 0))
  const track = target && s.self.sensors?.tracks?.find((t) => t.id === target.id)
  return {
    id,
    group,
    unit,
    extra,
    active,
    gun,
    state,
    offline,
    wave,
    device,
    assigned,
    canAim,
    intent,
    target,
    track,
    burning,
    worn,
    mag: magazine(s, v, group, gun),
    slot,
    primary: !!gun && group.includes(v.primary - 1),
  }
}
const pct = (value) => Math.max(0, Math.min(100, value * 100)).toFixed(2) + '%'

// The marker and its label use the same reported edge distance as the
// simulation. Optimal, falloff and hard cut-off have different meanings.
export function ruler(band, report, target, me, owner) {
  const seen = !!target && report?.target === target.id
  const body = target
    ? {
        target,
        range: seen ? (report.gap || 0) / 1000 : target.distance,
        centerRange: centerRange(me, target),
        rim: rim(me) + rim(target),
      }
    : null
  const f = envelope(band, { contact: body, ownRim: rim(me) }, report, owner)
  if (!f || !f.active) return null
  const distance = seen ? f.range : null
  const limit = band.limit / 1000 || 0
  const extent = Math.max(f.optimal + f.falloff, limit, distance || 0, 0.001)
  return {
    f,
    distance,
    extent,
    optimal: pct(f.optimal / extent),
    fall: pct(f.falloff / extent),
    point: distance == null ? '' : pct(distance / extent),
    cut: limit ? pct(limit / extent) : '',
  }
}
function rangeHTML(b, report, who, s) {
  const m = ruler(b, report, who.target, s.me, s.self)
  if (!m) return ''
  const { f, distance, optimal, fall, point, cut } = m
  const flag = ['rm-bands', f.warn ? 'rm-bad' : '', f.falloff ? 'rm-fall' : ''].join(' ')
  const second = f.falloff
    ? '失准 +' + spanText(f.falloff)
    : f.arc
      ? '半径 ' + spanText(f.arc)
      : b.center
        ? '中心距'
        : '外缘距'
  const legend =
    '<span>' +
    f.label +
    ' <strong>' +
    spanText(f.optimal) +
    '</strong></span><span>' +
    second +
    '</span>'
  const tick = point ? '<i style="left:' + point + '"></i>' : ''
  const line =
    '<div class="rm-rule" aria-hidden="true" style="--optimal:' +
    optimal +
    ';--fall:' +
    fall +
    '">' +
    tick +
    (cut ? '<b style="left:' + cut + '"></b>' : '') +
    '</div>'
  const value = [f.risk, f.note].filter(Boolean).join(' · ')
  const result =
    distance != null || f.warn || b.empty || b.reload
      ? '<div class="rm-note">' + '<span>' + esc(f.state) + '</span><b>' + esc(value) + '</b></div>'
      : ''
  return (
    '<div class="' + flag + '"><div class="rm-spans">' + legend + '</div>' + line + result + '</div>'
  )
}
function ammoHTML(mag) {
  if (!mag) return ''
  const lines = mag.mounts
    .map((m) => {
      const ratio = m.ticks && mag.reload ? 1 - m.ticks / mag.reload : m.rounds / mag.capacity
      return (
        '<div class="rm-mount' +
        (m.ticks ? ' loading' : '') +
        '"><small>' +
        (hotkey(m.slot) || '舱') +
        '</small>' +
        '<i style="--fill:' +
        pct(ratio) +
        '"></i><span>' +
        (m.ticks ? sec(m.ticks) : m.rounds + ' / ' + mag.capacity) +
        '</span></div>'
      )
    })
    .join('')
  return (
    '<div class="rm-ammo"><div>' +
    (mag.mounts.length > 1 ? '可齐射' : '可发射') +
    ' <b>' +
    mag.loaded +
    '</b> 轮' +
    '<span>装填 ' +
    sec(mag.reload) +
    '</span></div>' +
    lines +
    '</div>'
  )
}
function chamberHTML(s, b) {
  if (!b?.magazine || !b.charge) return ''
  const reusable = crystal(item(s, b.charge))
  const label = reusable ? '晶体磨损' : '弹舱'
  const value = reusable
    ? fmt((b.wear || 0) / 10000, 3) + '%'
    : fmt(b.units || 0) + ' / ' + fmt(b.magazine)
  return (
    '<div class="rm-ammo"><div>' +
    label +
    ' <b>' +
    esc(value) +
    '</b>' +
    (b.reloadTime ? '<span>装填 ' + sec(b.reloadTime) + '</span>' : '') +
    '</div></div>'
  )
}
// Normal modules draw from the 100 unit rack. Heavy systems scale that
// reading to the hull's capacitor in GJ, including fractional charge.
export function bank(owner, b) {
  if (!Number.isFinite(owner.energy)) return null
  return b?.cell ? ((owner.energy + (owner.cellFraction || 0)) * b.cell) / 100 : owner.energy
}
function gigajoules(n) {
  return fmt(n > 1000 ? Math.floor(n) : n, 1) + ' GJ'
}
function hint(w, s) {
  if (s.self.docked) return '点击查看装配'
  if (w.offline) return '右键查看装备选项'
  if (w.extra && w.active === 'capital') return w.device?.repeat ? '点击结束循环' : '右键打开舰载系统'
  if (w.wave) return '右键调整循环'
  if (!w.active) return '被动生效 · 右键查看装配'
  if (w.assigned && w.gun)
    return w.state.pending ? '点击取消攻击 · 右键查看炮组' : '点击停火 · 右键查看炮组'
  if (w.gun && s.fireControl?.primed(w.slot)) return '点选敌方目标 · Esc 取消'
  if (w.gun && s.fireControl?.inOperation() && w.intent !== '火控' && w.slot < 8)
    return '点击后指定敌舰 · 右键查看炮组'
  if (w.gun) return '点击启动 · 右键查看炮组'
  if (w.extra) return '右键查看设备选项'
  return w.state?.label === '待命' && activeVerbs[w.active]
    ? '点击' + activeVerbs[w.active] + ' · 右键选项'
    : '右键查看装备选项'
}
function condition(s, w, b) {
  if (w.offline) return w.worn >= 100 ? '热损坏' : '已停用'
  if (s.self.docked) return '停靠中'
  if (s.fireControl?.primed(w.slot)) return '待指定'
  if (w.device) return phase(w.device)
  if (w.wave)
    return w.wave.state === 'acquire'
      ? '锁定中'
      : w.wave.state === 'miss'
        ? '干扰未命中'
        : w.wave.state === 'cooling'
          ? '冷却中'
          : w.wave.repeat
            ? '循环中'
            : '末轮'
  if (w.state?.pending) return w.state.label
  if (w.assigned && !w.target) return '信号丢失'
  if (b?.empty) return '未装填'
  if (b?.reload) return '装填中'
  if (w.gun && w.assigned) {
    if (!w.track) return '等待锁定'
    if (!w.state.remaining) {
      if (b && b.limit > 0 && w.target.distance * 1000 > b.limit + 0.001) return '射程外'
      if (b?.cost > s.self.energy) return '等待电容'
    }
    return w.state.remaining ? '循环中' : '已指派'
  }
  return w.state?.label || '待命'
}
function template(s, v, badgeImage, w, report, info) {
  const b = report?.bands?.find((x) => x.slot === w.slot && x.unit === w.id)
  const state = condition(s, w, b)
  const channel = w.target && s.self.sensors?.tracks?.findIndex((t) => t.id === w.target.id)
  const name = w.unit.name + (w.group.length > 1 ? ' × ' + w.group.length : '')
  const input = groupKey(w.group) || labelOf(w.slot)
  const time =
    w.state?.remaining ||
    remaining(w.device) ||
    (w.wave?.state === 'acquire' ? w.track?.left : w.wave?.left) ||
    0
  const note = b?.load || (w.gun ? s.catalog.lenses[v.lens]?.name : '')
  const ew = w.active === 'electronic'
  const cost = b?.cycle
    ? b.cost || 0
    : ew
      ? (w.wave?.cost ?? w.unit.stats?.draw)
      : !w.extra && w.active
        ? loadNumber(w.unit, v, s) * w.group.length
        : null
  const interval = b?.cycle
    ? b.cycle / 5
    : ew
      ? w.unit.stats?.cycle / 1000
      : !w.extra && w.active
        ? timeNumber(w.unit, w.burning ? 3 : 1)
        : null
  const target = w.target
  const exact = report?.target === target?.id && target
  const range =
    target &&
    (b?.center ? centerRange(s.me, target) : exact ? (report.gap || 0) / 1000 : target.distance)
  const energy = bank(s.self, b)
  const cap = energy != null && cost > energy + 1e-6
  const infoLine = [
    w.primary ? '主组' : '',
    w.burning ? '超载' : '',
    w.worn ? '热损伤 ' + w.worn + '%' : '',
    note,
  ].filter(Boolean)
  const meta = infoLine.length
    ? '<div class="rm-meta">' + infoLine.map((label) => badge(label)).join('') + '</div>'
    : ''
  const id = target ? ' data-subject="' + esc(target.id) + '"' : ''
  const heading =
    '<header>' +
    badgeImage +
    '<div><b>' +
    esc(name) +
    '</b><small>' +
    input +
    '</small></div>' +
    '<div class="rm-status">' +
    esc(state) +
    (time ? '<time>' + sec(time) + '</time>' : '') +
    '</div></header>'
  const aim = target
    ? '<div class="rm-aim"' +
      id +
      '>' +
      icon('target', 15) +
      '<span>' +
      w.intent +
      '</span>' +
      (channel >= 0 ? '<strong>' + (channel + 1) + '</strong>' : '') +
      '<b>' +
      esc(target.name.split(' · ').at(-1)) +
      '</b><span>' +
      spanText(range) +
      '</span></div>'
    : ''
  const values = []
  if (ew) values.push(marker('wave', '效果', waveMetric(w.unit)))
  if (interval > 0) values.push(marker('cycle', b?.cycle ? '周期' : '基础周期', fmt(interval) + ' s'))
  if (cost > 0 || b?.cycle)
    values.push(
      marker(
        cap ? 'short' : 'draw',
        b?.cycle || w.wave?.cost ? '每轮耗电' : '标称耗电',
        gigajoules(cost),
      ),
    )
  if (!ew && energy != null && (cost > 0 || b?.cell))
    values.push(marker('cap', '当前电容', gigajoules(energy)))
  const rangeData = b ? rangeHTML(b, report, w, s) : ''
  const explain =
    w.extra && !ew && w.active !== 'capital'
      ? info
          .split('\n')
          .slice(1, -1)
          .filter((x) => x && x !== target?.name && x.length < 90)
          .slice(0, 2)
      : w.active === 'repair'
        ? ['周期结束时修复装甲']
        : w.active === 'shield'
          ? ['启动时补充护盾']
          : []
  const extra = explain.length
    ? '<div class="rm-extra">' + explain.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>'
    : ''
  return (
    heading +
    meta +
    aim +
    rangeData +
    (values.length ? '<dl>' + values.join('') + '</dl>' : '') +
    ammoHTML(w.mag) +
    chamberHTML(s, b) +
    extra +
    '<footer>' +
    esc(hint(w, s)) +
    '</footer>'
  )
}

const cell = '.fc-cell[data-flight]'
const clock = () => performance.now()
// A short, forward interpolation between two already confirmed server
// snapshots. No predicted lock, recharge or repeat when the link stalls.
function ringMotion(root) {
  const history = new WeakMap()
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  return () => {
    for (const mount of root.querySelectorAll('.fc-cell:not(.fc-lab):not(.sw-device)')) {
      const rim = mount.querySelector('.fc-bezel')
      if (!rim) continue
      const phase = mount.classList.contains('pending')
        ? 'wait'
        : mount.classList.contains('executing')
          ? 'run'
          : ''
      const angle = parseFloat(mount.style.getPropertyValue('--arc'))
      const now = clock()
      const prev = history.get(rim)
      if (prev?.phase === phase && prev.angle === angle) continue
      const next = { angle, now, phase }
      history.set(rim, next)
      prev?.motion?.cancel()
      if (
        !phase ||
        !prev ||
        prev.phase !== phase ||
        !motion.matches ||
        document.hidden ||
        !Number.isFinite(angle) ||
        !Number.isFinite(prev.angle) ||
        now - prev.now > 630
      )
        continue
      const finish = angle < prev.angle && prev.angle >= 180 && angle <= 90 ? angle + 360 : angle
      if (finish <= prev.angle || finish - prev.angle > 180) continue
      next.motion = rim.animate(
        [{ '--rm-sweep': prev.angle + 'deg' }, { '--rm-sweep': Math.min(360, finish) + 'deg' }],
        { duration: Math.min(170, now - prev.now), easing: 'linear' },
      )
    }
  }
}
export function rackMeter(s, root, { plan, reading, busy }) {
  const bands = bandReader((packet) => s.readBands?.(packet), 2 ** 49)
  const panel = document.createElement('aside')
  panel.id = 'rack-meter'
  panel.setAttribute('role', 'tooltip')
  panel.hidden = true
  document.body.append(panel)
  let subject,
    input = '',
    caption = '',
    stamp = '',
    delay = 0,
    frame = 0
  const identity = () =>
    [
      s.id,
      s.self?.class,
      s.scene?.sector?.id,
      s.scene?.sector?.orbit || 0,
      s.brief?.career?.equipment?.order || 0,
      s.self?.docked,
    ].join('/')
  function close() {
    clearTimeout(delay)
    cancelAnimationFrame(frame)
    if (subject) {
      if (!subject.title && caption) subject.title = caption
      if (subject.getAttribute('aria-describedby') === panel.id)
        subject.removeAttribute('aria-describedby')
    }
    delay = frame = 0
    subject = null
    caption = ''
    panel.hidden = true
    bands.clear()
  }
  function place() {
    if (panel.hidden) return
    const r = subject.getBoundingClientRect()
    const kit = root.getBoundingClientRect()
    const radar = document.querySelector('.radar')?.getBoundingClientRect()
    const region = innerWidth - kit.right - 18
    const beside = innerWidth >= 900 && region >= 213
    const clear = (radar?.width ? radar.left : innerWidth) - kit.right - 20
    const landscape = innerHeight <= 520 && innerWidth > 540
    const room = beside
      ? Math.min(region, Math.max(218, clear))
      : landscape
        ? Math.min(275, innerWidth * 0.43)
        : Math.min(328, innerWidth - 16)
    const width = Math.min(312, room)
    // Use the gap below a tall overview when the radar has left room.
    // A loaded magazine always keeps the individual mount readings.
    const overview = document.getElementById('overview')?.getBoundingClientRect()
    const height =
      beside && overview?.width && kit.right + 10 + width > overview.left
        ? innerHeight - overview.bottom - 19
        : innerHeight
    const small =
      innerWidth < 900 || innerHeight < 803 || (height < 219 && !panel.querySelector('.rm-ammo'))
    const compact = small || width < 289 || innerHeight < 865 || height < 294
    const placement = [Math.round(width), compact, small].join('/')
    if (panel.dataset.layout !== placement) {
      panel.style.width = Math.floor(width) + 'px'
      panel.toggleAttribute('data-compact', compact)
      panel.toggleAttribute('data-mini', small)
      panel.dataset.layout = placement
    }
    const w = panel.offsetWidth,
      h = panel.offsetHeight
    const x0 = r.left + r.width / 2
    let left = Math.max(8, Math.min(innerWidth - w - 8, x0 - w * 0.36))
    let top = kit.top - h - 10
    if (beside) {
      left = kit.right + 10
      top = Math.max(8, innerHeight - h - 14)
    } else if (landscape && r.left >= w + 16) {
      left = 8
      top = Math.max(8, Math.min(kit.top - h - 8, innerHeight * 0.5 - h))
    } else if (top < 8) {
      top = Math.max(8, Math.min(r.y - h * 0.7, innerHeight - h - 8))
      if (r.right + w + 16 <= innerWidth) left = r.right + 8
      else if (r.left >= w + 16) left = r.left - 8 - w
      else top = Math.max(8, Math.min(r.y - h - 8, innerHeight - h - 8))
    }
    panel.style.left = Math.round(left) + 'px'
    panel.style.top = Math.round(top) + 'px'
    panel.style.setProperty('--tip-x', Math.round(Math.max(9, Math.min(w - 9, x0 - left))) + 'px')
    panel.toggleAttribute('data-above', top + h < kit.top && left < x0 && left + w > x0)
    panel.toggleAttribute('data-beside', beside)
    panel.style.setProperty(
      '--tip-y',
      Math.round(Math.max(9, Math.min(h - 9, r.top + r.height / 2 - top))) + 'px',
    )
  }
  function draw() {
    frame = 0
    if (delay || !subject) return
    if (
      !s.self ||
      !s.me ||
      !subject.isConnected ||
      stamp !== identity() ||
      document.hidden ||
      s.rangeDial?.active() ||
      s.minimal ||
      busy() ||
      document.body.classList.contains('cinema') ||
      document.querySelector('dialog[open]:not(.folded)') ||
      (input === 'mouse' ? !subject.matches(':hover') : document.activeElement !== subject)
    )
      return close()
    const v = plan()
    const image = subject.querySelector('img')
    const slot = Number(subject.dataset.flight)
    if (!image || !v || !subject.getClientRects().length) return close()
    const w = watch(
      s,
      v,
      slot,
      reading,
      ['slip', 'cross', 'jump', 'dock', 'castoff'].includes(s.self.action),
    )
    if (!w) return close()
    // Empty title suppresses the rack's inherited native tooltip. Restore
    // the current text on leave, including any meanwhile-updated timers.
    if (subject.title) {
      caption = subject.title
      subject.title = ''
    }
    subject.setAttribute('aria-describedby', panel.id)
    const target = w.target
    const report =
      w.canAim && !w.offline && !['slip', 'cross', 'jump'].includes(s.self.action)
        ? bands.read(s, target?.id, clock())
        : null
    const pic = '<img alt="" src="' + esc(image.getAttribute('src')) + '">'
    const html = template(s, v, pic, w, report, caption)
    const changed = panel.hidden || html !== panel._template
    updateDOM(panel, html)
    panel.dataset.slot = slot
    panel.dataset.mode = w.offline
      ? 'off'
      : w.burning
        ? 'hot'
        : w.state?.pending
          ? 'scan'
          : w.assigned
            ? 'run'
            : 'idle'
    panel.hidden = false
    if (changed) place()
  }
  const refresh = () => {
    if (subject && !delay && !frame) frame = requestAnimationFrame(draw)
  }
  function start(button, kind) {
    if (subject === button && kind === input) return
    close()
    if (!button || !root.contains(button) || s.rangeDial?.active() || s.minimal) return
    stamp = identity()
    subject = button
    input = kind
    delay = setTimeout(
      () => {
        delay = 0
        refresh()
      },
      kind === 'mouse' ? 165 : 20,
    )
  }
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'touch' && !e.buttons) start(e.target.closest(cell), 'mouse')
  })
  root.addEventListener('pointerout', (e) => {
    if (input === 'mouse' && subject && !subject.contains(e.relatedTarget)) close()
  })
  root.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) start(e.target.closest(cell), 'keyboard')
  })
  root.addEventListener('focusout', () => {
    if (input === 'keyboard') close()
  })
  root.addEventListener('scroll', close, true)
  document.addEventListener('visibilitychange', close)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') close()
    },
    true,
  )
  // Focus can leave an action button when the target changes or dies.
  // Only a blur of the browser itself dismisses a pointer preview.
  window.addEventListener('blur', close)
  for (const name of [
    'resize',
    'pagehide',
    'pointerdown',
    'contextmenu',
    'dragstart',
    'pointercancel',
  ]) {
    window.addEventListener(name, close, true)
  }
  return {
    refresh,
    close,
    sweep: ringMotion(root),
    receive(m) {
      if (bands.receive(m, clock())) refresh()
    },
  }
}
