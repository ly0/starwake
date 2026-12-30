import { nearbyBuilding, siteLabel } from './fieldnames.js'
import { plantAt, visibleProcess, millCaption, nextMillWindow, cargoDeck, nextCargoView, cargoCaption, onTower, towerViews, towerKeys, towerStart, patrolStart } from './factorymark.js'
import { hasWaterFilm } from './polarizer.js'
import { hasCloudSea } from './cloudsea.js'
import { overlookAt } from './overlook.js'
import { skyLink, skyMenu, skyPanel } from './skyguide.js'
import { roadStops, coachStages } from './yardroads.js'
import { icon, escapeHTML as esc } from './icons.js'
import { combScale, coreTarget, fieldNotes, fieldSubject } from './specimen.js'
import { flightTickMs } from './flightbuffer.js'
import { steering, groundCourse } from './downlook.js'
import { flightDirector, profilePanel, vectorPanel } from './flightdirector.js'
import { flightProgram, acceptsControls } from './flightprogram.js'
import { rangeBearing, headingDelta, saturate } from './geodesy.js'
import {
  action,
  available,
  badge,
  count,
  fieldLocation,
  heading,
  approachName,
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
  observationGroup,
} from './flightcards.js'
const { PI, min, max, cos, sin, round, hypot, abs } = Math
const tone = (k) =>
  k < 3 ? '#86e8fe' : k < 8 ? '#d7bbff' : k < 13 ? '#ffc174' : k < 19 ? '#93f3bd' : '#a5ebf9'
const tourNames = ['', '接近入口', '入廊', '出廊', '外侧爬升', '高空环绕', '转弯下降', '反向穿越', '返回勘察区', '转场']
const circuitNames = ['','出港货桥','主塔底部','精炼塔','环内通道','吊升塔顶','外侧下降','远侧货桥','返港']
const trackable = (q) => q.phase === 'air' || q.phase === 'ground' || q.phase === 'orbit'

export function deltaView(view, state, q) {
  return hypot(rangeBearing(state.at, q.at, view.c.R).range, state.height - q.height)
}
const towerButtons =
  '<button type="button" data-air="towerView" hidden title="升降塔巡检　5"><kbd>5</kbd>塔冠</button>' +
  towerViews.map((title, i) =>
    `<button type="button" data-air="tower${towerKeys[i]}" aria-pressed="false" title="${title}　${towerKeys[i]}" hidden><kbd>${towerKeys[i]}</kbd>${title}</button>`
  ).join('') +
  '<button type="button" data-air="holdTower" hidden title="暂停或继续镜头运动　5"><kbd>5</kbd><span>暂停</span></button>'

export function controls(plan) {
  const row = (name, code) => `<div><dt>${name}</dt><dd data-read="${code}"></dd></div>`
  const input = (v, t) => `<button data-stick="${v}">${t}</button>`
  const clouds = hasCloudSea(plan.chart)
  const filter = hasWaterFilm(plan.chart) ? action('polarize', '偏振', 'polarizer', 'F4') : ''
  const life = !!(plan.available & ~1023),
    solid = available(plan, 0)
  return `<canvas class="da-scope" aria-hidden="true"></canvas>
 <div class="da-veil"></div>
 <div class="da-place"><b>${icon('planet', 23)}${esc(plan.chart.name)}</b><span><span class="da-world-kind">${typeOf(plan.chart)}　·　</span><em data-sky-brief hidden></em><i data-read="phase"></i></span>
 <small data-read="coords"></small><small data-air-weather hidden></small></div>
 <div class="da-actions">${action('map', '星球地图', 'map', 'L')}${action('book', '考察日志', 'infoBook', 'J')}${action('help', '操作', 'help', '?')}${action('return', '返舰', 'dock', '', 'da-accent')}</div>
 <div class="da-bearing"><canvas aria-hidden="true"></canvas><span data-read="heading"></span></div>
 <div class="da-tally"><button class="da-circuit" type="button" data-air="circuit" hidden><kbd>8</kbd><b>绕港巡航</b><em></em></button><div class="da-posts" role="group" aria-label="站台镜头" hidden>${coachStages.map((stage, i) => `<button type="button" data-air="watch${i + 1}" title="${roadStops[stage]}站镜头　${i + 1}" aria-pressed="false"><kbd>${i + 1}</kbd>${roadStops[stage]}<em></em></button>`).join('')}${towerButtons}<button type="button" data-air="factory" aria-pressed="false" title="近看厂区　7" hidden><kbd>7</kbd><span>厂区</span></button><button type="button" data-air="lookCargo" hidden><kbd>9</kbd><span></span></button><button type="button" data-air="galleryView" aria-pressed="false" title="近看桥头塔的值班廊，再点回到货桥" hidden>值班廊</button><button type="button" data-air="pinView" aria-pressed="false" title="沿承重销的外圈看轴座和检修梯，再点回到货桥" hidden>轴座</button><button type="button" data-air="walkView" aria-pressed="false" title="沿着检修梯升到上层步道，再点回到货桥" hidden>步道</button><button type="button" data-air="inspectMill" hidden><kbd>9</kbd><span></span></button></div><span data-read="message" role="status"></span><span data-read="stopclock"></span><i><u></u></i></div>
 <div class="da-audio">${action('pilot', '驾驶席', 'cockpit', '0')}${action('yardcam', '地勤镜头', 'shuttle', 'Z')}${action('eyeFocus', '眼部追焦', 'focus', 'F2')}${action('lens', clouds ? '轨道镜头' : '机腹镜头', 'scan', 'B')}<button type="button" data-air="hud" title="隐藏界面　U" aria-label="隐藏界面">${icon('optical', 18)}<kbd>U</kbd></button>${action('reset', '复位视角', 'reset')}</div>
 <div class="da-optics" role="group" aria-label="${clouds ? '轨道观测' : '机腹测绘'}" hidden>
   <svg viewBox="0 0 112 112" fill="none" class="da-cross" aria-hidden="true">
     <path d="M18 30V18H30 M82 18H94V30 M94 82V94H82 M30 94H18V82"/>
     <path d="M56 42V49 M56 63V70 M42 56H49 M63 56H70 M33 54V58 M79 54V58 M54 33H58 M54 79H58"/>
     <circle cx="56" cy="56" r="1"/>
   </svg>
   <div class="da-camera">
    <div class="da-readout"><b><small>镜头</small><span data-read="azimuth"></span></b><span data-read="pitch"></span><small>${clouds ? '云面' : '地表'}</small><span data-read="slant"></span></div>
    ${
      clouds
        ? `<div class="da-photo da-plane">${action('skyMenu', '风眼与天体', 'planet', 'F3')}</div>`
        : `<div class="da-photo"><span data-read="masked"></span>${action('frame', '跟随目标', 'optical', 'T')}${action('place', '标记地表', 'map', 'G')}</div>
    <div class="da-photo da-plane"><span data-read="plane"></span>${action('aperture', '开启景深', 'scan', 'F2')}${action('skyMenu', '寻星', 'planet', 'F3')}${filter}</div>`
    }
    ${skyLink}
   </div>
   ${skyMenu}
 </div>
 <div class="da-tele">
 <div class="da-tag"><b>${vesselName}</b><small data-read="link"></small></div>
 <div class="da-major"><div><small>水平速度</small><b data-read="speed"></b></div><div><small data-read="sense"></small><b data-read="height"></b></div></div>
 ${profilePanel}
 <div class="da-band"><span>油门</span><i><u></u></i><b data-read="throttle"></b></div><div class="da-band da-heat"><span>热量</span><i><u></u></i><b data-read="heat"></b></div>
 <dl>${row('升降', 'vs')}${row('起落架', 'gear')}${row('地面风', 'wind')}${row('坡度', 'grade')}</dl>
 </div>
 <div class="da-ranging">
  <div class="da-aim"><div><b data-read="label"></b><strong data-read="distance"></strong></div><div><small data-read="type"></small><small data-read="bearing"></small></div></div>
  ${vectorPanel}
  <div class="da-plot"><canvas data-air="map" width="300" height="300" aria-label="打开星球地图"></canvas>
  <div><small>考察进度　<span data-read="book"></span></small><b data-read="candidate"></b><span data-read="capacity"></span>
  <div class="da-calls">${action('next', '切换', 'right', 'N')}${life ? action('native', '追踪', 'scan', 'Y') : ''}</div></div></div>
  ${life || solid ? `<div class="da-viewfinder">${action('observe', '生态观察', 'optical', 'O')}<small data-read="bio"></small></div>` : ''}
 </div>
 <div class="da-focus">
 <span class="da-target-note" data-read="scaninfo"></span><div class="da-path"><em data-read="guidance"></em><b data-read="impact"></b><span data-read="landing"></span></div>
 <div class="da-program" hidden>
 <div class="da-leg"><b data-read="leg"></b>${icon('right', 14)}<span data-read="goal"></span>
 <time><span data-read="seconds"></span> s</time></div>
 <div class="da-rail" role="progressbar" aria-label="当前航段" aria-valuemin="0" aria-valuemax="100"><u></u></div>
 <div class="da-instruction" data-read="instruction"></div>
 </div>
 <div class="da-keyline">
 ${action('course', '引导', 'approach', 'R')}${action('brake', '制动', 'stop', 'X')}<small data-read="effect" hidden></small>${solid ? action('gear', '着陆', 'lift', 'F', 'da-accent') : ''}
 ${action('scan', '扫描', 'scan', 'C')}${solid ? action('direct', '进入', 'down', 'H') + action('orbit', '升轨', 'up', 'V') : ''}
 </div><div class="da-hint" data-read="tip"></div></div>
 <div class="da-bio"><small><span data-read="instrument"></span>　/　<span data-read="spec"></span></small>
 <div class="da-observed"><h2 data-read="animal"></h2>
 <span role="group" class="da-members" aria-label="切换观察个体" hidden>
 <button type="button" data-air="memberBack" aria-label="上一只" aria-keyshortcuts="[" title="上一只　[">‹</button>
 <span data-read="member" aria-live="polite"></span>
 <button type="button" data-air="memberNext" aria-label="下一只" aria-keyshortcuts="]" title="下一只　]">›</button>
 </span></div><div data-read="study"></div>
 <p data-read="description"></p><div>${action('observe', '返回舰船', 'cockpit', 'O')}${action('scan', '扫描', 'scan', 'C')}${action('flowerView', '看花', 'search', '5')}${action('flowerFocus', '景深', 'focus', 'F2')}</div></div>
 <div class="da-touch"><div>${input(4, '↤')}${input(0, '加速')}${input(5, '↦')}${input(2, '↶')}${input(1, '减速')}${input(3, '↷')}</div><div>${input(12, '加力')}${input(6, '↑')}${input(7, '↓')}</div></div>`
}

// Reading layout between course, terrain and marker updates forces Chrome
// to lay out the instruments repeatedly within a single animation frame.
// CSS owns the four content boxes, including the hidden radar and profile.
function instrumentFrames(onResize) {
  const sizes = new WeakMap()
  const resize = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) sizes.set(target, contentRect)
    onResize()
  })
  function scaled(node) {
    const ctx = node.getContext('2d')
    resize.observe(node)
    let frame, scale
    return () => {
      const rect = sizes.get(node)
      if (!rect?.width || !rect.height) return
      const w = round(rect.width),
        h = round(rect.height),
        d = min(2, devicePixelRatio)
      if (!frame || frame.w !== w || frame.h !== h || scale !== d) {
        frame = { w, h, ctx }
        scale = d
        node.width = w * d
        node.height = h * d
      }
      ctx.setTransform(d, 0, 0, d, 0, 0)
      ctx.clearRect(0, 0, w, h)
      return frame
    }
  }
  return { scaled, dispose: () => resize.disconnect() }
}
function compass(frame) {
  return (s, target, course) => {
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
    if ((s.phase === 'air' || s.phase === 'orbit') && s.groundSpeed > 2) {
      const track = w * (0.5 + (headingDelta(course, s.yaw) * 180) / (PI * 126))
      if (track > 4 && track < w - 4) {
        ctx.strokeStyle = '#7ef4ed'
        ctx.beginPath()
        ctx.arc(track, y - 2, 2.65, 0, 2 * PI)
        ctx.moveTo(track - 7, y - 2)
        ctx.lineTo(track - 3, y - 2)
        ctx.moveTo(track + 7, y - 2)
        ctx.lineTo(track + 3, y - 2)
        ctx.stroke()
      }
    }
    if (s.recall) return
    const dx = target?.angle ?? headingDelta(s.bearing, s.yaw)
    const px = w * (0.5 + (dx * 180) / (PI * 126))
    if (target && (px <= 6 || px >= w - 6)) {
      const left = px <= 6,
        edge = left ? 2 : w - 2,
        stalk = left ? 10 : w - 10
      ctx.fillStyle = '#ffca81'
      ctx.beginPath()
      ctx.moveTo(edge, y - 6)
      ctx.lineTo(stalk, y - 12)
      ctx.lineTo(stalk, y)
      ctx.fill()
    } else if ((target || s.distance > 22) && px > 0 && px < w) {
      ctx.fillStyle = '#ffbe6f'
      ctx.beginPath()
      ctx.moveTo(px, y + 3)
      ctx.lineTo(px - 4, y - 4)
      ctx.lineTo(px + 4, y - 4)
      ctx.fill()
    }
  }
}
function nearby(frame, plan) {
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
// The caption may swap sides. Keep its leader, text and click target
// together on the same side of the unshifted diamond.
export function markerOffset(guard, x, y, w, width, lead) {
  const offset = x < w * 0.66 ? lead : -lead - width
  if (!guard) return offset
  const blocked = (dx) =>
    guard(x + min(0, dx) - 3, y - 20, x + max(0, dx + width) + 3, y + 22)
  if (!blocked(offset)) return offset
  const other = -offset - width
  if (x + other >= 3 && x + other + width <= w - 3 && !blocked(other)) return other
}

function finder(frame, plan, hits) {
  const R = plan.chart.radius
  return (s, view, t) => {
    hits.length = 0
    const f = frame()
    if (!f) return
    const { w, h, ctx } = f
    const compact = w < 865 || h < 620
    const top = compact ? 76 : 110,
      bottom = h - (compact ? 147 : 178)
    const selected = s.reading || s.target
    const guard = view.panelGuard?.(w, h)
    const marks = []
    const pin = (k, at, height, title, active = false) => {
      if (!at) return
      const d = rangeBearing(s.at, at, R).range
      if (k >= 3 && k < 8 && s.height < 100000) return
      if (k < 3 && s.phase === 'ground' && s.surface.site === k) return
      const h0 = view.opticReading?.()?.height ?? s.height
      const n = hypot(2 * Math.sqrt((R + h0) * (R + height)) * sin(d / (2 * R)), h0 - height)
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
      if (!compact && y > h - 338 && (x < 305 || x > w - 350)) return
      if (compact && y > h - (w <= 680 ? 312 : 203) && (w <= 680 || x < 215 || x > w - 230)) return
      if (marks.some((m) => abs(m[0] - x) < 81 && abs(m[1] - y) < 32)) return
      if (abs(x - w * 0.5) < w * 0.076 && abs(y - 0.55 * h) < h * 0.056 && s.phase !== 'air') return
      // Leave room for the scanning ring as well as the diamond.
      if (guard?.(x - 20, y - 20, x + 20, y + 20)) return
      ctx.save()
      let caption, width, ax
      const lead = active ? 34 : 19
      if (active || k < 13 || s.candidate === k) {
        caption = (k >= 0 && k < 13 ? '斜距 ' : '') + range(n)
        ctx.font = '11px system-ui'
        const subWidth = ctx.measureText(caption).width
        ctx.font = 'bold 12px system-ui'
        width = Math.ceil(max(ctx.measureText(title).width, subWidth)) + 16
        ax = markerOffset(guard, x, y, w, width, lead)
        if (ax === undefined) {
          ctx.restore()
          return
        }
      }
      marks.push([x, y])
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
      if (caption) {
        const dir = ax > 0 ? 1 : -1
        const xx = dir * (lead + 7)
        const ink = ctx.fillStyle
        ctx.textAlign = dir > 0 ? 'left' : 'right'
        ctx.lineWidth = 1
        ctx.strokeStyle = ink
        ctx.beginPath()
        ctx.moveTo(dir * (r + 3), 0)
        ctx.lineTo(dir * lead, 0)
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.fillStyle = active ? '#061625d6' : '#061523a6'
        ctx.fillRect(ax, -17, width, 36)
        ctx.fillStyle = ink
        ctx.fillRect(dir * lead, -17, 1, 36)
        ctx.fillText(title, xx, -2)
        if (k >= 0 && k < 13 && !active && !s.legs && !s.auto && !s.reading && !s.recall && trackable(s)) {
          hits.push({ k, y, left: x + min(-13, ax), right: x + max(13, ax + width) })
        }
        ctx.font = '11px system-ui'
        ctx.fillStyle = '#e1f3fc'
        ctx.fillText(caption, xx, 13)
      }
      ctx.restore()
    }
    if (!s.recall && selected === s.target)
      pin(s.target, s.focus.at, s.focus.h, label(plan, s.target, s.mark), true)
    for (let k = 0; k < 13; k++)
      if ((k < 3 || k >= 8) && available(plan, k) && s.target !== k) {
        const q = k < 3 ? plan.chart.sites[k] : plan.chart.samples[k - 8]
        pin(k, q.at, q.h + (k < 3 ? 5 : 21), label(plan, k), selected === k)
      }
    for (const o of s.traffic || []) pin(-1, o.at, o.height, o.name)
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
    if (!node || node.textContent === text) return
    // Reuse the digit run. Removing and reinserting a text node makes
    // ancestor selectors re-evaluate even when only the heading changed.
    const value = node.firstChild
    if (text && value === node.lastChild && value?.nodeType === Node.TEXT_NODE) value.data = text
    else node.textContent = text
  }
  const circuit = $('.da-circuit')
  function showCircuit(s) {
    const c = plan.chart
    const near = !!(c.terminal && (c.ports?.built & 1)) &&
      !s.auto && !s.recall && !s.reading && s.groundSpeed <= 6 && abs(s.vs || 0) <= 6 &&
      ((s.phase === 'ground' && s.surface?.site === 0) || (s.phase === 'air' && s.skids >= 46)) &&
      s.height <= c.sites[0].h + 251 && rangeBearing(s.at, c.sites[0].at, c.radius).range <= 115
    const show = !!s.circuit || near
    if (circuit.hidden === show) circuit.hidden = !show
    if (!show) return
    const step = s.series?.length ? s.series.indexOf(s.vista) + 1 + '/' + s.series.length + ' ' : ''
    const leg = s.vista
      ? step +
        (c.monuments?.find((m) => m.index === s.vista)?.name || '巨构') +
        ' · ' +
        tourNames[abs(s.circuit)]
      : circuitNames[abs(s.circuit || 0)]
    const title = s.circuit < 0 ? '继续巡航' : s.circuit > 0 ? '暂停巡航' : '绕港巡航'
    const b = circuit.querySelector('b')
    const note = circuit.lastElementChild
    if (b.textContent !== title) b.textContent = title
    if (note.textContent !== leg) note.textContent = leg
    const tip = title + '　8　·　' + (leg ? leg + '　·　X 制动接管' : '约 8 分钟，穿桥绕塔后回到 A-01 上空')
    if (circuit.title !== tip) circuit.title = tip
  }
  const stations = $('.da-posts'),
    stops = stations.querySelectorAll('[data-air^=watch]'),
    cargo = stations.querySelector('[data-air=lookCargo]'),
    gallery = stations.querySelector('[data-air=galleryView]'),
    bearing = stations.querySelector('[data-air=pinView]'),
    gangway = stations.querySelector('[data-air=walkView]'),
    tower = stations.querySelector('[data-air=towerView]'),
    liftStops = towerKeys.map((key) => stations.querySelector('[data-air="tower' + key + '"]')),
    liftPause = stations.querySelector('[data-air=holdTower]'),
    inspect = stations.querySelector('[data-air=inspectMill]'),
    factory = stations.querySelector('[data-air=factory]')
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
  const hits = [],
    scope = $('.da-scope')
  let resized = false
  const { scaled, dispose } = instrumentFrames(() => {
    resized = true
  })
  const locatorStrip = $('.da-viewfinder')
  const study = $('.da-bio')
  const members = $('.da-members')
  const blurButton = $('.da-bio [data-air=flowerFocus]')
  const platformFocus = btn('eyeFocus')
  function focusSwitch(button, enabled) {
    if (button.hidden !== (enabled == null)) button.hidden = enabled == null
    if (enabled == null || button.getAttribute('aria-pressed') === String(enabled)) return
    button.classList.toggle('da-ready', enabled)
    button.setAttribute('aria-pressed', String(enabled))
  }
  const closeup = $('.da-bio [data-air=flowerView]')
  const collect = $('.da-bio [data-air=scan]')
  const organisms = !!(plan.available & ~1023)
  const optics = $('.da-optics')
  const clouds = hasCloudSea(plan.chart)
  const sky = skyPanel(optics, clouds)
  const aperture = btn('aperture')
  const filter = btn('polarize')
  let lastFilter
  const followLens = btn('frame'),
    place = btn('place')
  let nextRead = 0,
    lastHold
  function readCamera(view, t, waiting, automatic, outlook) {
    const aim = view.opticReading?.()
    // A queued menu can focus its first row on this frame only if the
    // containing instrument has already become part of the tab order.
    if (optics.hidden !== !aim) optics.hidden = !aim
    sky.draw(view, aim, t)
    if (!aim) {
      nextRead = 0
      return
    }
    put('azimuth', heading(aim.bearing))
    const angle = (aim.tilt * 180) / PI
    put('pitch', abs(angle) < 0.05 ? '平视' : (angle > 0 ? '俯 ' : '仰 ') + abs(angle).toFixed(1) + '°')
    if (clouds) {
      put('slant', aim.deck == null ? '—' : range(aim.deck))
      return
    }
    if (filter && lastFilter !== aim.polarizer) {
      lastFilter = aim.polarizer
      const label = lastFilter === 1 ? '透水' : lastFilter === -1 ? '映光' : '偏振'
      const next = lastFilter === 1 ? '增强倒影' : lastFilter === -1 ? '关闭偏振' : '减弱水面反光'
      change('polarize', label)
      filter.dataset.filter = label
      filter.setAttribute('aria-pressed', String(!!lastFilter))
      filter.setAttribute('aria-label', label + ' · ' + next)
      filter.title = next + '　F4'
    }
    const frameFocus = aim.picture
    const mode = frameFocus?.mode ?? 0
    const warming = frameFocus?.warming
    const text = warming ? '镜头准备中' : mode === 2 ? '焦点已锁定' : mode === 1 ? '中心追焦' : '开启景深'
    if (aperture.dataset.plane !== text || aperture.disabled !== (!frameFocus || !!warming)) {
      aperture.dataset.plane = text
      change('aperture', text)
      aperture.setAttribute('aria-pressed', String(!!mode))
      aperture.disabled = !frameFocus || !!warming
      aperture.title = !frameFocus
        ? '需低空 WebGPU 光照'
        : (mode === 2 ? '关闭景深' : mode === 1 ? '锁定当前焦点' : '开启中心追焦') + '　F2'
    }
    const d = frameFocus?.distance
    put(
      'plane',
      !mode ? '' : d ? '焦平面 ' + (d >= 12000 ? '∞' : d < 120 ? d.toFixed(2) + ' m' : range(d)) : '测焦中',
    )
    const action = aim.tracking ? '解除跟随' : outlook ? '对准' + outlook.subject : '跟随目标'
    if (action !== lastHold) {
      lastHold = action
      nextRead = 0
      followLens.setAttribute('aria-pressed', String(aim.tracking))
      optics.classList.toggle('da-locked', aim.tracking)
      change('frame', action)
      followLens.setAttribute('aria-label', action)
    }
    if (waiting || t >= nextRead) {
      const hit = !waiting && view.soundLens()
      put('slant', waiting ? '更新中' : hit ? range(hit.range) : '—')
      const behind = aim.tracking && hit && hit.range + max(3, aim.distance * 0.002) < aim.distance
      const ridge = hit && aim.tracked && !aim.tracked.slewing
      put('masked', behind || ridge ? '地形遮挡' : '')
      if (place.disabled !== !hit) place.disabled = !hit
      nextRead = waiting ? 0 : t + 0.123
    }
    const title = automatic
      ? '请先按 X 解除引导，再标记地表'
      : place.disabled
        ? '俯视地表，测程 12 km'
        : '设为导航点　G'
    if (place.title !== title) place.title = title
  }
  const director = flightDirector(box, scaled, put)
  const profile = $('.da-profile')
  const compassRose = compass(scaled($('.da-bearing canvas'))),
    radar = nearby(scaled($('.da-plot canvas')), plan),
    markers = finder(scaled(scope), plan, hits)
  const program = $('.da-program'),
    rail = $('.da-rail')
  const sticks = [...box.querySelectorAll('[data-stick]')]
  let sample = 0,
    recovering = '',
    phase
  function showPhase() {
    put('phase', recovering || phase)
  }
  function showLeg(s, leg, inspecting) {
    const fresh = box.dataset.phase !== s.phase || program.hidden
    box.classList.toggle('da-guided', !!leg)
    program.hidden = !leg
    $('.da-path').hidden = !!leg
    $('.da-hint').hidden = !!leg
    $('.da-touch').hidden = !!leg || inspecting
    $('.da-keyline').hidden = !!leg && !leg.abort
    nodes.get('effect').hidden = !leg?.effect
    for (const key of ['course', 'gear', 'scan']) if (btn(key)) btn(key).hidden = !!leg
    for (const b of sticks) b.disabled = !acceptsControls(s, Number(b.dataset.stick))
    if (!leg) return
    put('leg', leg.name)
    put('goal', leg.goal)
    put('seconds', leg.seconds)
    put('instruction', leg.note)
    put('effect', leg.effect)
    rail.setAttribute('aria-valuenow', String(round(leg.fraction * 100)))
    rail.setAttribute('aria-valuetext', leg.name + ' · 本段剩余 ' + leg.seconds + ' 秒')
    rail.classList.toggle('da-reset', fresh)
    rail.style.setProperty('--travel', leg.fraction * 100 + '%')
  }
  function update(s, animal, warning, roadside = 0, bloom, inspection = 0, held = false, patrols, reversePatrol = false, eyes) {
    const low = s.phase === 'air' || s.phase === 'settle' || s.phase === 'ground' || s.phase === 'lift'
    // Above the landing radar's range the server sends sea-level altitude
    // in both fields. Announce ground clearance only with a surface survey.
    const surveyed = low && s.height <= 6000
    const park = s.phase === 'ground'
    showCircuit(s)
    const yard = btn('yardcam')
    const viewing = roadside === 7 || roadside === 8
    const tour = onTower(roadside)
    const site = park ? plantAt(plan.chart,s.surface?.site) : 0
    const field = !site && nearbyBuilding(plan.chart,s)
    if (factory) {
      const shown = !tour && (site || field)
      if (factory.hidden === !!shown) factory.hidden = !shown
      const title=field?'设施':'厂区'
      if (factory.lastElementChild.textContent!==title) {
        factory.lastElementChild.textContent=title
        factory.title='近看'+title+'　7'
      }
      if (factory.getAttribute('aria-pressed') !== String(viewing))
        factory.setAttribute('aria-pressed',String(viewing))
    }
    const onSite = !!site && roadside===7
    if (inspect.hidden === onSite) inspect.hidden = !onSite
    if (onSite) {
      const title = '看' + millCaption(nextMillWindow(site,inspection))
      if (inspect.lastElementChild.textContent !== title) {
        inspect.lastElementChild.textContent = title
        inspect.title = title + '　9'
      }
    }
    const freight = (roadside >= 9 && roadside <= 13) || tour
    const berth = !onSite && cargoDeck(plan.chart, s)
    const atBridge = berth && freight && !tour
    const atTower = berth && tour
    const openTower = berth && !tour && !animal
    if (tower.hidden === openTower) tower.hidden = !openTower
    if (liftPause.hidden === atTower) liftPause.hidden = !atTower
    stations.classList.toggle('da-survey', atTower)
    liftStops.forEach((button, i) => {
      const mode = towerStart + i
      const show = atTower && (mode < patrolStart || !!patrols?.[mode - patrolStart])
      if (button.hidden === show) button.hidden = !show
      const selected = String(roadside === mode)
      if (button.getAttribute('aria-pressed') !== selected) button.setAttribute('aria-pressed', selected)
    })
    if (atTower) {
      const label = held ? '继续' : '暂停'
      if (liftPause.lastElementChild.textContent !== label) {
        liftPause.lastElementChild.textContent = label
        liftPause.title = label + '移动镜头　5'
      }
    }
    if (gallery.hidden === atBridge) gallery.hidden = !atBridge
    if (gallery.getAttribute('aria-pressed') !== String(roadside === 11))
      gallery.setAttribute('aria-pressed', String(roadside === 11))
    if (bearing.hidden === atBridge) bearing.hidden = !atBridge
    if (bearing.getAttribute('aria-pressed') !== String(roadside === 12))
      bearing.setAttribute('aria-pressed', String(roadside === 12))
    if (gangway.hidden === atBridge) gangway.hidden = !atBridge
    if (gangway.getAttribute('aria-pressed') !== String(roadside === 13))
      gangway.setAttribute('aria-pressed', String(roadside === 13))
    if (cargo.hidden === berth) cargo.hidden = !berth
    if (berth) {
      const label = cargoCaption(nextCargoView(roadside))
      if (cargo.lastElementChild.textContent !== label) {
        cargo.lastElementChild.textContent = label
        cargo.title = label + '　9'
      }
    }
    const bay = viewing || freight ? -1 : roadside - 3
    const marshal = bay >= 0 && park && s.crew?.find((q) => q.id === 4 * s.surface?.site + bay + 1)
    const vehicle =
      !viewing && !freight && roadside && park && s.service?.find((v) => v.id === s.surface?.site * 2 + (bay >= 0 ? 1 : roadside))
    focusSwitch(platformFocus, marshal ? eyes : null)
    const staffed = !tour && park && s.surface?.site >= 0 && s.crew?.length === 4
    const visible = staffed || !!field || atTower
    if (stations.hidden === visible) {
      stations.hidden = !visible
    }
    stops.forEach(b=>{ if(b.hidden===staffed)b.hidden=!staffed })
    const coach = staffed && s.service?.find((v) => v.id === s.surface.site * 2 + 1)
    if (staffed)
      stops.forEach((b, index) => {
        const pressed = String(bay === index)
        const flow = coach?.flow?.[index] || 0
        if (b.dataset.flow !== String(flow)) {
          b.dataset.flow = String(flow)
          const event = flow ? (flow > 0 ? '上' : '下') : ''
          b.querySelector('em').textContent = event
          b.title =
            roadStops[coachStages[index]] +
            '站镜头　' +
            (index + 1) +
            (event ? '　' + (Math.abs(flow) === 1 ? '黄衣' : '青衣') + '乘客' + event + '车' : '')
          b.setAttribute('aria-label', b.title)
        }
        if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed)
      })
    if (yard) {
      const show = park && s.surface?.site >= 0 && s.service?.length === 2
      if (yard.hidden === show) yard.hidden = !show
      if (!show && yard.getAttribute('aria-pressed') === 'true') yard.setAttribute('aria-pressed', 'false')
      if (show) {
        change(
          'yardcam',
          roadside === 1 ? '看货运车' : roadside === 2 ? '返回舰船' : marshal ? '看接驳车' : '地勤镜头',
        )
        const pressed = String(!!vehicle)
        if (yard.getAttribute('aria-pressed') !== pressed) yard.setAttribute('aria-pressed', pressed)
      }
    }
    const ok = trackable(s)
    const leg = flightProgram(s)
    showLeg(s, leg, onSite || freight || !!marshal)
    box.classList.toggle('da-freight', freight)
    director.update(s)
    box.dataset.phase = s.phase
    box.classList.toggle('da-watching', !!animal)
    box.classList.toggle('da-at-stop', !!marshal)
    phase = s.phase === 'air' && !surveyed ? '高空飞行' : phases[s.phase]
    showPhase()
    put('coords', position(s.at, low ? 4 : 2))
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
    put('sense', surveyed ? '离地净空' : '海拔高度')
    put('height', range(surveyed ? s.skids : s.height))
    const throttle = round(s.throttle * 100)
    put('throttle', throttle + '%')
    put('heat', round(s.heat) + '%')
    const engine = low && plan.chart.air > 0
    put('wind', engine ? speed(hypot(...s.wind)) : '—')
    put('grade', surveyed ? s.surface.grade.toFixed(1) + '°' : '—')
    put('vs', speed(s.vs))
    put(
      'gear',
      s.gear < 0.01 ? '收拢' : s.gear > 0.99 ? (park ? '承重' : '放下') : round(s.gear * 100) + '%',
    )
    bar('.da-band', abs(s.throttle))
    bar('.da-heat', s.heat / 100)
    $('.da-heat').classList.toggle('hot', s.hot || s.heat > 84)
    const entry = s.vista && !s.circuit && plan.chart.monuments?.find((m) => m.index === s.vista)
    put('label', s.recall ? '归还登陆舰' : entry ? entry.name : label(plan, s.target, s.mark))
    put('distance', s.recall ? '' : range(s.distance))
    const outlook = s.target === 20 && !s.recall && overlookAt(plan.chart, s.mark)
    put(
      'type',
      s.recall
        ? '母舰会合'
        : entry
          ? '穿越入口'
          : outlook
            ? '观景航点'
            : (s.tourLeft ? '返回 ' : '') + badge(s.target) + '　' + approachName(plan, s.target),
    )
    put(
      'bearing',
      s.recall
        ? ''
        : outlook && !s.auto && s.distance < 20
          ? 'B 镜头 · T 对准'
          : s.distance < 4
            ? s.phase === 'air' && s.height - s.focus.h > 5
              ? '正下方'
              : '已抵达'
            : '方位 ' + heading(s.bearing),
    )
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
    put(
      'guidance',
      s.circuit
        ? s.circuit < 0
          ? '巡航暂停'
          : s.series?.length
            ? '本区连飞'
            : s.vista
              ? '巨构穿越'
              : '绕港巡航'
        : park
          ? '已着陆'
          : s.auto
            ? '航线引导'
            : '手动驾驶',
    )
    // The landing radio still checks F, but an altitude warning here
    // would ask pilots to descend into the machinery during a fly-through.
    put(
      'landing',
      s.tourLeft ? '航线剩余 ' + range(s.tourLeft) : low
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
    nodes.get('landing').classList.toggle('can-land', !s.risk && low && !s.tourLeft)
    // The radio retains a brake acknowledgement for 24 ticks. Drop it
    // as soon as this frame shows thrust in either direction, even if
    // the pilot begins accelerating again before the message expires.
    const oldBrake = s.message === '悬停制动 · 油门归零' && throttle !== 0
    const tourLabel = roadside >= patrolStart
      ? '巡检艇 · ' + (reversePatrol ? '迎面' : '跟飞') + '　·　再按 ' + towerKeys[roadside - towerStart] + ' 换向'
      : '塔冠 · ' + towerViews[roadside - towerStart]
    let notice = tour
      ? tourLabel + (held ? '　·　镜头已停' : '') + '　·　9 回舰'
      : freight
      ? roadside === 9 ? '货桥　·　9 索道　·　Home 回舰' : (roadside === 13 ? '检修步道' : roadside === 12 ? '承重销' : roadside === 11 ? '值班廊' : '索道') + '　·　9 或 Home 回舰'
      : roadside===8 && field ? siteLabel(field)+'　·　7 返回舰船'
      : viewing ? (inspection ? millCaption(inspection) : '厂区') + '　·　' + visibleProcess(site) + '　·　7 返回舰船'
      : field ? siteLabel(field)+'　·　7 近看' : ''
    if (marshal && vehicle?.boards?.[bay]) {
      const clock = vehicle.boards[bay]
      const t = Math.ceil(Math.abs(clock) / 5)
      const rider = s.riders?.find((v) => v.bay === bay)
      const cue = rider?.step
        ? rider.turn > 0
          ? '乘客登车'
          : '乘客下车'
        : rider?.sit
          ? '乘客就座'
          : marshal.clear
            ? '放行'
            : marshal.guide
              ? '引导进站'
              : marshal.check
                ? '核对班次'
                : marshal.stride > 0 && marshal.stride < 8
                  ? '前往站台'
                  : marshal.stride > 8 && marshal.stride < 16
                    ? '返回值守'
                    : clock < 0
                      ? '停靠中'
                      : '候车'
      notice =
        roadStops[coachStages[bay]] +
        '站　·　' +
        cue +
        '　·　' +
        t +
        (clock < 0 ? ' 秒后发车' : ' 秒后抵达')
    } else if (vehicle) {
      const station = roadStops[vehicle.stop]
      const type = roadside === 1 ? '接驳车' : '货运车'
      const span = Math.ceil(Math.abs(vehicle.ticks) / 5)
      const arrival = vehicle.ticks < 0
      const timing = arrival ? span + ' 秒后发车' : span + ' 秒后抵达'
      notice = type + '　' + (arrival ? '停靠 ' : '驶向 ') + station + '　' + timing
    }
    const parked = (tour || marshal) && s.message?.startsWith('支脚承重')
    put('message', warning || (oldBrake || parked ? '' : s.message) || '')
    put('stopclock', notice)
    const progress = s.reading ? (s.pulse || 0) / 13 : 0
    $('.da-tally i').hidden = !progress
    bar('.da-tally', progress)
    put(
      'tip',
      s.circuit
        ? '0 驾驶席　·　拖动环视　·　U 隐藏界面　·　X 接管'
        : park
        ? tour
          ? '1–4 或 6 切换　·　拖动环视　·　5 ' + (held ? '继续' : '暂停') + '　·　U 隐藏界面'
          : freight
          ? '拖动环视　·　滚轮缩放　·　U 隐藏界面'
          : marshal
          ? eyes == null ? '1–4 选站　·　滚轮缩放　·　Home 返回舰船' : '1–4 选站　·　滚轮拉近　·　F2 追焦　·　Home 回舰'
          : vehicle
            ? 'Z 切换　·　拖动环视　·　Home 返回舰船'
            : 'W 起飞　·　拖动环视　·　滚轮缩放'
        : low
          ? 'W S 调速　 A D 转向　 I K 升降　 Shift 加力'
          : available(plan, 0)
            ? 'H 星下点下降　 R 前往目标　 N 切换目标'
            : clouds
              ? 'R 前往信号　 C 扫描　 B 轨道镜头'
              : 'R 前往信号源　 C 扫描　 N 切换目标',
    )
    change('course', s.auto && ok ? '解除' : '引导')
    const limit = s.phase === 'air' && s.risk
    change('gear', park ? '起飞' : limit ? '复核' : '着陆')
    change('brake', leg?.abort || '制动')
    const brake = btn('brake')
    brake.title = leg?.abort ? 'X　' + leg.abort + ' · ' + leg.effect : '制动　X'
    if (btn('direct')) {
      btn('direct').hidden = s.phase !== 'orbit'
      btn('direct').disabled = s.phase !== 'orbit'
      btn('orbit').hidden = leg ? !leg.rise : s.phase === 'orbit'
      btn('orbit').disabled = btn('orbit').hidden
    }
    const gear = btn('gear')
    if (gear) {
      gear.disabled = !low || !ok
      gear.classList.toggle('da-limit', !!limit)
      if (limit) {
        gear.title = limit + ' · 按 F 重新申请着陆'
        gear.setAttribute('aria-label', '复核着陆条件 · ' + limit)
      }
    }
    btn('return').disabled = !!s.recall || s.phase === 'board'
    btn('lens').hidden = (!low && !(clouds && s.phase === 'orbit')) || !!leg
    btn('course').disabled = !ok
    brake.disabled = !!leg && !leg.abort
    btn('next').disabled = !ok
    if (btn('native')) btn('native').disabled = !ok
    for (const b of box.querySelectorAll('[data-air=scan]')) {
      b.classList.toggle('da-ready', sensor && !s.err)
      b.disabled = !!leg || !sensor || !!s.reading
      b.title = s.err || '启动扫描　C'
    }
    if (locatorStrip) {
      const sample = coreTarget(s.target)
      locatorStrip.hidden = !sample && !organisms
      change('observe', sample ? '环绕观察' : '生态观察')
      btn('observe').disabled = !!leg
      const near = sample && fieldSubject(plan.chart, s, -s.target)
      put(
        'bio',
        sample
          ? near
            ? '拖动环视'
            : '靠近至 1 km'
          : s.life?.length
            ? '探测到 ' + s.life.length + ' 个个体'
            : low
              ? 'Y 搜索新物种'
              : '低空可观察',
      )
    }
    const group = observationGroup(plan.chart, s, animal)
    const possible = plan.chart.terrain === 7 && (animal?.kind === 3 || animal?.kind === 4)
    if (closeup.hidden === possible) closeup.hidden = !possible
    if (collect.hidden !== !!bloom) collect.hidden = !!bloom
    if (study.classList.contains('da-flower') !== !!bloom) {
      study.classList.toggle('da-flower', !!bloom)
      members.setAttribute('aria-label', bloom ? '切换花丛' : '切换观察个体')
      const arrows = members.querySelectorAll('button')
      for (const [i, arrow] of arrows.entries()) {
        const label = (i ? '下一' : '上一') + (bloom ? '丛' : '只')
        arrow.setAttribute('aria-label', label)
        arrow.title = label + '　' + (i ? ']' : '[')
      }
    }
    const blur = bloom ? bloom.blur : animal && !animal.sample ? eyes : null
    study.classList.toggle('da-meadow', possible || blur != null)
    focusSwitch(blurButton, blur)
    change('flowerFocus', bloom ? '景深' : '眼部追焦')
    change('flowerView', bloom ? '回到跟拍' : '看花')
    const solitary = (bloom?.count ?? group.length) < 2
    if (members.hidden !== solitary) members.hidden = solitary
    if (bloom) put('member', bloom.current + ' / ' + bloom.count)
    else if (group.length > 1)
      put('member', group.findIndex((q) => q.id === animal.id) + 1 + ' / ' + group.length)
    study.classList.toggle('da-sample', !!animal?.sample)
    if (bloom) {
      const daisy = bloom.type === 4
      put('instrument', '草甸近摄')
      put('spec', '原地观察')
      put('animal', daisy ? '金心白花' : '紫色风铃')
      put('study', '拖动环视　·　滚轮拉近　·　双击复位')
      put(
        'description',
        daisy
          ? '从斜上方看，白色花瓣绕着一小簇金黄的花心。'
          : '弯茎下的花钟朝外张开，绕到正面看五点金色花药。',
      )
    } else if (animal?.sample) {
      const k = animal.sample
      const item = plan.supplies[k - 8]
      const bits = s.log || plan.log
      const resolved = !!(bits?.handed & (1 << (k - 3)))
      const seen = logged(bits, k)
      const status = resolved ? '已交接' : seen ? '已封存 · 返舰交接' : s.reading === k ? hint : '待采样'
      put('instrument', badge(k) + '　岩芯')
      put('spec', '距本舰 ' + range(animal.distance))
      put('animal', item?.name || label(plan, k))
      put('study', (item ? item.units + ' 单位　·　' : '') + status)
      put('description', fieldNotes[item?.id] || '拖动环视，滚轮缩放。完成采样后返舰交接。')
      collect.disabled = collect.disabled || s.candidate !== k || !!s.err || seen
      collect.classList.toggle('da-ready', !collect.disabled)
      const text = seen ? '已收录' : s.reading === k ? '采集中' : '采样'
      if (collect.getAttribute('aria-label') !== text) {
        collect.querySelector('span').textContent = text
        collect.setAttribute('aria-label', text)
      }
      if (!seen && s.err) put('study', s.err)
    } else if (animal) {
      if (collect.getAttribute('aria-label') !== '扫描') {
        collect.querySelector('span').textContent = '扫描'
        collect.setAttribute('aria-label', '扫描')
      }
      put('instrument', '生态观测阵列')
      const v = species[animal.kind]
      put('spec', v.habitat + '　/　' + v.scale)
      const crown = animal.kind === 3 && combScale(animal.id, animal.small) > 0.5
      put('animal', v.name + (animal.small ? '　幼体' : crown ? '　长角' : ''))
      // Rest starts with a braking interval. A grazer beyond the
      // clearing may also walk home before it settles down.
      let behaviour = wildStates[animal.state ?? 0]
      if (animal.state === 4) {
        if (animal.speed > 0.2) behaviour = '移动中'
        else if (animal.graze > 0.94) behaviour = '低头取食'
      }
      put(
        'study',
        behaviour +
          '　·　' +
          speed(animal.speed) +
          (logged(s.log, animal.kind + 13) ? '　·　已收录' : '　·　待收录'),
      )
      put('description', v.note)
      collect.disabled = collect.disabled || s.candidate !== 13 + animal.kind
    }
  }
  return {
    update,
    dispose,
    sky,
    pick(clientX, clientY) {
      if (!hits.length) return
      const rect = scope.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const x = ((clientX - rect.left) * scope.clientWidth) / rect.width,
        y = ((clientY - rect.top) * scope.clientHeight) / rect.height
      return hits.find((q) => x >= q.left && x <= q.right && y >= q.y - 17 && y <= q.y + 19)?.k
    },
    draw(s, view, t, observing, deferredMs) {
      // An old view cannot project fresh contacts. Keep the compass,
      // radar and terrain profile live, and skip notices for fast replies.
      const waiting = deferredMs != null
      // Keep the controls under a held finger until the pilot lets go.
      const reading = !!view.readingPanel?.()
      if (box.classList.contains('da-reading') !== reading && !box.querySelector('.da-held'))
        box.classList.toggle('da-reading', reading)
      // Labels on a 7 m vehicle would hide its doors and route sign.
      // The radar, terrain profile and bearing still refer to the ship.
      const screenLabels = !waiting && !view.serviceCamera?.()
      if (scope.hidden === screenLabels) scope.hidden = !screenLabels
      let label = ''
      if (waiting && deferredMs >= flightTickMs) {
        if (observing) label = '观察区 · 地表更新'
        else if (view.observed?.()) label = '返回本舰 · 地表更新'
        else if (s.phase === 'air') label = '飞行中 · 地表更新'
      }
      if (recovering !== label) {
        recovering = label
        $('.da-place').classList.toggle('da-recovering', !!recovering)
        showPhase()
      }
      readCamera(view, t, waiting, s.auto, s.target === 20 && !s.recall && overlookAt(plan.chart, s.mark))
      if (observing || !screenLabels) hits.length = 0
      if (!observing) {
        const target = steering(s, view.c)
        // Canvas text resolves fonts against the document. Finish the
        // labelled layers before changing the text of the instruments.
        compassRose(s, target, target?.course ?? groundCourse(s, view.c))
        // Repaint newly revealed instruments on the first measured frame,
        // even if the previous size was sampled a few milliseconds ago.
        if (resized || t > sample + 0.09) {
          radar(s)
          sample = t
        }
        if (screenLabels) markers(s, view, t)
        director.draw(s, view, t, target, resized)
        // The profile is folded while reading a display. Keep its live
        // terrain warning beside the landing conditions.
        const danger = box.classList.contains('da-reading') && !profile.hidden && profile.dataset.tone === 'danger'
        put('impact', danger ? nodes.get('margin').textContent : '')
        resized = false
        put('heading', heading(s.yaw))
      }
    },
  }
}
