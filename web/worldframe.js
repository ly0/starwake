// One exterior shot with a near mesh and a distant astronomical ray.
// Draw the local sky unmodified. Never ask the server for a movement.
import { attentionText } from './mandate.js'
import { localBearing, localOrbit } from './localorbit.js'
import { structure } from './dimensions.js'
import { formatLength } from './lightyear.js'
import { fieldAt } from './parallax.js'
import { icon, dist, escapeHTML as esc } from './icons.js'
import { wingFrame } from './wingframe.js'
import { aidFrame } from './aidframe.js'
import { squadFrame } from './squadframe.js'
import { passFrame } from './passframe.js'
import { vesselID, vesselInfo } from './vessels.js'
import { gateSite, stars, bodyCode } from './galaxy.js'

export function pairTitle(m, ref) {
  const origin = stars[m.id],
    way = origin.ways[m.way]
  const name = origin.name.replace(/星系$/, '')
  const home = ref.byKey.get(ref.home)
  const deep = home.type === 'star'
  const body = deep ? name + '主星' : name + ' ' + bodyCode(way)
  const site = m.gate ? stars[m.dest].name.replace(/星系$/, '') + '门' : m.title.split(' · ').at(-1)
  const label = m.gate ? gateSite(origin, m.way) : home.type === 'moon' ? '卫星轨道' : '行星轨道'
  const note = deep
    ? '距主星 ' + formatLength(home.distance)
    : '轨道高度 ' + formatLength(home.distance - home.radius)
  const title =
    (m.gate ? '门心' : '停靠点') +
    '至' +
    body +
    (deep ? '中心' : '球心') +
    ' ' +
    formatLength(home.distance) +
    (deep ? '　最近行星 ' + m.host + ' · ' + m.note : '　天体半径 ' + formatLength(home.radius))
  return { body, kind: home.kind, site, label, note, title, deep }
}

export function worldFrame(canvas) {
  const panel = document.createElement('button')
  panel.type = 'button'
  panel.className = 'local-pair'
  panel.dataset.act = 'pair'
  panel.hidden = true
  canvas.parentElement.append(panel)
  let current, signature, solution
  const node = (s) => document.querySelector(s)
  const location = node('.location'),
    mission = node('#mission'),
    overview = node('#overview')
  const panels = [
    location,
    mission,
    overview,
    node('#near-route'),
    node('#sky-index'),
    node('.location .where'),
  ]
  const notices = [node('#locks'), node('#banner'), node('#toasts')]
  const observer = new ResizeObserver(layout)
  function layout() {
    if (!current || !solution || document.body.classList.contains('cinema')) return
    const w = innerWidth
    const bounds = (n) => n?.getBoundingClientRect()
    const shelf = bounds(node('#overview > .heading'))
    const home = Math.max(...panels.slice(3).map((n) => bounds(n)?.right || 0))
    const bottom = Math.max(...panels.slice(3).map((n) => bounds(n)?.bottom || 0))
    const mast = bounds(mission)
    const start = w < 900
    const right = bounds(overview).left - 10
    let lo = home + 12,
      hi = right
    let top = start ? Math.round(shelf.top) : 10
    if (hi - lo < (start ? 187 : 140)) {
      top = Math.ceil(Math.max(bottom, start ? shelf.bottom : 0) + 6)
      lo = Math.max(mast.right + 8, start ? 9 : 70)
      hi = start ? w - 10 : right
    }
    if (hi - lo < 134) {
      top = Math.ceil(Math.max(bottom, mast.bottom) + 6)
      lo = start ? 8 : 72
      hi = start ? w - 8 : right
    }
    // Leave both the grace countdown and the local distance visible.
    // Prefer space beside a notice, and a second row on a small screen.
    for (const notice of notices) {
      const obstacle = bounds(notice)
      if (
        !obstacle?.height ||
        !obstacle.width ||
        top >= obstacle.bottom + 4 ||
        top + (hi - lo < 390 ? 41 : 54) <= obstacle.top ||
        obstacle.left > hi ||
        obstacle.right < lo
      )
        continue
      const leftGap = obstacle.left - lo - 8,
        rightGap = hi - obstacle.right - 8
      if (Math.max(leftGap, rightGap) >= 145) {
        if (leftGap >= rightGap) hi = obstacle.left - 8
        else lo = obstacle.right + 8
      } else {
        top = Math.ceil(Math.max(obstacle.bottom, bottom) + 6)
        lo = Math.max(mast.right + 8, start ? 10 : 75)
        hi = start ? w - 10 : right
      }
    }
    const width = Math.max(120, hi - lo)
    panel.classList.toggle('compact', width < 390)
    panel.classList.toggle('narrow', width < 180)
    panel.style.setProperty('--pair-max', width + 'px')
    panel.style.setProperty('--pair-top', top + 'px')
    const ideal = (solution.box.left + solution.box.right) / 2
    const half = panel.offsetWidth * 0.5
    panel.style.setProperty('--pair-x', Math.max(lo + half, Math.min(hi - half, ideal)) + 'px')
  }
  function clear() {
    if (current) observer.disconnect()
    current = null
    signature = null
    solution = null
    if (panel.hidden) return
    panel.hidden = true
    for (const key of ['pair', 'pairEye', 'pairSize', 'pairAim', 'wing', 'wingEye'])
      delete canvas.dataset[key]
    canvas.parentElement.classList.remove('paired')
  }
  function reveal(id, way) {
    panel.hidden = false
    delete panel.dataset.pressure
    panel.removeAttribute('aria-description')
    for (const el of [...panels, ...notices]) if (el) observer.observe(el)
    canvas.dataset.pair = id + '/' + way
    canvas.parentElement.classList.add('paired')
    return true
  }
  function enterWing(id, way, catalog, a, b) {
    const shipLabel = (q) =>
      `<span><b>${esc(q.name)}</b><small>${esc(vesselInfo(vesselID(q), catalog)?.name || q.name)}</small></span>`
    current = { id, way, wing: b.id, pressure: '' }
    panel.innerHTML = `${icon('fleet', 19)}${shipLabel(a)}<i></i>${shipLabel(b)}<strong></strong>${icon('close', 14)}`
    panel.title = '双舰同框 · 两舰中心间距。点击或按 Shift+V 返回。'
    panel.setAttribute('aria-label', a.name + ' 与 ' + b.name + '。返回舰船视角')
    canvas.dataset.wing = 'true'
    return reveal(id, way)
  }
  function enter(id, way, catalog) {
    const shape = structure(id, way, catalog)
    if (!shape) return false
    current = shape
    const ref = fieldAt(id, way)
    const { body, kind, site, label, note, title, deep } = pairTitle(shape, ref)
    panel.innerHTML = `${icon(deep ? 'orbit' : 'planet', 19)}<span><b>${site}</b><small>${label}</small></span><i></i><span><b>${body}</b><small>${kind}</small></span><strong>${note}</strong>${icon('close', 14)}`
    panel.title = title + '。点击或按 Shift+V 返回。'
    panel.setAttribute('aria-label', site + ' · ' + title + '。返回舰船视角')
    return reveal(id, way)
  }
  function aim(frame, w, h, fov, pair) {
    if (!current) return null
    const clear = document.body.classList.contains('cinema')
    const key = [w, h, fov, +clear, +!!frame.instrument].join('/')
    if (current.wing) {
      if (!pair) return null
      const { delta, first, second, range, heading } = pair
      const opts = {
        w,
        h,
        fov,
        clear,
        flank: current.flank,
        bounds: clear ? null : pair.safeBox,
        corridors: pair.corridors,
      }
      if (pair.trails) {
        solution = passFrame(delta, first, second, pair.trails, opts, current.bearing)
        current.bearing = solution.bearing
      } else if (pair.crew?.length) {
        current.bearing = null
        solution = pair.support ? aidFrame(pair, opts, solution) : squadFrame(pair, opts, solution)
      } else {
        current.bearing = null
        solution = wingFrame(delta, first, second, opts)
      }
      if (!pair.trails && !pair.crew?.length && !current.flank) {
        // Take the side that reveals more of the other hull. Keep that
        // decision for the entire shot, even if the ships circle.
        const other = wingFrame(delta, first, second, { ...opts, flank: -1 })
        const parallel = (pose) => Math.abs(Math.cos(pose.pitch) * Math.sin(pose.yaw + heading))
        current.flank = parallel(other) < parallel(solution) ? -1 : 1
        if (current.flank < 0) solution = other
      }
      // The paired camera deliberately hides ordinary brackets over the
      // meshes. Surface the same activity on its identification strip.
      const pressure = pair.pressure || ''
      if (current.pressure !== pressure || !!pair.support !== !!current.support) {
        current.support = !!pair.support
        if (pressure) panel.dataset.pressure = pressure
        else delete panel.dataset.pressure
        current.pressure = pressure
        const about = attentionText[pressure]
        panel.title = (about ? about + ' · ' : '') + (pair.support ? '编队同框 · 保持舰船真实间距。' : '双舰同框 · 两舰中心间距。') + '点击或按 Shift+V 返回。'
        panel.setAttribute('aria-description', panel.title)
      }
      const text = pair.departed
        ? '已折航离场'
        : pair.support
          ? '编队 · ' + (2 + pair.crew.length) + ' 艘'
          : solution.group
          ? '搜救 · ' + (pair.crew.length + 1) + ' 艘接应'
          : (pair.trails ? '航迹 · 现距 ' : '相距 ') + dist(range)
      const detail = pressure ? attentionText[pressure] + ' · ' + text : text
      if (signature !== key || current.text !== detail) {
        panel.querySelector('strong').textContent = detail
        current.text = detail
        signature = key
        layout()
      }
      return solution
    }
    if (signature === key) return solution
    const field = frame.field || fieldAt(current.id, current.way)
    const home = field.byKey.get(field.home)
    const n = localBearing(home.n, frame.local)
    const pose = localOrbit(current, n, home.half, { w, h, fov, clear })
    if (!pose) return null
    canvas.dataset.pairSize = [home.half, pose.range].join(' ')
    canvas.dataset.pairAim = [pose.cx, pose.cy, pose.x, pose.y].join(' ')
    signature = key
    solution = { ...pose, key: home.key }
    layout()
    return solution
  }
  function measure(frame, camera, project) {
    if (!current || current.wing || !solution || !frame.field) return
    const home = frame.field.byKey.get(solution.key)
    if (!home) return
    const body = project(home.n, frame.local)
    const values = [body.back ? -1 : body.x, body.back ? -1 : body.y, camera.fov]
    const value = values.map((x) => x.toFixed(2)).join(' ')
    if (canvas.dataset.pairEye !== value) canvas.dataset.pairEye = value
  }
  return {
    enter,
    enterWing,
    clear,
    aim,
    measure,
    active: () => !!current,
    wing: () => current?.wing,
  }
}
