// A landing is committed only on a matching course from the flight ledger
// and the owner's confirmed exit point. The first destination scene can
// already show deceleration, even over a loopback socket.
import { approachOffset, arrivalSummary, transmitted } from './arrivalview.js'
import { arrivalPoint } from './clearray.js'
import { fieldAt } from './parallax.js'
import { localFix } from './shipview.js'
import { neighbourField } from './neighbours.js'
import { signedLength } from './sensors.js'
import { icon } from './icons.js'

export function recordedField(r) {
  return localFix(fieldAt(r.id, r.to, undefined, r.mode === 'plate' && r.historical), r.x, r.y, r.z)
}
const state = { hidden: '遮挡', partial: '部分遮挡', clear: '通畅' }
const reading = (q) => state[q.code] + (q.clearance != null ? ' · ' + signedLength(q.clearance) : '')
function mark(r) {
  const eye = neighbourField(
    recordedField(r).eye,
    r.expect.key.startsWith('r') ? Number(r.expect.key.slice(1)) : null,
  )
  const data = arrivalSummary(eye, r.expect.key, r.expect.keep)
  if (!data) return null
  return {
    name: data.target.name,
    code: data.code,
    screen: data.screen,
    range: data.target.distance,
    clearance: data.edge?.clearance,
  }
}
export function arrivalArchive() {
  let pending
  const log = new Map()
  function set(plan, from, km, expect) {
    const { dx, dy, dz } = approachOffset(plan, km)
    pending = {
      id: plan.id,
      from,
      to: plan.to,
      km,
      target: arrivalPoint(plan, km),
      dx,
      dy,
      dz,
      lane: plan.lane || 0,
      side: plan.side,
      expect: { ...expect },
      at: Date.now(),
    }
  }
  function cancel() {
    pending = null
  }
  function observe(self) {
    if (!pending) return
    const moving = self.action === 'spool' || self.action === 'cross'
    if (!pending.accepted && Date.now() - pending.at > 7000) return cancel()
    if (moving && self.orbitKm === pending.km && (self.lane || 0) === pending.lane)
      pending.accepted = true
    else if (moving || pending.accepted) cancel()
  }

  function land(trip, me, hub, fix, frame) {
    const r = pending
    cancel()
    if (
      !r ||
      !trip ||
      !hub ||
      !me ||
      !r.accepted ||
      trip.id !== r.id ||
      trip.from !== r.from ||
      trip.to !== r.to ||
      trip.rangeKm !== r.km ||
      (trip.lane || 0) !== r.lane
    )
      return null
    if (![me.x, me.y, me.z ?? 0].every(Number.isFinite)) return null
    let x=me.x,y=me.y,z=me.z ?? 0
    if (fix !== undefined) {
      if (!fix || !Number.isSafeInteger(frame) || !Number.isSafeInteger(fix.frame) ||
        fix.frame<0 || frame<=fix.frame || frame-fix.frame>16 ||
        fix.system!==r.id || fix.from!==r.from || fix.to!==r.to || fix.lane!==r.lane ||
        fix.km!==r.km || !hub.id || fix.hub!==hub.id ||
        !Array.isArray(fix.point) || fix.point.length!==3 ||
        !fix.point.every(Number.isSafeInteger)) return null
      const point=fix.point.map(n=>n/1e6)
      r.error=Math.hypot(point[0]-r.target.x,point[1]-r.target.y,point[2]-(r.target.z??0))
      r.shift=Math.hypot(point[0]-x,point[1]-y,point[2]-z)
      r.exitFrame=fix.frame
      // Preserve the 10 m chart grid used by the optical forecast.
      x=transmitted(point[0])
      y=transmitted(point[1])
      z=transmitted(point[2])
    }
    r.x = x - hub.x
    r.y = hub.y - y
    const height = z - (hub.z ?? 0)
    if (height) r.z = height
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(height)) return null
    r.observed = mark(r)
    if (!r.observed) return null
    r.time = Date.now()
    r.error ??= Math.hypot(r.x - r.dx, r.y - r.dy, height - (r.dz || 0))
    r.match = r.observed.code === r.expect.code && r.observed.screen === r.expect.screen
    log.set(trip.key, r)
    if (log.size > 120) log.delete(log.keys().next().value)
    return { label: labelFor(r), match: r.match }
  }
  return { set, cancel, observe, land, get: (k) => log.get(k) }
}
const labelFor = (r) => r.observed.name + ' · ' + reading(r.observed)

export function landingNote(r, key) {
  if (!r || r.mode === 'plate') return ''
  const name = r.observed.name
  const local = new Date(r.time).toTimeString().slice(0, 8)
  const met = (a, b, code) => `<div><dt>${a}</dt><dd data-arrival="${code}">${b}</dd></div>`
  return `<section class="ob-parallax ob-receipt" data-match="${r.match}">
  <h4><strong>落点记录 · ${r.lane ? r.side + ' ' : ''}${r.km} km</strong><span>${local}</span></h4>
  <button data-object="${r.expect.key}" title="查看抵达时的观测目标">${icon('optical', 14)}${name}${key !== r.expect.key ? icon('right', 11) : ''}</button>
  <dl>
  ${met('出发预报', reading(r.expect), 'forecast')}
  ${met(r.exitFrame!=null?'退出点实测':'抵达实测', reading(r.observed), 'actual')}
  ${met('位置偏差', Math.round(r.error * 1000) + ' m', 'error')}
  </dl>
  <p>${r.lane ? '高度 ' + (r.z > 0 ? '+' : '') + (r.z || 0).toFixed(2) + ' km。' : ''}${r.exitFrame!=null ? `服务端记录退出点。首帧已移动约 <span data-arrival="shift">${Math.round(r.shift*1000)} m</span>，未计入偏差。` : '用抵达首帧的本舰与设施坐标还原，坐标精度 10 米。'}</p>
 </section>`
}
