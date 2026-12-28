import { plantLabel, placard, tagHit } from './factorymark.js'
import { siteLabel } from './fieldnames.js'
import { locateStation } from './landports.js'
import { workSlot } from './landworks.js'
import { padCode } from './landingnames.js'

// The orbital directory has the same scope as the surface chart. A public
// industrial district has a port address, but no private extraction site.
export function globeDirectory(q, v, model) {
  if (!model || model.tab === 'ring' || q.climate === 9) return
  const d = q.district, slot = workSlot(q, v)
  const rows = []
  const scope = [q.sector, q.planet, q.estate || 0, model.tab, model.selected?.id || 0, slot].join('/') + '/'
  for (const pin of q.colony?.pins || []) {
    const name = siteLabel({ kind: pin.kind, pin: pin.id, estate: q.estate })
    rows.push({ key: scope + 'p' + pin.id, pin: pin.id, kind: pin.kind, point: pin.point, name })
  }
  for (const [i, w] of (d?.works || []).entries()) {
    if (!d.stations[i] || !w) continue
    const pad = d.pads[i]
    const post = i < 3 ? '' : ' · 分站 #' + d.stations[i].id
    const name = w.built ? plantLabel(pad, w.status) :
      padCode(pad) + (d.stations[i].ready > v.board.time ? ' 建站中' : ' 登陆站')
    rows.push({ key: scope + 'b' + i, slot: i, point: w.point, name: name + post, kind: w.built ? 'plant' : 'station', status: w.status, built: w.built })
    const at = w.line?.site
    if (w.built && w.line?.levels?.[0] && at && (at[0] !== w.point[0] || at[1] !== w.point[1])) {
      rows.push({ key: scope + 'm' + i, slot: i, point: at, name: padCode(pad) + ' 矿点' + post, built: true, kind: 'mine' })
    }
  }
  for (const [index, p] of (d?.survey?.plots || []).entries()) {
    const kind = p.job?.kind || p.ruin
    if (!kind) continue
    const area = Math.floor(index / 3)
    const owner = p.station && d.stations.findIndex((s) => s?.id === p.station)
    const point = [5000 + (p.at[1] * 5000) / Math.PI, 5000 - (p.at[0] * 10000) / Math.PI]
    const name =
      padCode(area) +
      ' / 0' +
      ((index % 3) + 1) +
      ' ' +
      d.survey.designs[kind - 1] +
      (p.job ? '' : ' · 遗迹')
    rows.push({
      key: scope + 'v' + index,
      slot: owner >= 0 ? owner : area,
      plot: index % 3,
      point,
      name,
      kind: 'lift',
    })
  }
  if (!rows.length) return
  const selected = rows.find(r => r.key === v.globeLot) ||
    (model.tab === 'monuments' && rows.find(r => r.slot === v.districtSlot && r.plot === v.monumentSlot)) ||
    (model.tab === 'control' && rows.find(r => r.pin && r.pin === model.selected?.id)) ||
    rows.find(r => r.slot === slot && r.built) ||
    rows.find(r => r.built) || rows.find(r => r.pin) || rows[0]
  return { rows, selected }
}

export function openSurface(c, q, row) {
  if (!row) return
  const { v } = c
  if (row.plot != null) {
    locateStation(v, q, row.slot)
    Object.assign(v, { landTab: 'monuments', monumentSlot: row.plot })
  } else if (row.pin) {
    Object.assign(v, { pin: row.pin, landTab: 'control', mapZoom: 4, drawn: null, headEdit: 0 })
    if (v.fields) delete v.fields.facility
  } else {
    locateStation(v, q, row.slot)
    const w = q.district.works[row.slot]
    Object.assign(v, { landTab: row.built ? 'works' : 'ports', minePoint: null, mapZoom: row.built ? 10 : 4 })
    if (w.line) v.stratum = w.line.raw
  }
  Object.assign(v, { globe: 'off', spin: 0, globePitch: 0, mapAnchor: row.point,
    place: null, attach: '', heat: 'on', globeLot: '' })
  c.need()
  c.refresh()
}

export function globeMarks(canvas, directory, survey, x, y, radius) {
  const { g, w, h, ring, text } = canvas
  const { rows, selected } = directory
  const visible = []
  for (const row of rows) {
    const point = survey.project(row.point, x, y, radius)
    if (point) visible.push({ row, point })
  }
  const current = visible.find(v => v.row === selected)
  // Give the selection priority at colony scale. Other sites remain
  // individually addressable from the selector even at the exact same cell.
  const front = current ? [current, ...visible.filter(a => a !== current)] : visible
  const dots = []
  for (const mark of front) {
    const [a, b] = mark.point
    if (dots.some(m => Math.hypot(m.point[0] - a, m.point[1] - b) < 13)) continue
    const color = mark.row.pin ? '#ffda8a' : '#83ffda'
    ring(a, b, mark === current ? 10 : 6, '#031524ec', color, mark === current ? 2 : 1)
    ring(a, b, 2.8, color)
    dots.push(mark)
  }
  const busy = dots.map(({ point: [a, b] }) => [a - 12, b - 12, 24, 24])
  for (const [i, mark] of dots.slice(0, w < 400 ? 2 : 4).entries()) {
    const { point, row } = mark
    // Keep the active name readable even on a crowded, narrow chart.
    mark.box = placard(g, w, h, point, 0, row.status, busy, 30, 29, row)
    if (!i && !mark.box) {
      mark.box = placard(g, w, h, point, 0, row.status, [], 30, 29, row)
      if (mark.box) {
        const { l, t, width, height } = mark.box
        busy.push([l, t, width, height])
      }
    }
  }
  const note = current ? '可见 ' + visible.length + ' / ' + rows.length : '目标在背面 · 点居中'
  text(note, w - 12, 24, current ? '#bfe5ed' : '#ffda8a', '12px system-ui', 'right')
  return (a, b) => {
    const tag = dots.find(m => tagHit(m.box, a, b))
    if (tag) return tag.row
    let nearest = 16, result
    for (const mark of dots) {
      const gap = Math.hypot(a - mark.point[0], b - mark.point[1])
      if (gap < nearest) {
        result = mark.row
        nearest = gap
      }
    }
    return result
  }
}
