// A non-commanding reconstruction. The only way to create or redeem a
// measurement is the normal server-authorised plate office.
import { icon, escapeHTML as esc, num } from './icons.js'
import { stars, ribbon } from './galaxy.js'
import { KM_LY, KM_AU, separation, orbitOf } from './astrometry.js'
import { fieldAt, angle } from './parallax.js'
import { primary } from './neighbours.js'
import { chooseSurvey, masterTable } from './sightplan.js'
import { rewardPreview } from './triangulation.js'
import {
  lensTargets,
  fromObserver,
  probe,
  sectionPath,
  chooseProbe,
  horizonRadius,
  shadeRadius,
} from './rayprobe.js'
import { gMin, gMax, lineProfile, plotProfile } from './discprofile.js'
import { diskView, opticsBox } from './discviewer.js'
const pi = Math.PI
const deg = 180 / pi
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const angular = (v) => (v > 0.00001 ? '+' : '') + (v * deg).toFixed(2) + '°'
const lightLabel = (id) => ['可见光', '频移', '回返像'][id]
const preset = { blue: '左缘', red: '右缘', return: '回返像', shadow: '阴影' }
const keyButton = (action, text, symbol = '', attr = '') =>
  `<button type="button" data-bh="${action}" ${attr}>${symbol ? icon(symbol, 16) : ''}<span>${text}</span></button>`
const cell = (name, k) => `<div><dt>${name}</dt><dd data-bh-read="${k}">—</dd></div>`
function template() {
  return `<header class="bh-bar">
  <div>${icon('lensHole', 22)}<h2>黑洞观测</h2></div>
  <button type="button" data-bh="list" aria-haspopup="true" aria-expanded="false" title="在星图中选择黑洞"><b></b><small></small>${icon('down', 14)}</button>
  <div class="bh-bar-actions">
   ${keyButton('guide', '读图', 'info', 'aria-pressed="false" title="光路和频移读图说明"')}
   ${keyButton('clean', '净景', 'focus', 'aria-pressed="false" title="收起仪表 [H]" aria-label="收起或显示仪表"')}
   <button type="button" data-bh="close" aria-label="关闭黑洞观测" title="退出 [Esc]">${icon('close', 17)}</button>
  </div>
 </header>
 <div class="bh-picker" hidden>
  <label>${icon('scan', 16)}<input type="search" placeholder="搜索星系、星座或编号" aria-label="筛选黑洞星系" autocomplete="off" spellcheck="false" maxlength="45"/></label>
  <div class="bh-cap"><span>黑洞星系</span><span class="bh-total"></span></div>
  <div class="bh-catalog"></div>
 </div>
 <main>
  <section class="bh-glass" aria-label="由本舰位置重建的黑洞影像">
   <div class="bh-film">
    <canvas class="bh-picture" aria-label="黑洞与吸积盘透镜重建" tabindex="0"></canvas>
    <div class="bh-target">
     <strong></strong><span></span>
    </div>
    <div role="group" class="bh-colour" aria-label="观测通道">${[0, 1, 2].map((k) => keyButton('channel', lightLabel(k), '', 'data-band="' + k + '"')).join('')}</div>
    <div class="bh-spectrum" hidden></div>
    <div class="bh-pin" aria-hidden="true"><div></div><span></span></div>
    <div class="bh-ticks" aria-hidden="true"></div>
    <div class="bh-az"><i></i><span>北</span></div>
    <div class="bh-scale"><span>50 km</span><i></i></div>
    <div class="bh-zoom">
      ${keyButton('minus', '−', '', 'aria-label="缩小"')}
      <button type="button" data-bh="zoom" aria-label="还原倍率"></button>
      ${keyButton('plus', '+', '', 'aria-label="放大"')}
    </div>
   </div>
   <div class="bh-dials">
    <label class="bh-inc"><span>盘面仰角</span>${icon('location', 15)}<input id="bh-lat" type="range" min="-90" max="90" step=".1" aria-label="模拟盘面仰角"/><output></output></label>
    ${keyButton('reset', '本舰视角', 'locate', 'title="恢复当前星位和仰角"')}
    <label class="bh-light"><span>亮度</span>${icon('flare', 15)}<input id="bh-light" type="range" min=".46" max="1.64" step=".02" value="1" aria-label="显示亮度"/></label>
    ${keyButton('pause', '暂停', 'pause', 'aria-label="暂停吸积盘流动" aria-pressed="false"')}
   </div>
  </section>
  <aside class="bh-science">
   <section class="bh-probe">
    <div class="bh-cap"><span>光线取样</span><strong></strong></div>
    <div class="bh-chips">${Object.entries(preset)
      .map(([k, v]) => keyButton('spot', v, '', 'data-spot="' + k + '"'))
      .join('')}</div>
    <canvas class="bh-ray" role="img" aria-label="视线在光路平面内的弯曲轨迹"></canvas>
    <dl>${cell('冲量参数', 'impact')}${cell('偏折角', 'turn')}${cell('发光半径', 'source')}${cell('频率比', 'ratio')}</dl>
    <p class="bh-second"></p>
    <div class="bh-line">
      <div><span>${icon('scan', 13)}模拟谱线</span><output aria-label="五百纳米发射线的接收波长"></output></div>
      <canvas class="bh-wave" tabindex="0" role="slider" aria-label="按频率比在盘面上找光源" aria-valuemin="0.4" aria-valuemax="1.5" aria-valuenow="1"></canvas>
    </div>
   </section>
   <section class="bh-cal">
    <div class="bh-cap"><span>星表尺度</span><small></small></div>
    <dl>${cell('观测距离', 'range')}${cell('阴影视直径', 'cone')}</dl>
   </section>
   <section class="bh-program">
    <div class="bh-cap"><span>双点测距</span><small></small></div>
    <p></p>
    ${keyButton('measure', '选择测点', 'siphon')}
    ${keyButton('route', '星图定位', 'map')}
   </section>
  </aside>
 </main>
 <section class="bh-guide" hidden>
  <div class="bh-cap"><span>读图说明</span>${keyButton('guide', '返回')}</div>
  <h3>点选吸积盘上的一束光</h3>
  <p>从观测者沿光线反向追踪。示意图右侧是本舰方向，中心实心圆是事件视界，虚线圆是光子球。彩色圆点标出光线与发光盘相交的位置。半径由黑洞中心量起。</p>
  <p>冲量参数表示远处入射直线与中心的距离。图中标尺量的是这个距离。阴影半径为 50 km，事件视界半径约 ${horizonRadius.toFixed(2)} km。落入阴影的视线也可能先穿过前景发光盘。</p>
  <h3>从光线判断盘面运动</h3>
  <p>频率比为接收到的频率除以发射频率。大于 1 时偏蓝，小于 1 时偏红，包含轨道运动和引力的共同影响。「回返像」提亮绕过黑洞后才相交的盘面。</p>
  <h3>沿谱线找光源</h3>
  <p>假设整张发光盘只发出波长 500 nm 的光。横轴是频率比，纵轴是该频段的相对强度。点按曲线或聚焦后用方向键，可以在图上找一处对应的光源。「回返像」通道只统计回返光。</p>
  <p>谱线按透明薄盘单独估算，以当前最高峰为基准。波长读数对应取样点。实际影像还包含遮挡、气体纹理和艺术化的颜色。</p>
  <h3>从两处读数</h3>
  <p>「镜中星位」沿用打开观测镜时的航点和视线。点「本舰视角」可切回实时位置。下方测距和星图定位从本舰所在星系出发。</p>
  <p>选择直连或同星座的黑洞，前往双点测距台。分别在空间站和星门附近停船读数，待两次记录齐备后返港结算。这里的视角、光路和色彩只用于推演，不会移动舰船或生成测距记录。</p>
  <p>采用非旋转黑洞与薄盘模型，按远处观测者求解。气体色彩和流速经过视觉调整。拖动滑条能改变模拟视角。按 H 进入净景，按 Esc 返回。</p>
 </section>`
}

function rayPlot(canvas, q) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (w <= 0 || h <= 0) return
  const k = Math.min(2, devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
    canvas.width = Math.round(w * k)
    canvas.height = Math.round(h * k)
  }
  const c = canvas.getContext('2d')
  c.setTransform(k, 0, 0, k, 0, 0)
  c.clearRect(0, 0, w, h)
  const scale = Math.min((h * 0.43) / Math.max(6, q.b * 2.9), w / 15)
  const x0 = w * 0.5,
    y0 = h * 0.53
  const at = ([x, y]) => [x0 + x * scale, y0 - y * scale]
  const stroke = (a, b, color, width = 1) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(...a)
    c.lineTo(...b)
    c.stroke()
  }
  const circle = (x, y, r, color, fill = false) => {
    c.beginPath()
    c.arc(x, y, r, 0, pi * 2)
    if (fill) {
      c.fillStyle = color
      c.fill()
    } else {
      c.strokeStyle = color
      c.stroke()
    }
  }
  c.setLineDash([])
  for (let i = -1; i < 2; i++) {
    stroke([0, y0 + i * scale * 4], [w, y0 + i * scale * 4], '#84abc417')
    stroke([x0 + i * scale * 4, 0], [x0 + i * scale * 4, h], '#84abc417')
  }
  const arm = [Math.cos(q.phase), Math.sin(q.phase)]
  for (const s of [-1, 1]) {
    const point = (t) => at(arm.map((a) => s * a * t))
    stroke(point(3), point(1 / 0.045), '#f8a35666', 3)
    stroke(point(3), point(1 / 0.045), '#f8b069cc')
  }
  c.setLineDash([3, 3])
  circle(x0, y0, 1.5 * scale, '#679bb88e')
  c.setLineDash([])
  const pts = sectionPath(q.b)
  c.beginPath()
  c.moveTo(...at(pts[0]))
  for (const p of pts) c.lineTo(...at(p))
  c.lineWidth = 1.45
  c.strokeStyle = '#90eeff'
  c.stroke()
  const y = y0 - ((q.b * shadeRadius) / horizonRadius) * scale
  c.fillStyle = '#90eeff'
  c.beginPath()
  c.moveTo(w - 26, y)
  c.lineTo(w - 19, y - 3)
  c.lineTo(w - 19, y + 3)
  c.fill()
  circle(x0, y0, scale, '#000', true)
  circle(x0, y0, scale, '#bd8766')
  for (const e of q.images) {
    const p = at([Math.cos(e.phase) / e.u, Math.sin(e.phase) / e.u])
    circle(...p, 4, '#07111c', true)
    circle(...p, 2.8, e.order ? '#75e7f6' : '#ffc785', true)
  }
  c.fillStyle = '#8eafbc'
  c.font = '10px system-ui, sans-serif'
  c.textAlign = 'left'
  c.fillText('光路剖面', 8, h - 7)
  c.textAlign = 'right'
  c.fillText('← 观测端', w - 8, h - 7)
}

// All control actions stay local. Jump and measurement orders remain in
// the route planner and the plate office, with their usual checks.
export function lensDesk(s, { panel, audio }) {
  const root = document.querySelector('#lens-desk')
  const el = (sel) => root.querySelector(sel)
  const control = (id) => el('[data-bh="' + id + '"]')
  const word = (sel, v) => {
    const item = el(sel)
    if (item.textContent !== v) item.textContent = v
  }
  const value = (k, v) => word('[data-bh-read="' + k + '"]', v)
  const label = (id, v) => word('[data-bh="' + id + '"] span', v)
  const active = () => root.open
  const prefs = matchMedia('(prefers-reduced-motion: reduce)')
  const o = { id: -1, mode: 0, light: 1, latitude: 0, longitude: 0 }
  let wave,
    profile,
    lastProfile = '',
    waveOrder = null
  let aperture = null
  let lastSystem = -1,
    targets = [],
    target = null
  let observer = null,
    picture,
    ray,
    view,
    film,
    box,
    probeAt,
    q,
    source,
    reading
  let physical = true,
    zoom = 1,
    spot = 'blue',
    paused = false,
    clean = false,
    drag = null
  let nextFrame = 0,
    lastPaint = 0,
    clock = 0,
    dirty = true
  function moving() {
    return view?.moving && !paused && !document.hidden
  }
  function animate(now) {
    nextFrame = 0
    if (!active() || !box || document.hidden) return
    const dt = now - lastPaint
    if (dirty || (moving() && dt >= 1000 / (s.saver ? 10 : 24) - 0.5)) {
      if (moving() && lastPaint) clock += clamp(dt, 0, 250) / 1000
      lastPaint = now
      dirty = false
      const k = Math.min(s.saver ? 1 : 2, devicePixelRatio || 1, Math.sqrt(2850000 / (box.w * box.h)))
      view.paint(o, box, clock, k)
    }
    if (moving()) schedule()
  }
  function schedule() {
    if (!nextFrame && active() && !document.hidden) nextFrame = requestAnimationFrame(animate)
  }
  function invalidate() {
    dirty = true
    schedule()
  }
  function paintPin() {
    if (!q || !box) return
    const { w, h, radius } = box,
      [x, y] = box.screen(q.x, q.y)
    const pin = el('.bh-pin')
    pin.hidden = x < 8 || y < 8 || x > w - 8 || y > h - 8
    pin.style.left = x + 'px'
    pin.style.top = y + 'px'
    pin.classList.toggle('bh-back', x > w - 110)
    pin.classList.toggle('bh-below', y < 56)
    const image = selected()
    const detail = image
      ? (image.order ? '回返' : '直达') + ' · ' + image.g.toFixed(3)
      : q.captured
        ? '落入视界'
        : '背景光'
    word('.bh-pin span', detail)
    const bar = el('.bh-scale')
    const unit = radius > 146 ? 0.5 : radius < 35 ? 2 : 1
    bar.style.width = unit * radius + 'px'
    word('.bh-scale span', unit * shadeRadius + ' km')
  }
  function selected() {
    const second = q.images.find((e) => e.order)
    return ((o.mode === 2 || spot === 'return' || waveOrder > 0) && second) || q.images[0]
  }
  function profileAt(image) {
    const key = o.latitude.toFixed(7) + '|' + Number(o.mode === 2)
    if (lastProfile !== key) {
      lastProfile = key
      profile = lineProfile(o.latitude, o.mode === 2)
    }
    const valid = o.mode !== 2 || image?.order
    const signal = valid ? image : null
    const sample = signal ? (500 / signal.g).toFixed(1) + ' nm' : '—'
    word('.bh-line output', '500 → ' + sample)
    wave.setAttribute('aria-valuenow', signal ? signal.g.toFixed(4) : '1')
    wave.setAttribute('aria-valuetext', signal ? signal.g.toFixed(4) + ' · ' + sample : '未取样')
    wave.title = '点选频率比，在盘面查找对应的光源'
    plotProfile(wave, profile, signal)
  }
  function pickWave(g) {
    const p = profile.nearest(g)
    if (!p || !box) return
    const { radius, cx, cy } = box
    const k = Math.min(1, (cx - 14) / (radius * Math.abs(p.x)), (cy - 14) / (radius * Math.abs(p.y)))
    if (k < 1) magnify(zoom * k - 0.006)
    spot = null
    probeAt = [p.x, p.y]
    waveOrder = p.armIndex
    inspect()
  }
  function inspect() {
    if (spot) probeAt = chooseProbe(spot, o.latitude)
    q = probe(...probeAt, o.latitude)
    const image = selected()
    profileAt(image)
    const text = image
      ? image.order
        ? '回返 · 第 ' + image.order + ' 阶'
        : '直达像'
      : q.captured
        ? '视界内'
        : '背景光'
    word('.bh-probe .bh-cap strong', text)
    for (const b of root.querySelectorAll('[data-spot]')) b.setAttribute('aria-pressed', b.dataset.spot === spot)
    value('impact', q.hit.toFixed(2) + ' km')
    value('turn', q.captured ? '俘获' : (q.turn * deg).toFixed(2) + '°')
    value('source', image ? image.km.toFixed(2) + ' km' : '—')
    value('ratio', image ? image.g.toFixed(4) + (image.g > 1.0001 ? ' 蓝' : image.g < 0.9999 ? ' 红' : '') : '—')
    const other = q.images.find((p) => p !== image)
    word(
      '.bh-second',
      other
        ? `同一视线还有${other.order ? '回返' : '直达'}像　${other.km.toFixed(1)} km · ${other.g.toFixed(3)}`
        : image
          ? image.order
            ? '绕过黑洞的光在盘面形成另一幅像。'
            : '点击影像或用方向键移动取样点。'
          : q.captured
            ? '这束光线落入视界，沿途未穿过发光盘。'
            : '这条视线没有穿过发光盘。',
    )
    picture.setAttribute(
      'aria-label',
      '黑洞影像，' + text + '，冲量参数 ' + q.hit.toFixed(2) + ' 千米，方向键移点',
    )
    paintPin()
    rayPlot(ray, q)
  }
  function layout() {
    if (!active()) return
    const w = film.clientWidth,
      h = film.clientHeight
    if (w <= 0 || h <= 0) return
    box = opticsBox(w, h, zoom)
    control('zoom').textContent = zoom.toFixed(2) + '×'
    control('minus').disabled = zoom <= 0.28
    control('plus').disabled = zoom >= 2.75
    paintPin()
    if (q) {
      rayPlot(ray, q)
      profileAt(selected())
    }
    invalidate()
  }
  function magnify(next) {
    zoom = clamp(Math.round(next * 100) / 100, 0.28, 2.75)
    layout()
  }
  function catalogue(filter = '') {
    const term = filter.trim().toLowerCase()
    const subset = targets.filter((t) => (ribbon(t.id) + ' ' + t.code).toLowerCase().includes(term))
    word('.bh-total', subset.length + ' / ' + targets.length)
    el('.bh-catalog').innerHTML =
      subset
        .map((t) => {
          const range = t.local ? '当前星系' : t.measure ? '可测距' : t.legs + ' 跳至测点'
          return `<button type="button" data-bh="primary" data-id="${t.id}" aria-pressed="${t === target}">
     <small>${t.code}</small><div><b>${esc(t.name)}</b><small>${esc(ribbon(t.id).split('  ›  ').slice(0, -1).join(' · '))}</small></div>
     <em class="${t.measure ? 'bh-ready' : ''}">${range}</em></button>`
        })
        .join('') || '<p>没有找到匹配的黑洞</p>'
  }
  function showList(show) {
    const picker = el('.bh-picker')
    if (picker.hidden === !show) return
    picker.hidden = !show
    control('list').setAttribute('aria-expanded', show)
    if (show) {
      guide(false)
      const input = el('.bh-picker input')
      input.value = ''
      catalogue()
      input.focus({ preventScroll: true })
      el('.bh-catalog [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    } else control('list').focus({ preventScroll: true })
  }
  function guide(show) {
    const panel = el('.bh-guide')
    if (panel.hidden === !show) return
    panel.hidden = !show
    control('guide').setAttribute('aria-pressed', show)
    if (show) {
      showList(false)
      panel.scrollTop = 0
      el('.bh-guide button').focus({ preventScroll: true })
    } else control('guide').focus({ preventScroll: true })
  }
  function reduce(show) {
    clean = show
    guide(false)
    showList(false)
    root.classList.toggle('bh-clean', show)
    control('clean').setAttribute('aria-pressed', show)
    label('clean', show ? '仪表' : '净景')
    picture.focus({ preventScroll: true })
    layout()
  }
  function band(index) {
    o.mode = index
    waveOrder = null
    for (const b of root.querySelectorAll('[data-band]'))
      b.setAttribute('aria-pressed', +b.dataset.band === o.mode)
    const legend = el('.bh-spectrum')
    legend.hidden = index === 0
    legend.dataset.band = index
    legend.textContent = index === 1 ? '红移　　 1.0 　　蓝移' : '青色　回返像'
    if (index === 2) spot = 'return'
    if (index === 1 && spot === 'return') spot = 'blue'
    inspect()
    invalidate()
  }
  function freeze(stop) {
    paused = stop
    const button = control('pause')
    button.disabled = !view.moving
    button.setAttribute('aria-pressed', stop)
    button.setAttribute('aria-label', stop ? '恢复吸积盘流动' : '暂停吸积盘流动')
    button.innerHTML =
      icon(stop ? 'resumeDisc' : 'pause', 16) +
      '<span>' +
      (view.moving ? (stop ? '继续' : '暂停') : '静态') +
      '</span>'
    if (!stop) lastPaint = 0
    invalidate()
  }
  function plan() {
    const from = lastSystem,
      entry = target.entry
    const exposure = s.brief?.career?.exposure
    let meter, desc, button
    const available = target.measure && s.brief?.career && source
    if (exposure) {
      const same = exposure.star === o.id && exposure.system === from
      meter = exposure.b ? '待提交' : '进行中'
      desc = (same ? '当前记录　' : '保留记录　') + stars[exposure.system].name + ' → ' + stars[exposure.star].name
      button = '继续现有记录'
    } else if (available) {
      const { targets: list, stored } = masterTable(s)
      const best = list.find((r) => r.star === o.id)?.best
      const { pay } = rewardPreview(from, best, stored)
      meter = best?.clean ? '可测距' : '待校准'
      desc = best?.clean
        ? '预计视差 ' +
          (best.milliarcs / 1000).toFixed(2) +
          '″ · ' +
          (pay ? '可增收 ' + num(pay) + ' CR' : '已有同级或更高记录')
        : best?.mask
          ? '推荐视线有遮挡，可检查其他测点。'
          : '检查基线与主星方向。'
      button = '选择测点'
    } else if (target.measure) {
      meter = '等待星位'
      desc = '恢复本舰定位后可选择测点。'
      button = '选择测点'
    } else {
      meter = target.legs + ' 跳'
      desc = target.local ? '需从另一星系观测本地主星。' : '前往 ' + stars[entry].name + ' 可观测这颗主星。'
      button = '查看测点 · ' + stars[entry].name
    }
    word('.bh-program small', meter)
    word('.bh-program p', desc)
    label('measure', button)
    control('measure').disabled = !!(target.measure && !available && !exposure)
    label('route', target.local ? '本地轨道' : '星图定位 · ' + target.hops + ' 跳')
  }

  function position() {
    const fix = s.skySensor.sample()
    source = fix?.eye
    const origin = aperture || source || fieldAt(lastSystem, orbitOf(s))
    if (reading?.origin !== origin || reading?.id !== o.id) {
      const local = o.id === origin.id
      const q = local ? origin.light : primary(origin, o.id)
      reading = { origin, q, id: o.id }
      observer = fromObserver(o.id, q.n)
      const d = local ? separation(q.distance / KM_AU) : (q.distance / KM_LY).toFixed(4) + ' ly'
      value('range', d)
      value('cone', angle(q.half * 2))
      const occlusion = q.shadow ? (q.shadow.full ? '星面遮挡' : '部分遮挡') : '视线通畅'
      word('.bh-cal small', !aperture && !source ? '航点估计' : occlusion)
    }
    const status = physical ? (aperture ? '镜中星位' : source ? '本舰星位' : '航点预览') : '模拟视角'
    word('.bh-target strong', target.name)
    word('.bh-target span', status + ' · ' + (!aperture && !source ? '星图重建' : stars[origin.id].name))
    el('.bh-target').classList.toggle('bh-alt', !physical || !source || !!aperture)
    control('reset').setAttribute('aria-pressed', physical && !aperture)
    if (physical) el('#bh-lat').value = observer.latitude * deg
    const lat = physical ? observer.latitude : Number(el('#bh-lat').value) / deg
    word('.bh-inc output', angular(lat))
    if (o.latitude !== lat || o.longitude !== observer.longitude || !q) {
      o.latitude = lat
      o.longitude = observer.longitude
      inspect()
      invalidate()
    }
  }
  function sync() {
    if (!active()) return
    if (!s.scene || !s.self) return close()
    if (lastSystem !== s.scene.sector.id) {
      lastSystem = s.scene.sector.id
      targets = lensTargets(lastSystem)
      target = targets.find((t) => t.id === o.id) || targets[0]
      if (!el('.bh-picker').hidden) catalogue(el('.bh-picker input').value)
    }
    position()
    plan()
  }
  function aim(id, site = null) {
    showList(false)
    aperture = site
    physical = true
    const choice = targets.find((t) => t.id === id) || targets[0]
    target = choice
    o.id = choice.id
    word('[data-bh="list"] b', choice.name)
    word('[data-bh="list"] small', '№ ' + choice.code)
    control('list').title = ribbon(choice.id)
    q = null
    waveOrder = null
    if (!spot) spot = o.mode === 2 ? 'return' : 'blue'
    sync()
    layout()
  }
  function navigate(measure) {
    sync()
    if (!active()) return
    const exposure = s.brief?.career?.exposure
    let options = target.local ? { tab: 'orbits', way: 4 } : { tab: 'planner', item: o.id }
    if (measure) {
      if (exposure)
        options = exposure.system === lastSystem ? { tab: 'parallax' } : { tab: 'planner', item: exposure.system }
      else if (target.measure) {
        if (!source || !s.brief?.career) return
        chooseSurvey(s, { star: o.id, port: null, gate: null })
        options = { tab: 'parallax' }
      } else options = { tab: 'planner', item: target.entry }
    }
    close()
    s.scope?.close()
    panel.open('map', options)
  }
  function close() {
    if (!active()) return false
    cancelAnimationFrame(nextFrame)
    nextFrame = 0
    lastPaint = 0
    drag = null
    aperture = null
    reading = null
    source = null
    showList(false)
    guide(false)
    root.close()
    root.classList.remove('bh-clean')
    clean = false
    return true
  }
  function place(x, y) {
    if (!box || clean) return
    const k = Math.max(1, Math.hypot(x, y) / 8.99)
    const dx = Math.max(0.01, (box.cx - 6) / box.radius)
    const dy = Math.max(0.01, (box.cy - 6) / box.radius)
    spot = null
    waveOrder = null
    probeAt = [clamp(x / k, -dx, dx), clamp(y / k, -dy, dy)]
    inspect()
  }
  function follow(e) {
    const bounds = picture.getBoundingClientRect()
    place(...box.hit(e.clientX - bounds.left, e.clientY - bounds.top))
  }
  function key(e) {
    e.stopPropagation()
    if (e.isComposing || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape' || (e.altKey && e.code === 'KeyB')) {
      e.preventDefault()
      if (e.repeat) return
      if (!el('.bh-picker').hidden) showList(false)
      else if (!el('.bh-guide').hidden) guide(false)
      else if (clean) reduce(false)
      else close()
      return
    }
    if (e.target.matches('input[type=search]')) {
      if (e.key === 'Enter') {
        e.preventDefault()
        el('.bh-catalog button')?.click()
      } else if (e.key === 'ArrowDown') el('.bh-catalog button')?.focus()
      return
    }
    if (e.altKey) return
    if (e.code === 'KeyH' && !e.repeat) {
      e.preventDefault()
      reduce(!clean)
      return
    }
    if (e.target === wave) {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      const g = Number(wave.getAttribute('aria-valuenow'))
      const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1
      const sample =
        dir < 0 ? profile.samples.findLast((p) => p.g < g - 0.0001) : profile.samples.find((p) => p.g > g + 0.0001)
      pickWave(e.key === 'Home' ? gMin : e.key === 'End' ? gMax : (sample?.g ?? g))
      return
    }
    if (e.target !== picture) return
    const delta = e.shiftKey ? 0.002 : 0.025
    const d = { ArrowUp: [0, delta], ArrowDown: [0, -delta], ArrowLeft: [-delta, 0], ArrowRight: [delta, 0] }[
      e.key
    ]
    if (d) {
      e.preventDefault()
      place(q.x + d[0], q.y + d[1])
    }
  }
  function click(e) {
    e.stopPropagation()
    const b = e.target.closest('[data-bh]')
    if (!b || b.disabled) return
    const op = b.dataset.bh
    if (op !== 'guide') guide(false)
    if (op !== 'list') showList(false)
    audio.cue('click')
    switch (op) {
      case 'close':
        return close()
      case 'guide':
        return guide(el('.bh-guide').hidden)
      case 'clean':
        return reduce(!clean)
      case 'list':
        return showList(el('.bh-picker').hidden)
      case 'primary':
        return aim(+b.dataset.id)
      case 'minus':
        return magnify(zoom / 1.25)
      case 'plus':
        return magnify(zoom * 1.25)
      case 'zoom':
        return magnify(1)
      case 'channel':
        return band(+b.dataset.band)
      case 'spot':
        spot = b.dataset.spot
        waveOrder = null
        if (o.mode === 2 && spot !== 'return') band(0)
        else inspect()
        return
      case 'pause':
        return freeze(!paused)
      case 'reset':
        aperture = null
        physical = true
        position()
        return
      case 'route':
        return navigate(false)
      case 'measure':
        return navigate(true)
    }
  }
  function setup() {
    root.innerHTML = template()
    picture = el('.bh-picture')
    film = el('.bh-film')
    ray = el('.bh-ray')
    wave = el('.bh-wave')
    const checkLine = (e) => {
      const r = wave.getBoundingClientRect()
      pickWave(gMin + ((gMax - gMin) * (e.clientX - r.left)) / r.width)
    }
    wave.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return
      wave.setPointerCapture(e.pointerId)
      checkLine(e)
    })
    wave.addEventListener('pointermove', (e) => {
      if (wave.hasPointerCapture(e.pointerId)) checkLine(e)
    })
    view = diskView(picture, invalidate)
    freeze(!view.moving || prefs.matches)
    root.addEventListener('keydown', key)
    root.addEventListener('cancel', (e) => {
      e.preventDefault()
      if (clean) reduce(false)
      else close()
    })
    root.addEventListener('click', click)
    root.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.bh-picker,[data-bh="list"]')) showList(false)
      if (!e.target.closest('.bh-guide,[data-bh="guide"]')) guide(false)
    })
    el('.bh-picker input').addEventListener('input', (e) => catalogue(e.target.value))
    el('#bh-lat').addEventListener('input', () => {
      physical = false
      position()
    })
    el('#bh-light').addEventListener('input', (e) => {
      o.light = +e.target.value
      invalidate()
    })
    picture.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || !box || clean) return
      drag = e.pointerId
      picture.setPointerCapture(drag)
      follow(e)
    })
    picture.addEventListener('pointermove', (e) => {
      if (drag === e.pointerId) follow(e)
    })
    picture.addEventListener('lostpointercapture', () => {
      drag = null
    })
    picture.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey || !e.deltaY) return
        e.preventDefault()
        magnify(zoom * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 22 : 1), -120, 120) / 500))
      },
      { passive: false },
    )
    const resize = new ResizeObserver(layout)
    resize.observe(film)
    resize.observe(ray)
    resize.observe(wave)
    document.addEventListener('visibilitychange', () => {
      if (active() && !document.hidden) {
        lastPaint = 0
        invalidate()
      }
    })
    prefs.addEventListener?.('change', () => {
      if (prefs.matches) freeze(true)
    })
  }
  function open(id, site = null) {
    if (!s.scene || !s.self) return
    if (!view) setup()
    lastSystem = s.scene.sector.id
    targets = lensTargets(lastSystem)
    if (!active()) root.showModal()
    clean = false
    root.classList.remove('bh-clean')
    control('clean').setAttribute('aria-pressed', false)
    label('clean', '净景')
    const sheet = s.brief?.career?.exposure
    const next = id ?? (sheet?.system === lastSystem ? sheet.star : undefined)
    aim(next, site)
    band(o.mode)
    picture.focus({ preventScroll: true })
  }
  return { active, open, close, sync }
}
