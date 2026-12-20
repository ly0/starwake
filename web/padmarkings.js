import { jitter } from './crust.js'

// The paint, pavement joints and field number must agree in both paths.
// Use the identical 2D drawing for a worker canvas or a local fallback.
export const apronWidth = 2048
export function padMarkings(canvas, { seed, site, body }) {
  const w = apronWidth
  const ctx = canvas.getContext('2d'),
    r = w * 0.5
  ctx.translate(r, r)
  ctx.fillStyle = '#252e37'
  ctx.fillRect(-r, -r, w, w)
  const stroke = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function line(a, b, c, d, color, size = 3) {
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
    ctx.lineWidth = size
    ctx.strokeStyle = color
    ctx.stroke()
  }
  function mark(x, y, s, label, color) {
    ctx.fillStyle = color
    ctx.font = '900 ' + s + 'px "Arial Black",sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, x, y)
  }
  function arc(rad, a, b, color, size = 2) {
    ctx.beginPath()
    ctx.arc(0, 0, rad, a, b)
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.stroke()
  }
  const dark = '#12191f',
    yellow = ['#e4a344', '#68c3cf', '#ec6743'][site],
    paper = '#d8dcd5'
  let k = seed
  const random = () => jitter(++k) * 0.5 + 0.5
  for (let j = -11; j < 11; j++)
    for (let i = -9; i < 9; i++) {
      const x = i * 126,
        y = j * 102
      const tone = 42 + Math.floor(random() * 12)
      stroke(x, y, 126, 102, dark)
      stroke(x + 1, y + 1, 124, 100, `rgb(${tone},${tone + 10},${tone + 17})`)
      line(x, y, x + 124, y, '#727678', 1)
      line(x, y + 1, x, y + 100, '#525e62', 1)
      stroke(x + 8, y + 9, 11, 3, '#1a252b')
      for (let z = 0; z < 4; z++) stroke(x + 119, y + 14 + z * 22, 4, 3, dark)
      if (random() > 0.62) {
        for (let z = 0; z < 6; z++) stroke(x + 86, y + 57 + z * 5, 24, 3, '#1d2a31')
      }
    }
  for (let i = 0; i < 34000; i++) {
    const g = random()
    stroke(
      random() * w - r,
      random() * w - r,
      1 + random() * 11,
      1 + random() * 2,
      g > 0.55 ? 'rgba(234,222,214,.15)' : 'rgba(0,0,0,.21)',
    )
  }
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.rotate((Math.PI * i) / 2)
    for (let side of [-1, 1]) {
      line(696, side * 122, 962, side * 122, yellow, 8)
      line(703, side * 147, 909, side * 147, paper, 4)
      line(204, side * 101, 642, side * 101, '#d9d3ab', 3)
      line(200, side * 205, 508, side * 205, '#151b20', 8)
      line(200, side * 202, 508, side * 202, yellow, 4)
    }
    for (let j = 0; j < 8; j++) {
      line(666 + j * 34, -81, 680 + j * 34, 0, paper, 10)
      line(680 + j * 34, 0, 666 + j * 34, 81, paper, 10)
    }
    for (let j = 0; j < 3; j++) line(142 + 122 * j, 0, 206 + 122 * j, 0, yellow, 5)
    for (let j = 0; j < 5; j++) arc(617 + j * 7, 0.079, 0.516, '#25333c', 4)
    arc(599, 0.056, 1.35, yellow, 9)
    arc(457, 0.36, 1.22, '#c8c9bb', 4)
    arc(521, 0.51, 1.07, dark, 15)
    for (let j = 0; j < 15; j++) arc(521, 0.523 + 0.036 * j, 0.535 + 0.036 * j, paper, 9)
    arc(344, 0.47, 1.08, yellow, 6)
    arc(906, 0.17, 1.4, dark, 26)
    arc(871, 0.17, 1.4, paper, 4)
    arc(922, 0.171, 1.36, yellow, 7)
    for (let j = 0; j < 39; j++) {
      ctx.save()
      ctx.rotate(0.19 + 0.0303 * j)
      line(897, -4, 919, 3, yellow, 11)
      ctx.restore()
    }
    ctx.rotate(0.7854)
    stroke(-132, -847, 264, 169, '#27323a')
    mark(0, -730, 96, `${String.fromCharCode(65 + site)} 0${site + 1}`, paper)
    mark(0, -688, 23, 'RANGE    /    ' + String(body).padStart(3, '0'), yellow)
    for (const s of [-1, 1]) {
      stroke(s * 159 - 11, -833, 22, 129, yellow)
      for (let j = 0; j < 5; j++) stroke(s * 218 - 5, -823 + j * 24, 10, 13, paper)
    }
    ctx.restore()
  }
  arc(632, 0, Math.PI * 2, dark, 2)
  arc(168, 0, Math.PI * 2, yellow, 4)
  arc(190, 0, Math.PI * 2, paper, 5)
  mark(0, 46, 151, 'H', paper)
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48
    ctx.save()
    ctx.rotate(a)
    line(950, 0, i % 8 ? 981 : 1008, 0, i % 8 ? dark : paper, i % 8 ? 4 : 9)
    ctx.restore()
  }
  for (let i = 0; i < 1000; i++) {
    const x = random() * 2 * r - r,
      y = random() * 2 * r - r
    stroke(x, y, random() * 11, 3, '#151e233f')
  }
}
