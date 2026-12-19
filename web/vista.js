import { escapeHTML as esc, icon } from './icons.js'
import {
  stars,
  groups,
  regions,
  bodyCode,
  stationName,
  gateDest,
  portList,
  gateSite,
  starNumber,
} from './galaxy.js'
import { structure } from './dimensions.js'
import { formatLength } from './lightyear.js'
import { orbitOf, KM_AU } from './astrometry.js'
import { sightline, previousSite } from './altitudeindex.js'
import { deckSurvey } from './terminatorindex.js'
import { solarExposure } from './daylight.js'
import { steer } from './macroview.js'
import { viewAngle } from './vistalens.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const km = (v) => Math.round(v).toLocaleString('en-US') + ' km'
const wide = (q) => {
  const diameter = (q.half * 360) / Math.PI
  return diameter >= 1
    ? diameter.toFixed(2) + '°'
    : diameter * 60 >= 1
      ? (diameter * 60).toFixed(2) + '′'
      : (diameter * 3600).toPrecision(3) + '″'
}
function label(a, i) {
  const dest = gateDest(a, i)
  return dest == null ? stationName(a.id, i).split(' · ').at(-1) : stars[dest].name + '门'
}
function option(a, i) {
  return (gateDest(a, i) == null ? bodyCode(a.ways[i]) : gateSite(a, i)) + ' · ' + label(a, i)
}
const percentage = (x) =>
  x === 0 || x === 1
    ? 100 * x + '%'
    : x < 0.0005
      ? '<0.05%'
      : x > 0.9995
        ? '>99.95%'
        : (x * 100).toFixed(1) + '%'
const widthLabel = (km) =>
  km < 0.001
    ? (km * 1e5).toFixed(2) + ' cm'
    : km < 1
      ? (km * 1e3).toFixed(1) + ' m'
      : km.toFixed(2) + ' km'
const controls = `<div class="vista-cover" aria-label="双击设施近摄测距，双击空处复位，拖动环视"></div>
<div class="vista-ui">
  <div class="vista-cross" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="vista-pins" aria-hidden="true"><b>A</b><b>B</b></div>
  <div class="vista-head">
    <div class="vista-lead" aria-live="polite"></div>
    <div class="vista-tools">
      <button data-eye="focus" title="近摄测距 (F)，可双击任意舱壁对准" aria-label="近摄测距" aria-pressed="false">${icon('focus', 17)}<span>近摄</span></button>
      <button data-eye="limb" title="沿影界查看恒星可见率 (L)" aria-label="影界" hidden>${icon('flare', 17)}<span>影界</span></button>
      <button data-eye="plot" title="在星系轨道图上量两端距离 (M)" aria-label="量站门">${icon('ruler', 17)}<span>量站门</span></button>
      <button data-eye="reset" title="相机复位 (R)" aria-label="复位">${icon('reset', 17)}</button>
      <button data-eye="hide" title="隐藏读数 (H)，轻点恢复" aria-label="隐藏读数">${icon('optical', 17)}</button>
      <button data-eye="exit" title="返回星图 (Esc)" aria-label="关闭外景">${icon('close', 18)}</button>
    </div>
  </div>
  <div class="vista-foot">
    <div class="vista-sheet"></div>
    <div class="vista-sun" aria-live="polite"></div>
    <div class="vista-depth">
      <div class="vista-read"><span>光学倍率</span><strong data-optical></strong></div>
      <div class="vista-read"><span>镜头至表面</span><strong data-depth></strong></div>
      <div class="vista-read"><span data-origin>该点至信标</span><strong data-beacon></strong></div>
      <div class="vista-scale" title="表面交点处、垂直于镜头轴线的平面比例尺"><span data-scale></span><i></i></div>
    </div>
    <div class="vista-ruler"></div>
    <div class="vista-focal">垂直视场 <span data-focus-cone></span>　·　拖动瞄准　·　滚轮变焦　·　F 返回全景　·　空格切换站门</div>
    <div class="vista-legend">蓝至金对应 A 至 B　·　<span>亮线标出主星中心刚好露出的位置　·　</span>H 查看自然光　·　L 返回普通外景</div>
    <div class="vista-tip">垂直视场 <span data-vista-cone></span>　·　拖动环视　·　滚轮推拉　·　双击设施测距　·　空格切换站门　·　H 隐藏读数</div>
  </div>
</div>`

export function exteriorView(s, view, panel) {
  const dialog = document.querySelector('#vista')
  const el = (sel) => dialog.querySelector(sel)
  const active = () => dialog.open
  let state,
    datum,
    other,
    angular,
    previous,
    down,
    pan = false
  const fingers = new Map()
  const unzoom = () => Object.assign(state, { request: null, inspect: null, measurement: null })
  const reset = () => Object.assign(unzoom(), { pitch: 0, yaw: 0, dolly: 1 })
  function close() {
    fingers.clear()
    if (active()) dialog.close()
    document.body.classList.remove('vista-open')
    dialog.classList.remove('vista-clean', 'vista-split', 'vista-focused', 'vista-miss')
    dialog.replaceChildren()
    state = datum = previous = angular = null
  }
  function status() {
    const { site, old, split, limb } = state
    const { a, id, gate, way, design } = site
    const w = a.ways[way],
      alt = datum.alt
    const own = previousSite(a, way)
    const age = datum.epoch || own || previousSite(a, other)
    const gateWay = gate ? way : other
    const shift = a.feederSurvey?.includes(gateWay)
    const fixed = gate ? other : way
    const group = groups[a.group]
    const main = label(a, way)
    const ref = alt ? bodyCode(w) + (w[3] ? ' 卫星' : ' 行星') : '深空'
    const siteLabel = own ? (own === datum.epoch ? ' · 原址' : ' · 现址') : ''
    const dest = gate ? '星门' : '空间站'
    const target = alt ? '轨道高度' : '距最近行星球心'
    const height = alt ? km(alt.altitude) : formatLength(datum.near.km)
    const name = alt ? bodyCode(w) : bodyCode(a.ways[datum.near.n])
    dialog.dataset.site = id + '/' + way
    dialog.dataset.epoch = old ? 'former' : 'live'
    el('.vista-lead').innerHTML =
      `<div class="vista-tag"><i></i>外景模拟　/　${esc(regions[a.region].name)}　·　${esc(group.name)}　·　${esc(a.name)}　<small>№ ${starNumber(id)}</small></div>
    <div class="vista-title">${icon(gate ? 'gate' : 'station', 26)}<b>${esc(main)}</b><span>${ref}${siteLabel}</span></div>
    <div class="vista-tint">${esc(design)}　/　${dest}　·　静态星表</div>`
    if (shift && age === 'feeder') {
      const q = a.ways[fixed],
        p = stars[id].ways[gateWay],
        before = a.originGates[gateWay]
      const read = (v) => (Math.hypot(v[0] - q[0], v[1] - q[1], v[6] - q[6]) / KM_AU).toFixed(4)
      el('.vista-tint').textContent = `站门距离　原址 ${read(before)} → 现址 ${read(p)} AU`
    }
    el('.vista-sheet').innerHTML =
      `<div class="vista-read"><span>${target}</span><strong>${height}</strong></div>
    <div class="vista-read"><span>${name} 视直径</span><strong data-aperture>—</strong></div>
    <div class="vista-read vista-body"><span>${alt ? '距天体球心' : '最近行星'}</span><strong>${alt ? km(alt.center) : esc(a.name + ' ' + name)}</strong></div>
    ${age ? `<div class="vista-age" aria-label="查看${age === 'feeder' ? '门' : '港'}址 (A)"><button data-eye="former" aria-pressed="${!!old}" title="A 切换${age === 'feeder' ? '星门' : '中心港'}坐标">${age === own ? '原址' : age === 'port' ? '旧港址' : '旧门址'}</button><button data-eye="live" aria-pressed="${!old}">现址</button></div>` : ''}`
    const toggle = el('[data-eye=limb]')
    toggle.hidden = !limb
    toggle.setAttribute('aria-pressed', !!split)
    dialog.classList.toggle('vista-split', !!split)
    if (split) {
      const { line, beacon, dark, light } = limb
      const half = widthLabel(2 * line.pen)
      el('.vista-legend span').hidden = !limb.crosses
      el('.vista-tint').textContent =
        line.body.name + ' 遮光　/　半影全宽约 ' + half + '　/　设施跨度 ' + widthLabel(site.span)
      const read = (name, value) =>
        `<div class="vista-read"><span>${name}</span><strong>${esc(percentage(value))}</strong></div>`
      el('.vista-sun').innerHTML =
        `<div class="vista-caption" title="蓝至金为轮廓 A 到 B 的可见率变化。亮线处主星中心贴住天体边缘。恒星圆面可见比例，按天体掩食计算，未计设施自身遮挡及行星环">恒星可见率<span>半影宽约 ${half}</span></div>${read('轮廓 A', dark.fraction)}${read('轮廓 B', light.fraction)}${read('信标', beacon)}<div class="vista-read"><span>机位</span><strong data-eye-light>—</strong></div>`
    }
    el('[data-eye=plot]').hidden = !!old
    previous = null
    angular = el('[data-aperture]')
    drawPair()
  }
  function drawPair() {
    const { id, a, way, gate } = state.site
    const r = datum.other.find((row) => row.way === other)
    const start = gate ? other : way
    const end = gate ? way : other
    const choose = (i, all, isGate) => {
      const here = way === i
      const role = isGate ? '星门' : '空间站'
      const note = here ? '当前视点' : r === datum.other[0] ? '最近' + role : '切换到' + role
      const tag = datum.epoch && previousSite(a, i) === datum.epoch ? ' · 原址' : ''
      return `<div class="vista-end" data-active="${here}">
        <button data-eye="${isGate ? 'gate' : 'port'}" aria-pressed="${here}" title="查看${esc(option(a, i))}外景">${icon(isGate ? 'gate' : 'station', 20)}<span><small>${note}${tag}</small><b>${esc(label(a, i))}</b></span></button>
        <label>⌄<select aria-label="选择${role}" data-site-list="${isGate ? 'gate' : 'port'}">${all.map((k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${esc(option(a, k))}</option>`).join('')}</select></label>
      </div>`
    }
    el('.vista-ruler').innerHTML = `${choose(start, portList(id), false)}
      <button data-eye="swap" title="切换到对端视点，飞船位置不变" class="vista-leg">
      <small>${state.old ? (datum.epoch === 'feeder' ? '站至原门址' : '原址至门') : '站门直线距离'}</small><strong>${r.au.toFixed(4)} AU</strong><span>${km(r.km)}</span></button>
      ${choose(end, a.gates, true)}`
  }
  function select(id, way, partner = null, old = false) {
    const row = sightline(id, way, old, partner)
    if (!row) return
    if (!view.available) {
      s.scope.show(id, way, row.parent ?? row.near.n, 'survey')
      return
    }
    if (!active()) {
      dialog.innerHTML = controls
      document.body.classList.add('vista-open')
      dialog.showModal()
    }
    datum = row
    other = datum.other.find((o) => o.way === partner)?.way ?? datum.other[0].way
    if (state?.site?.id !== id || state?.site?.way !== way) {
      state = {}
      reset()
    }
    if (state.site?.epoch !== datum.epoch || !('limb' in state)) {
      state.site = structure(id, way, s.catalog, datum.epoch)
      unzoom()
      state.old = datum.old
      state.limb = deckSurvey(state.site, state.old)
      state.split = false
      state.pins = null
    }
    status()
    if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true })
  }
  function act(op) {
    if (!active()) return
    const { id, way, gate, a } = state.site
    if (op === 'exit') return close()
    if (op === 'plot' && !state.old) {
      const threshold = gate ? way : other
      const port = gate ? other : way
      // A receiving pilot needs the landing action, not another jump.
      // The camera can already be over the destination while the ship is at the gate.
      const inbound = s.scene?.sector?.id === id && orbitOf(s) === threshold
      const pair = {
        tab: 'orbits',
        system: id,
        way: inbound ? port : threshold,
        anchor: inbound ? threshold : port,
      }
      close()
      return panel.open('map', pair, true)
    }
    if (op === 'limb' && state.limb) {
      state.split = !state.split
      state.pins = null
      reset()
      return status()
    }
    if (op === 'focus') {
      if (state.inspect || state.request) return unzoom()
      state.request = { auto: true }
      return
    }
    if (op === 'reset') return reset()
    if (op === 'hide') return dialog.classList.toggle('vista-clean')
    if (op === 'swap' || op === (gate ? 'port' : 'gate')) return select(id, other, way, datum.epoch)
    const epoch = datum.epoch || previousSite(a, way) || previousSite(a, other)
    if (['live', 'former', 'epoch'].includes(op) && epoch)
      select(id, way, other, (op === 'epoch' ? !state.old : op === 'former') ? epoch : false)
  }
  const turn = (x, y) => {
    if (state.inspect) return steer(state.inspect, x, y)
    state.yaw += x
    state.pitch = clamp(state.pitch + y, -1.5, 1.5)
  }
  const dolly = (scale) => {
    if (state.inspect) {
      state.inspect.power = clamp(state.inspect.power / scale, 1.5, 64)
      return
    }
    state.dolly = clamp(state.dolly * scale, 0.43, 3)
  }
  document.addEventListener('click', (event) => {
    const b = event.target.closest('[data-vista-id]')
    if (b && s.catalog && s.self && !active()) select(+b.dataset.vistaId, +b.dataset.vistaWay)
  })
  dialog.addEventListener('click', (e) => {
    if (!active()) return
    if (dialog.classList.contains('vista-clean') && !pan) return act('hide')
    const b = e.target.closest('[data-eye]')
    if (b) act(b.dataset.eye)
  })
  dialog.addEventListener('change', (e) => {
    if (!e.target.matches('[data-site-list]')) return
    const { id, gate, way } = state.site
    const opposite = (e.target.dataset.siteList === 'gate') !== gate
    const chosen = Number(e.target.value)
    select(id, chosen, opposite ? way : null, opposite && datum.epoch)
  })
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active()) return
      if (e.target.matches('select')) {
        e.stopPropagation()
        return
      }
      const k = e.key.toLowerCase()
      if (k === 'escape' || k === 'tab') return
      e.stopPropagation()
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) {
        e.preventDefault()
        return turn(
          k === 'arrowleft' ? -0.042 : k === 'arrowright' ? 0.042 : 0,
          k === 'arrowup' ? -0.042 : k === 'arrowdown' ? 0.042 : 0,
        )
      }
      if (k === '-' || k === '+' || k === '=') return dolly(k === '-' ? 1.1 : 1 / 1.1)
      const action = {
        ' ': 'swap',
        f: 'focus',
        r: 'reset',
        h: 'hide',
        l: 'limb',
        a: 'epoch',
        m: 'plot',
      }[k]
      if (action) {
        e.preventDefault()
        if (!e.repeat) act(action)
      }
    },
    true,
  )
  dialog.addEventListener(
    'wheel',
    (e) => {
      if (e.target.matches('select')) return
      e.preventDefault()
      dolly(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.035 : 0.0014), -0.33, 0.33)))
    },
    { passive: false },
  )
  dialog.addEventListener('dblclick', (e) => {
    if (!e.target.matches('.vista-cover')) return
    const box = dialog.getBoundingClientRect()
    state.request = {
      x: (2 * (e.clientX - box.left)) / box.width - 1,
      y: 1 - (2 * (e.clientY - box.top)) / box.height,
    }
  })
  dialog.addEventListener('pointerdown', (e) => {
    if (!e.target.matches('.vista-cover') || e.button !== 0) return
    pan = false
    down = [e.clientX, e.clientY]
    fingers.set(e.pointerId, down)
    e.target.setPointerCapture(e.pointerId)
  })
  const gap = () => {
    const [a, b] = fingers.values()
    return Math.max(3, Math.hypot(a[0] - b[0], a[1] - b[1]))
  }
  dialog.addEventListener('pointermove', (e) => {
    const pos = fingers.get(e.pointerId)
    if (!pos) return
    const before = fingers.size > 1 ? gap() : 0
    fingers.set(e.pointerId, [e.clientX, e.clientY])
    if (before) {
      pan = true
      return dolly(before / gap())
    }
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) pan = true
    const k = 2 / dialog.clientHeight
    turn((e.clientX - pos[0]) * k, (e.clientY - pos[1]) * k)
  })
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    dialog.addEventListener(ev, (e) => fingers.delete(e.pointerId))
  function readLens() {
    const m = state.measurement
    dialog.classList.toggle('vista-focused', !!m)
    dialog.classList.toggle('vista-miss', !!m && !m.point)
    el('[data-eye=focus]').setAttribute('aria-pressed', !!m)
    if (!m) return
    const metre = (v) => Math.round(1000 * v).toLocaleString('en-US') + ' m'
    el('[data-focus-cone]').textContent = m.fov.toFixed(2) + '°'
    el('.vista-cross').style.top = m.at * 100 + '%'
    el('[data-optical]').textContent = Number(state.inspect.power.toFixed(1)) + '×'
    el('[data-origin]').textContent = state.site.gate ? '该点至门心' : '该点至接驳标'
    el('[data-depth]').textContent = m.point ? metre(m.range) : '未命中'
    el('[data-beacon]').textContent = m.point ? metre(m.beacon) : '—'
    el('[data-scale]').textContent = m.point ? '横向标尺　' + Number(m.width.toPrecision(4)) + ' m' : ''
    el('.vista-scale i').style.width = (m.pixels || 0) + 'px'
  }
  function render(gl, t) {
    if (!state || !s.catalog) {
      close()
      return
    }
    state.clean = dialog.classList.contains('vista-clean')
    const field = gl.vista(state, s, t)
    if (field !== previous) {
      readLens()
      el('[data-vista-cone]').textContent = viewAngle(dialog.clientWidth, dialog.clientHeight) + '°'
      const body = field.byKey.get('b' + (datum.parent ?? datum.near.n))
      angular.textContent = wide(body)
      angular.title = '机位至球心 ' + km(body.distance) + ' · 半径 ' + km(body.radius)
      if (state.split) {
        el('[data-eye-light]').textContent = percentage(solarExposure(field).fraction)
        const pins = el('.vista-pins').children
        const [a, b] = state.pins
        const height = dialog.clientHeight,
          width = dialog.clientWidth
        const together = Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) < 136
        state.pins.forEach((p, i) => {
          const x = ((p.x + 1) * width) / 2,
            y = ((1 - p.y) * height) / 2
          const visible =
            !together && x > 28 && x < width - 28 && y > 56 && y < height - 66 && Math.abs(p.z) < 1
          const marker = pins[i]
          marker.hidden = !visible
          marker.style.transform = `translate(${x}px,${y}px)`
        })
      }
      previous = field
    }
  }
  return { active, render, close }
}
