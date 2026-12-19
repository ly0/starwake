// The boundary point comes from the local navigation plane, before
// perspective projection. A fixed screen fraction would drift in a tilt.
export function drawTiming(ctx, { line, edge, hub }, ship, w, h) {
  if (edge.back || ship.back || hub.back) return
  const amber = line.passed ? '#8ff0d2' : line.armed ? '#89d9ff' : '#ffd696'
  const gap = Math.hypot(ship.x - edge.x, ship.y - edge.y)
  const visible = w >= 800
  ctx.save()
  ctx.lineWidth = 1
  const bar = (a, b, color, dash = []) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.setLineDash(dash)
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.setLineDash([])
  }
  function flag(at, txt, y, ink) {
    ctx.font = (visible ? '12' : '11') + 'px system-ui'
    const width = ctx.measureText(txt).width + 16
    const center = Math.round(Math.max(width / 2 + 3, Math.min(w - width / 2 - 3, at.x)))
    const bottom = Math.round(at.y + y)
    if (bottom < 20 || bottom > h - 12 || Math.abs(center - at.x) > width * 0.6) return
    ctx.fillStyle = '#081623e0'
    ctx.fillRect(center - width * 0.5, bottom - 15, width, 22)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.fillText(txt, center, bottom)
  }
  ctx.globalAlpha = line.alpha
  bar(hub, edge, amber + '8a', [3, 5])
  if (!line.passed && line.delta > 0) bar(edge, ship, amber, [8, 3])
  ctx.fillStyle = amber
  ctx.save()
  ctx.translate(edge.x, edge.y)
  ctx.rotate(Math.PI * 0.25)
  ctx.fillRect(-3.5, -3.5, 7, 7)
  ctx.restore()
  ctx.strokeStyle = '#e4fdff'
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI * 0.5
    ctx.moveTo(ship.x + 11 * Math.cos(angle + 0.32), ship.y + 11 * Math.sin(angle + 0.32))
    ctx.arc(ship.x, ship.y, 11, angle + 0.32, angle + 1.25)
  }
  ctx.stroke()
  if (gap > (visible ? 112 : 78)) {
    flag(
      edge,
      (visible ? (line.armed ? '起航区  ' : '计时线  ') : '') + line.radius.toFixed(1) + ' km',
      -14,
      amber,
    )
  }
  flag(
    ship,
    line.passed ? '已过线' : line.delta > 0 ? '还差 ' + line.delta.toFixed(1) + ' km' : '本舰',
    30,
    '#effbff',
  )
  ctx.restore()
}
