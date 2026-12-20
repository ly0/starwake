import { diverted } from './interdiction.js'
import { velocityStrip, syncVelocity } from './warpgraph.js'
import { manifest, separation, KM_AU } from './astrometry.js'
import { stars, inDeep, pairedLabel, plateColor, gateType, passages, gradeTint } from './galaxy.js'
import { transitPlot } from './orrery.js'
import { transverse } from './transect.js'
import { courseSpeed, flightDistance } from './course.js'
import { gateSymbol, icon, escapeHTML as esc, dist } from './icons.js'

export { manifest } from './astrometry.js'

export const coursePercent = (info) =>
  Math.max(0, Math.min(99, Math.round(100 * (info.inbound ? info.phase : info.at / info.au))))
export function localLeg(info) {
  const away = info.at < info.left
  const km = (away ? info.at : info.left) * KM_AU
  const edge = km < 599999 ? flightDistance(km) : ''
  if (!edge) return '巡航'
  return (away ? '离场 ' : '进场 ') + edge
}
export function flightInstruments(s) {
  const info = manifest(s)
  const root = document.querySelector('#passage')
  const active = !!info && !info.aligning
  root.hidden = !active
  root.parentElement.classList.toggle('in-transit', active)
  if (!info) return null
  // Lay out the route once during calibration while the overview is still
  // visible. No flight control is exposed until the server confirms cross.
  const { a, from, to, exit, name } = info
  const key = [a.id, from, to, exit?.id, info.group, info.shiftM, info.inbound?.intercept?.shift, info.inbound?.screened, info.inbound?.ticks, info.inbound?.rate, info.inbound?.entry, name].join(':')
  if (active || root.dataset.flight !== key) {
    if (root.dataset.flight !== key) {
      root.dataset.flight = key
      root.dataset.lane ||= 'chord'
      const shift = info.shiftM
        ? `<span class="approach-shift" data-shift-m="${info.shiftM}" title="出口有其他舰船，落点沿同一半径避让。数字表示新旧落点之间的直线距离。">避让 ${info.shiftM.toLocaleString('en-US')} m</span>`
        : null
      const diversion = info.inbound?.intercept
      const event = diversion
        ? `<div class="approach-brief net-warning">${icon('scan',16)}<span>${diverted(diversion)}</span><b>后续指令已取消</b></div>`
        : exit
        ? `<div class="approach-brief">${icon(gateSymbol(gateType(a, exit)), 18)}${shift || `<span>${passages[gateType(a, exit)]}星门</span>`}<b>${exit.name} <em style="color:${gradeTint(exit.security)}">${exit.security.toFixed(1)}</em></b></div>`
        : `<div class="approach-brief">${icon('location', 16)}${shift || '<span>目的航区</span>'}<b>${esc(name)}</b></div>`
      root.innerHTML = `<div class="heading">${icon('orbit', 16)}${info.group ? '编队折航 ×' + info.group : '星系折航'}<span class="grow"></span><strong>${a.name}</strong>
      <div class="approach-mode" role="group" aria-label="航迹视角">
        <button data-lane="chord" title="沿航程的正侧投影，刻度表示实际里程">等比</button>
        <button data-lane="chart" title="压缩轨道以区分各个航点，图上间距仅作示意">示意</button></div>
       </div>
       <button class="approach-chart" data-act="approachChart" title="在轨道图中查看航点">
        <canvas width="640" height="380" aria-label="本次折航航迹"></canvas>
        <span>${icon('focus', 13)}</span>
       </button>
       <div class="approach-points"><span>${pairedLabel(a, from, to)}</span><i></i><span class="leg-step"></span><i></i><span class="flight-end" title="${esc(name)}">${info.fix?.name ? esc(info.fix.name) : pairedLabel(a, to, from)}</span></div>
       <div class="approach-readout"><span>剩余 <b></b></span><span class="warp-rate"></span><span title="仅指退出跃迁的剩余时间，不包含接近和停靠">退出 <strong></strong></span></div>
       ${velocityStrip(info.inbound) || '<div class="approach-progress"><i></i></div>'}
       ${event}
       ${info.inbound?.screened?'<div class="screen-leg"><span>反拦截器</span><b>本航程保留原落点</b></div>':''}
       <div class="approach-links"><button type="button" class="approach-button" data-act="scopeCourse">${icon('optical', 14)}航程观测</button>${s.features?.movingSweep ? '<button class="approach-button" data-act="longwave" title="折航中连续测向 · Shift+D">测向</button>' : ''}${inDeep(from) || inDeep(to) ? '' : '<button class="approach-button" data-act="recordPass">保存航标</button>'}<button class="approach-button" data-act="approachChart">到达轨道 ${icon('right', 13)}</button></div>`
    }
    for (const b of root.querySelectorAll('[data-lane]')) {
      b.setAttribute('aria-pressed', String(b.dataset.lane === root.dataset.lane))
      b.onclick = () => {
        root.dataset.lane = b.dataset.lane
        flightInstruments(s)
      }
    }
    courseMeters(root, info)
  }
  return info
}

function courseMeters(root, info) {
  const { a, from, to, au, at, speed, remaining, left } = info
  const phase = at / au
  const marker = root.querySelector('[data-act="recordPass"]')
  if (marker) {
    marker.disabled = Math.min(at, left) * KM_AU < 3010
    marker.title = marker.disabled
      ? '请驶离航点 3,000 km 后记录'
      : '记录本舰经过的深空坐标 [Shift+B]'
  }
  const step = root.querySelector('.leg-step')
  step.textContent = localLeg(info)
  step.title =
    at < info.left ? '本段已飞里程，沿航标间的航线计量' : '抵达本段落点前的剩余里程，不含落距'
  root.querySelector('.approach-readout b').textContent = flightDistance(left * KM_AU)
  root.querySelector('.warp-rate').textContent = courseSpeed(speed)
  root.querySelector('.approach-readout strong').textContent = remaining.toFixed(1) + ' s'
  if (info.inbound?.ticks) syncVelocity(root, info.inbound, info.phase)
  else root.querySelector('.approach-progress i').style.width = 100 * phase + '%'
  const canvas = root.querySelector('canvas')
  const draw = root.dataset.lane === 'chart' ? transitPlot : transverse
  canvas.dataset.phase = info.phase
  canvas.dataset.fraction = phase
  canvas.dataset.km = au * KM_AU
  canvas.setAttribute(
    'aria-label',
    '航程 ' +
      separation(au) +
      '，已飞 ' +
      (at ? separation(at) : '0 km') +
      '，还剩 ' +
      flightDistance(left * KM_AU),
  )
  draw(canvas.getContext('2d'), a, from, to, phase, info.fix?.name)
}

// The server continues to own time of arrival. The live camera, route,
// altitude, countdown and both high-orbit gauges may look ahead together
// by at most one tick. Never feed display interpolation into records.
export function flightPulse(s, info, trip) {
  const root = document.querySelector('#passage')
  if (!trip || root.hidden || !root.querySelector('canvas')) return
  const duration = info.time - 2.6
  const v = {
    ...info,
    at: trip.travelled / KM_AU,
    left: trip.remaining / KM_AU,
    speed: trip.speed,
    remaining: Math.max(0.1, duration - trip.elapsed),
    phase: trip.elapsed / duration,
  }
  courseMeters(root, v)
  const set = (selector, text) => {
    const q = document.querySelector(selector)
    if (q && q.textContent !== text) q.textContent = text
  }
  set('#banner [data-fold-progress]', String(coursePercent(v)))
  set('#banner .course-bearing b', flightDistance(trip.remaining))
  set('#speed', v.remaining.toFixed(1))
  document
    .querySelector('#arc')
    .setAttribute('stroke-dasharray', Math.min(322, 322 * v.phase) + ' 450')
  s.gateWatch?.pulse(v)
}

export function approachText(s) {
  const m = s.self
  if (m.action !== 'jump') return ''
  const e = s.entities.find((e) => e.id === m.target)
  if (!e) return ''
  const a = stars[s.scene.sector.id],
    b = stars[e.variant - 1]
  const tier = gateType(a, b)
  return `<span class="jump-intro" style="--plate:${plateColor[tier]}">${icon(gateSymbol(tier), 15)} ${m.gateMode === 'auto' ? '自动进门' : passages[tier]}${m.gateMode === 'auto' ? '' : e.distance > 5 ? '星门' : '接入'}　${b.name} <b style="color:${gradeTint(b.security)}">${b.security.toFixed(1)}</b>　${dist(e.distance)}</span>`
}
