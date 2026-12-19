// The x coordinate records a measured fraction of the actual fold, not
// elapsed time. The two distances are measured independently from the
// receiver to the chart anchors. The chosen offsets and the curved
// departure/arrival segments make substituting 1-fraction inappropriate.
import { stars, wayAt, inDeep } from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import { distance, delta, waypoint, sum } from './orbitalframe.js'
import { icon, escapeHTML as esc } from './icons.js'
import { beaconTitle, beaconType, limitName } from './beam.js'
import { readSignal } from './reception.js'

export const transitEye = (flight) => {
  const loc = flight?.fixAt
  return loc ? sum(loc.base, loc.offset) : null
}

export function beginPass(flight) {
  const { a, from, to } = flight
  const ends = [from, to].map((i) => {
    const hidden = inDeep(i)
    return {
      i,
      hidden,
      point: waypoint(wayAt(a, i)),
      kind: hidden ? 'landmark' : beaconType(a, i),
      name: hidden ? '私人航标' : beaconTitle(a.id, i),
    }
  })
  return {
    id: a.id,
    from,
    to,
    ends,
    km: distance(delta(ends[1].point, ends[0].point)),
    rows: [],
    done: false,
  }
}

// A plot may survive the handoff to inspect the completed leg. Other
// grids, earlier requests and repeated frames cannot extend its trace.
export function takePass(pass, data) {
  if (
    !pass ||
    pass.done ||
    !data.ride ||
    data.problem ||
    pass.id !== data.system ||
    pass.from !== data.way ||
    pass.to !== data.ride.to
  )
    return false
  const at = data.ride.fraction
  if (
    !Number.isFinite(at) ||
    at < 0 ||
    at > 1 ||
    (pass.rows.length && (data.frame <= pass.rows[0].data.frame || at < pass.rows[0].at))
  )
    return false
  const ends = pass.ends.map((a) => {
    const km = distance(delta(a.point, data.eye))
    return {
      km,
      heard: !a.hidden && data.beacons.includes(a.i),
      status: a.hidden
        ? '私标'
        : data.beacons.includes(a.i)
          ? '收到'
          : km > data.rangeKm
            ? '超程'
            : '偏轴',
    }
  })
  pass.rows.unshift({ at, ends, data })
  // More than the slowest full-system fold at the normal receiver rate.
  if (pass.rows.length > 128) pass.rows.length = 128
  return true
}

export function reviewFrame(m, frame, lines) {
  const row = m.pass?.rows.find((x) => x.data.frame === frame)
  if (!row) return null
  const data = row.data
  const plot = {
    id: data.system,
    way: data.way,
    ref: data.ref,
    history: [],
    view: m.view,
    aim: data.aim,
    focus: data.aim,
  }
  if (!readSignal(plot, data, lines)) return null
  return { plot, row }
}
const number = (km) => separation(km / KM_AU)
const pct = (v) => (100 * v).toFixed(1) + '%'
const shortTime = (ms) => new Date(ms).toTimeString().slice(0, 8)
const preset = (d) =>
  limitName(d.rangeKm) + ' · ' + (d.angle === 3600 ? '全向' : d.angle / 10 + '°')
export function passTitle(m) {
  const p = m.pass
  const title = p.done ? '已抵达' : p.rows.length ? '折航中' : '等待取样'
  return stars[p.id].name + ' · ' + title
}
export function scanRows(m) {
  const p = m.pass
  const current = m.rewind?.row || p.rows[0]
  if (!current)
    return '<p>进入折航后开始记录。从同一艘船上量到起点和终点，每次测向留下一笔读数。</p>'
  const { data: d } = current
  const bar = (side) => {
    const end = p.ends[side]
    const portion = Math.min(1, d.rangeKm / p.km) * 100
    // This shaded interval is only a range guide along the anchor
    // baseline. The discrete dots below are the server measurements.
    const hits = p.rows
      .map((r) => `<i style="left:${pct(r.at)}" class="${r.ends[side].heard ? 'hit' : ''}"></i>`)
      .join('')
    return `<div class="ls-end"><span>${side ? '到' : '从'}</span>${icon(end.kind, 14)}<b>${esc(end.name)}</b><strong>${number(current.ends[side].km)}</strong><em data-heard="${current.ends[side].heard}">${current.ends[side].status}</em></div>
  <div class="ls-bar"><span style="${side ? 'right' : 'left'}:0;width:${portion.toFixed(4)}%"></span>${hits}<b style="left:${pct(current.at)}"></b></div>`
  }
  const line = (r) => {
    const name = shortTime(r.data.sampled)
    const signs = r.ends
      .map(
        (x, j) =>
          `<span data-heard="${x.heard}" title="${esc(p.ends[j].name)} · ${x.status}">${x.heard ? '●' : '·'} ${number(x.km)}</span>`,
      )
      .join('')
    return `<button type="button" class="ls-line" data-ride="${r.data.frame}" aria-pressed="${current === r}" title="${name} · ${preset(r.data)}"><time>${name}</time><b>${pct(r.at)}</b>${signs}</button>`
  }
  return `<div class="ls-route"><header><b>${pct(current.at)}</b><span>${number(p.km)} 全程</span><small>${preset(d)}</small></header>
 ${bar(0)}${bar(1)}
 <footer><span>色带为量程</span><span>亮点为收到信号</span></footer></div>
 <h5>${m.rewind ? '回看' : '沿程取样'}<span>时刻　 ·　 起点距　 /　 终点距</span></h5>
 ${p.rows.map(line).join('')}`
}
export function passDetail(m) {
  const d = (m.rewind?.row || m.pass.rows[0])?.data
  const count = d ? d.crews.reduce((n, r) => n + r.anchored + r.crossing, 0) : 0
  const state = m.rewind ? '回看' : m.pass.done ? '抵达前' : d ? '实测' : '沿程测向'
  return `<div class="ls-detail"><b>${state} ${d ? shortTime(d.sampled) : ''}</b>
 ${d ? `<span>航标 ${d.beacons.length} · 班轮 ${d.traffic.length} · 飞船 ${count}</span>` : ''}</div>
 <div class="ls-detail">${m.rewind ? `<button data-wave="latest">${icon('right', 12)} 回到最新</button><span>${preset(d)}</span>` : m.pass.done ? '点时刻回看。切换至航标可在当地测向。' : '点取样可回看。关闭窗口会停止接收。'}</div>`
}
