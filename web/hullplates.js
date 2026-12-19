// Use measured spans from orthographic projections of the same rigid
// geometry as the flight renderer. Never enlarge the smaller ship to make
// it visible in shared-scale mode. Flag a subpixel span in the caption.
import { chartW, chartH } from './sectionplane.js'
import { pilotHull } from './shipkeys.js'
import { capsuleModel, capsuleClass } from './capspec.js'
import { formatLength } from './fleetmarks.js'

const base = new URL('./media/sections/', import.meta.url)
export const drawingName = (v) =>
  (v.npc ? 't' + v.model : v.model === capsuleModel ? capsuleClass : pilotHull(v.model)) + '.png'
let table
async function load(pair) {
  table ??= fetch(new URL('dimensions.json', base))
    .then((r) => {
      if (!r.ok) throw Error('No scale data')
      return r.json()
    })
    .catch((err) => {
      table = null
      throw err
    })
  const images = pair.map((v) => {
    const image = new Image()
    image.src = new URL(drawingName(v), base)
    return image
  })
  const [sizes] = await Promise.all([table, ...images.map((im) => im.decode())])
  if (images.some((im) => im.naturalWidth !== chartW || im.naturalHeight !== chartH * 2))
    throw Error('Incomplete image')
  return pair.map((v, i) => ({ ...v, image: images[i], sizes: sizes[v.model] }))
}
function tick(meters) {
  const mag = 10 ** Math.floor(Math.log10(meters))
  return [1, 2, 5, 10].find((n) => n * mag >= meters) * mag
}
export function profileScale(pair, width, height, top, separate) {
  const lanes = pair.map((v) => {
    const [sx, sy] = v.sizes[Number(top)]
    const length = v.hull.length
    if (!(sx > 0 && sy > 0 && sx <= chartW && sy <= chartH && length > 0)) throw Error('Invalid projection')
    const fit = Math.min((width - 32) / length, ((height - 43) * sx) / (length * sy))
    return { length, sx, sy, fit }
  })
  // A long ship may use some of its smaller neighbour's spare height.
  // The images still use exactly one metres-to-pixels ratio.
  const room = 2 * (height - 43)
  const total = lanes.reduce((sum, a) => sum + (a.length * a.sy) / a.sx, 0)
  const scale = Math.min(
    room / total,
    ...lanes.map((a) => Math.min((width - 32) / a.length, ((room - 15) * a.sx) / (a.sy * a.length))),
  )
  return lanes.map(({ length, sx, sy, fit }) => {
    const unit = separate ? fit : scale
    const w = unit * length
    const graduation = tick(45 / unit)
    return { w, h: (w * sy) / sx, sw: sx, sh: sy, unit, graduation }
  })
}
const inks = ['#9eeaf5', '#f0cd95']
function draw(canvas, data, top, separate) {
  const box = canvas.getBoundingClientRect()
  const width = Math.round(box.width),
    height = Math.floor(box.height / 2)
  if (width < 72 || height < 60) return
  const dpr = Math.min(3, Math.max(1, devicePixelRatio || 1))
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(2 * height * dpr)
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  ctx.textBaseline = 'middle'
  const plots = profileScale(data, width, height, top, separate)
  const extra = Math.round((plots[0].h - plots[1].h) * 0.5)
  const split = separate ? height : height + extra
  for (let i = 0; i < 2; i++) {
    const lane = i ? 2 * height - split : split
    const b = data[i],
      a = plots[i]
    const x = 16,
      y = i * split,
      cy = y + lane / 2 + 4
    const tone = inks[i]
    const info = (i === 0 ? '目标' : '参照') + '  ' + b.hull.name
    ctx.save()
    ctx.fillStyle = '#071622'
    ctx.fillRect(0, y, width, lane)
    const step = a.graduation * a.unit
    for (let j = 0; j * step <= width - x * 2; j++) {
      const left = x + Math.round(j * step)
      ctx.fillStyle = '#173347'
      ctx.fillRect(left, y + 23, 1, lane - 40)
      ctx.fillStyle = '#426176'
      ctx.fillRect(left, y + lane - 21, 1, 5)
      for (let k = 1; k < 5; k++) {
        const q = left + Math.round((k * step) / 5)
        if (q <= width - x) ctx.fillRect(q, y + lane - 18, 1, 2)
      }
    }
    if (a.w >= 1) {
      ctx.fillStyle = '#75a2b7'
      ctx.font = '10px ui-monospace, monospace'
      ctx.textAlign = 'center'
      for (let j = 1; j * step < width - 114; j++) {
        const mark = Number((j * a.graduation).toPrecision(4))
        ctx.fillText(formatLength(mark), x + Math.round(j * step), y + lane - 7, step - 4)
      }
    }
    ctx.fillStyle = '#254157'
    ctx.fillRect(x, Math.round(cy), width - 2 * x, 1)
    ctx.fillRect(x, y + lane - 16, width - 2 * x, 1)
    ctx.textAlign = 'left'
    ctx.fillStyle = tone
    ctx.font = '500 12px system-ui'
    ctx.fillText(info, x, y + 12, width - 128)
    ctx.textAlign = 'right'
    ctx.font = '600 12px ui-monospace, monospace'
    ctx.fillText(formatLength(b.hull.length), width - x, y + 12)
    ctx.fillStyle = '#86adbf'
    ctx.font = '10px system-ui'
    const unit =
      a.graduation >= 1000 ? formatLength(a.graduation) : Number(a.graduation.toPrecision(3)) + ' m'
    ctx.fillText('每格 ' + unit, width - x, y + lane - 7)
    ctx.textAlign = 'left'
    if (a.w < 1) ctx.fillText('不足 1 像素，切换到分别放大查看', x, y + lane - 7, width - 120)
    // Both projections are centered, with a margin factored out of the
    // scale. Add a two-texel bleed only to include boundary coverage.
    const pad = (2 * a.w) / a.sw
    ctx.globalCompositeOperation = 'screen'
    ctx.drawImage(
      b.image,
      (chartW - a.sw) / 2 - 2,
      (chartH - a.sh) / 2 + Number(top) * chartH - 2,
      a.sw + 4,
      a.sh + 4,
      x - pad,
      cy - a.h / 2 - pad,
      a.w + 2 * pad,
      a.h + 2 * pad,
    )
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = tone
    ctx.fillRect(x - pad, cy - a.h / 2 - pad, a.w + 2 * pad, a.h + 2 * pad)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = tone
    for (const v of [x, x + a.w]) {
      ctx.fillRect(v - 0.5, y + 22, 1, 6)
      ctx.fillRect(v - 0.5, y + lane - 22, 1, 6)
    }
    ctx.restore()
  }
  canvas.dataset.span = plots.map((q) => q.w.toFixed(6)).join(',')
  canvas.dataset.scale = separate ? 'separate' : 'shared'
  canvas.dataset.view = top ? 'top' : 'side'
  canvas.dataset.loaded = data.map((x) => x.model).join(',')
}
export function hullPlates(canvas, status) {
  let current,
    top = false,
    separate = false,
    serial = 0
  const render = () => {
    if (current) draw(canvas, current, top, separate)
  }
  const resize = new ResizeObserver(render)
  const clear = () => {
    ++serial
    resize.disconnect()
    current = null
    delete canvas.dataset.loaded
    canvas.width = 1
  }
  return {
    clear,
    async show(pair) {
      clear()
      const ticket = serial
      status.textContent = '正在载入舰体投影'
      status.hidden = false
      try {
        const data = await load(pair)
        if (ticket !== serial) return
        current = data
        status.hidden = true
        resize.observe(canvas)
        render()
      } catch {
        if (ticket !== serial) return
        status.textContent = '未能读取舰体投影，请重新选择舰型'
        status.hidden = false
      }
    },
    view(plan, fit) {
      top = plan
      separate = fit
      render()
    },
  }
}
