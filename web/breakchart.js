import { chartH as H, chartW as W, onChart } from './sectionplane.js'
import { distribution, exposed, split } from './damagefeed.js'

const metal = '#ffd078',
  core = '#ff6a47',
  beam = '#67fbe5'
const base = new URL('./media/sections/', import.meta.url)
let manifest
// Load the index and one ship only when the instrument is first opened.
// A missing illustration must not interfere with the gauges or the fight.
async function section(id) {
  const src = new Image()
  src.src = new URL(id + '.png', base)
  if (!manifest)
    manifest = fetch(new URL('projection.json', base))
      .then((r) => r.json())
      .catch((err) => {
        manifest = null
        throw err
      })
  const [index] = await Promise.all([manifest, src.decode()])
  if (!index?.[id] || src.naturalWidth !== W || src.naturalHeight !== H * 2) throw Error('section')
  return { ...index[id], src }
}

function target(ctx, x, y, observed, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = 2.4
  const r = observed ? 13 : 8.6
  const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.8)
  aura.addColorStop(0, color)
  aura.addColorStop(0.29, color + 'ac')
  aura.addColorStop(1, color + '00')
  ctx.fillStyle = aura
  ctx.fillRect(-3 * r, -3 * r, 6 * r, 6 * r)
  ctx.beginPath()
  if (observed) {
    ctx.rotate(Math.PI / 4)
    ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
  } else ctx.arc(0, 0, r, 0, 2 * Math.PI)
  ctx.strokeStyle = '#13212b'
  ctx.lineWidth = 5.7
  ctx.stroke()
  ctx.strokeStyle = observed ? '#fff' : color
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-2, -2, 4, 4)
  ctx.restore()
}

export function chart(canvas, hint) {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  let view = 0,
    current = -1,
    job = 0,
    drawing,
    failed = false
  let marks = [],
    condition,
    work,
    previous = ''
  function clear() {
    current = -1
    job++
    drawing = null
    previous = ''
    marks = []
    ctx?.clearRect(0, 0, W, H)
    hint.textContent = ''
    delete canvas.dataset.ship
  }
  function load(id) {
    const stamp = ++job
    current = id
    drawing = null
    failed = false
    delete canvas.dataset.ship
    previous = ''
    ctx?.clearRect(0, 0, W, H)
    hint.textContent = '正在读取舰体剖面…'
    section(id)
      .then((d) => {
        if (stamp !== job) return
        drawing = d
        canvas.dataset.ship = id
        paint()
      })
      .catch(() => {
        if (stamp !== job) return
        failed = true
        hint.textContent = '图纸暂时不可用'
      })
  }
  function paint() {
    if (!drawing || !condition || !ctx) return
    const damage = split(condition)
    const frame = damage?.frame || 0
    const n = damage ? distribution(damage, marks.length).count : 0
    const key = [
      view,
      n,
      marks.length,
      !!work?.frame,
      !!work?.plate,
      Math.ceil(Math.sqrt(frame) * 7.5),
      frame > 0,
    ].join('/')
    if (key === previous) return
    previous = key
    canvas.dataset.projection = view ? 'top' : 'side'
    ctx.drawImage(drawing.src, 0, H * view, W, H, 0, 0, W, H)
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = '#aadcf0'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    // The plate job can end on the very same pulse as frame.
    for (let i = n - 1; i >= 0; i--) {
      const mark = marks[i]
      const open = exposed(frame, i, mark)
      const welding = open ? work?.frame : work?.plate && (!work.frame || work.plate === work.frame)
      const [x, y] = onChart(drawing.view[view], view, mark?.point || drawing.pads[i])
      target(ctx, x, y, !!mark, welding ? beam : open ? core : metal)
    }
    canvas.dataset.points = n
    canvas.dataset.observed = marks.length
    canvas.setAttribute(
      'aria-label',
      (view ? '俯视' : '侧视') +
        '图 · ' +
        (n ? '现场命中 ' + marks.length + ' 处，示意位置 ' + (n - marks.length) + ' 处' : '装甲和结构完好'),
    )
    hint.textContent = n ? '◇ 现场 ' + marks.length + '    ○ 示意 ' + (n - marks.length) : '装甲及结构完好'
  }
  function update(id, reading, observed, tasks, top) {
    if (current !== id || failed) {
      if (failed && id === current) return
      load(id)
    }
    if (observed !== marks) previous = ''
    marks = observed
    condition = reading
    work = tasks
    view = +top
    paint()
  }
  return { update, clear }
}
