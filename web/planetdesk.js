import { coolingBerth, portWarning } from './berthwatch.js'
import { celestialIndex } from './ephemerides.js'
import { angles, fieldAt, lens, angle } from './parallax.js'
import { optics } from './telescope.js'
import { observation, observationWay, realmName, reachKind } from './reach.js'
import { leg, separation, travelTo, orbitOf, foldCost, needsCharge } from './astrometry.js'
import { requestBearing, standbySeconds } from './standby.js'
import { icon, escapeHTML as esc } from './icons.js'

const measure = (n) => Math.round(n).toLocaleString('en-US') + ' km'
const text = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`
const action = (op, name, glyph, title = name) =>
  `<button type="button" data-globe="${op}" title="${esc(title)}">${icon(glyph, 16)}<span>${name}</span></button>`
const locked = new Set(['slip', 'spool', 'cross', 'jump'])
const keyTarget = 'input,textarea,select,[contenteditable]'
const inset = (m) => (m.sun ? 0.62 : [1, 6].includes(m.terrain) && !m.moon ? 0.505 : 0.764)

// The image is an optical reconstruction at the *proposed* waypoint. A drag
// moves only this camera. Live observations still use the ship's position.
function globePreview(canvas, tag) {
  let lensView,
    frame = 0,
    body,
    index,
    q,
    original,
    eye,
    yaw = 0,
    pitch = 0,
    focus = 1,
    grab
  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function update() {
    const now = focus !== 1 || yaw !== 0 || pitch !== 0
    tag.hidden = !now
    redraw()
  }
  function reset() {
    yaw = pitch = 0
    focus = 1
    grab = null
    update()
  }
  function target(at, b) {
    index = at
    body = b
    original = fieldAt(index.id, body.way)
    q = original.byKey.get(body.key)
    eye = angles(q.n)
    reset()
    return q
  }
  function draw() {
    frame = 0
    if (!body || !canvas.isConnected) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dir = eye.yaw + yaw,
      elev = Math.max(-1.56, Math.min(1.56, eye.pitch + pitch))
    const cone = 2 * Math.atan(Math.tan(q.half) / (inset(body) * focus))
    const look = lens(dir, elev, cone, w, h)
    let field = original
    if (yaw || pitch) {
      const origin = q.xyz.map((n, i) => n - q.distance * look.f[i])
      field = fieldAt(index.id, body.way, origin)
    }
    try {
      lensView ??= optics(canvas, redraw)
      lensView.draw(field, look, Math.min(devicePixelRatio, 1.6), 1, null, body.key)
    } catch {
      canvas.hidden = true
      canvas.parentNode.classList.add('pd-without-gl')
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || grab) return
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (grab?.id !== e.pointerId) return
    const scale = 3 / Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight)) / focus
    yaw -= (e.clientX - grab.x) * scale
    const limit = 1.56
    pitch = Math.max(-limit - eye.pitch, Math.min(limit - eye.pitch, pitch + (e.clientY - grab.y) * scale))
    grab.x = e.clientX
    grab.y = e.clientY
    update()
  })
  canvas.addEventListener('lostpointercapture', () => {
    grab = null
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      focus = Math.min(4, Math.max(0.66, focus * Math.exp(-e.deltaY * 0.0017)))
      update()
    },
    { passive: false },
  )
  canvas.addEventListener('dblclick', reset)
  const observer = new ResizeObserver(redraw)
  observer.observe(canvas)
  return {
    target,
    reset,
    close() {
      body = null
      observer.disconnect()
      cancelAnimationFrame(frame)
      lensView?.close()
      canvas.remove()
    },
  }
}

export function planetDesk(s, { send, route, toast }) {
  const call = document.getElementById('planet-call')
  const root = document.createElement('dialog')
  root.id = 'planet-desk'
  root.setAttribute('aria-label', '临空导航')
  document.body.append(root)
  const el = (k) => root.querySelector(k)
  const op = (k) => el('[data-globe="' + k + '"]')
  let chart,
    selected,
    preview,
    fold = 0,
    legTime,
    snapshot,
    last,
    arriving,
    origin
  const active = () => root.open
  function close() {
    if (!root.open) return
    root.close()
    preview.close()
    preview = selected = chart = null
    call.setAttribute('aria-expanded', 'false')
  }
  function list() {
    const parts = []
    for (const b of chart.all) {
      if (b.moon && b.no !== fold) continue
      const children = b.sun || b.moon ? 0 : chart.all.filter((m) => m.no === b.no && m.moon).length
      parts.push(`<div class="pd-row ${b.moon ? 'pd-moon' : ''}" style="--body:${b.tint}">
       <button type="button" data-sphere="${b.host}" aria-pressed="${b === selected}" title="${b.code} ${b.kind} · 半径 ${measure(b.r)}">
        <i></i><span>${b.code}</span><span>${b.kind}</span>${b.here ? '<em>本地</em>' : ''}
       </button>${children ? `<button type="button" class="pd-count" data-moons="${b.no}" aria-label="${b.code} 的 ${children} 颗卫星" aria-expanded="${fold === b.no}">${icon(fold === b.no ? 'up' : 'down', 12)}${children}</button>` : ''}</div>`)
    }
    el('.pd-tree').innerHTML = parts.join('')
  }
  function mode() {
    if (!chart || chart.id !== s.scene?.sector?.id || orbitOf(s) !== chart.home || locked.has(s.self?.action))
      return close()
    if (!selected) return
    const own = selected.here
    const cost = own ? 0 : foldCost(s, selected.way)
    const wait = !own && needsCharge(s, selected.way)
    const hold = s.self.docked && coolingBerth(s)
    const status = hold
      ? portWarning(s)
      : own
        ? '临空轨道内'
        : wait
          ? '等待电容 ' + (s.self.energy || 0) + ' / ' + cost
          : s.self.docked
            ? '离港并跃迁至航标'
            : '跃迁至临空航标'
    if (op('travel').querySelector('span').textContent !== status)
      op('travel').querySelector('span').textContent = status
    op('facility').disabled = !!hold
    op('travel').disabled = wait || own || !!hold
    op('travel').hidden = own
    op('descent').hidden = !own || selected.sun || !!s.self.docked
    const landText = selected.solid ? '行星登陆' : '轨道考察'
    const label = op('descent').querySelector('span')
    if (label.textContent !== landText) {
      label.textContent = landText
      op('descent').title = selected.solid ? '接入本地登陆舰 · 近地考察' : '无连续固体地表 · 可采集轨道信号'
    }
    const primary = own ? '母舰留在太空' : '航标高度 ' + measure(selected.height)
    const infoLine = selected.sun
      ? '只可观测'
      : !selected.solid ? '无连续固体地表 · 仅限轨道考察'
      : own ? '引导进近后按 F 着陆' : '抵达航标后派出登陆舰'
    const note = el('.pd-note')
    if (note.firstChild.textContent !== primary) note.firstChild.textContent = primary
    if (note.lastChild.textContent !== '　·　' + infoLine) note.lastChild.textContent = '　·　' + infoLine
    op('align').hidden = s.self.docked || own
    el('.pd-offset').hidden = own
    const duration = own ? 0 : standbySeconds(s, selected.way, legTime.time)
    const info = own
      ? '航标高度 ' + measure(selected.height) + (selected.sun ? ' · 可观测主星' : selected.solid ? ' · 可派登陆舰' : ' · 仅限轨道勘测')
      : separation(legTime.au) + '　·　约 ' + duration.toFixed(1) + ' 秒　·　电容 ' + cost
    if (el('.pd-distance').textContent !== info) el('.pd-distance').textContent = info
  }
  function pick(b, scroll = true) {
    if (!b) return
    selected = b
    if (b.moon || fold !== b.no) fold = b.no
    root.dataset.body = String(b.host)
    root.style.setProperty('--body', b.tint)
    list()
    const disk = preview.target(chart, b)
    const name = el('.pd-title')
    name.innerHTML = `<span>${b.code}</span>${b.kind}`
    const parent = b.moon ? chart.planets[b.no - 1] : null
    const dist = parent ? Math.hypot(...b.center.slice(0, 3).map((v, i) => v - parent.center[i])) : 0
    el('.pd-size').textContent =
      (b.sun && [4, 5].includes(chart.star.star) ? '等效半径 ' : '半径 ') + measure(b.r)
    el('.pd-geometry').innerHTML =
      text('航标高度', measure(b.height)) +
      text('视直径', angle(2 * disk.half)) +
      (b.sun
        ? text('行星', chart.planets.length) + text('卫星', chart.all.length - chart.planets.length - 1)
        : text('距主星', separation(b.au)) +
          (parent
            ? text('距母星', measure(dist))
            : text('卫星', chart.all.filter((m) => m.no === b.no && m.moon).length)))
    const facility = op('facility')
    facility.hidden = chart.deep
    facility.querySelector('span').textContent = b.sun
      ? chart.star.star === 5
        ? '吸积盘作业区'
        : '星冕作业区'
      : chart.star.ways[b.host]?.[5]
        ? '站外航标'
        : b.moon
          ? '卫星作业区'
          : '巡天台'
    if (b.host > 48) facility.hidden = true
    legTime = leg(chart.id, chart.home, b.way, s.self.class, null, s.brief?.stats?.drive)
    el('.pd-closeup').textContent = b.here ? '本地航标视点' : '抵达视点预览'
    op('focus').querySelector('span').textContent = b.here ? '对准天体' : '从本舰观测'
    el('.pd-bearing').textContent =
      '∠ ' +
      (((disk.yaw * 180) / Math.PI + 360) % 360).toFixed(1) +
      '°　' +
      (disk.pitch > 0 ? '+' : '') +
      ((disk.pitch * 180) / Math.PI).toFixed(1) +
      '°'
    mode()
    if (scroll) el('[data-sphere="' + b.host + '"]').scrollIntoView({ block: 'nearest' })
  }
  function show(host) {
    if (
      !s.scene ||
      !s.self ||
      !s.me ||
      active() ||
      s.scope?.active() ||
      s.flightRecord?.active() ||
      document.querySelector('dialog[open]:not(.folded)')
    )
      return
    if (locked.has(s.self.action)) return toast('抵达后可选择新的临空轨道')
    const id = s.scene.sector.id
    const a = celestialIndex(id, orbitOf(s))
    if (!a) return toast('此处没有可用的临空轨道')
    if (host != null && !a.byWay.has(host)) return toast('天体已不在当前星系')
    s.skyMenu?.close?.()
    s.bodyMenu?.close?.()
    document.getElementById('context').hidden = true
    chart = a
    const saved = chart.realm === last?.realm ? chart.byWay.get(last.host) : null
    const first = chart.byWay.get(host) || chart.current || saved || chart.initial
    root.innerHTML = `<header>${icon('planet', 21)}<strong>临空导航</strong><b>${esc(realmName(a.star, a.home))}</b><small>${a.all.length} 天体</small>
      <button data-globe="close" aria-label="关闭临空导航" title="关闭 [Esc]">${icon('close', 18)}</button></header>
      <section class="pd-panel"><aside><div class="pd-group">轨道序列 <small>行星 / 卫星</small></div><div class="pd-tree" role="group" aria-label="选择目标天体"></div></aside>
      <div class="pd-plate"><canvas aria-label="临空航标预览 · 拖动旋转，滚轮缩放，双击复位"></canvas>
       <div class="pd-ring"></div><div class="pd-card"><h2 class="pd-title"></h2><span class="pd-size"></span></div>
       <div class="pd-coord"><span class="pd-closeup"></span><span class="pd-bearing"></span></div>
       <dl class="pd-geometry"></dl>
       <div class="pd-drag">拖动环视　·　滚轮缩放</div>${action('reset', '还原视点', 'location', '还原至航标视点')}
      </div></section>
      <footer><div class="pd-actions">
       ${action('focus', '对准天体', 'focus')}
       ${action('facility', '巡天台', 'location', '只抵达附近的作业区或设施外，不会自动停靠')}
       <div class="pd-distance"></div>
      </div>
      <div class="pd-orders"><div class="pd-note">母舰临空航标<span>　·　抵达后可部署登陆舰</span></div>
       <label class="pd-offset" title="母舰与航标之间的预定距离。选 0 km 仍在太空。">距航标
        <select aria-label="距临空航标">${[0, 10, 20, 30, 50, 70, 100].map((n) => `<option value="${n}">${n + ' km'}</option>`).join('')}</select>
       </label>
       ${action('align', '定向', 'send')}
       ${action('travel', '跃迁至临空航标', 'orbit', '母舰跃迁至太空航标 · 抵达后再操作登陆舰')}
       ${action('descent', '行星登陆', 'lift', '接入本地登陆舰 · 近地考察')}
      </div></footer>`
    preview = globePreview(el('canvas'), op('reset'))
    call.setAttribute('aria-expanded', 'true')
    root.showModal()
    pick(first)
    op('close').focus({ preventScroll: true })
  }
  function issue(which) {
    if (which === 'close') return close()
    if (!selected || chart.id !== s.scene?.sector?.id || chart.home !== orbitOf(s)) return close()
    const now = chart,
      b = selected
    if (which === 'reset') return preview.reset()
    const km = Number(el('select').value)
    last = { realm: b.realm, host: b.host }
    if (which === 'focus') {
      close()
      return s.watch.look(b.key)
    }
    if (which === 'facility' && !now.deep) {
      if (now.home === b.host) return toast('本舰已位于该航区')
      close()
      return travelTo(s, send, route, toast, b.host)
    }
    if (which === 'descent' && b.here && !b.sun) {
      close()
      return s.descent.open()
    }
    if (b.here || locked.has(s.self.action)) return
    if (which === 'align') {
      close()
      return requestBearing(s, { system: now.id, i: b.way, here: false }, { send, route, toast })
    }
    if (which === 'travel' && !needsCharge(s, b.way)) {
      close()
      return travelTo(s, send, route, toast, b.way, false, km)
    }
  }
  root.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset
    if (!d || !chart) return
    if (d.sphere != null) pick(chart.byWay.get(+d.sphere))
    else if (d.moons != null) {
      fold = fold === +d.moons ? 0 : +d.moons
      list()
    } else if (d.globe) issue(d.globe)
  })
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  call.addEventListener('click', () => show())
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return
      const shortcut = e.code === 'KeyL' && !e.altKey && !e.metaKey && !e.ctrlKey && e.shiftKey
      if (!active()) {
        if (
          !shortcut ||
          e.repeat ||
          e.target.closest?.(keyTarget) ||
          document.querySelector('dialog[open]:not(.folded)')
        )
          return
        e.stopImmediatePropagation()
        e.preventDefault()
        return show()
      }
      e.stopImmediatePropagation()
      if (e.target.matches('select')) return
      if (e.key === 'Escape' || shortcut) {
        e.preventDefault()
        return close()
      }
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (step) {
        e.preventDefault()
        const a = chart.all
        pick(a[(a.indexOf(selected) + step + a.length) % a.length])
      }
    },
    true,
  )
  function sync() {
    const id = s.scene?.sector?.id
    const here = orbitOf(s)
    if (id == null || !s.self || !s.me || reachKind(here) === 11) {
      call.hidden = true
      if (active()) close()
      return
    }
    call.hidden = false
    const now = observation(here)
    call.classList.toggle('pd-here', now)
    if (active()) mode()
    if (origin !== id + '/' + here) {
      if (origin && now) arriving = { id, here }
      else arriving = null
      origin = id + '/' + here
    }
    // Wait for the new reference frame before moving the flight camera.
    if (arriving && !locked.has(s.self.action)) {
      arriving = null
      const host = observationWay(here)
      if (
        !active() &&
        !s.self.docked &&
        !s.tactical &&
        !document.querySelector('dialog[open]:not(.folded)') &&
        !s.scope?.active() &&
        !s.flightRecord?.active() &&
        !document.body.classList.contains('cinema')
      )
        s.watch.look(host === 4 ? 'sun' : 'b' + host)
    }
  }
  return { show, close, sync, active }
}
