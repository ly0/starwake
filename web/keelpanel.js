import { vesselID } from './vessels.js'

// The current public velocity is a measurement, not a future command.
const modes = new Set(['hold', 'orbit', 'cruise', 'approach'])
const local = (e) =>
  e && !e.docked && (modes.has(e.action) || (e.action === 'idle' && e.wake?.slice(0, 3).some(Boolean)))
const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
const gap = (p, q) => [p.x - q.x, p.y - q.y, (p.z || 0) - (q.z || 0)]
const onApron = (point, radius, hub) =>
  hub && Math.hypot(...gap(point, hub)) <= radius + (hub.kind === 'station' ? 5 : 2.5)

// Estimate the first entry between simultaneous samples. Two curves
// that intersect in projection may be kilometres apart in altitude.
export function firstClose(a, b, radius, count) {
  let old
  for (let i = 0; i < count; i++) {
    const point = gap(a[i], b[i])
    if (!i && dot(point, point) <= radius * radius) return 0
    if (old) {
      const delta = point.map((x, j) => x - old[j])
      const d = dot(delta, delta),
        p = -dot(delta, old)
      if (d > 1e-18 && p > 0) {
        const det = p * p - d * (dot(old, old) - radius * radius)
        if (det >= 0) {
          const u = (p - Math.sqrt(det)) / d
          if (u >= 0 && u <= 1) return (i - 1 + u) * 0.2
        }
      }
    }
    old = point
  }
}

export function forecastKeels(s, other, q) {
  const radii = s.keelRadii
  if (
    !q ||
    !radii ||
    q.estimated ||
    s.self.arrival ||
    s.self.pilotage ||
    ['power', 'glide'].includes(s.self.lightRun?.stage)
  )
    return
  const vessel = vesselID(other)
  if (other.kind === 'player' ? !local(other) : ![9, 10, 11, 12, 16].includes(vessel)) return
  const r1 = radii[vesselID(s.me)] * 1e-6,
    r2 = radii[vessel] * 1e-6
  if (!(r1 > 0 && r2 > 0)) return
  const hub = s.entities.find((e) => e.kind === 'station' || e.kind === 'gate')
  q.radius = r1 + r2
  for (const key of ['current', 'brake', 'matched']) {
    const item = q[key]
    if (
      !item ||
      item.range > q.radius + 0.012 ||
      (key === 'current' && !local(s.me)) ||
      (key === 'brake' && !s.self.speed)
    )
      continue
    if (onApron(item.own, r1, hub) || onApron(item.other, r2, hub)) continue
    const at = firstClose(item.path.course, q.target.course, q.radius + 0.012, item.gaps.length)
    if (at !== undefined) item.close = at
  }
}

export function changeOfCourse(report) {
  const u = report.before,
    v = report.after
  const incoming = Math.hypot(...u),
    outgoing = Math.hypot(...v)
  const diff = Math.hypot(...v.map((x, j) => x - u[j]))
  const angle =
    incoming && outgoing
      ? (Math.acos(Math.min(1, Math.max(-1, dot(u, v) / (incoming * outgoing)))) * 180) / Math.PI
      : null
  return {
    before: Math.round(incoming * 0.001),
    after: Math.round(outgoing * 0.001),
    delta: Math.round(diff * 0.001),
    angle,
  }
}

// One transient reading by the speed dial. Keep the detailed result in
// the existing log, even when the HUD is hidden for filming.
export function keelPanel(s, line) {
  const node = document.getElementById('keel-readout')
  let latest = -1,
    clear,
    lastSeen = -1,
    lastPeer = ''
  function place() {
    if (node.hidden) return
    node.style.marginBottom = '0px'
    const box = node.getBoundingClientRect()
    if (!box.width) return
    const shield =
      '.vitals .stats,.vitals .speed,.modules,#safety-button,#equipment,.viewtools,#bearing,#incident,#rendezvous,#radio.collapsed,#drive-console'
    const controls = Array.from(document.querySelectorAll(shield), (e) => e.getBoundingClientRect())
      .filter((r) => r.width && r.height && r.right > box.left && r.left < box.right)
      .sort((a, b) => b.bottom - a.bottom)
    let bottom = box.bottom
    for (const r of controls)
      if (r.top < bottom + 5 && r.bottom > bottom - box.height - 5) bottom = Math.min(bottom, r.top - 7)
    const margin = Math.max(0, Math.min(box.top - 8, box.bottom - bottom))
    if (margin) node.style.marginBottom = Math.ceil(margin) + 'px'
  }
  window.addEventListener('resize', place)
  const hide = () => {
    clearTimeout(clear)
    node.hidden = true
    node.replaceChildren()
  }
  function reset() {
    latest = -1
    lastSeen = -1
    lastPeer = ''
    s.keelEffects = []
    hide()
  }
  function receive(scene, changed) {
    if (changed) reset()
    const now = performance.now() / 1000
    const list = (s.keelEffects || []).filter((v) => now - v.start < 1.3)
    if (scene.frame > lastSeen) {
      for (const e of scene.skims || []) {
        list.push({ ...e, frame: scene.frame, start: now, local: e.a === s.id || e.b === s.id })
      }
      lastSeen = scene.frame
    }
    if (list.length > 80) list.splice(0, list.length - 80)
    s.keelEffects = list
  }
  function sample(m) {
    if (m.docked || m.action === 'slip' || m.action === 'cross') {
      if (!node.hidden) hide()
      return
    }
    const event = m.helm?.keel
    if (!event || m.id !== s.id || event.frame <= latest) return
    const { before, after, angle, delta } = changeOfCourse(event)
    const word =
      angle == null ? '速度变化' : angle < 0.5 ? '同向' : angle > 179.5 ? '反向' : `偏转 ${angle.toFixed(1)}°`
    const peer = s.entities?.find((e) => e.id === event.peer)?.name || '附近舰船'
    const rapid = latest >= 0 && event.frame - latest < 5 && event.peer === lastPeer
    latest = event.frame
    lastPeer = event.peer
    for (const e of s.keelEffects || []) if (e.frame === event.frame && e.local) e.delay = event.at * 1e-6
    if (!rapid)
      line(
        'log',
        '航行仪',
        `与${peer}交会 · ${word} · ${before} → ${after} m/s · 速度矢量变化 ${delta} m/s · 本舰质量 ${(event.mass / 1000).toLocaleString('zh-CN')} t${event.count > 1 ? ' · 同一步 ' + event.count + ' 次接触，显示首次' : ''}`,
      )
    if (delta < 15 || rapid) return
    node.innerHTML = `<svg aria-hidden="true" viewBox="0 0 60 46" width="60" height="46">
      <circle cx="28" cy="24" r="19" fill="none" stroke="#8bc8db65" stroke-dasharray="2 4"/>
      <path d="M3 24H52" fill="none" stroke="#78bdd7" stroke-dasharray="4 2"/>
      <path d="M28 24h23l-5 -3m5 3l-5 3" stroke-width="1.65" fill="none" stroke="#ffe1a3" transform="rotate(${-(angle || 0)} 28 24)"/>
      <circle cx="28" cy="24" r="2.4" fill="#fff"/>
    </svg><div><div class="keel-title"></div><div class="keel-values"><b>${before}</b> → <strong>${after}</strong> m/s<span>${word}</span></div></div>`
    node.querySelector('.keel-title').textContent = '接触瞬间 · ' + peer + (event.count > 1 ? ' · 首次' : '')
    node.hidden = false
    place()
    for (const motion of node.getAnimations()) motion.currentTime = 0
    requestAnimationFrame(place)
    clearTimeout(clear)
    clear = setTimeout(hide, 3900)
  }
  return { reset, receive, sample }
}
