import { bandReader, bandName, bandFor, envelope, fireColors } from './firebands.js'
import { spanText, fitRadius } from './rangeframe.js'

const legacy = { attack: -1, mine: -2, 'module-3': -3 }
const channel = (b) => {
  if (b.slot < 0) return { '-1': 'F1', '-2': 'F2' }[b.slot] || ''
  return b.slot >= 24 ? '挂舱' : ['F', 'Alt+F', 'Ctrl+F'][Math.floor(b.slot / 8)] + ((b.slot % 8) + 1)
}
const moduleCell = '#modules [data-flight],#modules [data-act]'
const slotAt = (el) => {
  const button = el?.closest?.(moduleCell)
  return button?.hasAttribute('data-flight')
    ? Number(button.dataset.flight)
    : (legacy[button?.dataset.act] ?? null)
}

export function fireControl(s, desk, lens) {
  const feed = bandReader((packet) => s.readBands?.(packet))
  const panel = document.createElement('section')
  panel.hidden = true
  panel.className = 'rd-fire'
  panel.setAttribute('aria-label', '装备射程')
  panel.innerHTML = `<div class="rf-pick">
      <select aria-label="选择要测量的装备" title="自动匹配目标，也可指定装备。悬停下方装备可临时预览。"></select>
      <button type="button" data-fire-frame title="将装备范围放入盘面">适配射程</button>
    </div>
    <div class="rf-ammo" data-rf="ammo" hidden></div>
    <div class="rf-legend"><span data-rf="optimal"></span><span data-rf="fall"></span></div>
    <div class="rf-track" aria-hidden="true"><i></i><i></i><b hidden></b></div>
    <div class="rf-caption"><span data-rf="state"></span><span data-rf="risk"></span><span data-rf="note"></span></div>`
  desk.insertBefore(panel, desk.querySelector('.rd-modes'))
  const select = panel.querySelector('select')
  const fit = panel.querySelector('button')
  const mark = panel.querySelector('.rf-track b')
  const rows = Object.fromEntries([...panel.querySelectorAll('[data-rf]')].map((n) => [n.dataset.rf, n]))
  const modules = document.querySelector('#modules')
  const text = (key, value) => {
    if (rows[key].textContent !== value) rows[key].textContent = value
  }
  let hover = null,
    keyboard = null,
    pin = 'auto',
    unit,
    list = '',
    latest,
    frame = '',
    badge = ''
  function rollover(event) {
    if (!lens.active() || event.pointerType === 'touch') return
    const from = event.type === 'pointerover' ? event.target : event.relatedTarget
    hover = from?.nodeType && modules.contains(from) ? slotAt(from) : null
  }
  modules.addEventListener('pointerover', rollover)
  modules.addEventListener('pointerout', rollover)
  modules.addEventListener('focusin', (ev) => {
    if (ev.target.matches(':focus-visible')) keyboard = slotAt(ev.target)
  })
  modules.addEventListener('focusout', () => {
    keyboard = null
  })
  let picking = false
  select.addEventListener('pointerdown', () => {
    picking = true
  })
  select.addEventListener('blur', () => {
    picking = false
  })
  select.addEventListener('change', () => {
    pin = select.value
    unit = select.selectedOptions[0]?.dataset.unit
    // Return keyboard control to the helm after a mouse selection.
    if (picking) select.blur()
  })
  fit.addEventListener('click', () => {
    if (latest?.active && lens.active()) lens.aim(fitRadius(latest.extent))
  })
  function reset() {
    feed.clear()
    hover = keyboard = latest = null
    pin = 'auto'
    unit = undefined
    list = frame = badge = ''
    panel.hidden = true
    desk.removeAttribute('data-fire')
  }
  function menu(bands) {
    const key = bands.map((b) => [b.slot, b.unit, b.group, b.offline, b.name].join(':')).join('/')
    if (key === list) return
    list = key
    const options = bands.map((b) => {
      const title = [channel(b), bandName(b)].filter(Boolean).join(' · ') + (b.offline ? ' · 离线' : '')
      const n = new Option(title, String(b.slot))
      n.dataset.unit = b.unit
      return n
    })
    select.replaceChildren(new Option('自动选择', 'auto'), ...options, new Option('仅显示锁距', 'off'))
    if (pin !== 'off' && !bands.some((b) => String(b.slot) === pin && String(b.unit) === unit))
      pin = 'auto'
    select.value = pin
  }
  function render(sample, report) {
    const bands = report?.bands
    if (!bands?.length) {
      panel.hidden = true
      latest = null
      if (desk.hasAttribute('data-fire')) desk.removeAttribute('data-fire')
      return
    }
    menu(bands)
    const peek = hover ?? keyboard
    const preview = peek != null && bands.some((b) => b.slot === peek) ? peek : null
    const chosen = bandFor(
      bands,
      sample.contact,
      pin,
      preview,
      s.self.sensors?.runs,
      s.self.systems?.runs,
    )
    const f = (sample.fire = latest = envelope(chosen, sample, report, s.self))
    panel.hidden = false
    if (!f) {
      if (desk.dataset.fire !== 'off') desk.dataset.fire = 'off'
      fit.disabled = true
      frame = badge = ''
      return
    }
    const b = f.b
    const key = [
      preview,
      pin,
      b.slot,
      b.unit,
      b.load,
      b.group,
      f.shade,
      f.active,
      f.optimal,
      f.falloff,
      f.arc,
    ].join('/')
    if (frame !== key) {
      frame = key
      desk.dataset.fire = preview != null ? 'peek' : 'show'
      const label = bandName(b)
      const suffix = b.load ? ' · ' + b.load : ''
      const short = preview != null ? '预览' : '自动'
      const auto = select.options[0]
      const peekLabel = preview != null || pin === 'auto'
      auto.textContent = peekLabel ? short + ' · ' + label : '自动选择'
      select.value = peekLabel ? 'auto' : pin
      select.title = label + suffix + '。切换要测量的装备，或悬停下方装备临时查看。'
      const load = b.charge && b.load ? [channel(b), b.load].filter(Boolean).join(' · ') : ''
      text('ammo', load)
      rows.ammo.hidden = !load
      fit.disabled = !f.active
      panel.style.setProperty('--rf-ink', fireColors[f.shade])
      panel.classList.toggle('rf-inactive', !f.active)
      text('optimal', f.active ? f.label + ' ' + spanText(f.optimal) : '无射程')
      text(
        'fall',
        !f.active
          ? ''
          : f.falloff
            ? '失准 +' + spanText(f.falloff)
            : f.arc
              ? '半径 ' + spanText(f.arc)
              : f.b.center
                ? '中心距'
                : '外缘距',
      )
      panel.title =
        label +
        suffix +
        '。实线为装备距离，虚线为一段失准，白色游标为选中目标。预测只考虑当前运动和装配。'
    }
    // The new-shot estimate is not a countdown for a round in flight.
    const transit =
      b.kind === 'missile' &&
      sample.flights?.find((q) => !q.inbound && q.slot === b.slot && q.unit === b.unit)
    if (transit) {
      const km = transit.gap
      f.note = '在途 · 距标 ' + (km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km')
      f.warn = !!f.risk
    }
    const state = [f.state, f.risk, f.warn, f.note].join('/')
    if (state !== badge) {
      badge = state
      text('state', f.state)
      text('risk', f.risk)
      text('note', f.note)
      panel.classList.toggle('rf-warning', f.warn)
    }
    const extent = Math.max(0.001, (f.optimal + f.falloff) * 1.13, (f.range || 0) * 1.04)
    const change = (prop, x) => {
      const v = ((100 * x) / extent).toFixed(2) + '%'
      if (panel.style.getPropertyValue(prop) !== v) panel.style.setProperty(prop, v)
    }
    if (mark.hidden !== (f.range == null)) mark.hidden = f.range == null
    change('--rf-opt', f.optimal)
    change('--rf-fall', f.falloff)
    change('--rf-pos', f.range || 0)
  }
  return {
    reset,
    render,
    read(points) {
      if (document.hidden) {
        feed.clear()
        return null
      }
      const target = s.selected && points.some((o) => o.e.id === s.selected) ? s.selected : ''
      return feed.read(s, target, performance.now())
    },
    receive: (msg) => feed.receive(msg, performance.now()),
  }
}
