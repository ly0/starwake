import { item, num, esc, dots } from './chartkit.js'
import { metres } from './dropdata.js'

import { rippleUnit, ripples } from './rippledata.js'
export { rippleUnit, ripples }
const pos = (e) => [e.x, e.y, e.z || 0]
const plus = (a, b) => a.map((v, i) => v + b[i])
const diff = (a, b) => a.map((v, i) => v - b[i])
const km = (a, b) => Math.hypot(...diff(a, b))
const rim = (e) => (e?.rimM || 0) * 0.001
const xyz = (q) => q.map((n) => n.toFixed(2)).join('  /  ')
const seconds = (n) => dots(n * 0.001, 1) + ' s'
const format = (n) => dots(n, 2) + ' km'
const shots = (s) => s.scene?.hazards || []
const selfShot = (s, v, r) =>
  shots(s).find((h) => h.shape === 'ripple' && h.weapon === r.mount && h.sender === v.host)
function visible(v, src) {
  return (v.contacts || []).map((c) => [c, src.get(c.id)]).filter(([, e]) => e && e.kind !== 'bomb')
}
export function rippleText(s, v, r, src, t) {
  const a = item(s, r.mount),
    k = a.stats,
    warm = selfShot(s, v, r)
  const ref = t && src.get(t.id),
    tip = ref && pos(ref)
  const title = warm ? '蓄能 · ' + seconds(warm.fuseMS) : '中槽　·　标定空域'
  const head = warm ? '已固定的投射坐标' : ref ? '以 ' + esc(ref.name) + ' 为参考' : '可指定任意空域'
  const mark = warm ? warm.to.map((n) => n / 1e6) : tip
  const base = src.get(v.host)
  const slot = mark && base ? xyz(diff(mark, pos(base))) + ' km' : '进入标定台选择落点'
  const left = warm ? warm.fuseMS : k.warningMS
  return `<section class="rip-card" style="--rip:${ripples[a.id][1]}"><div class="bp-mount"><img src="/art/mill/${a.art}.webp" alt=""><div><small>${title}</small><strong>${ripples[a.id][0]}</strong><small>${esc(r.block) || (r.next ? '再次可用　' + seconds(r.next) : '无需锁定　·　单次投射')}</small></div></div>
 <p class="rip-title">${head}<small>${slot}</small></p>
 <svg class="rip-window" viewBox="0 0 254 64" aria-label="从标定到释放用时二十秒"><path d="M9 25H245" stroke="#bde4f34a" stroke-width="3"/><path d="M9 25H${9 + 236 * (1 - left / k.warningMS)}" stroke="currentColor" stroke-width="4"/>
 ${[0, 5, 10, 15, 20].map((n, i) => `<path d="M${9 + 59 * i} 17v16" stroke="#bfe1ee80"/><text x="${9 + 59 * i}" y="50" text-anchor="middle" fill="#bfd2e7" font-size="11">${n}</text>`).join('')}<circle cx="${9 + 236 * (1 - left / k.warningMS)}" cy="25" r="4" fill="currentColor"/></svg>
 <div class="bp-facts">${[
   ['预警', seconds(k.warningMS)],
   ['半径', metres(k.radiusM)],
   ['射程', metres(k.reach)],
   ['周期', seconds(r.delay)],
   ['每轮', num(r.cost) + ' GJ'],
   ['持续', k.effectMS ? seconds(k.effectMS) : '单次'],
 ]
   .map(([key, value]) => `<div><span>${key}</span><b>${value}</b></div>`)
   .join('')}</div>
 <div class="bp-explain">${ripples[a.id][2]}</div>
 <div class="bp-explain">${a.id === 5364 ? '只限零安和虫洞空域。' : '低安、零安和虫洞可上线。'}友舰也可能受影响。</div></section>`
}
export function rippleActions(s, v, r, reason, control) {
  const h = selfShot(s, v, r)
  const note = h
    ? '距放电 ' + seconds(h.fuseMS)
    : r.next
      ? '再次可用 · ' + seconds(r.next)
      : reason || '无需锁定 · 选择固定落点'
  return `<div class="bp-permit"><i class="${h ? 'armed' : reason ? 'hold' : 'free'}"></i><span>${esc(note)}</span></div>${control('once', '标定空域', reason, 'bp-shot')}${control('cease', '停止连射', v.racks.some((x) => x.target) ? '' : '无连续任务')}`
}

// A point is frozen in the local XY plane plus altitude. The two views
// share one world vector. Neither the camera nor a moving reference can
// change that vector after it has been set.
export function ripplePlot(dialog, s, v, r, src, t, packet, control) {
  const base = src.get(v.host)
  if (!base) return null
  const a = item(s, r.mount),
    k = a.stats,
    origin = pos(base),
    max = k.reach / 1000 + rim(base)
  const reference = src.get(t?.id),
    initial = reference ? diff(pos(reference), origin) : [0, rim(base) + 28, 0]
  const point = Array.from(initial),
    radius = k.radiusM / 1000
  const tint = ripples[a.id][1]
  let zoom = false,
    center = [0, 0, 0],
    held = null
  const unit = (n) =>
    Number.isFinite(n) ? Math.round(Math.max(-1e6, Math.min(1e6, n)) * 1000) / 1000 : 0
  let tracks = visible(v, src),
    updated = 0
  dialog.classList.add('ripple-fix')
  dialog.style.setProperty('--rip', tint)
  dialog.innerHTML = `<section class="rip-head"><img src="/art/mill/${a.art}.webp" alt=""><header><small>涟波投射器　 /　 固定坐标</small><h3 id="relief-title">${ripples[a.id][0]}　<span>半径 ${metres(k.radiusM)}</span></h3></header>${control('cancel', '取消')}</section>
 <article class="rip-layout">
 <section class="rip-sky">
 <header>舰港平面　·　X / Y <button type="button" data-zoom>放大</button></header>
 <svg viewBox="-159 -142 318 284" data-plane="1" aria-label="点选水平落点"></svg>
 <header>侧视高度　·　X / Z</header>
 <svg viewBox="-159 -65 318 130" data-plane="2" aria-label="点选投射高度"></svg>
 </section>
 <section class="rip-controls">
 <header>相对建筑中心　·　km</header>
 <article class="rip-axes">${['X', 'Y', 'Z'].map((axis, i) => `<label>${axis}<input aria-label="${axis} 坐标" type="number" step="0.001" data-coordinate="${i}" min="${-max}" max="${max}"></label>`).join('')}</article>
 <button data-home type="button">${reference ? '重取 ' + esc(reference.name) + ' 的坐标' : '复位至港口前方'}</button>
 <p class="rip-info">点选上图定平面，下图定高度。也可直接输入坐标。以舰船为参考时，仅取当前坐标。</p>
 <header>预计波及　<span data-risk></span></header>
 <ol data-risks></ol>
 <footer data-warning></footer>
 </section>
 </article>
 <section class="rip-proceed"><span>${num(r.cost)} GJ　·　${seconds(r.delay)} 周期<br>预警 ${k.warningMS / 1000} 秒后放电</span>${control('authorize', '确认投射', '', 'bp-danger')}</section>`
  const inputs = [...dialog.querySelectorAll('[data-coordinate]')]
  const plots = [...dialog.querySelectorAll('svg[data-plane]')]
  const accept = dialog.querySelector('[data-bp="authorize"]')
  const scope = () => (zoom ? radius * 3.5 : max)
  const scale = (plane) => (plane === 1 ? 130 : 54) / scope()
  const paint = () => {
    const target = plus(origin, point)
    updated = performance.now()
    const risk = tracks.filter(([, e]) => km(pos(e), target) <= radius + (a.id === 5364 ? 0 : rim(e)))
    const valid = inputs.every(
      (input) =>
        input.value !== '' && Number.isFinite(input.valueAsNumber) && !input.validity.stepMismatch,
    )
    const range = Math.max(0, km(point, [0, 0, 0]) - rim(base))
    const inside = valid && range <= k.reach * 0.001 + 1e-9
    accept.disabled = !inside
    const message = dialog.querySelector('[data-warning]')
    message.classList.toggle('rip-invalid', !inside)
    message.textContent = !valid
      ? '坐标单位为千米，可填至小数点后三位'
      : !inside
        ? '超出投射范围 · ' + format(range)
        : '距外缘 ' + format(range) + '。放电时重算覆盖，友舰与隐形舰可能进入。'
    dialog.querySelector('[data-risk]').textContent = risk.length + ' 个可见目标'
    dialog.querySelector('[data-risks]').innerHTML =
      risk
        .map(
          ([c, e]) =>
            `<li><span>${esc(e.name)}</span><b>${c.reason && a.id !== 5364 ? '受保护' : format(km(pos(e), target))}</b></li>`,
        )
        .join('') || '<li>当前无可见目标</li>'
    for (const svg of plots) {
      const n = +svg.dataset.plane,
        p = scale(n),
        x = (point[0] - center[0]) * p,
        y = -(point[n] - center[n]) * p
      const [wide, tall] = [148, n === 1 ? 133 : 56]
      const extent = Math.hypot(point[0], point[n])
      const cx = -center[0] * p,
        cy = center[n] * p
      const steps = scope() > 180 ? 100 : scope() > 80 ? 50 : 10
      let rings = ''
      for (let d = steps; d < scope(); d += steps)
        rings += `<circle r="${d * p}" stroke="#83d0ef33"/><text x="5" y="${4 - d * p}" fill="#85a5c7" font-size="8">${d}</text>`
      const actors = tracks
        .map(([c, e]) => {
          const d = diff(pos(e), origin),
            u = (d[0] - center[0]) * p,
            h = -(d[n] - center[n]) * p
          const hit = risk.some(([row]) => row.id === c.id)
          const colour = hit
            ? tint
            : e.id === reference?.id
              ? '#f3fafe'
              : c.reason
                ? '#7293a6'
                : '#aacbdd'
          return `<path transform="translate(${u} ${h})" d="M-2 0 0 -2 2 0 0 2Z" stroke="${colour}" fill="${colour}"/>`
        })
        .join('')
      svg.innerHTML = `<g fill="none">
    <path d="M-${wide} 0H${wide}M0 -${tall}V${tall}" stroke="#5584a66e" stroke-dasharray="1 3"/>
    ${rings}<g transform="translate(${cx} ${cy})"><circle r="${p * max}" stroke="#89c0d59c"/>
    <circle r="${p * rim(base)}" stroke="#6388a1" fill="#6586a44a"/></g>${actors}
    <path d="M${cx} ${cy}L${x} ${y}" stroke="${tint}" opacity=".69" stroke-dasharray="4 2"/>
    <g transform="translate(${x} ${y})" stroke="${inside ? tint : '#ff755a'}">
     <circle r="${p * radius}" fill="${tint}" fill-opacity=".23"/>
     <path d="M-15 0h10m10 0h10M0 -15v10m0 10v10" stroke-width="1.1"/>
    </g>
    <text x="${-wide}" y="${tall - 1}" font-size="9" fill="#a3c2d6">${format(extent)} 投影</text>
    <text x="${wide - 1}" y="${tall - 1}" text-anchor="end" font-size="9" fill="#a3c2d6">± ${format(scope())}</text>
   </g>`
    }
  }
  const sync = () => {
    inputs.forEach((u, i) => {
      u.value = unit(point[i]).toFixed(3)
      point[i] = +u.value
    })
    paint()
  }
  for (const [i, u] of inputs.entries())
    u.oninput = () => {
      point[i] = unit(u.valueAsNumber)
      if (zoom && Number.isFinite(point[i]) && Math.abs(point[i] - center[i]) > scope() * 0.9)
        center = point.slice()
      paint()
    }
  for (const svg of plots) {
    const move = (e) => {
      if (held !== e.pointerId) return
      const n = +svg.dataset.plane,
        p = scale(n)
      const mouse = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse())
      point[0] = center[0] + mouse.x / p
      point[n] = center[n] - mouse.y / p
      sync()
    }
    svg.onpointerdown = (e) => {
      if (e.button !== 0) return
      svg.setPointerCapture(e.pointerId)
      held = e.pointerId
      move(e)
    }
    svg.onpointermove = move
    svg.onlostpointercapture = () => {
      held = null
    }
  }
  const home = dialog.querySelector('[data-home]')
  home.onclick = () => {
    const e = src.get(t?.id)
    if (reference && !e) {
      home.disabled = true
      home.textContent = '参考目标已离场'
      return
    }
    const fixed = e ? diff(pos(e), origin) : initial
    for (let i = 0; i < 3; i++) point[i] = fixed[i]
    if (zoom) center = point.slice()
    sync()
  }
  const zoomButton = dialog.querySelector('[data-zoom]')
  zoomButton.onclick = () => {
    zoom = !zoom
    center = zoom ? point.slice() : [0, 0, 0]
    zoomButton.textContent = zoom ? '全距' : '放大'
    paint()
  }
  sync()
  return {
    rev: v.sequence,
    slot: r.slot,
    mount: r.mount,
    refresh(live) {
      if (performance.now() - updated < 220) return
      tracks = visible(live, src)
      paint()
    },
    confirm() {
      if (accept.disabled) return null
      const [x, y, z] = plus(origin, point)
      return { ...packet, x, y, z, pulse: 1, mode: 'ripple' }
    },
  }
}
