// A fixed-direction pair of sky exposures. The same lens and horizon are
// used for both sides; only the three-dimensional observation point changes.
import { icon, escapeHTML as esc } from './icons.js'
import { stars, gateSite } from './galaxy.js'
import { KM_AU, bearingName, separation } from './astrometry.js'
import { angle, angles, heading, lens, radians } from './parallax.js'
import { optics } from './telescope.js'
import { drawOutline } from './graticule.js'
import { transit, pairView } from './cloudpass.js'

export function nebulaPlate(group, target, az, lat) {
  const q = group[0],
    c = q.source
  return `<div class="finder-info">
 <small>${c.region}　/　星云</small>
 <h3><i></i>${c.name}</h3>
 <p>云心　<span data-find-range>${q.distance.toFixed(6)} ly</span></p>
 <div class="angles"><span>方位<b data-find-heading>${az}</b></span><span>仰角<b data-find-lat>${lat}</b></span></div>
 <div class="finder-legend">经 ${stars[target].name} 门<span data-sky-status></span></div>
 <div class="finder-options">
 <button data-find="point" title="重新对准星云参考点">${icon('focus', 13)} 对准</button>
 <button data-find="proof" title="比较两端航标的等视场照片 [/]">${icon('optical', 13)} 视差</button>
 <button data-find="plan" title="在星图中规划至${stars[target].name}的航线">${icon('map', 13)} 规划</button>
 </div></div>
 <div class="finder-group"><b>星云 · 依距离排列<small>16</small></b>
 ${group
   .slice()
   .sort((a, b) => a.distance - b.distance)
   .map(
     (p) =>
       `<button data-cloud="${p.id}" class="${p.id === q.id ? 'lit' : ''}" title="${p.source.region} · ${p.source.name}"><i style="color:${p.source.color}"></i>${p.source.name}<small>${p.distance.toFixed(2)} ly</small></button>`,
   )
   .join('')}</div>`
}
const shift = (a) => (a === 0 ? '0″' : angle(a))
const options = (list, chosen) =>
  list
    .map(
      ([id, name]) =>
        `<option value="${id}" ${id === chosen ? 'selected' : ''}>${esc(name)}</option>`,
    )
    .join('')
const degree = (n) => (n / radians).toFixed(2) + '°'
const bearing = (q) => {
  const { yaw, pitch } = angles(q.n)
  return heading(yaw) + '　' + (pitch >= 0 ? '+' : '') + (pitch / radians).toFixed(2) + '°'
}
function capture(s, at, near, frame) {
  const { field, q, shadow } = frame
  const host = stars[field.id]
  const place = near && at === 0 ? bearingName(s, field.way, field.id) : gateSite(host, field.way)
  const name = near && at === 0 ? '当前视点' : near || !at ? '出发门' : '接收门'
  const caption = host.name + '　·　' + place
  const inactive = shadow ? '云心被' + shadow.disc.name + '遮挡' : '云心 ' + bearing(q)
  return `<figure><figcaption><b>${name}</b><strong title="${esc(caption)}">${esc(caption)}</strong><em>${q.distance.toFixed(6)} ly</em></figcaption>
 <div><canvas aria-label="${esc(caption)}"></canvas><i data-fix="${at}" ${shadow ? 'class="occluded"' : ''}></i></div>
 <small><span>${esc(inactive)}</span><span>星图北为 0°</span></small></figure>`
}
function photos(s, pass, near) {
  const m = near ? pass.intra : pass.span
  const base = near
    ? m.au < 0.00001
      ? (m.au * KM_AU).toFixed(2) + ' km'
      : separation(m.au)
    : m.ly.toFixed(6) + ' ly'
  const title = near ? '从当前位置到出发门' : '沿航道到对侧'
  const view = pairView(m)
  return `<section class="cf-strip">${capture(s, 0, near, m.a)}${capture(s, 1, near, m.b)}</section>
 <section class="cf-values"><div><small>${title}</small><b data-cf-distance>${base}</b></div>
 <div><small>云心视差</small><b data-cf-gap>${shift(m.gap)}</b></div>
 <div><small>短边视场</small><b data-cf-fov>${angle(view.cone)}</b></div>
 <div><small>中心方位</small><b>${heading(view.yaw)}</b></div>
 <div><small>中心仰角</small><b>${degree(view.pitch)}</b></div>
 </section>
 <p class="cf-note">两幅图使用同一朝向、相同焦距。圆标是星云的固定测量点。<span data-cf-motion></span>按打开时的视点计算，切换航道不会移动飞船。</p>`
}
const pathLabel = (pass) => pass.tier + '　' + stars[pass.id].name + ' → ' + stars[pass.target].name
export function cloudCompare(s, source, fields, setTarget) {
  const { id, way, index, origin } = source
  let target = source.target
  const dialog = document.createElement('dialog')
  dialog.id = 'cloudCompare'
  document.body.append(dialog)
  let near = way !== source.at
  let pending = 0,
    pass = source,
    engine,
    alive = true,
    labels = true
  const view = document.createElement('canvas')
  const all = (sel) => Array.from(dialog.querySelectorAll(sel)),
    el = (sel) => dialog.querySelector(sel)
  const selected = fields.find((f) => f.id === index)
  const links = stars[id].links.map((t) => [t, stars[t].name])
  dialog.innerHTML = `<header>${icon('optical', 17)}<strong>${esc(selected.source.name)}　·　星云视差</strong><span></span>
 <button data-cf="label" aria-label="显示测量点" title="显示测量点 [H]" aria-pressed="true">${icon('focus', 15)}</button>
 <button data-cf="close" aria-label="关闭星云视差" title="关闭 [Esc]">${icon('close', 16)}</button></header>
 <div class="cf-actions"><label>直达星系<select aria-label="选择直达星系">${options(links, target)}</select></label>
 <span data-cf-route></span><div>
 <button data-cf="near">到本地门</button>
 <button data-cf="far">穿过星门</button>
 </div></div><main></main>`
  function schedule() {
    if (!alive || pending) return
    pending = requestAnimationFrame(draw)
  }
  function draw() {
    pending = 0
    if (!alive) return
    const m = near ? pass.intra : pass.span
    const { yaw, pitch, cone } = pairView(m)
    const list = all('figure canvas')
    const w = Math.min(...list.map((c) => c.clientWidth)),
      h = Math.min(...list.map((c) => c.clientHeight))
    if (!w || !h) return
    const camera = lens(yaw, pitch, cone, w, h)
    const ratio = Math.min(2, Math.max(1, Math.ceil(devicePixelRatio)))
    const at = [m.a, m.b].map((k) => camera.project(k.q.n))
    list.forEach((canvas, i) => {
      const { field, shadow } = [m.a, m.b][i]
      const c = canvas.getContext('2d')
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      if (engine) {
        // Mark both sets of materials as in use before a single trim.
        // Otherwise switching regions can continually reload surface maps.
        if (i) {
          engine.draw(field, camera, ratio, 1, (_, paint) =>
            paint(m.a.field, camera, list[0].getContext('2d')),
          )
          c.drawImage(view, 0, 0, canvas.width, canvas.height)
        }
      } else {
        c.setTransform(ratio, 0, 0, ratio, 0, 0)
        drawOutline(c, field, camera)
      }
      const fix = el('[data-fix="' + i + '"]')
      const { x, y } = at[i]
      fix.style.left = (100 * x) / w + '%'
      fix.style.top = (100 * y) / h + '%'
      fix.title = shadow ? '云心被遮挡' : selected.source.name
      fix.dataset.pixel = [x, y].map((n) => n.toFixed(6)).join(' ')
    })
    const separationPx = Math.hypot(at[0].x - at[1].x, at[0].y - at[1].y)
    const msg =
      m.gap === 0
        ? '两处方向重合。'
        : separationPx < 0.0001
          ? '圆标偏移不足 0.0001 像素。'
          : separationPx < 1
            ? '圆标实际偏移约 ' + separationPx.toPrecision(2) + ' 像素。'
            : '圆标实际偏移约 ' + separationPx.toFixed(1) + ' 像素。'
    el('[data-cf-motion]').textContent = msg
    dialog.dataset.painted = '1'
  }
  function render() {
    delete dialog.dataset.painted
    dialog.dataset.side = near ? 'near' : 'far'
    dialog.dataset.target = target
    el('[data-cf-route]').textContent = pathLabel(pass)
    el('[data-cf=near]').setAttribute('aria-pressed', String(near))
    el('[data-cf=far]').setAttribute('aria-pressed', String(!near))
    el('main').innerHTML = photos(s, pass, near)
    schedule()
  }
  function change(to) {
    target = to
    pass = transit(id, way, origin, target, index)
    el('select').value = String(target)
    render()
  }
  function close() {
    if (!alive) return
    alive = false
    cancelAnimationFrame(pending)
    size.disconnect()
    engine?.close()
    dialog.close()
    dialog.remove()
    window.removeEventListener('keydown', key, true)
    setTarget(target)
  }
  function mark() {
    labels = !labels
    dialog.classList.toggle('cf-clear', !labels)
    el('[data-cf=label]').setAttribute('aria-pressed', String(labels))
  }
  function key(ev) {
    if (!alive) return
    ev.stopPropagation()
    if (ev.key === 'Escape' || ev.key === '/') {
      ev.preventDefault()
      return close()
    }
    if (ev.target.matches('select')) return
    if (ev.key.toLowerCase() === 'h') return mark()
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      near = ev.key === 'ArrowLeft'
      render()
    }
  }
  dialog.onclick = (e) => {
    const op = e.target.closest('button')?.dataset.cf
    if (op === 'close') close()
    if (op === 'label') mark()
    if (op === 'near' || op === 'far') {
      near = op === 'near'
      render()
    }
  }
  dialog.oncancel = (ev) => {
    ev.preventDefault()
    close()
  }
  el('select').onchange = (e) => change(+e.target.value)
  window.addEventListener('keydown', key, true)
  dialog.showModal()
  const size = new ResizeObserver(schedule)
  size.observe(dialog)
  try {
    engine = optics(view, schedule)
  } catch {
    dialog.dataset.outline = 'true'
  }
  render()
  return { close }
}
