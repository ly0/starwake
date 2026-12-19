import { freightLane, nextTraffic } from './fairway.js'
import { serverTick, secs, craft } from './timetable.js'
import { range3, liftOf } from './spatial.js'
import { separation, KM_AU } from './astrometry.js'

const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2)
const stages = ['装卸', '出港', null, '进门', '出门', null, '进港']

export const ferryPanel = `<div class="sound-routing">
  <button data-sound="local" aria-pressed="true">落点预览</button>
  <button data-sound="track" aria-pressed="false">班轮航迹</button>
  <span data-read="step"></span>
 </div>
 <section class="traffic-lane" aria-label="本地班轮航迹">
  <div class="lane-cycle">
    <button data-sound="previous" aria-label="上一艘班轮">‹</button>
    <b data-read="service"></b><span data-read="index"></span>
    <button data-sound="next" aria-label="下一艘班轮">›</button>
  </div>
  <div class="lane-name"><span data-read="direction"></span><b data-read="angle"></b></div>
  <div class="lane-target"><span data-read="destination"></span><b data-read="distance"></b></div>
  <div class="lane-status"><span data-read="stage"></span><b data-read="countdown"></b></div>
  <div class="lane-fix"><span data-read="offset"></span><span data-read="altitude"></span></div>
  <div class="lane-actions">
    <button data-sound="desk">时刻表</button><button data-sound="escort" title="班轮进入本地航区后可跟随观察">跟随镜头</button>
  </div>
 </section>`

export function ferryWatch(s, root, { by, cell, set }, onAction) {
  let lanes = [],
    id,
    way,
    index = -1,
    lane,
    base,
    last = -1
  const setLane = (which) => {
    index = which
    lane = lanes[index] || null
    last = -1
    root.dataset.tracking = String(!!lane)
    by('track').setAttribute('aria-pressed', String(!!lane))
    by('local').setAttribute('aria-pressed', String(!lane))
    if (lane) {
      root.dataset.ship = lane.ship
      set(cell('service'), craft(lane.line))
      set(cell('index'), lanes.length > 1 ? index + 1 + ' / ' + lanes.length : '')
      by('previous').disabled = by('next').disabled = lanes.length < 2
      set(cell('direction'), lane.port ? '出港仰角' : '出门仰角')
      set(cell('angle'), signed((lane.pitch * 180) / Math.PI) + '°')
      set(cell('destination'), lane.end)
      cell('destination').title = lane.end
      set(cell('distance'), separation(lane.km / KM_AU))
      update()
    } else delete root.dataset.ship
  }
  const init = (anchor) => {
    id = s.scene.sector.id
    way = s.scene.sector.orbit || 0
    base = anchor
    lanes = (s.scene.lines || []).map((l) => freightLane(id, way, l, base)).filter(Boolean)
    root.dataset.traffic = String(lanes.length > 0)
    by('track').hidden = !lanes.length
    setLane(-1)
  }
  function best(code) {
    let best = -1,
      soon = Infinity
    const now = serverTick(s)
    for (const [i, t] of lanes.entries()) {
      if (code ? code === t.line.code : t.ship === s.selected) return i
      const arrival = nextTraffic(id, way, t.line, now)
      if (arrival && arrival.left < soon) {
        best = i
        soon = arrival.left
      }
    }
    return best
  }
  function update() {
    if (!lane || s.scene.frame === last) return
    last = s.scene.frame
    const now = serverTick(s)
    const actor = s.entities.find((e) => e.id === lane.ship)
    const event = nextTraffic(id, way, lane.line, now)
    if (!event) return
    const name = stages[event.stage]
    const ends = ['完成装卸', '离港折航', null, '过门', '离门折航', null, '靠泊']
    const here = actor && event.left <= 0
    const label = here ? (actor.action === 'align' ? '校准' : name) + '中' : '预计' + name
    set(cell('stage'), label)
    set(
      cell('countdown'),
      here ? secs(event.stop - now) + ' 后' + ends[event.stage] : secs(Math.max(0, event.left)),
    )
    by('escort').disabled = !actor
    root.dataset.contact = String(!!actor)
    if (actor) {
      set(cell('offset'), (lane.port ? '距站 ' : '距门 ') + range3(actor, base).toFixed(2) + ' km')
      set(cell('altitude'), '高度 ' + signed(liftOf(actor)) + ' km')
    } else {
      set(cell('offset'), '当前航区外')
      set(cell('altitude'), '仅示航道')
    }
  }
  function route(action) {
    if (action === 'local') {
      setLane(-1)
      return true
    }
    if (action === 'track' && lanes.length) {
      if (!lane) setLane(best())
      return true
    }
    if (!lane) return false
    if (action === 'next' || action === 'previous') {
      setLane((index + (action === 'next' ? 1 : -1) + lanes.length) % lanes.length)
      return true
    }
    if (action === 'escort' || action === 'desk') {
      onAction(action, lane)
      return true
    }
    return false
  }
  return {
    init,
    route,
    update,
    active: () => lane,
    clear: () => setLane(-1),
    trace: (code) => setLane(best(code)),
  }
}
