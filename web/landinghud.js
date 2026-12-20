import { icon, escapeHTML as esc } from './icons.js'
import { rangeBearing, headingDelta, saturate } from './crust.js'
import {
  action,
  available,
  badge,
  count,
  fieldLocation,
  heading,
  kindOf,
  label,
  logged,
  phases,
  position,
  range,
  species,
  speed,
  typeOf,
  vesselName,
  wildStates,
} from './flightcards.js'
const { PI, min, max, cos, sin, round, hypot, abs } = Math
const tone = (k) =>
  k < 3 ? '#86e8fe' : k < 8 ? '#d7bbff' : k < 13 ? '#ffc174' : k < 19 ? '#93f3bd' : '#a5ebf9'
const trackable = (q) => q.phase === 'air' || q.phase === 'ground' || q.phase === 'orbit'

export function deltaView(view, state, q) {
  return hypot(rangeBearing(state.at, q.at, view.c.R).range, state.height - q.height)
}
export function controls(plan) {
  const row = (name, code) => `<div><dt>${name}</dt><dd data-read="${code}"></dd></div>`
  const input = (v, t) => `<button data-stick="${v}">${t}</button>`
  const life = !!(plan.available & ~1023),
    solid = available(plan, 0)
  return `<canvas class="da-scope" aria-hidden="true"></canvas>
 <div class="da-veil"></div>
 <div class="da-place"><b>${icon('planet', 23)}${esc(plan.chart.name)}</b><span>${typeOf(plan.chart)}　·　<i data-read="phase"></i></span>
 <small data-read="coords"></small></div>
 <div class="da-actions">${action('map', '星球地图', 'map', 'L')}${action('book', '考察日志', 'infoBook', 'J')}${action('help', '操作', 'help', '?')}${action('return', '返舰', 'dock', '', 'da-accent')}</div>
 <div class="da-bearing"><canvas aria-hidden="true"></canvas><span data-read="heading"></span></div>
 <div class="da-tally"><span data-read="message" role="status"></span><i><u></u></i></div>
 <div class="da-audio"><button data-air="hud" title="隐藏界面　U">${icon('optical', 18)}<kbd>U</kbd></button>${action('reset', '复位视角', 'reset')}</div>
 <div class="da-tele">
 <div class="da-tag"><b>${vesselName}</b><small data-read="link"></small></div>
 <div class="da-major"><div><small>水平速度</small><b data-read="speed"></b></div><div><small data-read="sense"></small><b data-read="height"></b></div></div>
 <div class="da-band"><span>油门</span><i><u></u></i><b data-read="throttle"></b></div><div class="da-band da-heat"><span>热量</span><i><u></u></i><b data-read="heat"></b></div>
 <dl>${row('升降', 'vs')}${row('起落架', 'gear')}${row('地面风', 'wind')}${row('坡度', 'grade')}</dl>
 </div>
 <div class="da-ranging">
  <div class="da-aim"><div><b data-read="label"></b><strong data-read="distance"></strong></div><div><small data-read="type"></small><small data-read="bearing"></small></div></div>
  <div class="da-plot"><canvas data-air="map" width="300" height="300" aria-label="打开星球地图"></canvas>
  <div><small>考察进度　<span data-read="book"></span></small><b data-read="candidate"></b><span data-read="capacity"></span>
  <div class="da-calls">${action('next', '切换', 'right', 'N')}${life ? action('native', '追踪', 'scan', 'Y') : ''}</div></div></div>
  ${life ? `<div class="da-viewfinder">${action('observe', '生态观察', 'optical', 'O')}<small data-read="bio"></small></div>` : ''}
 </div>
 <div class="da-focus">
 <span class="da-target-note" data-read="scaninfo"></span><div class="da-path"><em data-read="guidance"></em><span data-read="landing"></span></div>
 <div class="da-keyline">
 ${action('course', '引导', 'approach', 'R')}${action('brake', '制动', 'stop', 'X')}${solid ? action('gear', '着陆', 'lift', 'F', 'da-accent') : ''}
 ${action('scan', '扫描', 'scan', 'C')}${solid ? action('direct', '进入', 'down', 'H') + action('orbit', '升轨', 'up', 'V') : ''}
 </div><div class="da-hint" data-read="tip"></div></div>
 <div class="da-bio"><small>生态观测阵列　/　<span data-read="spec"></span></small>
 <h2 data-read="animal"></h2><div data-read="study"></div>
 <p data-read="description"></p><div>${action('observe', '返回舰船', 'cockpit', 'O')}${action('scan', '扫描', 'scan', 'C')}</div></div>
 <div class="da-touch"><div>${input(4, '↤')}${input(0, '加速')}${input(5, '↦')}${input(2, '↶')}${input(1, '减速')}${input(3, '↷')}</div><div>${input(12, '加力')}${input(6, '↑')}${input(7, '↓')}</div></div>`
}

function scaled(node, init) {
  const ctx = node.getContext('2d')
  let w, h, scale
  return () => {
    if (!node.clientWidth) return
    const d = min(2, devicePixelRatio)
    if (w !== node.clientWidth || h !== node.clientHeight || scale !== d) {
      w = node.clientWidth
      h = node.clientHeight
      scale = d
      node.width = w * d
      node.height = h * d
      init?.(w, h)
    }
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.clearRect(0, 0, w, h)
    return { w, h, ctx }
  }
}
function compass(node) {
  const frame = scaled(node)
  return (s) => {
    const f = frame()
    if (!f) return
    const { w, h, ctx } = f
    const y = h - 4
    const yaw = (s.yaw * 180) / PI
    ctx.textAlign = 'center'
    ctx.font = '10px system-ui'
    ctx.strokeStyle = '#c6edfa'
    ctx.fillStyle = '#e0f3ff'
    ctx.lineWidth = 1
    for (let i = -14; i < 15; i++) {
      const a = (Math.floor(yaw / 5) + i) * 5
      const x = w * (0.5 + (a - yaw) / 126)
      if (abs(w * 0.5 - x) < 34) continue
      ctx.globalAlpha = saturate(1.8 - abs(x / w - 0.5) * 3.8)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y - (a % 15 === 0 ? 9 : 4))
      ctx.stroke()
      if (a % 15 === 0) {
        const d = (a + 360) % 360
        ctx.fillText(d % 90 === 0 ? 'NESW'[d / 90] : d, x, y - 12)
      }
    }
    ctx.globalAlpha = 1
    const dx = headingDelta(s.bearing, s.yaw)
    const px = w * (0.5 + (dx * 180) / (PI * 126))
    if (s.distance > 22 && px > 0 && px < w) {
      ctx.fillStyle = '#ffbe6f'
      ctx.beginPath()
      ctx.moveTo(px, y + 3)
      ctx.lineTo(px - 4, y - 4)
      ctx.lineTo(px + 4, y - 4)
      ctx.fill()
    }
  }
}
function nearby(node, plan) {
  const frame = scaled(node)
  const R = plan.chart.radius
  return (s) => {
    const f = frame()
    if (!f) return
    const { w, h, ctx } = f
    const r = 0.462 * min(w, h),
      outer = s.height > 13500 ? max(150000, 2.18 * R) : s.height > 2700 ? 14300 : 3500
    ctx.translate(w / 2, h / 2)
    ctx.strokeStyle = '#a9ebff50'
    ctx.lineWidth = 0.83
    for (const k of [1, 0.64, 0.32]) {
      ctx.beginPath()
      ctx.arc(0, 0, r * k, 0, 2 * PI)
      ctx.stroke()
    }
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(-r, 0)
    ctx.lineTo(r, 0)
    ctx.moveTo(0, -r)
    ctx.lineTo(0, r)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.save()
    ctx.rotate(-s.yaw)
    ctx.fillStyle = '#d6fbff'
    ctx.font = '9px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText('N', 0, 8 - r)
    for (let i = 0; i < 36; i++) {
      ctx.rotate(PI / 18)
      ctx.fillRect(-0.5, r - 3, 1, i % 3 ? 1 : 3.3)
    }
    ctx.restore()
    ctx.fillStyle = '#8ddfff1c'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, -PI * 0.69, -PI * 0.31)
    ctx.fill()
    function dot(p, k, focus) {
      if (!p) return
      const { range: d, az } = rangeBearing(s.at, p, R)
      if (d > outer && !focus) return
      const a = az - s.yaw,
        n = r * min(0.97, d / outer)
      const x = n * sin(a),
        y = -n * cos(a)
      ctx.fillStyle = focus ? '#ffd387' : k < 0 ? '#8ed5ff' : tone(k)
      ctx.beginPath()
      ctx.arc(x, y, focus ? 3.7 : k >= 13 && k < 19 ? 1.55 : 2.36, 0, 2 * PI)
      ctx.fill()
      if (focus) {
        ctx.strokeStyle = '#feca81b0'
        ctx.beginPath()
        ctx.arc(x, y, 6, 0, 2 * PI)
        ctx.moveTo(0, 0)
        ctx.lineTo(x, y)
        ctx.stroke()
      }
    }
    for (let k = 0; k < 13; k++)
      if (available(plan, k) && (outer < 150000 ? k < 3 || k >= 8 : k < 8))
        dot(fieldLocation(plan, s, k), k, false)
    for (const obj of s.traffic || []) dot(obj.at, -1)
    for (const o of s.life || []) dot(o.at, o.kind + 13)
    dot(s.focus.at, s.target, true)
    ctx.fillStyle = 'white'
    ctx.beginPath()
    ctx.moveTo(0, -6.5)
    ctx.lineTo(4, 4.5)
    ctx.lineTo(0, 2.3)
    ctx.lineTo(-4, 4.5)
    ctx.fill()
  }
}
function finder(node, plan) {
  const frame = scaled(node),
    R = plan.chart.radius
  return (s, view, t) => {
    const f = frame()
    if (!f) return
    const { w, h, ctx } = f
    const compact = w < 865 || h < 620
    const top = compact ? 76 : 110,
      bottom = h - (compact ? 147 : 178)
    const selected = s.reading || s.target
    const marks = []
    const pin = (k, at, height, title, active = false) => {
      if (!at) return
      const d = rangeBearing(s.at, at, R).range
      if (k >= 3 && k < 8 && s.height < 100000) return
      if (k < 3 && s.phase === 'ground' && s.surface.site === k) return
      const n = hypot(d, s.height - height)
      if (n < 28 || (!active && (n > 4100 || n < 75))) return
      // A ground marker on the opposite hemisphere must never be drawn
      // through the visible surface. The heading strip remains active.
      const horizon = (x) => R * Math.acos(min(1, R / (R + max(0, x))))
      if (d > horizon(s.height) + horizon(height) + 48) return
      const v = view.project(at, height)
      if (!v) return
      let x = w * (1 + v.x) * 0.5,
        y = h * (1 - v.y) * 0.5
      if (x < 35 || x > w - 35 || y < top || y > bottom) return
      if (y > h - 254 && (x < 290 || x > w - 335) && !compact) return
      if (marks.some((m) => abs(m[0] - x) < 81 && abs(m[1] - y) < 32)) return
      if (abs(x - w * 0.5) < w * 0.076 && abs(y - 0.55 * h) < h * 0.056 && s.phase !== 'air') return
      marks.push([x, y])
      ctx.save()
      ctx.translate(x, y)
      ctx.shadowColor = '#030619'
      ctx.shadowBlur = 3
      ctx.strokeStyle = ctx.fillStyle = active ? '#ffd489' : k === -1 ? '#b3d9ff' : tone(k)
      ctx.lineWidth = active ? 1.9 : 1.36
      const r = active ? 8 : k >= 13 ? 3 : 5
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r, 0)
      ctx.lineTo(0, r)
      ctx.lineTo(-r, 0)
      ctx.closePath()
      ctx.stroke()
      if (s.reading === k) {
        ctx.lineWidth = 2.5
        ctx.strokeStyle = '#61f9e9'
        ctx.beginPath()
        ctx.arc(0, 0, 16 + sin(t * 6), -PI / 2, -PI / 2 + (PI * 2 * (s.pulse || 0)) / 13)
        ctx.stroke()
      }
      if (active || k < 13 || s.candidate === k) {
        ctx.textAlign = x < w * 0.66 ? 'left' : 'right'
        const xx = (x < w * 0.66 ? 1 : -1) * 16
        ctx.font = 'bold 12px system-ui'
        ctx.fillText(title, xx, -1)
        ctx.font = '11px system-ui'
        ctx.fillStyle = '#e6f6ff'
        ctx.fillText(range(n), xx, 14)
      }
      ctx.restore()
    }
    for (const o of s.traffic || []) pin(-1, o.at, o.height, o.name)
    if (!s.recall && selected === s.target) pin(s.target, s.focus.at, s.focus.h, label(plan, s.target), true)
    for (let k = 0; k < 13; k++)
      if ((k < 3 || k >= 8) && available(plan, k) && s.target !== k) {
        const q = k < 3 ? plan.chart.sites[k] : plan.chart.samples[k - 8]
        pin(k, q.at, q.h + (k < 3 ? 5 : 21), label(plan, k), selected === k)
      }
    for (const x of s.life || [])
      if (x.kind + 13 !== s.target)
        pin(x.kind + 13, x.at, x.height + 4, species[x.kind].name, selected === x.kind + 13)
  }
}

export function landingHUD(box, plan) {
  const $ = (s) => box.querySelector(s)
  const nodes = new Map([...box.querySelectorAll('[data-read]')].map((q) => [q.dataset.read, q]))
  const put = (key, text) => {
    const node = nodes.get(key)
    if (node && text !== node.textContent) node.textContent = text
  }
  const btn = (key) => $('[data-air="' + key + '"]')
  const change = (key, title) => {
    const el = btn(key)
    if (el && el.querySelector('span').textContent !== title) {
      el.querySelector('span').textContent = title
      el.title = title + '　' + el.querySelector('kbd').textContent
      el.setAttribute('aria-label', title)
    }
  }
  const bar = (cls, pct) => ($(cls + ' u').style.transform = 'scaleX(' + saturate(pct) + ')')
  const compassRose = compass($('.da-bearing canvas')),
    radar = nearby($('.da-plot canvas'), plan),
    markers = finder($('.da-scope'), plan)
  let sample = 0
  function update(s, animal, warning) {
    const low = s.phase === 'air' || s.phase === 'settle' || s.phase === 'ground' || s.phase === 'lift'
    const park = s.phase === 'ground'
    const ok = trackable(s)
    box.dataset.phase = s.phase
    box.classList.toggle('da-watching', !!animal)
    put('phase', phases[s.phase])
    put('coords', position(s.at, low ? 4 : 2))
    put('heading', heading(s.yaw))
    put(
      'link',
      s.boost
        ? '推进加力'
        : s.hot
          ? '过热锁止'
          : s.traffic?.length
            ? '同轨舰船 ' + s.traffic.length
            : '链路在线',
    )
    put('speed', speed(s.groundSpeed))
    put('sense', low ? '离地净空' : '海拔高度')
    put('height', range(low ? s.skids : s.height))
    put('throttle', round(s.throttle * 100) + '%')
    put('heat', round(s.heat) + '%')
    const engine = low && plan.chart.air > 0
    put('wind', engine ? speed(hypot(...s.wind)) : '—')
    put('grade', low && s.height <= 6000 ? s.surface.grade.toFixed(1) + '°' : '—')
    put('vs', speed(s.vs))
    put('gear', s.gear < 0.01 ? '收拢' : s.gear > 0.99 ? (park ? '承重' : '放下') : round(s.gear * 100) + '%')
    bar('.da-band', abs(s.throttle))
    bar('.da-heat', s.heat / 100)
    $('.da-heat').classList.toggle('hot', s.hot || s.heat > 84)
    put('label', s.recall ? '归还登陆舰' : label(plan, s.target))
    put('distance', s.recall ? '' : range(s.distance))
    put('type', s.recall ? '母舰会合' : badge(s.target) + '　' + kindOf(s.target))
    put('bearing', s.recall ? '' : s.distance < 4 ? '已抵达' : '方位 ' + heading(s.bearing))
    put('book', count(s.log.seen) + ' / ' + count(plan.available))
    const sensor = !!s.candidate
    put('candidate', sensor ? label(plan, s.candidate) : '阵列待机')
    put(
      'scaninfo',
      sensor && !s.err && s.phase !== 'orbit'
        ? 'C　' + (s.reading ? '采集' : '扫描') + '　' + label(plan, s.candidate) + '　·　' + range(s.range)
        : '',
    )
    const hint = s.err
      ? s.err === '请靠近目标'
        ? range(s.range) + ' · 距离过远'
        : s.err
      : s.reading
        ? '采集中　' + round(((s.pulse || 0) * 100) / 13) + '%'
        : range(s.range) + ' · 可扫描'
    put('capacity', sensor ? hint : '航段结束后恢复')
    nodes.get('capacity').classList.toggle('can-read', sensor && !s.err)
    const phase = s.legs ? phases[s.phase] + '　' + ((s.legs - (s.leg || 0)) / 5).toFixed(1) + ' s' : ''
    put('guidance', phase || (park ? '已着陆' : s.auto ? '航线引导' : '手动驾驶'))
    put(
      'landing',
      low
        ? park
          ? s.surface.site >= 0
            ? label(plan, s.surface.site) + ' · 起飞就绪'
            : '野外驻点 · 起飞就绪'
          : s.phase === 'air'
            ? s.risk || '净空确认 · 可以着陆'
            : s.surface.block || range(s.skids) + ' 至地面'
        : s.recall
          ? '会合后自动交接'
          : s.phase === 'orbit'
            ? available(plan, 0)
              ? '可在星下点直接进入'
              : '仅开放轨道勘测'
            : s.auto
              ? '引导已接通'
              : '',
    )
    nodes.get('landing').classList.toggle('can-land', !s.risk && low)
    put('message', warning || s.message || '')
    const progress = s.reading ? (s.pulse || 0) / 13 : s.legs ? (s.leg || 0) / s.legs : 0
    $('.da-tally i').hidden = !progress
    bar('.da-tally', progress)
    put(
      'tip',
      park
        ? 'W 起飞　·　拖动环视　·　滚轮缩放'
        : low
          ? 'W S 调速　 A D 转向　 I K 升降　 Shift 加力'
          : 'W S 调速　 A D 转向　 N 切换目标',
    )
    change('course', s.auto && ok ? '解除' : '引导')
    change('gear', park ? '起飞' : '着陆')
    if (btn('direct')) btn('direct').hidden = low || s.phase === 'climb' || s.phase === 'entry'
    if (btn('orbit')) btn('orbit').hidden = !btn('direct').hidden
    if (btn('gear')) btn('gear').disabled = !low || !ok
    btn('return').disabled = !!s.recall || s.phase === 'board'
    btn('course').disabled = !ok
    btn('brake').disabled = s.phase === 'board' || s.phase === 'depart'
    btn('next').disabled = !ok
    if (btn('native')) btn('native').disabled = !ok
    for (const b of box.querySelectorAll('[data-air=scan]')) {
      b.classList.toggle('da-ready', sensor && !s.err)
      b.disabled = !sensor || !!s.reading
      b.title = s.err || '启动扫描　C'
    }
    if (btn('observe')) {
      put('bio', s.life?.length ? '探测到 ' + s.life.length + ' 个个体' : low ? 'Y 搜索新物种' : '低空可观察')
    }
    if (animal) {
      const v = species[animal.kind]
      put('spec', v.habitat + '　/　' + v.scale)
      put('animal', v.name + '　' + (animal.small ? '幼体' : ''))
      put(
        'study',
        wildStates[animal.state ?? 0] +
          '　·　' +
          speed(animal.speed) +
          (logged(s.log, animal.kind + 13) ? '　·　已收录' : '　·　待收录'),
      )
      put('description', v.note)
      const scan = $('.da-bio [data-air=scan]')
      scan.disabled = scan.disabled || s.candidate !== 13 + animal.kind
    }
  }
  return {
    update,
    draw(s, view, t, observing) {
      compassRose(s)
      if (!observing) {
        if (t > sample + 0.09) {
          radar(s)
          sample = t
        }
        markers(s, view, t)
      }
    },
  }
}
