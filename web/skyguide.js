// HUD only. Neither opening this index nor changing its subject issues a
// flight command. The screen positions come from the rendered camera pose.
import { badge as signalCode, heading, action } from './flightcards.js'
import { KM_AU } from './foldspeed.js'
const { abs, round, PI } = Math
const deg = 180 / PI
const km = (n) =>
  n >= KM_AU * 0.01 ? (n / KM_AU).toFixed(3) + ' AU' : Math.round(n).toLocaleString('zh-CN') + ' km'
function measure(d) {
  if (d >= 1) return d.toFixed(2) + '°'
  if (d >= 1 / 60) return (60 * d).toFixed(1) + '′'
  return (3600 * d).toFixed(1) + '″'
}
export const skyMenu = `
  <section class="da-star-list" aria-label="寻星" hidden>
   <div class="da-star-band"><b>寻星</b><span></span>${action('skyMenu', '收起', 'close')}</div>
   <div class="da-star-labels"><span>天体</span><span>方位 / 仰角</span><span>视直径</span></div>
   <div class="da-star-rows"></div>
   <p>选择天体转动镜头。拖动解除跟踪，航点保持不变。</p>
  </section>`
export const skyLink = `<button type="button" class="da-star-link" aria-label="解除天体跟踪" title="解除天体跟踪" data-air="dropStar" hidden><b></b><span></span><i aria-hidden="true">×</i></button>`

function globe(q) {
  if (q.cloud)
    return `<svg aria-hidden="true" viewBox="-20 -20 40 40"><circle r="14.5" fill="#1b313b" stroke="#4b6b78"/><g fill="none" stroke="#96dfdf" stroke-linecap="round">
    <path d="M-13 8Q-8 12 .3 9C12 5 8-5 1-5M13-8 Q8-12 -.3-9C-12-5 -8 5 -1 5" stroke-width="2.4"/>
    <path d="M-17 1Q-15 4 -11 4M17-1Q15-4 11-4"/><circle r="2" stroke="#ffd19c"/></g></svg>`
  // Sweep from pole to pole along the terminator. Its projected width is
  // the phase cosine. Draw one half of the ring behind the globe.
  const r = q.dust ? 8.7 : 13.3
  const rx = 2.03 * r
  const ry = q.dust ? Math.max(0.6, rx * abs(q.opening)).toFixed(2) : 0
  const beam = +(2 * q.phase - 1).toFixed(3)
  const limb = `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${abs(beam) * r} ${r} 0 0 ${+(beam >= 0)} 0 ${-r}Z`
  const band = (near) =>
    q.dust
      ? `<path d="M${-rx} 0 A${rx} ${ry} 0 0 ${+(near === q.opening > 0)} ${rx} 0" transform="rotate(${q.roll.toFixed(1)})" stroke="#dbc5a9" fill="none" stroke-width="2.45"/>`
      : ''
  return `<svg aria-hidden="true" viewBox="-20 -20 40 40">${band(false)}<circle r="${r}" stroke="#67879a" stroke-width=".85" fill="#102636"/><path d="${limb}" fill="${q.body.tint}" transform="rotate(${q.sunAngle.toFixed(1)})"/>${band(true)}</svg>`
}
function write(n, value) {
  if (n.textContent !== value) n.textContent = value
}
export function skyPanel(root, clouds = false) {
  const menu = root.querySelector('.da-star-list')
  const badge = root.querySelector('.da-star-link')
  const toggle = root.querySelector('[data-air="skyMenu"]')
  const list = menu.querySelector('.da-star-rows')
  const summary = menu.querySelector('.da-star-band span')
  if (clouds) {
    menu.classList.add('da-cloud-list')
    const heading = '风眼与天体'
    menu.setAttribute('aria-label', heading)
    menu.querySelector('.da-star-band b').textContent = heading
    menu.querySelector('.da-star-labels span').textContent = '目标'
    menu.querySelector('.da-star-labels span:last-child').textContent = '斜距'
    badge.setAttribute('aria-label', '解除跟踪')
  }
  const rows = new Map()
  let next = 0,
    saved,
    pending = false
  function close(focus = false) {
    const queued = pending
    pending = false
    if (menu.hidden) return queued
    menu.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    if (focus) toggle.focus({ preventScroll: true })
    return true
  }
  function reset() {
    close()
    if (!badge.hidden) badge.hidden = true
    next = 0
  }
  function populate(view) {
    const visible = view.orbitList()
    const active = view.opticReading()?.tracked?.key
    if (clouds) {
      const signal = !visible.some((q) => q.cloud) && view.cloudPost()
      write(
        menu.querySelector('p'),
        signal
          ? '风眼在地平线外。按 L 选 ' + signalCode(signal) + '，再按 R 前往。'
          : '风眼按斜距排列。拖动解除跟踪，航点保持不变。',
      )
    }
    const present = new Set(visible.map((v) => v.key))
    for (const [k, entry] of rows)
      if (!present.has(k)) {
        entry.el.remove()
        rows.delete(k)
      }
    write(
      summary,
      clouds
        ? '可见风眼　' + visible.filter((q) => q.cloud).length
        : visible.length
          ? '地平线上方　' + visible.length
          : '地平线上方暂无天体',
    )
    for (const q of visible) {
      let row = rows.get(q.key)
      if (!row) {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.air = 'body/' + q.key
        button.innerHTML = '<i></i><span><b></b><small></small></span><span></span><span></span>'
        const [mark, name, position, size] = button.children
        row = { el: button, mark, name: name.firstChild, kind: name.lastChild, position, size }
        rows.set(q.key, row)
        list.append(button)
      }
      const { el, mark, name, kind, position, size } = row
      const shape = globe(q)
      if (row.shape !== shape) {
        mark.innerHTML = shape
        row.shape = shape
      }
      const held = q.key === active
      if (el.getAttribute('aria-pressed') !== String(held)) el.setAttribute('aria-pressed', String(held))
      const disabled = q.horizon || q.high
      if (el.disabled !== disabled) el.disabled = disabled
      write(name, q.name)
      write(
        kind,
        q.high
          ? '超过仰角上限'
          : q.horizon
            ? '中心在地平线下'
            : q.foreground
              ? '被 ' + q.foreground + ' 遮挡'
              : (q.dust ? '有环 · ' : '') + q.kind,
      )
      write(position, heading(q.bearing) + ' / ' + (deg * q.elevation).toFixed(1) + '°')
      write(size, clouds ? km(q.distance) : measure(2 * deg * q.half))
      const detail =
        (q.cloud
          ? '瞄准云面风眼　斜距 ' + km(q.distance)
          : '距中心 ' + km(q.distance) + '　亮面约 ' + round(q.phase * 100) + '%') +
        (held ? '　再次选择解除跟踪' : '')
      if (el.title !== detail) el.title = detail
    }
  }
  function open(view) {
    if (!menu.hidden || pending) return close(true)
    if (!view?.orbitList) return
    // B and F3 can arrive between the same two animation frames.
    if (!view.opticReading?.()) {
      pending = !!view.lens?.()
      return
    }
    list.replaceChildren()
    rows.clear()
    populate(view)
    menu.hidden = false
    list.scrollTop = 0
    toggle.setAttribute('aria-expanded', 'true')
    const selected =
      list.querySelector('[aria-pressed="true"]') ||
      list.querySelector('button:not(:disabled)') ||
      menu.querySelector('button')
    selected.focus({ preventScroll: true })
    reveal(selected)
    next = 0
  }
  function reveal(el) {
    if (el.parentElement !== list) return
    const y = el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
    if (y < list.scrollTop) list.scrollTop = y
    if (y + el.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = y + el.offsetHeight - list.clientHeight
  }
  function move(code) {
    if (menu.hidden || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(code)) return false
    const items = [...list.querySelectorAll('button:not(:disabled)')]
    if (items.length) {
      const i = items.indexOf(document.activeElement)
      const next =
        items[(i + items.length + (code === 'ArrowDown' || code === 'ArrowRight' ? 1 : -1)) % items.length]
      next.focus({ preventScroll: true })
      reveal(next)
    }
    return true
  }
  function draw(view, aim, t) {
    if (!aim) {
      if (pending && view.lens?.()) return
      reset()
      return
    }
    if (pending) {
      pending = false
      open(view)
    }
    const q = aim.tracked
    if (badge.hidden !== !q) badge.hidden = !q
    if (q) {
      write(badge.children[0], q.name)
      const info = q.slewing
        ? '转向中'
        : q.foreground
          ? '被 ' + q.foreground + ' 遮挡'
          : q.cloud
            ? '斜距 ' + km(q.distance)
            : km(q.distance) + '　亮面约 ' + round(100 * q.phase) + '%'
      write(badge.children[1], info)
      if (saved !== q.key)
        badge.title =
          '解除对' + q.name + (q.cloud ? '的跟踪　距离按风眼中心计算' : '的跟踪　距离按天体中心计算')
      saved = q.key
    }
    if (!menu.hidden && (t >= next || next - t > 1)) {
      populate(view)
      next = t + 0.5
    }
  }
  toggle.setAttribute('aria-expanded', 'false')
  return { open, close, draw, move, reset }
}
