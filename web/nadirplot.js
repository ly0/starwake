import { radialLength } from './orbitalheight.js'

const cyan = '#87e5ff',
  gold = '#ffd398',
  mint = '#94f3c9'
const muted = '#8ba9ba'
export function fitNadir(q, reach, step) {
  // Keep the two radial destinations visible as open ticks. All coordinates
  // use one scale. The body centre usually lies far below the viewport.
  const upper = Math.max(step, q.z, reach)
  const lower = Math.min(-step, q.z, -reach)
  const k = Math.min(10.5, 52 / (upper - lower), 155 / Math.max(q.run + reach, 1))
  const x = 154 + q.run * k * 0.5,
    y = 53 + k * (upper + lower) * 0.5
  return { x, y, k, sx: x - q.run * k, sy: y - q.z * k }
}
// Sag of a circle supported at the beacon. At AU scales subtracting the
// two radii in screen coordinates would wipe out the curvature.
export function sag(radius, run) {
  const x = Math.abs(run)
  return x > radius ? null : (x * x) / (radius + Math.sqrt((radius - x) * (radius + x)))
}

export function plotNadir(canvas, ref, q, reach, step) {
  const { x, y, k, sx, sy } = fitNadir(q, reach, step)
  const c = canvas.getContext('2d')
  const tone = q.range <= reach && reach > 0 ? mint : gold
  const base = q.body.distance
  const title = q.body.name.replace('星系 ', ' ').replace('星系主星', '主星')
  const hub = ref.kind === 'gate' ? '门心' : ref.kind === 'station' ? '站标' : '航标'
  const alt = q.deep ? '距中心' : q.giant ? '距云顶' : '离地'
  const baseline = radialLength(q.beacon)
  const vessel = radialLength(q.vessel)
  canvas.setAttribute(
    'aria-label',
    title + '，本舰' + alt + vessel + '，' + hub + alt + baseline + '。金色弧线为等高线',
  )
  c.setTransform(2, 0, 0, 2, 0, 0)
  c.clearRect(0, 0, 300, 106)
  c.save()
  const fill = c.createLinearGradient(0, 18, 0, 90)
  fill.addColorStop(0, '#050e18')
  fill.addColorStop(0.82, '#11344b93')
  fill.addColorStop(1, '#124c64aa')
  c.fillStyle = fill
  c.fillRect(0, 18, 300, 70)
  function label(text, X, Y, color = muted, align = 'left', size = 10) {
    c.textAlign = align
    c.fillStyle = color
    c.font = '500 ' + size + 'px Menlo, "PingFang SC",sans-serif'
    c.fillText(text, X, Y)
  }
  function line(X, Y, X2, Y2, ink, width = 1) {
    c.beginPath()
    c.moveTo(X, Y)
    c.lineTo(X2, Y2)
    c.strokeStyle = ink
    c.lineWidth = width
    c.stroke()
  }
  const gap = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((v) => v * k >= 17) || 500
  for (let i = -20; i <= 20; i++) {
    const u = x + i * gap * k
    line(u, 18, u, 88, i ? '#6fbad315' : '#6fbad342')
  }
  c.save()
  c.beginPath()
  c.rect(0, 18, 300, 70)
  c.clip()
  for (let j = -5; j <= 5; j++) {
    let open = false
    const h = gap * j
    c.beginPath()
    for (let i = 0; i <= 300; i += 3) {
      const a = sag(base + h, (i - x) / k)
      if (a === null) continue
      if (!open) c.moveTo(i, y + (a - h) * k)
      else c.lineTo(i, y + (a - h) * k)
      open = true
    }
    c.strokeStyle = j ? '#9dd5e81a' : '#eac487b8'
    c.lineWidth = j ? 0.7 : 1
    c.stroke()
  }
  if (reach) {
    c.beginPath()
    c.arc(x, y, k * reach, 0, Math.PI * 2)
    c.fillStyle = tone + '15'
    c.fill()
    c.strokeStyle = tone + '70'
    c.stroke()
  }
  c.setLineDash([3, 2])
  line(x, y - step * k, x, y + step * k, tone + 'a1')
  c.setLineDash([])
  for (const s of [-1, 1]) {
    const level = y + s * step * k
    line(x - 3.5, level, x + 3.5, level, tone)
  }
  line(x, y, sx, sy, '#d0eff9ad', 1.2)
  c.beginPath()
  c.arc(x, y, 3.1, 0, Math.PI * 2)
  c.fillStyle = '#222426'
  c.fill()
  c.strokeStyle = tone
  c.lineWidth = 1.4
  c.stroke()
  c.beginPath()
  c.moveTo(sx, sy - 5)
  c.lineTo(sx + 4, sy + 4)
  c.lineTo(sx, sy + 2.1)
  c.lineTo(sx - 4, sy + 4)
  c.closePath()
  c.fillStyle = cyan
  c.fill()
  c.restore()
  label(hub, x + 9, y + 4, tone)
  label('本舰', sx - 9, sy + 4, cyan, 'right')
  label('外', 11, 32)
  label('内', 11, 81)
  line(16, 40, 16, 67, muted)
  line(13, 43, 16, 40, muted)
  line(16, 40, 19, 43, muted)
  line(13, 64, 16, 67, muted)
  line(16, 67, 19, 64, muted)
  label(title, 9, 13, '#c5dfec', 'left', 11)
  label('本舰' + alt + ' ' + vessel, 291, 13, cyan, 'right', 11)
  line(10, 99, 10 + gap * k, 99, muted)
  for (const r of [10, 10 + gap * k]) line(r, 96, r, 101, muted)
  label(gap + ' km', 15 + gap * k, 102)
  label(hub + alt + ' ' + baseline, 291, 102, gold, 'right', 11)
  c.restore()
}
