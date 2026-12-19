import { labelOf, isOfficer, isOnDuty } from './dutytape.js'

// Overhead chart in kilometres, with altitude indicated on the paired readout.
// Also used when the exterior renderer is unavailable or in economy mode.
export function planView(tape, rows, w, h) {
  if (!tape.footprint) {
    const all = tape.frames.flat()
    const bounds = ['x', 'y'].map((k) => {
      const xyz = all.map((b) => b[k])
      return [Math.min(...xyz), Math.max(...xyz)]
    })
    tape.footprint = bounds.map(([a, b]) => ({ mid: (b + a) / 2, range: Math.max(1, b - a) }))
  }
  const [x, y] = tape.footprint
  const scale = Math.min((w - 98) / x.range, (h - 118) / y.range)
  const pins = rows.map((c) => ({
    key: c.key,
    x: w / 2 + (c.x - x.mid) * scale,
    y: h / 2 - (c.y - y.mid) * scale,
    visible: true,
  }))
  return { pins, span: w / scale }
}

export function dutyPlot(canvas, projection, contacts, selected, w, h, flat, wide) {
  const d = Math.min(devicePixelRatio, 2)
  const ctx = canvas.getContext('2d')
  const width = Math.ceil(w * d),
    height = Math.ceil(h * d)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const { pins, span } = projection
  const line = (ax, ay, bx, by) => {
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  const distance = Math.max(1e-4, span)
  const unit = 10 ** Math.floor(Math.log10(distance * 0.22))
  const km = unit * ([5, 2, 1].find((n) => n * unit <= distance * 0.22) || 1)
  const step = (km * w) / distance
  if (flat) {
    ctx.strokeStyle = '#8dbfde1c'
    ctx.lineWidth = 0.75
    const spacing = Math.max(28, step / 2)
    for (let x = (w * 0.5) % spacing; x < w; x += spacing) line(x, 0, x, h)
    for (let y = (h * 0.5) % spacing; y < h; y += spacing) line(0, y, w, y)
    ctx.strokeStyle = '#8dbfde26'
    for (let r = spacing; r < Math.max(w, h) * 0.61; r += spacing) {
      ctx.beginPath()
      ctx.arc(w * 0.5, h * 0.5, r, 0, 2 * Math.PI)
      ctx.stroke()
    }
  }
  const visible = pins.filter((p) => p.visible && p.x > 7 && p.x < w - 7 && p.y > 5 && p.y < h - 5)
  const pin = (key) => visible.find((p) => p.key === key)
  if (flat || wide) {
    for (const c of contacts) {
      const a = pin(c.key),
        b = pin(c.peer)
      if (!a || !b) continue
      const lit = selected?.key === c.key || selected?.key === c.peer
      ctx.strokeStyle = lit ? '#fed596' : '#9bc5f0ba'
      ctx.lineWidth = lit ? 1.6 : 1
      ctx.setLineDash([5, 4])
      line(a.x, a.y, b.x, b.y)
      ctx.setLineDash([])
      const rad = Math.atan2(b.y - a.y, b.x - a.x)
      const dx = a.x + (b.x - a.x) * 0.56,
        dy = a.y + (b.y - a.y) * 0.56
      for (const t of [-0.49, 0.49]) line(dx, dy, dx - Math.cos(rad + t) * 9, dy - Math.sin(rad + t) * 9)
    }
    const taken = []
    ctx.font = '12px system-ui, sans-serif'
    for (const c of [...contacts].sort((a, b) => Number(b === selected) - Number(a === selected))) {
      const p = pin(c.key)
      if (!p) continue
      const ink =
        c.flag === 'criminal'
          ? '#ff908a'
          : c.flag === 'outlaw' || c.flag === 'suspect'
            ? '#ffd688'
            : isOfficer(c)
              ? '#aacaff'
              : '#b8ecfc'
      ctx.lineWidth = 1.35
      ctx.strokeStyle = ink
      ctx.beginPath()
      if (c.peer >= 0) ctx.rect(p.x - 6, p.y - 6, 12, 12)
      else {
        ctx.moveTo(p.x, p.y - 6)
        ctx.lineTo(p.x + 7, p.y + 5)
        ctx.lineTo(p.x, p.y + 2)
        ctx.lineTo(p.x - 7, p.y + 5)
        ctx.closePath()
      }
      ctx.stroke()
      if (selected === c) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2)
        ctx.stroke()
      }
      const name = isOfficer(c)
        ? isOnDuty(c)
          ? labelOf(c)
          : labelOf(c) + ' · ' + (contacts.find((q) => q.key === c.peer)?.name || '—')
        : c.name
      const label = Array.from(name)
        .slice(0, w < 400 ? 8 : 12)
        .join('')
      const size = ctx.measureText(label).width + 14
      const x = Math.min(Math.max(4, p.x - size * 0.5), w - 4 - size)
      const y = [-36, 17, -62, 43]
        .map((n) => p.y + n)
        .find(
          (j) =>
            j > 27 &&
            j < h - (h < 225 ? 21 : 39) &&
            !taken.some((b) => j < b.y + 23 && j + 23 > b.y && x < b.x + b.w && b.x < x + size) &&
            !visible.some((q) => q.x > x - 9 && q.x < x + size + 9 && q.y > j - 8 && q.y < j + 27),
        )
      if (y !== undefined) {
        ctx.fillStyle = selected === c ? '#123751f2' : '#06111deb'
        ctx.fillRect(x, y, size, 19)
        ctx.fillStyle = ink
        ctx.fillText(label, x + 7, y + 14)
        taken.push({ x, y, w: size })
      }
    }
  }
  ctx.strokeStyle = '#bbe2f8ae'
  ctx.lineWidth = 1
  line(w - 18 - step, h - 18, w - 18, h - 18)
  line(w - 18 - step, h - 21, w - 18 - step, h - 16)
  line(w - 18, h - 21, w - 18, h - 16)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#c1dfef'
  ctx.font = '11px ui-monospace,monospace'
  ctx.fillText(km >= 1 ? km + ' km' : Math.round(km * 1000) + ' m', w - 18 - step / 2, h - 24)
  ctx.textAlign = 'start'
  return wide || flat ? visible : []
}
