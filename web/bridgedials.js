import { drawFlagReadings } from './flagbridge.js'
import { condition, reserve } from './plating.js'
import { topSpeed } from './propulsion.js'

const { sin, cos, atan2, min, max, abs, round, PI } = Math
const blue = '#70d9ef',
  gold = '#ffbb69',
  ink = '#72a2b7',
  white = '#e1f9ff'
const clamp = (x) => max(0, min(1, x))
const deg = (a) => (360 + (round((a * 180) / PI) % 360)) % 360

// A heading-up plot of contacts already present in the local overview.
// The deck has its own frame of reference even when the pilot looks aft.
export function bridgeDials(ctx, s, ship, actors, marks, band = 0) {
  const m = s.self
  const heading = PI * 0.5 - ship.rotation.y
  const limit = s.observation ? 1 : max(1, topSpeed(s))
  const speed = round(m.speed || 0)
  function text(value, x, y, size, shade = white) {
    ctx.font = '600 ' + size + 'px ui-monospace, monospace'
    ctx.fillStyle = shade
    // The large display glass is wider than its atlas rectangle.
    // Narrow glyphs about their centres without moving their anchors.
    const width = y > 260 ? 1 : x > 250 && x < 770 ? 0.8 : 0.89
    ctx.save()
    ctx.transform(width, 0, 0, 1, x * (1 - width), 0)
    ctx.fillText(String(value), x, y)
    ctx.restore()
  }
  function stroke(points, shade = ink, width = 2) {
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.strokeStyle = shade
    ctx.lineWidth = width
    ctx.stroke()
  }
  function arc(x, y, r, a = 0, b = 2 * PI, shade = ink, width = 2) {
    ctx.beginPath()
    ctx.arc(x, y, r, a, b)
    ctx.strokeStyle = shade
    ctx.lineWidth = width
    ctx.stroke()
  }
  const box = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  box(0, 0, 1024, 384, '#040f19')

  const c = !s.observation && condition(s)
  if (!s.observation) {
    text('DEF', 42, 26, 20, blue)
    text('SYS', 206, 26, 20, ink)
    stroke([9, 46, 240, 46])
    for (let i = 0; i < 4; i++) {
      const y = 75 + i * 52
      const fraction = clamp(i === 3 ? m.energy / 100 : c.left[i] / max(1, c.max[i]))
      const hue = fraction < 0.22 ? '#ff7157' : i === 0 ? blue : i === 3 ? gold : white
      text(['SHD', 'ARM', 'HUL', 'CAP'][i], 39, y, 22, ink)
      text(i === 3 ? round(m.energy) : reserve(c.left[i], c.max[i]), 210, y, 25, hue)
      for (let n = 0; n < 10; n++) box(76 + n * 10, y - 9, 8, 18, n < fraction * 10 ? hue : '#233848')
    }
  }
  // Compass tape and the two independent flight readings.
  const az = deg(heading)
  ctx.save()
  ctx.beginPath()
  ctx.rect(260, 0, 504, 258)
  ctx.clip()
  for (let i = -8; i <= 8; i++) {
    const value = Math.floor(az / 5) * 5 + i * 5
    const x = 512 + (value - az) * 7
    const major = value % 15 === 0
    box(x, major ? 5 : 13, 2, major ? 23 : 14, major ? white : ink)
    if (major) text((value + 360) % 360, x, 47, 20, ink)
  }
  ctx.restore()
  stroke([501, 28, 512, 12, 523, 28], gold, 5)
  box(461, 34, 102, 42, '#123647')
  text(String(az).padStart(3, '0') + '°', 512, 56, 32, white)
  text('HDG', 350, 75, 19, blue)
  text('ELV ' + round((ship.rotation.z * 180) / PI) + '°', 669, 75, 19, blue)
  if (s.observation) drawFlagReadings(s, text, box, stroke, az, round((ship.rotation.z * 180) / PI))
  else {
    for (const side of [-1, 1]) {
      for (let n = 0; n < 7; n++)
        box(
          512 + side * (141 + n * 12) - 4,
          112 + n * 3,
          8,
          58 - n * 6,
          n < (7 * speed) / limit ? blue : '#1a3748',
        )
    }
    text(speed, 512, 139, abs(speed) > 9999 ? 52 : 74, white)
    if (band) {
      // Keep the compass tape, the primary layer gauges and the live
      // tracking scope on the emergency circuit.
      box(274, 181, 476, 40, band === 2 ? '#a42d15' : '#7e2716')
      text(band === 2 ? '结构告急　应急供电' : '全舰警报　装甲承伤', 512, 202, 31, '#fff1d2')
      text('m/s', 635, 151, 21, gold)
    } else text('m/s', 512, 199, 22, blue)
    const ratio = clamp(speed / limit)
    box(286, 225, 452, 6, '#1a3748')
    box(286, 225, 452 * ratio, 6, m.boost > 0 ? gold : blue)
    for (let i = 0; i < 5; i++) box(285 + i * 113, 222, 2, 14, white)
  }
  const x = 900,
    y = 119
  // Keep the range rings round on the 203 x 164 mm glass. Apply
  // the same scale to the contact coordinates kept for picking.
  const aspect = (242 * 164) / (256 * 203)
  ctx.save()
  ctx.transform(aspect, 0, 0, 1, x * (1 - aspect), 0)
  for (let i = 1; i <= 3; i++) arc(x, y, 33 * i, 0, 2 * PI, i === 3 ? ink : '#25495c')
  for (let i = 0; i < 32; i++) {
    const a = (i * PI) / 16
    const r = i % 4 ? 99 : 83
    stroke([x + r * sin(a), y - r * cos(a), x + 104 * sin(a), y - 104 * cos(a)], ink)
  }
  let selected, px, py, pilotMark
  let count = 0
  for (const e of s.entities) {
    if (e.id === s.id || !Number.isFinite(e.distance) || e.distance < 0) continue
    const own = s.observation && e.kind === 'pilot'
    const p = own ? s.home : actors.get(e.id)?.obj
    if (!p?.visible) continue
    const delta = atan2(p.position.x - ship.position.x, ship.position.z - p.position.z) - heading
    const r = 94 * clamp(Math.log1p(e.distance) / Math.log1p(80))
    const a = x + r * sin(delta),
      b = y - r * cos(delta)
    if (own) {
      // The observer can find the pilot's hull without retargeting it.
      pilotMark = [a - 12, b + 8, a, b - 10, a + 12, b + 8]
      continue
    }
    if (e.id === s.selected) {
      selected = e
      px = a
      py = b
    } else if (e.distance <= 80) box(a - 2, b - 2, 5, 5, blue)
    else continue
    // Keep the marks from this paint. The next ship update can arrive
    // before a tap on the displayed image.
    if (marks) {
      const dot = (marks[count] ??= {})
      dot.id = e.id
      dot.x = x + (a - x) * aspect
      dot.y = b
      count++
    }
  }
  if (marks) marks.length = count
  if (pilotMark) {
    stroke(pilotMark, '#061313', 12)
    stroke(pilotMark, '#74ff98', 6)
  }
  if (selected) stroke([px, py - 9, px + 9, py, px, py + 9, px - 9, py, px, py - 9], gold, 3)
  stroke([x - 8, y + 8, x, y - 12, x + 8, y + 8, x, y + 4, x - 8, y + 8], white, 3)
  ctx.restore()
  if (selected?.name) {
    // Keep a short identification beside the live range even in cinema.
    // Reserve the right half for the number on long-range selections.
    const name = selected.name.replace(/\s*·\s*/g, '·')
    const chars = Array.from(name)
    const title = chars.length > 6 ? chars.slice(0, 5).join('') + '…' : name
    ctx.font = '600 21px ui-monospace, monospace'
    ctx.fillStyle = white
    ctx.fillText(title, 842, 238, 114)
    ctx.fillStyle = gold
    ctx.fillText(selected.distance.toFixed(1) + ' km', 961, 238, 107)
  } else text(selected ? selected.distance.toFixed(1) + ' km' : '80 km', x, 238, 25, selected ? gold : ink)
  if (s.observation) return
  for (let i = 0; i < 8; i++) {
    const x = 64 + i * 128
    if (band === 2 && i !== 2 && i !== 3) {
      box(x - 64, 264, 128, 116, '#020407')
      if (i === 0 || i === 4) {
        box(x - 43, 272, 86, 3, '#963925')
        text('BUS ' + (i === 0 ? 'A' : 'B'), x, 307, 21, '#ee814d')
        text('OFF', x, 345, 27, '#ffbb69')
      }
      continue
    }
    box(x - 49, 269, 98, 4, i === 4 || i === 7 ? gold : blue)
    const labels = ['SHD', 'ARM', 'HUL', 'CAP', 'DRIVE', 'HOLD', 'HDG', 'ELV']
    const read =
      i < 3
        ? round(c.left[i])
        : i === 3
          ? round(m.energy)
          : i === 4
            ? speed
            : i === 5
              ? m.cargo
              : i === 6
                ? az + '°'
                : round((ship.rotation.z * 180) / PI) + '°'
    text(labels[i], x, 304, 22, ink)
    text(read, x, 349, String(read).length > 5 ? 21 : 29, white)
  }
}

// Coordinates here are in the shared instrument atlas. The same centre
// and hit radius apply to an oblique view or a zoomed-in plot.
export function radarContact(marks, x, y, touch) {
  if (Math.hypot(x - 900, y - 119) > 108) return
  let nearest,
    limit = touch ? 24 : 14
  for (const mark of marks) {
    const d = Math.hypot(x - mark.x, y - mark.y)
    if (d < limit) {
      nearest = mark.id
      limit = d
    }
  }
  return nearest
}
