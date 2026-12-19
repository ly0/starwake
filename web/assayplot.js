// The trace is sampled once per *completed* cycle, not once per screen
// frame. When a hold needs hundreds of cuts, aggregate only the display.
import { highDraw } from './oreplan.js'

export function plotCycles(canvas, trace, peak, initial, emphasis, empty = '暂无预报') {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const dpr = Math.min(2, devicePixelRatio || 1)
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const g = canvas.getContext('2d')
  g.setTransform(width / w, 0, 0, height / h, 0, 0)
  g.clearRect(0, 0, w, h)
  const left = 4,
    right = w - 30,
    bottom = h - 17,
    top = 7
  const { lines } = trace
  const count = lines.length
  const X = (n) => left + ((right - left) * n) / Math.max(1, count)
  const Y = (value) => bottom - ((bottom - top) * value) / 100
  g.font = '10px ui-monospace,Menlo,monospace'
  g.lineWidth = 1
  g.textAlign = 'right'
  g.textBaseline = 'middle'
  for (const charge of [0, 50, 100]) {
    g.fillStyle = '#99b3c8'
    g.fillText(charge, w - 2, Y(charge))
    g.fillStyle = '#96c6ea26'
    g.fillRect(left, Math.round(Y(charge)), right - left, 1)
  }
  if (!count) {
    g.fillStyle = '#8de4c7'
    g.textAlign = 'center'
    g.fillText(empty, (left + right) / 2, (top + bottom) / 2)
    return
  }
  const stride = Math.max(1, Math.ceil(count / 36))
  for (let i = 0; i < count; i += stride) {
    let units = 0,
      amount = 0
    for (let k = i; k < Math.min(count, i + stride); k++) {
      units += lines[k].taken
      amount++
    }
    const from = X(i),
      to = X(i + amount)
    const width = Math.max(1, Math.min(17, (to - from) * 0.68))
    const height = Math.max(1.5, ((bottom - top) * 0.83 * units) / (amount * peak))
    const center = (from + to) / 2
    const grad = g.createLinearGradient(0, bottom - height, 0, bottom)
    grad.addColorStop(0, lines[i].cost === highDraw ? '#ffbf80b8' : '#47c9e7a6')
    grad.addColorStop(1, lines[i].cost === highDraw ? '#d2792b47' : '#297aa64d')
    g.fillStyle = grad
    g.fillRect(center - width / 2, bottom - height, width, height)
  }
  if (trace.fallback) {
    const x = X(trace.fallback - 1)
    g.fillStyle = '#f6a661'
    for (let y = top; y < bottom; y += 4) g.fillRect(x, y, 1, 2)
  }
  g.strokeStyle = '#f4ca87'
  g.lineWidth = 1.4
  g.beginPath()
  g.moveTo(X(0), Y(initial))
  for (let i = 0; i < count; i++) g.lineTo(X(i + 1), Y(lines[i].energy))
  g.stroke()
  g.fillStyle = '#ffe3a8'
  g.beginPath()
  g.arc(right, Y(trace.energy), 2.25, 0, 2 * Math.PI)
  g.fill()
  if (emphasis != null) {
    const x = X(emphasis + 1)
    g.fillStyle = '#c0faff94'
    g.fillRect(x - 0.5, top - 2, 1, bottom - top + 2)
    g.beginPath()
    g.arc(x, Y(lines[emphasis].energy), 2.75, 0, 2 * Math.PI)
    g.fill()
  }
  g.textAlign = 'left'
  g.fillStyle = '#9fb8ca'
  g.fillText(trace.result ? '首轮' : '现在', left, h - 6)
  g.textAlign = 'right'
  g.fillText('第 ' + count + ' 轮', right, h - 6)
}
export function pointerCycle(canvas, count, x) {
  if (!count || x == null) return null
  const box = canvas.getBoundingClientRect()
  const i = Math.floor(((x - box.left - 4) * count) / Math.max(1, box.width - 34))
  return Math.min(count - 1, Math.max(0, i))
}
