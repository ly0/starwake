import * as T from 'three'

// The access plates have known frames on the baked shell. Only paint
// their outward faces. This keeps bolt heads, rims and glass free of ink.
export function plateCoordinates(mesh, part) {
  const { position, uv, normal } = mesh.attributes
  if (!uv) return
  uv.array.fill(0)
  if (part !== 'pressureHull') return
  const mag = Math.hypot(0.436, 0.9)
  const py = 0.436 / mag,
    pz = 0.9 / mag
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const nx = normal.getX(i),
      ny = normal.getY(i),
      nz = normal.getZ(i)
    if (z < -4.36 && Math.abs(x) < 0.38 && ny * pz - nz * py > 0.993) {
      const h = (y - 0.352) * pz - (z + 4.662) * py
      const v = (y - 0.352) * py + (z + 4.662) * pz
      if (Math.abs(h - 0.0235) < 0.00045 && Math.abs(v) < 0.276)
        uv.setXY(i, (256 - (496 * x) / 0.756) / 1024, 1 - (196 - (360 * v) / 0.55) / 512)
    } else if (
      nz > 0.993 &&
      Math.abs(z - 4.5265) < 0.00045 &&
      Math.abs(x) < 0.148 &&
      Math.abs(y + 0.354) < 0.123
    ) {
      uv.setXY(i, (763 + (432 * x) / 0.292) / 1024, 1 - (196 - (356 * (y + 0.354)) / 0.241) / 512)
    } else if (
      Math.abs(nx) > 0.993 &&
      Math.abs(Math.abs(x) - 1.907) < 0.00045 &&
      Math.abs(y + 0.115) < 0.059 &&
      Math.abs(z + 0.08) < 0.52
    ) {
      const off = z + 0.08
      const v = off - Math.sign(off) * 0.32
      uv.setXY(
        i,
        (256 - (302 * Math.sign(x) * v) / 0.38) / 1024,
        1 - (450 - (93 * (y + 0.115)) / 0.117) / 512,
      )
    }
  }
}

export function serviceMarks() {
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 512
  const c = sheet.getContext('2d')
  const dark = '#202937',
    red = '#ad3b18'
  function print(label, x, y, size, span, ink = dark) {
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = 'bold ' + size + 'px Arial, sans-serif'
    c.fillText(label, x, y, span)
  }
  function path(list, ink = dark) {
    c.fillStyle = ink
    c.beginPath()
    for (const [x, y] of list) c.lineTo(x, y)
    c.closePath()
    c.fill()
  }
  // Survey bird and paired traces, repeated on the safety catches.
  function bird(x, y, s) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    for (const sign of [-1, 1]) {
      c.scale(sign, 1)
      path([
        [9, 15],
        [34, -18],
        [119, -29],
        [75, -5],
        [37, -3],
        [14, 19],
      ])
      path(
        [
          [21, 23],
          [39, 4],
          [70, 2],
          [44, 19],
        ],
        red,
      )
      c.scale(sign, 1)
    }
    path([
      [0, -34],
      [12, -1],
      [0, 45],
      [-12, -1],
    ])
    c.restore()
  }
  bird(256, 98, 1.17)
  print('SP-26', 256, 258, 116, 339)
  c.fillStyle = red
  c.fillRect(88, 278, 336, 7)
  print('S U R F A C E    S U R V E Y', 256, 326, 24, 332)
  path(
    [
      [757, 62],
      [769, 62],
      [834, 186],
      [692, 186],
    ],
    red,
  )
  path(
    [
      [764, 96],
      [783, 132],
      [770, 132],
      [770, 165],
      [756, 165],
      [756, 132],
      [744, 132],
    ],
    '#f0dfb2',
  )
  print('RAMP', 763, 252, 65, 167)
  print('KEEP CLEAR', 763, 296, 32, 189)
  bird(169, 448, 0.413)
  print('RESCUE', 301, 464, 43, 135)
  c.fillStyle = red
  c.fillRect(232, 474, 139, 5)
  let state = 247
  const random = () => (state = Math.imul(16807, state) >>> 0) / 4294967296
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 2240; i++) {
    c.globalAlpha = random() * 0.81
    c.fillRect(random() * 1024, random() * 512, 1 + random() ** 7 * 15, 0.6 + random() * 2.1)
  }
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
