// All panels share one atlas. A single sample of the interpolated pose
// drives the horizon, clearance, heading and guidance at the same instant.
const { abs, cos, sin, round, PI, min, max } = Math
const cyan = '#85eff8'
const amber = '#ffc06b'
const white = '#edfaff'
const dim = '#77a5b5'
const green = '#87fabe'
const angle = (a) => (((round((a * 180) / PI) % 360) + 360) % 360).toString().padStart(3, '0')
const number = (x) => (abs(x) < 10000 ? round(x) : round(x / 1000) + 'k')

export function instruments(ctx, s, contact, watching) {
  const low = ['ground', 'air', 'lift', 'settle'].includes(s.phase) && s.height <= 6000
  const alt = low ? s.skids : s.height
  const flight = s.auto ? 'AUTO' : 'MAN'
  const path = (xy, color, width = 2) => {
    ctx.beginPath()
    ctx.moveTo(xy[0], xy[1])
    for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1])
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  const box = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const text = (label, x, y, px, color = white) => {
    ctx.font = 'bold ' + px + 'px ui-monospace, monospace'
    ctx.fillStyle = color
    ctx.fillText(String(label), x, y)
  }
  function arc(x, y, r, start, end, color, w = 3) {
    ctx.beginPath()
    ctx.arc(x, y, r, start, end)
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.stroke()
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  box(0, 0, 1024, 512, '#04101c')

  // The artificial horizon rolls against the airframe. A positive pitch
  // lowers it relative to the fixed amber aircraft symbol.
  ctx.save()
  ctx.translate(512, 148)
  ctx.beginPath()
  ctx.rect(-123, -107, 246, 214)
  ctx.clip()
  ctx.rotate(s.bank)
  const step = 43
  ctx.translate(0, (s.pitch * 18 * step) / PI)
  box(-300, -820, 600, 820, '#125485')
  box(-300, 0, 600, 820, '#664433')
  path([-290, 0, 290, 0], white, 4)
  for (let i = -9; i <= 9; i++) {
    const y = -step * i
    if (i) {
      path([-51, y, 51, y], white, 2)
      for (const side of [-1, 1]) text(abs(i * 10), side * 73, y, 18)
    }
    path([-24, y + step / 2, 24, y + step / 2], '#c1e2ed')
  }
  ctx.restore()
  for (const side of [-1, 1]) {
    const wing = [512 + side * 99, 148, 512 + side * 35, 148, 512 + side * 21, 164]
    path(wing, '#172132', 13)
    path(wing, amber, 7)
  }
  arc(512, 148, 7, 0, PI * 2, amber, 5)
  text(flight, 329, 22, 26, s.auto ? green : cyan)
  text(angle(s.yaw) + '°', 512, 22, 31, white)
  text(
    s.phase === 'ground' ? 'PARK' : s.gear >= 0.99 ? 'GEAR' : s.gear <= 0.01 ? 'UP' : 'MOVE',
    695,
    22,
    24,
    s.gear > 0.01 ? green : dim,
  )
  for (const side of [-1, 1]) {
    const l = side < 0
    const v = l ? s.groundSpeed : alt
    const x = 512 + side * 186
    text(l ? 'GS' : low ? 'AGL' : 'ALT', x, 72, 25, cyan)
    path([x - 48, 104, x + 48, 104], dim)
    const km = abs(v) >= 10000
    const read = km ? round(v / 1000) : round(v)
    text(read, x, 146, abs(read) >= 1000 ? 30 : 44, l || !low ? white : green)
    path([x - 48, 187, x + 48, 187], dim)
    text((km ? 'k' : '') + (l ? 'm/s' : 'm'), x, 215, 23, dim)
  }
  text('V/S', 334, 278, 23, cyan)
  text(
    (s.vs >= 0.05 ? '+' : '') +
      (abs(s.vs) < 0.05 ? '0.0' : abs(s.vs) < 10 ? s.vs.toFixed(1) : number(s.vs)) +
      ' m/s',
    512,
    278,
    abs(s.vs) >= 1000 ? 24 : 30,
    s.vs < -5 && low && alt < 50 ? amber : white,
  )
  text(angle(s.bearing) + '°', 691, 278, 23, amber)

  // A detented power arc and a heat arc, with independent needles.
  for (let j = 0; j < 2; j++) {
    const x = 80,
      y = 84 + j * 137
    const color = j ? (s.heat > 84 ? '#ff7658' : amber) : cyan
    const v = j ? s.heat : s.throttle * 100
    const a = PI * 0.72,
      d = PI * 1.56
    arc(x, y, 50, a, a + d, '#22485b', 12)
    arc(x, y, 50, a, a + d * min(abs(v) / 100, 1), color, 10)
    for (let k = 0; k <= 10; k++) {
      const theta = a + (d * k) / 10
      const r = k % 5 ? 57 : 49
      path(
        [x + cos(theta) * r, y + sin(theta) * r, x + cos(theta) * 63, y + sin(theta) * 63],
        dim,
        k % 5 ? 2 : 4,
      )
    }
    text(round(v), x, y + 2, 33)
    text(j ? 'HEAT' : 'THR', 189, y - 16, 21, color)
    text('%', 190, y + 16, 22, dim)
  }
  // Heading-up bearing dial. The diamond follows the selected waypoint.
  ctx.save()
  ctx.translate(902, 131)
  if (contact) ctx.scale(0.86, 0.86)
  for (let i = 0; i < 36; i++) {
    const a = (i * PI) / 18 - s.yaw
    const x = sin(a),
      y = -cos(a),
      r = i % 3 === 0 ? 83 : 91
    path([r * x, r * y, 100 * x, 100 * y], i % 9 ? dim : white, i % 9 ? 2 : 4)
    if (i % 9 === 0) text('NESW'[i / 9], 67 * x, 67 * y, 23, cyan)
  }
  if (!s.recall && s.distance >= 1) {
    ctx.rotate(s.bearing - s.yaw)
    path([0, 62, 0, -76], amber, 3)
    path([0, -105, 10, -89, 0, -73, -10, -89, 0, -105], amber, 5)
  }
  ctx.restore()
  const echo = contact?.mask ? amber : watching ? green : cyan
  const mode = watching ? contact.mask || 'LOOK' : '[6]'
  let range, height
  if (contact) {
    const color = echo
    const { x, z, distance, level } = contact
    // The dot only encodes bearing. Read slant range and the altitude
    // difference below it. An overhead contact has no compass bearing.
    if (Math.hypot(x, z) >= 2) {
      const a = Math.atan2(x, -z) - s.yaw
      const u = 902 + 40 * sin(a)
      const v = 131 - 40 * cos(a)
      arc(u, v, 9, 0, 2 * PI, '#061421', 10)
      arc(u, v, 9, 0, 2 * PI, color, 5)
    } else {
      arc(902, 131, 36, 0, 2 * PI, color, 4)
    }
    const h = round(level)
    const sign = h > 0 ? '+' : ''
    range = round(distance) + 'm'
    height = sign + h
    text(mode, 902, 21, 28, color)
    text(range + '  ' + height, 902, 277, 29, color)
  }
  path([882, 150, 902, 102, 922, 150, 902, 140, 882, 150], white, 5)
  text(
    s.recall
      ? 'HOME'
      : s.distance < 1
        ? 'FIX'
        : s.distance >= 10000
          ? round(s.distance / 1000) + ' km'
          : round(s.distance) + ' m',
    902,
    contact ? 242 : 266,
    contact ? 21 : 29,
    white,
  )

  const readouts = [
    ['ROLL', round((s.bank * 180) / PI) + '°'],
    ['PITCH', round((s.pitch * 180) / PI) + '°'],
    ['GEAR', round(s.gear * 100) + '%'],
    // In portrait the outer compass may be cropped. Repeat both values
    // inside thumb reach. The primary display still carries the bearing.
    contact ? [mode + ' ' + range, height + 'm'] : ['BRG', angle(s.bearing) + '°'],
  ]
  for (let i = 0; i < 4; i++) {
    const x = 128 + i * 256
    const traffic = i === 3 && contact
    const c = i === 2 ? green : i === 3 ? (traffic ? echo : amber) : cyan
    box(x - 98, 328, 196, 5, c)
    text(readouts[i][0], x, 373, traffic ? 31 : 34, c)
    text(readouts[i][1], x, 443, traffic ? 51 : 58, white)
    box(x - 98, 491, 196, 2, dim)
  }
}
