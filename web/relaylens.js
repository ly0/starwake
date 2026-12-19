// The observer may be the ship or a chart beacon. Only archived architecture is
// reconstructed, never player positions or a live feed of a distant sector.
import { angle, fieldAt, standardCone } from './parallax.js'
import { dimensionsAt, horizon, sightline, limbPath } from './baseline.js'
import { atFacility } from './surveycraft.js'
import { stars, portList } from './galaxy.js'
import { leg } from './astrometry.js'
import { formatLength } from './lightyear.js'
import { icon } from './icons.js'

export function visibleStation(field, q, catalog) {
  const a = stars[field.id]
  const best = (list) =>
    list
      .filter((i) => i !== q.way && i !== field.way)
      .sort((x, y) => leg(a.id, field.way, x).au - leg(a.id, field.way, y).au)
      .find((i) => {
        const f = fieldAt(a.id, i),
          p = f.byKey.get(q.key)
        if (!p || p.shadow?.full) return false
        const m = sightline(f, p, catalog)
        return m && !m.dark && !m.masks.length
      })
  const waypoint = best([...portList(a.id), ...a.gates])
  return waypoint ?? best(a.ways.map((_, i) => i))
}
function numeric(n, digits = 1) {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits })
}
export function pixelSpan(n) {
  if (n >= 0.01) return numeric(n, n > 100 ? 0 : 2) + ' px'
  const p = Math.floor(Math.log10(n))
  return (
    numeric(n * 10 ** -p, 2) +
    ' × 10' +
    String(p)
      .split('')
      .map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]))
      .join('') +
    ' px'
  )
}
export function plateInfo(site, alternative) {
  if (!site) return ''
  const type = site.m.gate ? '门体' : '站体'
  const width = angle(site.width),
    height = angle(site.height)
  const hide = site.dark
  const button = hide
    ? alternative
      ? `<button data-opt="elsewhere" title="以另一处航点为视点，仅移动观测镜">${icon('optical', 15)}<span>从${alternative}看</span></button>`
      : ''
    : `<button data-opt="resolve" title="按星表位置与方位重建${type} [B]">${icon('optical', 15)}<span>放大${type}</span><kbd>B</kbd></button>`
  return `<section class="ob-instrument">
 <strong>${site.m.design}<small>${hide ? '遮挡' : '星表模拟'}</small></strong>
 <dl><div><dt>角宽</dt><dd data-res-width>${width}</dd></div>
 <div><dt>角高</dt><dd data-res-height>${height}</dd></div>
 <div><dt>标准视场下</dt><dd data-res-base></dd></div>
 <div><dt>当前视场下</dt><dd data-res-now></dd></div></dl>
 ${button}
 <p>${hide ? '视线被' + hide.name + '挡住。可切换观测点，不会移动舰船。' : '角宽和角高取安装后的外壳。菱标为导航信标，大小固定。按图纸重建，不显示当地交通。'} 标准视场为 60°，像素取显示区短边计算。</p>
 </section>`
}

function sizeAt(site, view) {
  // Angular extent when pointing directly at the facility. The baseline
  // does not change when the user pans away or moves the software camera.
  const short = Math.min(view.width, view.height)
  const diameter = Math.max(2 * Math.tan(site.width / 2), 2 * Math.tan(site.height / 2))
  const normal = (diameter * short) / (2 * Math.tan(standardCone * 0.5))
  return { normal, current: diameter * view.focal }
}
export function resolvedStatus(root, site, view, labels, near, busy, drawn, alternative) {
  const bar = root.querySelector('.ob-acquire')
  const button = bar.querySelector('button')
  bar.hidden = !site || !labels
  if (!site) return
  const { normal, current } = sizeAt(site, view)
  const assign = (n, str) => {
    if (n && n.textContent !== str) n.textContent = str
  }
  const box = root.querySelector('.ob-instrument')
  assign(box.querySelector('[data-res-base]'), pixelSpan(normal))
  assign(box.querySelector('[data-res-now]'), pixelSpan(current))
  const type = site.m.gate ? '门体' : '站体'
  const action = near ? '原取景' : site.dark ? '更换视点' : '放大' + type
  const status = site.dark
    ? '遮挡 · ' + site.dark.name
    : drawn === 'hull'
      ? '外壳轮廓'
      : drawn === 'model'
        ? '星表重建'
        : current < 1
          ? '目标不足 1 px'
          : busy
            ? '调焦中'
            : drawn === 'out'
              ? '目标在视场外'
              : '星表测算'
  const quality =
    current >= 1 ? formatLength((view.width * site.km) / view.focal) + ' 宽' : pixelSpan(current)
  button.dataset.opt = site.dark && !near ? 'elsewhere' : 'resolve'
  button.hidden = !!site.dark && !near && !alternative
  button.title = site.dark && !near ? '换至视线畅通的航点，不移动本舰' : '星表重建 · 切换取景 [B]'
  assign(button.querySelector('span'), action)
  assign(box.querySelector('[data-opt=resolve] span'), action)
  assign(bar.querySelector('small'), status)
  assign(bar.querySelector('b'), site.dark ? '' : quality)
  bar.classList.toggle('ob-closeup', near)
  bar.classList.toggle('ob-blind', !!site.dark)
  Object.assign(bar.dataset, {
    stage: drawn,
    focus: busy ? 'moving' : near ? 'close' : 'normal',
    pixels: String(current),
    angle: String(view.cone),
  })
}
// Clip only the facility. On systems without WebGL the foreground sky
// has already been drawn into the same 2D canvas and must survive.
export function clipForeground(ctx, site, view, dpr) {
  for (const disc of site.masks) {
    const path = limbPath(site, disc, view, dpr)
    ctx.beginPath()
    for (const p of path) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.clip()
  }
}
function shape(ctx, site, view) {
  const points = horizon(site, view)
  ctx.save()
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fillStyle = '#224454c2'
  ctx.strokeStyle = '#a5dded'
  ctx.lineWidth = 1
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
function reticle(ctx, site, bounds, view, labels) {
  if (!labels) return
  const { x, y, k } = bounds.image
  const span = Math.max(bounds.width, bounds.height)
  const compact = view.width < 660 || view.height < 390
  const half = Math.min(view.width, view.height)
  const r = Math.max(19, half * 0.047)
  ctx.save()
  if (span < 54 && span > 0.003 && view.cone < 1e-4) {
    ctx.strokeStyle = '#6bacbd6e'
    ctx.setLineDash([4, 6])
    ctx.beginPath()
    ctx.arc(x, y, r * 2.05, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textAlign = 'center'
    ctx.fillStyle = '#9ecde4'
    ctx.font = '12px "PingFang SC",sans-serif'
    ctx.fillText('横向视场　' + formatLength(view.width / k), x, y + r * 2.05 + 25)
  }
  if (span > 54 && span < half * 0.9) {
    const pad = compact ? 9 : 17
    ctx.strokeStyle = '#7bcedd99'
    const { left, right, top, bottom } = bounds
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = (a < 0 ? left : right) + a * pad
        const y = (b < 0 ? top : bottom) + b * pad
        ctx.beginPath()
        ctx.moveTo(x - a * 12, y)
        ctx.lineTo(x, y)
        ctx.lineTo(x, y - b * 12)
        ctx.stroke()
      }
    if (!compact && right + pad + 100 < view.width && bottom + pad + 16 < view.height - 35) {
      ctx.textAlign = 'left'
      ctx.font = '12px "PingFang SC",sans-serif'
      ctx.fillStyle = '#c7e3e6'
      ctx.fillText(site.m.design, right + pad + 8, bottom + pad + 5)
    }
  }
  ctx.restore()
}
export function drawSite(ctx, site, view, catalog, dpr, labels, fallback, redraw) {
  if (!site) return ''
  if (site.dark) return 'blocked'
  const bounds = dimensionsAt(site, view)
  if (
    !bounds ||
    bounds.left > view.width ||
    bounds.right < 0 ||
    bounds.top > view.height ||
    bounds.bottom < 0
  )
    return 'out'
  const span = Math.max(bounds.width, bounds.height)
  let mode = 'marker'
  if (span >= 1) {
    ctx.save()
    if (site.masks.length) clipForeground(ctx, site, view, dpr)
    const art = !fallback && atFacility(ctx, site.m.spot, bounds.image, catalog, 0, redraw)
    if (!art?.real) {
      shape(ctx, site, view)
      mode = 'hull'
    } else mode = 'model'
    ctx.restore()
  }
  reticle(ctx, site, bounds, view, labels)
  return mode
}

// Cache a miniature of the actual celestial image during the same frame
// that produced it. Neither WebGL context requires preserveDrawingBuffer.
export function contextPlate(element) {
  const canvas = element.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  let data
  const span = 174,
    h = 127
  const clear = () => {
    data = null
    element.hidden = true
  }
  function capture(site, view, source) {
    // A field without the selected bearing is no help as a locator.
    const p = view.project(site.n)
    if (
      !p ||
      p.x < 0 ||
      p.x > view.width ||
      p.y < 0 ||
      p.y > view.height ||
      view.cone < site.fit.cone * 3
    )
      return
    const factor = Math.min(span / view.width, h / view.height)
    const width = view.width * factor,
      height = view.height * factor
    const x = (span - width) / 2,
      y = (h - height) / 2
    const u = x + factor * p.x,
      v = y + factor * p.y
    canvas.width = span * 2
    canvas.height = h * 2
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.fillStyle = '#030710'
    ctx.fillRect(0, 0, span, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, x, y, width, height)
    // Same beacon, greatly enlarged here to remain clickable.
    ctx.strokeStyle = '#eac582'
    ctx.shadowBlur = 4
    ctx.shadowColor = '#000'
    ctx.lineWidth = 1.12
    ctx.beginPath()
    ctx.arc(u, v, 4, 0, Math.PI * 2)
    ctx.stroke()
    for (const k of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(u + k * 7, v)
      ctx.lineTo(u + k * 12, v)
      ctx.moveTo(u, v + k * 7)
      ctx.lineTo(u, v + k * 12)
      ctx.stroke()
    }
    ctx.shadowBlur = 0
    data = { site, view }
    element.querySelector('b').textContent = angle(view.cone)
  }
  const update = (site, view, labels, active) => {
    element.hidden =
      !active || !labels || !site || !data || data.site !== site || data.view.cone < view.cone * 3
  }
  return { clear, capture, update }
}
