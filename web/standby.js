// Preparatory turn: compute the exit tangent for the display, then use
// only the observed ship's face and the owner's readiness for the controls.
import { departureTicks } from './propulsion.js'
import { faceAngles } from './spatial.js'
import { stars, wayAt } from './galaxy.js'
import { bearingName, leg, needsCharge, orbitOf, separation, underway } from './astrometry.js'
import { courseTangent, pilotTrack } from './endpoints.js'
import { escapeHTML as esc, icon } from './icons.js'

const degrees = 180 / Math.PI
const angle = (n, digits) => n.toFixed(digits) + '°'
const up = (n, digits) => (n > 0 ? '+' : '') + angle(n, digits)
const compass = (n) => angle((Math.round(n * 100) / 100 + 360) % 360, 2).padStart(7, '0')
export function holdAt(s) {
  const m = s.self
  if (!s.scene || m?.action !== 'standby' || !m.target?.startsWith('way-')) return -1
  const i = Number(m.target.slice(4))
  return wayAt(stars[s.scene.sector.id],i) && i !== orbitOf(s) ? i : -1
}
export function requestBearing(s, item, { send, route, toast }) {
  if (!item || item.here || item.system !== s.scene?.sector.id || item.i === orbitOf(s))
    return toast('在星系列表里选择远方航点', false)
  if (s.self.docked) return toast('离港后才能定向', false)
  if (underway(s)) return toast('抵达后才能改变航向', false)
  if (holdAt(s) === item.i) return toast('已为这条航线定向。点击折航才会启程。', false)
  route.interrupt()
  send('standby', { origin: item.system + 1, item: orbitOf(s), value: item.i })
}

// A moving ship uses its current aligned vector, a stopped one its fitted drive.
// Show the live time to the waypoint without reducing the cruise duration.
export function standbySeconds(s, to, base) {
  if (!base) return 0
  return (Math.round(base * 5) - 13 + departureTicks(s, to === holdAt(s))) / 5
}
export function standbyData(s, to = holdAt(s)) {
  if (to < 0 || !s.me?.face) return null
  const m = s.self,
    from = orbitOf(s),
    id = s.scene.sector.id
  const path = pilotTrack(s, from, to)
  if (!path) return null
  const [x, y, z] = courseTangent(path, 0)
  // The tangent was captured on command. Never infer it again from the
  // ship's changing departure coordinates when the server sent that axis.
  const directed = to === holdAt(s) ? faceAngles(m.alignment?.target) : null
  const yaw = directed?.bearing ?? Math.atan2(x, -y),
    pitch = directed?.pitch ?? Math.atan2(z, Math.hypot(x, y))
  const actual = faceAngles(s.me.face)
  const c = Math.cos(actual.pitch)
  const dot =
    Math.cos(actual.bearing - yaw) * Math.cos(pitch) * c + Math.sin(actual.pitch) * Math.sin(pitch)
  const turn = Math.acos(Math.min(1, Math.max(-1, dot))) * degrees
  const u = m.phase || 0
  const flight = leg(id, from, to, m.class, null, s.brief?.stats?.drive)
  return {
    from,
    to,
    id,
    range: separation(flight.au),
    seconds: standbySeconds(s, to, flight.time),
    title: bearingName(s, to),
    yaw: yaw * degrees,
    pitch: pitch * degrees,
    turn,
    vector: m.alignment,
    speed: m.speed,
    ready: u >= 1,
    u,
    charge: needsCharge(s, to),
    bearing: actual.bearing * degrees,
    altitude: actual.pitch * degrees,
  }
}

// Keep both buttons mounted across every network sample. A touch may
// begin in the middle of a turn and end on the following server tick.
export function standbyBanner(b) {
  if (!b) return ''
  return `<div class="helm-turn">
 <span class="helm-compass"><svg viewBox="0 0 40 40" aria-hidden="true">
  <circle cx="20" cy="20" r="17.2" fill="none" stroke="currentColor" opacity=".27"/>
  <path d="M3 20h3m28 0h3M20 34v3M20 3v3" fill="none" stroke="currentColor"/>
  <g transform="rotate(${b.yaw.toFixed(2)} 20 20)"><path d="M17 4l3-3 3 3-3 3Z" fill="#ffcf82"/><path d="M20 9v22" stroke="#ffcf82" stroke-dasharray="2 3"/></g>
  <path class="helm-needle" d="M20 8L26 28L20 23L14 28Z" fill="currentColor"/>
 </svg></span>
 <span class="helm-course"><b>${esc(b.title)}　<i>${b.range}</i></b>
 <small><strong></strong>　<span></span></small></span>
 <button data-act="commitFold" title="仅折航至所选航点">折航</button>
 <button data-act="stop" aria-label="取消定向" title="取消定向 [空格]">${icon('close', 15)}</button>
 <i class="helm-progress"></i>
 </div>`
}
export function updateStandby(container, b) {
  const root = container.querySelector('.helm-turn')
  if (!root) return
  const signature = [
    b.charge,
    b.bearing,
    b.altitude,
    b.u,
    b.wing?.ref,
    b.wing?.countdown,
    b.speed,
    b.vector?.angle,
    b.vector?.left,
    b.wing?.ready,
    b.wing?.total,
  ].join('/')
  if (root.dataset.sample === signature) return
  root.dataset.sample = signature
  root.classList.toggle('is-ready', b.ready)
  root.title = `现在出发　预计 ${b.seconds.toFixed(1)} 秒抵达　离场方向　方位 ${compass(b.yaw)}　仰角 ${up(b.pitch, 2)}　与舰首夹角 ${angle(b.turn, 2)}`
  root
    .querySelector('.helm-needle')
    .setAttribute('transform', 'rotate(' + b.bearing.toFixed(2) + ' 20 20)')
  root.querySelector('small strong').textContent = b.ready
    ? '定向就绪'
    : b.vector?.runway
      ? '调整航位'
      : b.vector
        ? '定向 ' + (b.vector.left / 5).toFixed(1) + ' s'
        : '转向 ' + Math.round(b.u * 100) + '%'
  root.querySelector('small span').textContent = b.ready
    ? compass(b.bearing) + '　' + up(b.altitude, 2)
    : b.vector
      ? (b.speed ? angle(b.vector.angle, 1) : '—') +
        ' · ' +
        Math.round((b.speed / b.vector.limit) * 100) +
        '%'
      : '偏差 ' + angle(b.turn, 1)
  if (b.vector)
    root.title += `　速度方向偏差 ${angle(b.vector.angle, 2)}　门槛 ${Math.ceil(b.vector.limit * 0.75)} m/s · 5°`
  const go = root.querySelector('[data-act=commitFold]')
  const q = b.wing
  if (q) {
    root.title = '编队折航 · 舰队面板 [F] · 空格退出'
    root.querySelector('small strong').textContent = q.countdown
      ? '出发倒计时 ' + q.countdown + ' s'
      : '同行 ' + q.ready + ' / ' + q.total + ' 就绪'
    root.querySelector('small span').textContent = q.countdown
      ? '空格退出'
      : q.lead
        ? '领航员'
        : '等待领航员'
  }
  go.disabled = !q && b.charge
  go.textContent = q ? '编队' : b.charge ? '等待电容' : '折航'
  go.title = q ? '编队折航 [F]' : '仅折航至所选航点'
  root.classList.toggle('wing-count', !!q?.countdown)
  root.querySelector('.helm-progress').style.transform = 'scaleX(' + b.u.toFixed(4) + ')'
}
export function wingNote(e, sector, s) {
  if (!e || e.action !== 'standby' || !e.target?.startsWith('way-')) return ''
  const to = Number(e.target.slice(4))
  if (!wayAt(stars[sector],to)) return ''
  return '定向　' + esc(bearingName(s, to, sector))
}
