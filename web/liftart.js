// Starwake cargo gallery. Local units are metres at every berth.
// Only the scenery in this gallery moves on the replay clock.
import * as T from 'three'
import { track, cellar } from './liftmotion.js'

const nearBlack = 0x111a21,
  rubber = 0x070d12,
  basalt = 0x25303b,
  hull = 0x435463,
  silver = 0x84929a,
  zinc = 0xbec3bd,
  bronze = 0xa55e29,
  orange = 0xec7624,
  amber = 0xffbf53,
  sky = 0xa8ecff,
  sea = 0x41e8ef,
  white = 0xeaffff,
  red = 0xff4222,
  ochre = 0xb39049
const both = [-1, 1]
const grey = 'rgb(182 202 207)'
const pad = (n) => String(n).padStart(2, '0')

function placard(root, x, y, z, angle, w, h, material) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
  mesh.position.set(x, y, z)
  mesh.rotation.y = angle
  root.add(mesh)
}
function lettering(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const ctx = canvas.getContext('2d')
  const material = new T.MeshBasicMaterial({ map, toneMapped: false })
  return { ctx, material, map }
}
function stencil(sign, name, text, tint) {
  const { ctx: c, map } = sign
  const w = c.canvas.width,
    h = c.canvas.height
  c.fillStyle = '#101b23'
  c.fillRect(0, 0, w, h)
  c.fillStyle = tint
  c.fillRect(0, 0, w * 0.03, h)
  for (let i = 0; i < 6; i++) c.fillRect(w * (0.87 + i * 0.02), h * 0.78, w * 0.011, h * 0.15)
  c.font = 'bold ' + Math.round(h * 0.44) + 'px "Helvetica Neue", sans-serif'
  c.fillText(name, w * 0.075, h * 0.54, w * 0.87)
  c.fillStyle = grey
  c.font = 'bold ' + Math.round(h * 0.22) + 'px monospace'
  c.fillText(text, w * 0.078, h * 0.86, w * 0.75)
  map.needsUpdate = true
}
function decals(label, pallet, goods) {
  const { ctx: c, map } = label
  const id = pad(pallet.index + 1)
  const tint = pallet.loading ? '#72d9df' : '#f9b34b'
  const first = goods[pallet.items[0].item]
  const name = first.name + (pallet.items.length > 1 ? '  +' + (pallet.items.length - 1) : '')
  c.fillStyle = '#12222d'
  c.fillRect(0, 0, 1024, 352)
  c.fillStyle = tint
  c.fillRect(0, 0, 218, 352)
  c.fillStyle = '#0e1b23'
  c.font = '900 142px "Helvetica Neue", sans-serif'
  c.fillText(id, 29, 239, 160)
  c.fillRect(30, 277, 155, 6)
  for (let i = 0; i < 3; i++) c.fillRect(29 + i * 56, 46, 41, 18)
  c.fillStyle = grey
  c.font = 'bold 47px monospace'
  c.fillText('SW   /   BAY   TRANSIT', 266, 71)
  c.fillStyle = '#eff3ee'
  c.font = 'bold 103px "PingFang SC", sans-serif'
  c.fillText(name, 262, 203, 714)
  c.fillStyle = tint
  c.font = 'bold 66px monospace'
  c.fillText(pallet.units + ' m³', 264, 304)
  for (let i = 0; i < 41; i++) {
    const x = 579 + 10 * i
    const line = 1 + ((i * 17 + pallet.units * 13 + Math.floor(i / 3)) % 7)
    c.fillRect(x, 254, line, 49)
  }
  map.needsUpdate = true
}

function guideway(b, root, glow) {
  const { add, tube, strut } = b
  const end = track + 4
  for (const s of both) {
    const rail = 7.63 * s
    add(nearBlack, rail, -0.84, track / 2, 1.4, 1.68, track + 8)
    add(hull, rail, -0.12, track / 2, 1.2, 0.3, track + 8)
    add(silver, rail, 0.049, track / 2, 0.49, 0.094, track + 7.77)
    add(orange, rail + s * 0.48, 0.045, track / 2, 0.12, 0.06, track + 7.97)
    add(basalt, s * 8.3, -4.16, track / 2, 0.52, 0.66, track + 8)
    tube(silver, [s * 8.69, -2.37, -4], [s * 8.69, -2.37, end], 0.109)
    tube(bronze, [s * 8.93, -2.73, -4], [s * 8.93, -2.73, end], 0.17)
    tube(rubber, [s * 8.73, -3.14, -4], [s * 8.73, -3.14, end], 0.22)
    for (let i = 0; i < 10; i++) {
      const z = i * 4 - 2
      add(i % 5 === 0 ? orange : hull, rail + s * 0.71, -0.65, z, 0.28, 1.05, 3.77)
      add(nearBlack, rail + s * 0.85, -0.61, z, 0.16, 0.66, 3.43)
      add(i % 3 === 0 ? amber : sky, rail + s * 0.944, -0.5, z, 0.04, 0.07, 2.65, true)
      for (let j = -2; j <= 2; j++) add(silver, rail + s * 0.94, -0.86, z + j * 0.39, 0.03, 0.13, 0.31)
      add(hull, s * 8.37, -2.87, z - 1.87, 0.72, 2.93, 0.52)
      add(steelEdge(i), s * 8.8, -2.62, z - 1.87, 0.75, 1.63, 0.32)
      strut(
        hull,
        [s * 8.1, -1.34, z + (i % 2 ? 1.8 : -1.8)],
        [s * 8.1, -4.06, z + (i % 2 ? -1.8 : 1.8)],
        0.36,
        0.33,
      )
      if (i === 0 || i === 4 || i === 9) glow(root, s * 8.61, -0.5, z, sky, 2, 2.5, 0.4)
    }
    for (let i = 0; i < 6; i++) {
      const z = 6 + i * 4
      add(hull, s * 5.8, -1.45, z, 2.85, 2.31, 3.88)
      add(basalt, s * 5.8, -0.146, z, 2.35, 0.18, 3.92)
      for (let j = 0; j < 12; j++)
        add(j % 4 === 0 ? orange : silver, s * 5.72, -0.06, z - 1.78 + j * 0.32, 2.13, 0.058, 0.206)
      add(nearBlack, s * 4.39, -0.48, z, 0.36, 0.87, 3.96)
      add(sea, s * 4.38, -0.045, z, 0.082, 0.021, 3.18, true)
      add(hull, 0, -3.76, z, 16, 0.66, 0.68)
    }
    for (const z of [-3.57, end - 0.43]) {
      add(orange, rail, 0.43, z, 1.4, 1.2, 0.81)
      add(rubber, rail, 0.59, z + (z < 0 ? 0.49 : -0.49), 0.81, 0.71, 0.39)
      add(red, rail, 1.054, z, 0.6, 0.065, 0.23, true)
    }
  }
  for (let i = 0; i < 40; i++) {
    const z = 2.98 + 0.669 * i
    tube(i % 4 === 0 ? silver : hull, [-4.36, -0.286, z], [4.36, -0.286, z], 0.227)
    if (i % 3 === 0)
      for (const s of both) tube(rubber, [s * 2.72, -0.286, z], [s * 3.06, -0.286, z], 0.255)
  }
  for (let i = 0; i <= 6; i++) add(basalt, 0, -1.26, 4 + i * 4, 15.6, 1.09, 0.46)
  add(nearBlack, 0, -2.35, track / 2, 14.64, 0.19, 24.8)
  for (const z of [-3.48, end - 0.52]) {
    add(basalt, 0, -1.08, z, 16.65, 2.1, 1.54)
    for (const s of both) {
      add(hull, s * 5.07, -0.53, z, 4.95, 1.1, 1.69)
      for (let j = 0; j < 8; j++)
        add(
          j % 2 ? orange : nearBlack,
          s * (3.3 + j * 0.45),
          0.038,
          z,
          0.349,
          0.032,
          1.08,
          false,
          [0, 0.3, 0],
        )
      add(amber, s * 5.04, -0.49, z + Math.sign(z) * 0.849, 3.45, 0.074, 0.038, true)
    }
  }
}
function steelEdge(i) {
  return i % 3 === 0 ? bronze : basalt
}

function shafts(b, root, site, glow) {
  const { add, tube, strut } = b
  const { drop, rise } = site
  const h = rise + 1
  // Piston guides sit outboard of the transfer trolley.
  for (const s of both) {
    for (const a of both) {
      const x = s * 10.28,
        z = a * 2.6
      add(hull, x, h / 2, z, 1.06, h + 0.94, 1.22)
      add(nearBlack, x - s * 0.57, h / 2, z, 0.37, h, 1.03)
      tube(silver, [x - s * 0.87, 0.3, z], [x - s * 0.87, h - 1.04, z], 0.158)
      tube(bronze, [x, 0.3, z + a * 0.84], [x, h, z + a * 0.84], 0.19)
      add(orange, x, 0.3, z, 1.66, 2.97, 1.55)
      add(basalt, x, 1.75, z, 1.48, 0.45, 1.48)
      add(white, x, 1.78, z + a * 0.766, 1.24, 0.125, 0.06, true)
      add(basalt, x, -2.21, z, 1.51, 3.8, 1.46)
      strut(hull, [x, -3.9, z], [s * 8.09, -1, z + a * 2.12], 0.66)
      const levels = Math.ceil(rise / 4.56)
      for (let i = 0; i < levels; i++) {
        const level = (rise - 1.9) / levels,
          y = 1.86 + (i + 0.5) * level
        add(i % 3 ? basalt : orange, x + s * 0.47, y, z, 0.39, level - 0.09, 0.99)
        add(nearBlack, x, y, z + a * 0.58, 0.69, level - 0.35, 0.24)
        add(sky, x, y, z + a * 0.72, 0.072, level - 0.98, 0.043, true)
        add(basalt, x, y - level / 2, z, 1.28, 0.36, 2.32)
        add(silver, x + s * 0.71, y - level / 2, z, 0.13, 0.21, 1.08)
        for (let k = 0; k < 4; k++)
          add(i % 2 ? zinc : orange, x + s * 0.69, y - 0.55 + k * 0.344, z, 0.065, 0.137, 0.54)
      }
      add(basalt, x, rise, z, 1.68, 1.64, 2.12)
      add(orange, x, rise, z + a, 1.39, 1.25, 0.36)
      add(amber, x, rise, z + a * 1.184, 1.08, 0.134, 0.06, true)
      glow(root, x, rise, z + a * 1.32, amber, 3, 3, 0.54)
    }
    // Cap and adjustable docking seal against the surveyed keel.
    add(nearBlack, s * 7.13, rise + 2.78, 0, 0.86, 5.93, 5.9)
    add(hull, s * 8.36, rise + 2.58, 0, 2.19, 5.68, 7.42)
    for (let i = -2; i <= 2; i++) {
      add(i % 2 === 0 ? hull : silver, s * 9.5, rise + 2.46, i * 1.28, 0.31, 5.36, 1.09)
      add(white, s * 9.677, rise + 1.77, i * 1.28, 0.06, 2.36, 0.12, true)
    }
    add(basalt, 0, rise + 2.72, s * 3.24, 16.54, 5.93, 1.75)
    add(hull, 0, rise + 2.57, s * 4.08, 18.44, 3.9, 0.63)
    for (const n of both) {
      add(bronze, n * 5.38, rise + 2.58, s * 4.42, 5.68, 3.76, 0.35)
      for (let j = 0; j < 9; j++)
        add(orange, n * (3 + j * 0.586), rise + 2.66, s * 4.57, 0.374, 3.28, 0.31)
      add(nearBlack, n * 5.38, rise + 0.68, s * 4.42, 5.9, 0.56, 0.38)
      add(sky, n * 5.38, rise + 0.68, s * 4.65, 4.64, 0.119, 0.083, true)
      add(white, n * 4.69, rise - 0.26, s * 3.54, 4.29, 0.082, 0.41, true)
      glow(root, n * 4.69, rise - 0.31, s * 3.54, sky, 6, 2.82, 0.55)
    }
    add(nearBlack, 0, rise + 2.51, s * 4.38, 4.9, 2.82, 0.46)
    add(zinc, 0, rise + 4.5, s * 4.13, 18.74, 0.32, 0.16)
    add(silver, 0, rise - 0.36, s * 3.1, 17.42, 0.45, 1.31)
    add(nearBlack, 0, rise - 0.73, s * 3.13, 17.42, 0.32, 1.28)
    add(amber, 0, rise - 0.76, s * 3.8, 10.42, 0.069, 0.049, true)
    // Lower hoist and a recessed gate keep a resting box below deck.
    add(nearBlack, s * 7.2, -5.02, track, 0.82, 9.81, 7.43)
    add(nearBlack, 0, -5.07, track + s * 2.91, 14.76, 9.86, 1.18)
    for (let i = -2; i <= 2; i++) {
      add(i % 2 ? bronze : basalt, s * 7.81, -6.53, track + i * 1.466, 0.72, 5.57, 1.35)
      add(i % 2 ? basalt : hull, i * 3.33, -6.53, track + s * 3.64, 3.07, 5.66, 0.56)
      add(silver, i * 3.33, -3.28, track + s * 3.61, 2.87, 0.38, 0.63)
      add(white, i * 3.33, -2.87, track + s * 3.63, 2.57, 0.084, 0.18, true)
    }
    add(orange, 0, -9.32, track + s * 3.84, 16.26, 0.83, 0.56)
    add(hull, s * 7.07, -5.23, track, 1.31, 0.74, 7.34)
    for (const n of both)
      tube(silver, [s * 6.7, -9.2, track + n * 2.04], [s * 6.7, -0.43, track + n * 2.04], 0.134)
    add(sky, s * 6.61, -1.64, track, 0.072, 0.19, 4.7, true)
    add(sea, 0, -1.49, track + s * 2.28, 12.35, 0.23, 0.072, true)
  }
  add(nearBlack, 0, drop - 0.26, 0, 17.64, 0.81, 7.53)
  add(rubber, 0, drop + 0.35, 0, 13, 1.55, 6.18)
  add(hull, 0, -cellar - 1.41, track, 15.2, 0.88, 6.99)
  const sign = lettering(512, 224)
  stencil(sign, 'K-' + pad(site.id + 1), 'SERVICE LIFT', '#ffbc5a')
  for (const a of both)
    placard(root, 0, rise + 2.59, a * 4.622, a > 0 ? 0 : Math.PI, 4.67, 2.12, sign.material)
  const store = lettering(768, 256)
  stencil(store, '仓储区  /  32', 'PORTSIDE  STORAGE', '#9bfbfe')
  placard(root, 0, -1.02, track + 4.26, 0, 4.66, 1.54, store.material)
}

function platform(b, lift) {
  const { add, tube } = b
  add(hull, 0, -0.56, 0, 13.26, 0.98, 4.5)
  add(rubber, 0, -0.081, 0, 12.78, 0.14, 4.13)
  for (const s of both) {
    add(silver, s * 6.45, -0.52, 0, 0.52, 0.85, 4.39)
    add(orange, 0, -0.48, s * 2.238, 13.26, 0.98, 0.28)
    add(nearBlack, 0, -0.481, s * 2.37, 11.96, 0.58, 0.15)
    add(lift ? amber : sea, 0, -0.45, s * 2.45, 8.33, 0.074, 0.042, true)
    for (let i = 0; i < 4; i++) add(hull, (4.9 + 0.27 * i) * s, -0.48, 2.462, 0.19, 0.46, 0.051)
    if (lift) {
      add(basalt, s * 6.9, -0.6, -2.94, 1.36, 0.84, 0.64)
      add(hull, s * 8.95, -0.11, -2.94, 3.36, 1.48, 0.59)
      add(orange, s * 10.15, -0.25, -3.49, 1.34, 1.89, 1.21)
      add(white, s * 10.15, 0.39, -4.117, 0.75, 0.117, 0.039, true)
      tube(silver, [s * 5.1, -0.67, -1.99], [s * 8.88, -0.67, -3.1], 0.25)
    }
  }
}
// A sealed vertical trunk carries pallets on into the lower decks. Its foot
// stays in the station below the annular lights even at a capital berth.
function foundations(b, site) {
  const { add, tube, strut } = b
  const depth = (site.y + 10) * site.metres
  const t = track
  const len = depth - 9.94
  add(nearBlack, 0, -9.94 - len / 2, t, 14.79, len, 6.27)
  for (const s of both) {
    add(hull, s * 7.03, -9.94 - len / 2, t, 1.18, len, 7.02)
    add(basalt, 0, -9.94 - len / 2, t - s * 3.07, 13.68, len, 0.82)
    add(hull, s * 4.74, -9.94 - len / 2, t + 3.23, 1.27, len, 0.7)
    add(rubber, s * 5.83, -9.94 - len / 2, t + 3.25, 0.76, len, 0.8)
    tube(silver, [s * 5.83, -9.93, t + 3.73], [s * 5.83, -depth, t + 3.73], 0.23)
    for (const a of both) {
      tube(hull, [s * 7.8, -9.56, t + 2.66 * a], [s * 7.8, -depth, t + 2.66 * a], 0.49)
      tube(bronze, [s * 7.94, -9.56, t + 1.65 * a], [s * 7.94, -depth, t + 1.65 * a], 0.22)
    }
    for (let i = 0; i < 11; i++) {
      const y = -10.6 - i * 7.25
      if (-y > depth) break
      add(basalt, s * 7.27, y, t, 2.84, 1.16, 8.12)
      add(i % 3 === 0 ? bronze : hull, s * 7.55, y, t + 3.9, 2.25, 0.89, 0.56)
      add(nearBlack, s * 7.55, y, t + 4.22, 1.9, 0.67, 0.14)
      add(i % 3 === 0 ? amber : sea, s * 7.55, y, t + 4.3, 1.29, 0.17, 0.05, true)
      add(hull, 0, y, t + s * 3.5, 14.74, 1.01, 0.94)
      add(basalt, s * 2.13, y - 3.56, t + 3.26, 3.85, 5.67, 0.46)
      if (i < 4)
        for (let j = 0; j < 7; j++) add(hull, s * 2.13, y - 0.96 - j * 0.8, t + 3.5, 3.44, 0.2, 0.34)
    }
    // Load-bearing trusses and paired hydraulic cylinders in the ship well.
    strut(basalt, [s * 6.68, -22.81, t - 3.32], [s * 6.68, -3.91, 1.24], 1.87)
    strut(hull, [s * 6.68, -22.81, t - 3.32], [s * 6.68, -4.12, 19.84], 1.13)
    strut(hull, [s * 6.65, -12.7, t - 3.34], [s * 6.65, -4, 8.23], 0.73)
    add(basalt, s * 5.82, -11.81, 0, 2.32, 16.27, 4.6)
    strut(hull, [s * 5.82, -19.44, 0], [s * 6.72, -17.74, t - 3.32], 1.53)
    tube(basalt, [s * 3.55, -19.4, 0], [s * 3.55, -4.21, 0], 1.01)
    tube(orange, [s * 3.55, -5.23, 0], [s * 3.55, -4.35, 0], 1.13)
    for (let j = 0; j < 6; j++) {
      const y = -6.83 - j * 2.3
      tube(hull, [s * 3.55, y, 0], [s * 3.55, y + 0.32, 0], 1.1)
      add(nearBlack, s * 5.8, y, 2.47, 2.01, 1.1, 0.63)
      add(j % 2 ? amber : sky, s * 5.8, y, 2.81, 1.57, 0.113, 0.07, true)
    }
  }
  add(hull, 0, -19.6, 0, 14.61, 1.52, 5)
  add(nearBlack, 0, -20.7, 0, 13.96, 0.81, 4.24)
  for (const s of both)
    for (const [z, y] of [
      [0, site.rise - 1.01],
      [t, -4.03],
    ]) {
      add(basalt, s * 8.71, y, z, 3.85, 1.13, 5.08)
      add(orange, s * 10.67, y, z, 0.18, 0.98, 4.3)
      add(nearBlack, s * 10.78, y, z, 0.13, 0.68, 3.76)
      add(amber, s * 10.86, y, z, 0.07, 0.12, 2.8, true)
    }
}
function stroke(b, i) {
  const { tube } = b
  const r = 0.83 - i * 0.139
  for (const s of both) {
    const x = s * 3.55
    tube(silver, [x, -12, 0], [x, 0, 0], r)
    tube(nearBlack, [x, -0.59, 0], [x, -0.08, 0], r + 0.138)
    tube(bronze, [x, -0.4, 0], [x, -0.2, 0], r + 0.16)
  }
}
function gate(b, s, inner) {
  const { add } = b
  add(hull, 0, 0, 0, 3.42, 0.163, 4.91)
  for (const n of both) {
    if (inner) {
      add(orange, -s * 1.55, n * 0.091, 0, 0.29, 0.044, 4.89)
      add(amber, -s * 1.279, n * 0.11, 0, 0.089, 0.033, 4.56, true)
    }
    for (let i = 0; i < 4; i++) {
      add(i % 2 === 0 ? basalt : silver, s * (-0.91 + i * 0.697), n * 0.082, 0, 0.623, 0.061, 4.63)
      add(nearBlack, s * (-0.91 + i * 0.697), n * 0.111, 0, 0.309, 0.024, 4.29)
    }
  }
}
function slide(plates, s, y, z, t) {
  plates[0].position.set(s * (1.72 + 6.75 * t), y + 0.154, z)
  plates[1].position.set(s * (5.14 + 3.5 * t), y - 0.154, z)
}
function trolley(b, root, glow) {
  const { add, tube } = b
  for (const s of both) {
    const x = s * 7.66
    add(basalt, x, 0.99, 0, 1.82, 1.26, 4.89)
    add(orange, x, 1.56, 0, 1.62, 0.61, 4.18)
    add(hull, x, 1.79, 0, 1.31, 0.33, 3.24)
    for (let i = -2; i <= 2; i++) add(nearBlack, x, 1.968, i * 0.47, 0.92, 0.045, 0.238)
    add(rubber, x + s * 0.945, 1.02, 0, 0.11, 1.17, 4.34)
    add(orange, x + s * 1.01, 1.42, 0, 0.16, 0.57, 4.52)
    add(nearBlack, x + s * 1.09, 1.45, 0, 0.09, 0.38, 3.62)
    for (let j = -4; j <= 4; j++) add(amber, x + s * 1.16, 1.45, j * 0.364, 0.056, 0.124, 0.244, true)
    for (const n of both) {
      const z = n * 1.64
      tube(rubber, [x - s * 0.61, 0.472, z], [x + s * 0.82, 0.472, z], 0.385)
      tube(hull, [x + s * 0.83, 0.492, z], [x + s * 1.11, 0.492, z], 0.49)
      tube(silver, [x + s * 1.11, 0.492, z], [x + s * 1.171, 0.492, z], 0.29)
      add(nearBlack, x, 1.07, n * 2.47, 1.76, 0.84, 0.31)
      add(sky, x, 1.19, n * 2.635, 1.46, 0.186, 0.062, true)
      add(white, x, 1.19, n * 2.668, 0.72, 0.061, 0.082, true)
      glow(root, x, 1.19, n * 2.79, sea, 3.8, 2.7, 0.56)
      glow(root, x, 1.19, n * 2.79, sky, 5.99, 0.41, 0.62)
    }
  }
}
function grapple(b, s) {
  const { add, tube } = b
  add(hull, 0, 1.09, 0, 0.57, 1.72, 3.74)
  add(orange, -s * 0.27, 1.09, 0, 0.29, 1.66, 3.83)
  add(rubber, -s * 0.438, 1.09, 0, 0.102, 1.42, 3.49)
  for (const n of both) {
    tube(silver, [0, 1.02, n * 1.21], [s * 0.96, 1.02, n * 1.21], 0.19)
    add(white, 0, 1.22, n * 1.9, 0.39, 0.17, 0.061, true)
  }
}

function pod(b, group, label) {
  const { add, strut, tube } = b
  add(basalt, 0, 1.9, 0, 12.56, 3.6, 3.87)
  for (const s of both) {
    add(ochre, 0, 1.91, 1.889 * s, 11.67, 3.23, 0.205)
    for (let j = -9; j <= 9; j++) {
      const x = 0.56 * j
      add(orange, x, 1.89, 1.978 * s, 0.349, 3.02, 0.179)
      add(bronze, x + 0.148, 1.89, 1.994 * s, 0.028, 2.81, 0.078)
    }
    for (const n of both) {
      const x = s * 6.16
      add(hull, x, 1.91, n * 1.77, 0.55, 3.59, 0.584)
      add(silver, x, 1.91, n * 2.014, 0.32, 3.54, 0.119)
      add(nearBlack, s * 5.72, 1.91, n * 1.998, 0.396, 3.55, 0.153)
      add(zinc, s * 5.65, 1.91, n * 2.092, 0.103, 3.34, 0.056)
      for (const y of [0.26, 3.55]) {
        add(basalt, x, y, n * 1.785, 0.591, 0.46, 0.596)
        add(orange, x, y, n * 2.07, 0.538, 0.422, 0.096)
        add(nearBlack, x, y, n * 2.134, 0.199, 0.23, 0.048)
        add(amber, x + s * 0.301, y, n * 1.79, 0.078, 0.118, 0.264, true)
        add(nearBlack, 0, y, n * 1.943, 12.08, 0.37, 0.256)
        add(silver, s * 3.16, y, n * 2.061, 4.62, 0.185, 0.088)
        add(zinc, s * 6.271, y, 0, 0.32, 0.355, 3.11)
      }
      strut(hull, [s * 2.893, 0.33, n * 2.074], [s * 5.557, 3.442, n * 2.074], 0.205, 0.151)
      strut(nearBlack, [s * 3.22, 0.378, n * 2.061], [s * 5.54, 3.123, n * 2.061], 0.116, 0.142)
      add(zinc, s * 2.741, 1.917, n * 2.075, 0.162, 3.18, 0.137)
      for (let j = 0; j < 7; j++)
        add(nearBlack, s * (3.02 + j * 0.359), 3.799, n * 1.15, 0.164, 0.062, 0.71)
      add(hull, s * 6.31, 1.9, n * 0.8, 0.18, 2.97, 1.481)
      add(nearBlack, s * 6.396, 1.9, n * 0.78, 0.068, 2.51, 1.23)
      tube(silver, [s * 6.451, 0.478, n * 1.047], [s * 6.451, 3.382, n * 1.047], 0.071)
      add(orange, s * 6.451, 1.3, n * 1.047, 0.145, 0.129, 0.658)
    }
    add(nearBlack, 0, 1.95, s * 2.036, 5.19, 2.18, 0.179)
    add(hull, 0, 1.95, s * 2.131, 4.97, 1.892, 0.093)
    placard(group, 0, 1.95, s * 2.188, s === 1 ? 0 : Math.PI, 4.88, 1.703, label.material)
    placard(group, s * 6.53, 2.49, 0, Math.PI * 0.5 * s, 2.8, 0.912, label.material)
    add(orange, 0, 3.639, s * 1.118, 11.96, 0.198, 1.35)
    add(silver, 0, 3.732, s * 0.638, 11.94, 0.098, 0.202)
    add(nearBlack, s * 2.82, 3.727, 0, 0.287, 0.135, 3.86)
  }
  add(hull, 0, 3.668, 0, 5.19, 0.209, 2.89)
  for (let i = 0; i < 12; i++) add(nearBlack, -2.14 + i * 0.39, 3.782, 0, 0.278, 0.031, 2.27)
}

// This bay is viewed a few metres from the work. Paint texture and
// contact falloff follow the assembly's metre grid through every resize.
function enamel(site) {
  const skin = new T.MeshStandardMaterial({ roughness: 0.54, metalness: 0.35 })
  const anchor = { value: new T.Vector4(site.x, site.y, site.z, site.metres) }
  const load = { value: new T.Vector3() }
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { liftAnchor: anchor, liftLoad: load })
    shader.vertexShader =
      `uniform vec4 liftAnchor;
    varying vec3 liftPos, liftFace, liftLocal;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    vec4 surface=instanceMatrix*vec4(position,1.);
    liftPos=((modelMatrix*surface).xyz-liftAnchor.xyz)*liftAnchor.w;
    liftLocal=surface.xyz;
    liftFace=abs(normalize(mat3(instanceMatrix)*normal));`,
      )
    shader.fragmentShader =
      `varying vec3 liftPos, liftFace, liftLocal;
    uniform vec3 liftLoad;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    // Derivative-filtered tooling marks and uneven anodising. Large-scale
    // panels run along the extrusions, finer cuts across them.
    vec2 plane=liftFace.x>max(liftFace.y,liftFace.z)?liftLocal.zy:
      (liftFace.y>liftFace.z?liftLocal.xz:liftLocal.xy);
    vec2 uv=plane*vec2(.47,.321);
    vec2 dp=max(fwidth(uv),vec2(.00001));
    vec2 edge=min(fract(uv),1.-fract(uv))/dp;
    float line=smoothstep(.08,1.02,min(edge.x,edge.y));
    float materialID=fract(489.82*fract(dot(floor(uv),vec2(.037,.071))));
    float tick=fract(49.38*fract(dot(floor(plane*vec2(37.27,91.4)),vec2(.198,.507))));
    float base=fract(743.58*fract(dot(floor(plane*vec2(3.68,9.13)),vec2(.147,.619))));
    float scratch=smoothstep(.82,.896,fract(74.91*fract(dot(floor(plane*vec2(2.11,58.1)),vec2(.2021,.08474)))));
    float attr=1.+(materialID-.5)*.215-.36*(1.-line);
    attr+=((tick-.5)*.22-scratch*.092+(base-.5)*.148)*(1.-smoothstep(.012,.08,max(dp.x,dp.y)));
    diffuseColor.rgb*=attr*(.72+.28*smoothstep(-7.,6.,liftPos.y));
    vec3 parcel=liftPos-vec3(0.,liftLoad.x,liftLoad.y);
    vec2 dist=max(abs(parcel.xz)-vec2(6.1,1.83),vec2(0.));
    float contact=exp(-dot(dist,dist)*.86)*exp(-abs(parcel.y)*.64)*smoothstep(-.01,.11,-parcel.y);
    diffuseColor.rgb*=1.-.78*contact*liftLoad.z;
    `,
      )
  }
  return { skin, load }
}

export function cargoLift(scene, site, { batch: makeBatch, glow }) {
  const { skin, load } = enamel(site)
  const batch = (parent) => makeBatch(parent, skin)
  const root = new T.Group()
  root.name = 'service-rail'
  root.position.set(site.x, site.y, site.z)
  root.scale.setScalar(1 / site.metres)
  const part = (parent, build, ...args) => {
    const group = new T.Group(),
      b = batch(group)
    parent.add(group)
    build(b, group, ...args)
    b.compile()
    return group
  }
  const blocks = batch(root)
  guideway(blocks, root, glow)
  foundations(blocks, site)
  shafts(blocks, root, site, glow)
  blocks.compile()
  const up = part(root, (b) => platform(b, true))
  const down = part(root, (b) => platform(b, false))
  down.position.z = track
  const cart = part(root, trolley, glow)
  const clamps = both.map((s) => part(cart, (b) => grapple(b, s)))
  const gates = both.map((s) =>
    both.map(() => [part(root, (b) => gate(b, s, true)), part(root, (b) => gate(b, s, false))]),
  )
  const pistons = Array.from({ length: 4 }, (_, i) => part(root, (b) => stroke(b, i)))
  const label = lettering(1024, 352)
  const cargo = part(root, pod, label)
  // The point source attenuation in the host renderer is in pier units.
  const lamp = (color, power, range) => {
    const l = new T.PointLight(color, power / site.metres ** 2, range / site.metres, 2)
    root.add(l)
    return l
  }
  const task = lamp(0xffdda2, 228, 25)
  const cool = lamp(0x80d8ff, 287, 22)
  let drawn
  scene.add(root)
  function update(p, goods) {
    cart.position.z = p.z
    up.position.y = p.ship
    for (let i = 0; i < 4; i++) pistons[i].position.y = -1.038 - (3 - i) * 0.926 + (i + 1) * 0.25 * p.ship
    down.position.y = p.vault
    cargo.visible = !!p.pallet
    load.value.set(p.y, p.z, p.pallet ? 1 : 0)
    if (p.pallet && drawn !== p.pallet) {
      decals(label, p.pallet, goods)
      drawn = p.pallet
    }
    cargo.position.set(0, p.y + 0.021, p.z)
    for (let i = 0; i < 2; i++) {
      const s = both[i]
      clamps[i].position.x = s * (7.51 - 0.587 * p.clamp)
      slide(gates[i][0], s, site.rise - 1.01, 0, p.shipDoor)
      slide(gates[i][1], s, -4.03, track, p.vaultDoor)
    }
    task.position.set(site.side * 5.14, Math.min(site.rise - 2.02, p.y + 6.73), p.z + 7.96)
    cool.position.set(site.side * -6.45, Math.max(2, p.y + 5.51), p.z - 3.22)
  }
  function dispose() {
    scene.remove(root)
    skin.dispose()
    const signs = new Set()
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      else if (o.isSprite) o.material.dispose()
      else if (o.isMesh) {
        o.geometry.dispose()
        signs.add(o.material)
      }
    })
    for (const m of signs) {
      m.map.dispose()
      m.dispose()
    }
  }
  return { update, dispose }
}
