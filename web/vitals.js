import { icon } from './icons.js'
import { bands } from './damagefeed.js'
import { changedBand, defenses, lowReserve, reserveNumber } from './health.js'
import { readings } from './shipdevices.js'

const ids = ['shield', 'armor', 'hull', 'energy']
const set = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const fmt = (x) => format.format(x)
const reading = (left, max) => fmt(left) + ' / ' + fmt(max)
const tint = ['var(--guard-blue)', 'var(--plate-silver)', 'var(--frame-copper)', 'var(--gold)']
const frame = (i) => 'style="--layer:' + tint[i] + '"'
const warning =
  '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2 19 18H1Z" stroke="currentColor" stroke-width="1.6"/><path d="M10 7v5m0 1.8v1.8" stroke="currentColor" stroke-width="2"/></svg>'

function inspector(s, button) {
  const box = document.createElement('aside')
  box.hidden = true
  box.id = 'reserve-meter'
  box.setAttribute('role', 'tooltip')
  box.innerHTML =
    '<header>' +
    icon('armor', 16) +
    '<b>防御总量</b><strong></strong></header>' +
    '<div class="hp-pool" aria-hidden="true">' +
    ids
      .slice(0, 3)
      .map((_, i) => '<div ' + frame(i) + '><b></b></div>')
      .join('') +
    '</div>' +
    '<div class="hp-columns"><span>未计抗性</span><span>剩余 / 上限</span><span>告警</span></div>' +
    ids
      .map(
        (id, i) =>
          '<div class="hp-row" data-layer="' +
          id +
          '" ' +
          frame(i) +
          '><b>' +
          icon(id, 14) +
          bands[i] +
          '</b><span></span><em></em></div>',
      )
      .join('') +
    '<p hidden></p><footer>右键查看损管<span>Alt + S</span></footer>'
  document.body.append(box)
  const total = box.querySelector('strong')
  const pool = [...box.querySelectorAll('.hp-pool div')]
  const rows = [...box.querySelectorAll('.hp-row')]
  const note = box.querySelector('p')

  const normal = matchMedia('(min-width:900px)')
  let data,
    alarms,
    delay,
    keyboard = false,
    pointed = false,
    focus = -1,
    frameId = 0
  function available() {
    return (
      normal.matches &&
      data &&
      s.self &&
      !s.self.docked &&
      !document.hidden &&
      !document.body.matches('.cinema,.vista-open,.moored,.quay-open,.light-training') &&
      !document.querySelector(
        'dialog[open],#context:not([hidden]),#disconnected:not([hidden]),.fc-menu,#damage-desk:not([hidden])',
      )
    )
  }
  function hide() {
    clearTimeout(delay)
    if (frameId) cancelAnimationFrame(frameId)
    frameId = 0
    box.hidden = true
    if (button.getAttribute('aria-describedby') === box.id) button.removeAttribute('aria-describedby')
    pointed = keyboard = false
    focus = -1
  }
  function place() {
    frameId = 0
    if (box.hidden) return
    const rect = button.getBoundingClientRect()
    if (!rect.width || rect.top < 8 || rect.top > innerHeight) return hide()
    const x = Math.max(
      6,
      Math.min(innerWidth - box.offsetWidth - 6, rect.left + rect.width / 2 - box.offsetWidth / 2),
    )
    const y = rect.top - box.offsetHeight - 46
    box.style.left = Math.round(x) + 'px'
    box.style.top = Math.max(5, Math.min(innerHeight - box.offsetHeight - 5, Math.round(y))) + 'px'
  }
  function layout() {
    if (!box.hidden && !frameId) frameId = requestAnimationFrame(place)
  }
  function write() {
    const v = s.self
    const hp = defenses(data)
    const banks = s.brief?.batteries
    const cap = readings(s)?.capacity || (banks?.hull === (v.class ?? 0) ? banks.capacity : 0)
    const jam = v.combat?.jam || 0
    const hpText = reading(hp.left, hp.max) + ' HP'
    set(total, hpText)
    pool.forEach((col, i) => {
      col.hidden = !data.max[i]
      col.style.flexGrow = data.max[i]
      col.firstElementChild.style.width = (100 * data.left[i]) / (data.max[i] || 1) + '%'
    })
    rows.forEach((el, i) => {
      const current =
        i === 3 && cap
          ? reading((cap * data.left[i]) / 100, cap) + ' GJ'
          : reading(data.left[i], data.max[i])
      set(el.children[1], data.max[i] ? current : '无此层')
      set(el.children[2], !data.max[i] ? '—' : alarms[i].enabled ? alarms[i].level + '%' : '关闭')
      el.toggleAttribute('data-low', lowReserve(data, alarms, i))
      el.toggleAttribute('data-focus', focus === i)
    })
    const notes = []
    if (jam) notes.push('电容回充受扰 ' + (jam / 5).toFixed(1) + ' s')
    if (v.hull < v.maxHull) notes.push('可停靠维修或使用纳米封胶')
    note.hidden = !notes.length
    set(note, notes.join(' · '))
  }
  function show() {
    if (
      !available() ||
      !((pointed && button.matches(':hover')) || (keyboard && button.matches(':focus-visible')))
    )
      return hide()
    write()
    box.hidden = false
    button.setAttribute('aria-describedby', box.id)
    place()
  }
  function receive(value, rules) {
    data = value
    alarms = rules
    if (!box.hidden) {
      if (!available()) return hide()
      write()
    }
  }
  button.addEventListener('pointerenter', (e) => {
    if (e.buttons || e.pointerType === 'touch' || !available()) return
    pointed = true
    clearTimeout(delay)
    delay = setTimeout(show, 290)
  })
  button.addEventListener('pointerover', (e) => {
    const i = ids.indexOf(e.target.closest('.meter')?.id)
    if (i !== focus) {
      focus = i
      if (!box.hidden) write()
    }
  })
  button.addEventListener('pointerleave', () => {
    pointed = false
    if (!keyboard) hide()
  })
  button.addEventListener('focus', () => {
    if (!button.matches(':focus-visible') || !available()) return
    keyboard = true
    show()
  })
  button.addEventListener('blur', hide)
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') hide()
    },
    true,
  )
  for (const event of ['pointerdown', 'pointercancel', 'dragstart', 'visibilitychange'])
    document.addEventListener(event, hide, true)
  window.addEventListener('blur', hide)
  window.addEventListener('resize', layout)
  normal.addEventListener('change', hide)
  const observer = new ResizeObserver(layout)
  observer.observe(button)
  observer.observe(box)
  return { receive, hide }
}

// One fading arc per layer, showing the interval just lost or restored.
// Each update replaces its predecessor. The solid ring always shows the
// most recent owner packet, even if a second hit arrives during the fade.
function trail(ring) {
  const slice = ring.cloneNode(false)
  const length = Number(ring.dataset.length)
  slice.removeAttribute('id')
  slice.classList.add('reserve-change')
  slice.setAttribute('opacity', '0')
  ring.after(slice)
  let animation
  return function draw(delta) {
    animation?.cancel()
    animation = null
    if (!delta) return
    slice.setAttribute('stroke-dasharray', [0, delta.start * length, delta.span * length, 500].join(' '))
    slice.setAttribute('stroke', delta.gain ? '#72ffdb' : '#ff7757')
    // Keep lost capacity visibly thinner than a filled band, even when
    // the same packet triggered the red low-reserve colour.
    slice.setAttribute('stroke-width', delta.gain ? 2.2 : 1.25)
    animation = slice.animate([{ opacity: 0.86 }, { offset: 0.28, opacity: 0.63 }, { opacity: 0 }], 900)
  }
}

export function vitals(s) {
  const button = document.querySelector('.vitals .stats')
  const name = button.querySelector('.shipname')
  const flag = document.createElement('span')
  flag.className = 'reserve-alarm'
  flag.hidden = true
  flag.innerHTML = warning + '<b></b><em></em>'
  name.append(flag)
  const status = document.createElement('span')
  status.id = 'reserve-status'
  status.setAttribute('role', 'status')
  document.body.append(status)
  const info = inspector(s, button)
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  const desktop = matchMedia('(min-width:900px) and (min-height:541px)')
  const meters = ids.map((id) => {
    const row = document.getElementById(id)
    const ring = document.getElementById('ring-' + id)
    const mark = document.createElement('i')
    mark.className = 'reserve-limit'
    mark.setAttribute('aria-hidden', 'true')
    row.querySelector('div').append(mark)
    return {
      row,
      ring,
      mark,
      draw: trail(ring),
      bar: row.querySelector('b'),
      number: row.querySelector('span'),
    }
  })
  // Native title bubbles would paint on top of the detailed readout.
  button.removeAttribute('title')
  let previous,
    ship,
    alarm = -1,
    timer
  function hush() {
    clearTimeout(timer)
    flag.hidden = true
    status.textContent = ''
    alarm = -1
  }
  function clear() {
    previous = null
    ship = null
    hush()
    button.setAttribute('aria-label', '查看舰船和货舱')
    info.receive(null, null)
    info.hide()
    meters.forEach((m) => {
      m.draw()
      m.row.classList.remove('critical', 'damped')
      m.bar.style.width = '0%'
      m.ring.setAttribute('stroke-dasharray', '0 500')
      set(m.number, '—')
      m.ring.classList.remove('critical')
      m.mark.hidden = true
    })
  }
  function alert(alerts, names) {
    if (!desktop.matches || !name.checkVisibility() || !name.offsetHeight) return false
    const top = alerts[0].index
    const priority = [2, 1, 0, 3]
    if (alarm < 0 || priority.indexOf(top) < priority.indexOf(alarm)) alarm = top
    set(status, '舰体告警 · ' + names.join('，'))
    set(flag.querySelector('b'), bands[alarm] + '告警')
    set(flag.querySelector('em'), meters[alarm].number.textContent)
    flag.dataset.layer = ids[alarm]
    flag.hidden = false
    clearTimeout(timer)
    timer = setTimeout(hush, 3500)
    return true
  }
  function receive(value, rules) {
    const v = s.self
    const same = previous && ship === (v.class ?? 0) && !v.docked && v.hull > 0
    const motion =
      same &&
      !reduced.matches &&
      !s.saver &&
      !document.hidden &&
      !document.body.matches('.cinema,.moored,.vista-open')
    if (!same || (alarm >= 0 && !lowReserve(value, rules, alarm))) hush()
    const label = ['查看舰船和货舱']
    const jam = v.combat?.jam || 0
    for (const [i, m] of meters.entries()) {
      const { row, ring, mark, draw, bar, number } = m
      const max = value.max[i]
      const left = value.left[i]
      const low = lowReserve(value, rules, i)
      const fraction = max ? Math.min(1, Math.max(0, left / max)) : 0
      const rule = rules[i]
      const pct = reserveNumber(value, rules, i)
      if (!motion) draw()
      else if (previous.left[i] !== left || previous.max[i] !== max) {
        const delta = changedBand(previous, value, i)
        if (delta || previous.max[i] !== max) draw(delta)
      }
      row.classList.toggle('critical', low)
      ring.classList.toggle('critical', low)
      ring.setAttribute('stroke-dasharray', ring.dataset.length * fraction + ' 500')
      bar.style.width = 100 * fraction + '%'
      mark.hidden = !rule.enabled || !max
      if (!mark.hidden) mark.style.left = rule.level + '%'
      set(number, pct)
      if (i === alarm) set(flag.querySelector('em'), pct)
      if (max) label.push(bands[i] + ' ' + reading(left, max) + (low ? ' · 达到告警值' : ''))
    }
    meters[3].row.classList.toggle('damped', jam > 0)
    if (jam) label.push('电容回充受扰 ' + (jam / 5).toFixed(1) + ' s')
    button.setAttribute('aria-label', label.join(' · '))
    info.receive(value, rules)
    previous = v.docked || v.hull <= 0 ? null : value
    ship = v.class ?? 0
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hush()
  })
  return { receive, alert, clear, dismiss: info.hide }
}
