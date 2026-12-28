import { padCode } from './landingnames.js'

// The resource chart is planet-wide. A second view draws the same local
// relief as the flight map, using a geodesic bearing and distance from the
// district. No projections or round trips via the 10,000-cell economy grid.
const plates = new Map()
function relief(d, area, built, el, refresh) {
  const { seed, samples, radius } = d.survey
  const key = [seed, radius, area, built].join()
  if (plates.has(key)) {
    const plate = plates.get(key)
    if (plate.pending) plate.done = refresh
    return plate.canvas
  }
  const sites = d.areas,
    point = sites[area].at
  const chart = { sites, samples, radius, terrain: d.terrain, seed, ports: { built } }
  const plate = { pending: true, done: refresh }
  plates.set(key, plate)
  const n = 528
  const dim = { width: n, height: n, step: 58000 / n, point, zoom: 9400 / 58000 }
  let worker
  const finish = () => {
    worker?.terminate()
    plate.pending = false
    const done = plate.done
    delete plate.done
    if (plates.size > 5) {
      const first = [...plates.keys()].find((k) => k !== key && !plates.get(k).pending)
      if (first) plates.delete(first)
    }
    done()
  }
  try {
    worker = new Worker(new URL('./chartworker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = n
      canvas.getContext('2d').putImageData(new ImageData(data.pixels, n, n), 0, 0)
      plate.canvas = canvas
      finish()
    }
    worker.onerror = finish
    worker.postMessage({ chart, dim })
  } catch {
    queueMicrotask(finish)
  }
}

export function surveyTracts(el, c, q, scene) {
  const { v } = c,
    d = q.district,
    area = d.pads[v.districtSlot] ?? 0
  const plots = d.survey.plots.slice(3 * area, 3 * area + 3)
  const selected = v.monumentSlot ?? 0
  const built = d.stations.reduce(
    (bits, s, i) => (s && s.ready <= v.board.time ? bits | (1 << d.pads[i]) : bits),
    0,
  )
  const active = plots.map((p) => p.job?.ready <= v.board.time)
  const frame = scene(el, ['deeds', d.survey.seed, area, selected, built, plots, active])
  if (!frame) return
  const { g, w, h, ring, line, text } = frame
  const base = relief(d, area, built, el, () => {
    if (!el.isConnected || v.landTab !== 'monuments') return
    el._print = null
    c.refresh()
  })
  const cx = w * 0.5,
    cy = h * 0.5,
    metre = Math.min(w, h) / 43100
  if (base) {
    const span = 58000 * metre
    g.drawImage(base, cx - span / 2, cy - span / 2, span, span)
    g.fillStyle = '#08192974'
    g.fillRect(0, 0, w, h)
  }
  const ink = '#c4e7f8',
    amber = '#fabc70',
    aqua = '#79f5d1'
  const font = '600 11px system-ui'
  g.save()
  for (let i = -5; i <= 5; i++) {
    const gap = i * 5000 * metre
    line('#b4ecff26', 0.7, cx + gap, 0, cx + gap, h)
    line('#b4ecff26', 0.7, 0, cy + gap, w, cy + gap)
  }
  g.setLineDash([3, 6])
  for (let i = 1; i <= 4; i++) ring(cx, cy, i * 5000 * metre, '', '#dbf6ff5e', 1)
  g.restore()
  const hits = plots.map((p, index) => {
    const x = cx + Math.sin(p.azimuth) * p.distance * metre
    const y = cy - Math.cos(p.azimuth) * p.distance * metre
    const color = p.job ? (active[index] ? aqua : amber) : p.ruin ? amber : ink
    const label = p.job ? d.survey.designs[p.job.kind - 1] : p.ruin ? '古老遗迹' : '可选址'
    const chosen = index === selected
    const r = Math.max(10, metre * 1700)
    g.save()
    g.setLineDash([4, 3])
    line(color, chosen ? 1.5 : 0.7, cx, cy, x, y)
    g.restore()
    ring(x, y, r, chosen ? '#11526c' : '#071728', color, chosen ? 2 : 1)
    if (chosen) ring(x, y, r + 4, '', color, 1)
    text('0' + (index + 1), x, y + 3.7, color, font, 'center')
    const tx = Math.max(38, Math.min(w - 38, x))
    const ty = y > h - r - 34 ? y - r - 11 : y + r + 17
    text(label, tx, ty, color, font, 'center')
    return { x, y, tx, ty, r }
  })
  const ready = !!(built & (1 << area))
  ring(cx, cy, 9, '#0b1d31', ready ? aqua : ink, 2)
  line(ink, 1.6, cx - 4, cy + 3, cx - 4, cy - 3, cx + 4, cy - 3, cx + 4, cy + 3)
  text(padCode(area), cx, cy + 25, ink, font, 'center')
  text('N', w - 22, 21, ink, font, 'center')
  line(ink, 1.2, w - 26, 36, w - 22, 27, w - 18, 36)
  const size = 5000 * metre
  line(ink, 1.5, 14, h - 16, 14, h - 11, 14 + size, h - 11, 14 + size, h - 16)
  text('5 km', 14, h - 22, ink, font)
  text('地形概览', w - 12, h - 13, ink, font, 'right')
  const pick = (i) => {
    v.monumentSlot = i
    c.refresh()
  }
  el.onclick = (e) => {
    const box = el.getBoundingClientRect()
    const x = e.clientX - box.left,
      y = e.clientY - box.top
    const i = hits.findIndex(
      (p) =>
        Math.hypot(p.x - x, p.y - y) < Math.max(21, p.r + 5) ||
        (Math.abs(x - p.tx) < 31 && Math.abs(y - p.ty + 4) < 10),
    )
    if (i >= 0) pick(i)
  }
  el.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    pick((selected + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : 2)) % 3)
  }
}
