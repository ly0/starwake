// Shared space between the port and the orbital infrastructure is measured
// in km. Inside a yard, the fixed trusses and windows use a 1,000-unit radius.
// Skin and emissive panels are batched by material, even on the long tether.
import * as T from 'three'
import { yard } from './architecture.js'
import { decode, finish, plating } from './keel.js'
import { paintwork } from './ship.js'

const tau = 2 * Math.PI
const lamp = 0x7ce8ff,
  ember = 0xffba64,
  alarm = 0xff523a,
  aqua = 0x37e4c5,
  white = 0xfff3ce
const steel = 0x8a9ba3,
  bone = 0xf2e3cc,
  chrome = 0xc6c7c0,
  oxide = 0xb75429,
  gold = 0xd39a54
const coal = 0x151a24,
  iron = 0x434b59,
  shale = 0x2c3443,
  zinc = 0x677889,
  glass = 0x324866
const tint = [bone, steel, steel, shale, gold, iron, chrome, oxide]
const dark = [coal, iron, shale, shale, zinc, steel]
const pos = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r]

// Scaffolding and utility decks break the silhouette at progressively
// smaller scales without creating independent draw calls per building.
function crown(yard, y, r, h, n, lights = lamp, windows = true) {
  const { metal: m, light: l, lamp: glare, rand, choose } = yard
  m.arc(0.72 * r, 0.97 * r, y, 0.88 * h, 0, tau, shale, windows)
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * tau) / n,
      span = tau / n
    const x = a - span * 0.474,
      end = a + span * 0.474
    const radial = r * (1.017 + 0.072 * rand())
    m.arc(0.92 * r, radial, y, h * 0.94, x, end, choose(tint), windows, 5)
    m.arc(0.95 * r, radial + 5, y + h * 0.38, h * 0.16, x, end, choose(dark), false, 4)
    m.arc(0.95 * r, radial + 7, y - h * 0.46, h * 0.107, x, end, choose(dark), false, 4)
    if (i % 3) l.arc(radial, radial + 1, y - h * 0.22, 1.75, x + 0.03, end - 0.04, lights, false, 4)
    if (i % 2) glare(pos(a, radial + 4, y + h * 0.61), i % 4 === 1 ? alarm : lights, 23, 1)
    for (let j = 0; j < 5; j++) {
      const b = x + span * (0.14 + 0.7 * rand()),
        height = h * (0.056 + rand() ** 3 * 0.67)
      m.radial(
        b,
        r * (0.83 + 0.156 * rand()),
        y + h * 0.48 + height * 0.46,
        r * 0.1,
        height,
        r * span * 0.145,
        choose(tint),
        true,
      )
    }
  }
}

function truss(yard, a, inner, outer, y, h, count, w) {
  const { metal: m, light: l } = yard
  for (const side of [-1, 1])
    m.radial(a, (inner + outer) / 2, y + side * h, outer - inner, w, w * 2, steel)
  for (let i = 0; i < count; i++) {
    const r = inner + ((outer - inner) * i) / count,
      k = i % 2 ? -1 : 1
    const p = pos(a, r, y - h * k),
      q = pos(a, r + (outer - inner) / count, y + h * k)
    m.beam(p, q, w * 0.31, chrome)
    if (i % 3 === 0) l.radial(a, r, y + h * 1.09, w * 1.3, w * 0.34, w * 2.15, ember)
  }
}

function lift() {
  const b = yard(8152)
  const { metal: m, light: l, rand, lamp: glare, choose } = b
  m.tower(0, 0, -628, 881, 94, 49, shale, true, 16)
  for (let j = 0; j < 9; j++) {
    const y = -566 + j * 153,
      r = 109 - j * 4
    m.tower(0, 0, y, y + 129, r, r - 12, choose(tint), true, 12)
    m.arc(r - 16, r + 11, y, 15, 0, tau, iron)
    l.arc(r, r + 2, y + 11, 3, 0, tau, j % 3 === 0 ? ember : lamp)
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    const high = i % 2 ? 312 : 480
    m.beam(pos(a, 171, -470), pos(a, 102, high), 13, chrome)
    m.beam(pos(a, 102, high), pos(a, 30, 916), 8, iron)
    m.beam(pos(a, 128, -812), pos(a, 181, -390), 9, steel)
    m.beam(pos(a, 119, -672), pos(a, 45, -1345), 8, shale)
    for (let j = 0; j < 16; j++) {
      const y = -560 + j * 69,
        r = 162 - 3 * j
      m.radial(a, r, y, 34, 33 + 11 * rand(), 32, choose(tint), true)
      if (j % 4 === 0) l.radial(a, r + 21, y, 3, 21, 5, ember)
    }
    const h = i % 2 ? 65 : 140
    truss(b, a, 102, 402, h, 16, 9, 8)
    m.radial(a, 269, h + 14, 262, 18, 34, shale, true)
    if (i % 2 === 1) {
      const p = pos(a, 384, 0)
      m.tower(p[0], p[2], h - 115, h + 119, 28, 16, bone, true, 7)
      m.tower(p[0], p[2], h - 100, h - 48, 35, 34, oxide, false, 7)
      glare(pos(a, 385, h + 119), lamp, 47, 1)
    }
  }
  crown(b, 93, 345, 64, 18, lamp)
  crown(b, 153, 384, 28, 21, ember)
  crown(b, -372, 223, 51, 15, lamp)
  crown(b, 513, 175, 32, 14, white)
  m.tower(0, 0, 794, 1040, 33, 7, steel, true, 10)
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18,
      y = 707 + rand() * 294,
      r = 33 + rand() * 58
    const p = pos(a, r, 0)
    m.tower(p[0], p[2], 571, y, 10, 3, choose(tint), true, 5)
    if (i % 3 === 1) glare(pos(a, r, y), alarm, 35, 1)
  }
  // Lattice wings with individual photovoltaic panels. Alternating bays
  // keep the planet visible between the two dark, backlit arrays.
  for (const side of [-1, 1]) {
    const a = side === 1 ? 0.165 : Math.PI + 0.165
    truss(b, a, 76, 914, 343, 21, 26, 8)
    for (let i = 0; i < 6; i++) {
      const r = 287 + 97 * i
      for (const k of [-1, 1]) {
        const y = 343 + k * (105 + ((i + 1) % 3) * 16)
        const height = i % 3 ? 141 : 182
        m.radial(a, r, y, 88, height, 11, chrome)
        for (let j = 0; j < 9; j++) {
          const t = y + ((j + 0.5) / 9 - 0.5) * height
          m.radial(a, r, t, 84, height / 9 - 2, 12, j % 3 ? glass : shale)
          if (j % 4 === 0) l.radial(a, r, t, 74, 1.2, 13, 0x5688a8)
        }
        m.radial(a, r - 37, y, 4, height + 14, 16, bronze())
      }
    }
    glare(pos(a, 912, 347), alarm, 45, 1)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4 + 0.3
    const r = 41
    m.beam(pos(a, r, -934), pos(a, r, -18000), 6, iron)
    l.beam(pos(a, r + 6, -903), pos(a, r + 6, -16700), 0.88, 0x9ccdde)
    for (let j = 0; j < 35; j++) {
      const y = -966 - j * 442
      m.radial(a, 33, y, 48, 19, 19, steel)
      if (j % 3 === 0) glare(pos(a, r, y), lamp, 29, 1)
    }
  }
  function bronze() {
    return rand() < 0.72 ? steel : gold
  }
  b.assembly.rotation.z = -0.12
  b.assembly.rotation.x = 0.23
  const root = b.finish()
  const cabs = new T.InstancedMesh(
    new T.BoxGeometry(28, 52, 29),
    new T.MeshStandardMaterial({ color: 0xd6e4f3, emissive: 0x7f370a }),
    28,
  )
  cabs.frustumCulled = false
  b.assembly.add(cabs)
  const matrix = new T.Matrix4()
  const previous = root.userData.animate
  root.userData.animate = (t, k) => {
    previous(t, k)
    for (let j = 0; j < cabs.count; j++) {
      const f = (((j * 401 + 77 + t * (j % 2 ? 49 : -46)) % 3150) + 3150) % 3150
      cabs.setMatrixAt(j, matrix.makeTranslation(...pos(((j % 4) * tau) / 4 + 0.3, 55, -951 - f)))
    }
    cabs.instanceMatrix.needsUpdate = true
  }
  return root
}

function gantry() {
  const b = yard(1974)
  const { metal: m, light: l, choose, rand, lamp: glare } = b
  crown(b, 64, 401, 100, 14, aqua)
  crown(b, -46, 325, 74, 16, white)
  m.arc(207, 248, -130, 57, 0, tau, steel, true)
  for (let j = 0; j < 9; j++) {
    const a = ((j + 0.12) * tau) / 9
    const r = j % 3 ? 661 : 918
    truss(b, a, 165, r, 24, 38, 14, 13)
    m.radial(a, (r + 320) / 2, 72, r - 270, 18, 61, iron, true)
    for (let i = 0; i < 7; i++) m.radial(a, r - 35 * i, 88, 27, 21, 52, choose(tint))
    const v = pos(a, r, 0)
    m.tower(v[0], v[2], -123, 298, 49, 12, steel, true, 6)
    m.tower(v[0], v[2], -275, -104, 32, 59, shale, true, 6)
    for (let i = 0; i < 3; i++) {
      const h = -180 + 116 * i
      m.radial(a, r, h, 124, 57, 130, choose(tint), true)
      l.radial(a, r + 62, h, 4, 8, 117, i % 2 ? lamp : ember)
    }
    for (const s of [-1, 1]) {
      m.beam(pos(a, r, -203), pos(a + s * 0.27, r * 0.64, -124), 7, steel)
      m.beam(pos(a, r, 181), pos(a + s * 0.29, r * 0.58, 99), 5, chrome)
      m.beam(pos(a, r, -240), pos(a, r - 81, -394), 12, iron)
      m.beam(pos(a, r - 81, -394), pos(a, r - 119, -405), 6, chrome)
    }
    for (let i = 0; i < 14; i++) {
      const y = rand() * 413 - 269
      m.radial(a, r - rand() * 114, y, 56, rand() * 51, 27 + rand() * 82, choose(dark), true)
    }
    glare(pos(a, r, 296), alarm, 61, 1)
    glare(pos(a, r - 112, -403), aqua, 76, 0.42)
  }
  b.assembly.rotation.set(0.156, 0.3, 0.24)
  const root = b.finish(),
    g = new T.Group()
  g.scale.setScalar(187)
  const geo = new T.IcosahedronGeometry(1, 2)
  const p = geo.getAttribute('position'),
    v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + Math.sin(v.x * 7 + v.y * 18) * 0.09 + Math.sin(v.z * 9) * 0.13)
    p.setXYZ(i, v.x, v.y * 0.84, v.z * 0.68)
  }
  geo.computeVertexNormals()
  const rock = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color: 0x50789a,
      roughness: 0.34,
      metalness: 0.51,
      flatShading: true,
    }),
  )
  g.add(rock)
  b.assembly.add(g)
  const old = root.userData.animate
  root.userData.animate = (t, k) => {
    old(t, k)
    g.rotation.set(t * 0.077, t * 0.051, 0.12)
  }
  return root
}

function heliostat() {
  const b = yard(562)
  const { metal: m, light: l, lamp: glare, rand, choose } = b
  m.arc(175, 205, -10, 37, 0, tau, iron)
  crown(b, 0, 234, 61, 28, ember)
  m.arc(768, 782, -192, 45, 0, tau, shale, true)
  m.arc(732, 738, -212, 19, 0, tau, chrome)
  l.arc(792, 799, -182, 7, 0, tau, 0xff7a28)
  for (let j = 0; j < 20; j++) {
    const a = (j * tau) / 20
    truss(b, a, 187, 915, -123, 34, 17, 10)
    m.beam(pos(a, 209, 14), pos(a, 778, -118), 8, steel)
    m.beam(pos(a, 209, 16), pos(a, 673, -148), 6, chrome)
    for (let i = 0; i < 10; i++) {
      const ri = 275 + i * 57,
        ro = ri + 54
      const y = (ri - 214) ** 2 * 0.00042 - 83
      const h = ro ** 2 * 0.00052 - ri ** 2 * 0.00052
      for (let k = 0; k < 3; k++) {
        const c = a + (k - 1) * 0.082
        if ((i > 7 && j % 2 === 0) || (i < 2 && j % 2)) continue
        const q = pos(c - 0.039, ri, y),
          r = pos(c + 0.039, ri, y),
          s = pos(c + 0.039, ro, y + h),
          t = pos(c - 0.039, ro, y + h)
        m.face(q, r, s, t, choose([0xbd7945, 0x996339, 0xfebb56, 0xd18c45, 0xe5a06b]))
        m.face(t, s, r, q, choose(dark))
        m.beam(q, r, 1.2, gold)
        if (k === 0 || k === 2) {
          m.beam(q, t, 1.6, iron)
          if (i % 4 === 0) l.beam(q, t, 1.2, 0xffab46)
        }
      }
    }
    const h = j % 2 === 0 ? 117 : 226
    const v = pos(a, 818, 0)
    m.tower(v[0], v[2], -247, h, 34, 18, steel, true, 8)
    m.radial(a, 838, h - 48, 84, 38, 62, bone)
    m.radial(a, 846, h - 28, 86, 12, 67, oxide)
    m.beam(pos(a, 811, h), pos(a, 691, -106), 6, shale)
    for (let i = 0; i < 24; i++)
      m.radial(
        a + 0.065 * (rand() - 0.5),
        818 + rand() * 53,
        rand() * 250 - 203,
        rand() * 42,
        30 + rand() * 32,
        16,
        choose(tint),
        true,
      )
    glare(pos(a, 818, h), j % 2 === 0 ? ember : white, 41, 1)
    glare(pos(a, 198, 58), 0xff6c24, 44, 0.63)
  }
  b.assembly.rotation.set(1.03, 0.36, 0.18)
  const root = b.finish()
  const old = root.userData.animate
  root.userData.animate = (t, k) => {
    old(t, k)
    b.assembly.rotation.z = 0.18 + t * 0.012
  }
  return root
}

export function beacon(solar = false) {
  const b = yard(solar ? 58 : 1702)
  const { metal: m, light: l, lamp: glare, choose } = b
  const color = solar ? ember : lamp
  m.tower(0, 0, -700, 809, 72, 58, steel, true, 8)
  m.tower(0, 0, -89, 108, 183, 170, bone, true, 10)
  m.tower(0, 0, -77, 74, 190, 179, shale, true, 10)
  l.arc(176, 192, 23, 34, 0, tau, color)
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6
    const r = solar ? 580 : 344
    const high = solar ? 661 : 321
    m.beam(pos(a, 67, -477), pos(a, r, 0), 27, chrome)
    m.beam(pos(a, 67, 537), pos(a, r, 0), 21, steel)
    const p = pos(a, r, 0)
    m.tower(p[0], p[2], -high, high, 37, 28, choose(tint), true, 8)
    for (let i = -2; i <= 2; i++) {
      m.radial(a, r, 67 * i, 97, 58, 91, choose(tint), true)
      l.radial(a, r + 57, 67 * i, 17, 16, 75, color)
    }
    if (solar) {
      l.beam(pos(a, r, high), pos(a, 121, 808), 6, color)
      l.beam(pos(a, r, -high), pos(a, 121, -718), 6, color)
    }
    glare(pos(a, r, high), color, 124, 1)
    glare(pos(a, r, -high), color, 98, 0.82)
  }
  crown(b, -124, solar ? 813 : 559, 82, 13, color)
  const root = b.finish(),
    old = root.userData.animate
  root.userData.animate = (t, k) => {
    old(t, k)
    b.assembly.rotation.y = t * (solar ? 0.14 : 0.07)
  }
  return root
}

// Fetch on selection or flight. The same buffers survive repeat visits.
let ark
export function preloadLandmark(i) {
  if (i !== 3) return
  if (!ark)
    ark = fetch(new URL('./media/pilgrim.bin', import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error('方舟网格 ' + r.status)
        return r.arrayBuffer()
      })
      .then((data) => decode(data, null).layers)
      .catch((err) => {
        ark = null
        console.warn(err)
        return null
      })
  return ark
}

function pilgrim() {
  const b = yard(942)
  const { metal: m, light: l, lamp: glare } = b
  // A nav transponder and salvage tethers remain the contact point while
  // the large static mesh streams in over the same origin.
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3
    const p = pos(a, 80, 0)
    m.tower(p[0], p[2], -48, 46, 3, 2, steel, true, 6)
    m.radial(a, 81, 0, 26, 18, 16, chrome)
    l.radial(a, 81, 11, 24, 3, 14, alarm)
    glare(pos(a, 81, 22), alarm, 44, 0.86)
  }
  const root = b.finish()
  const wreck = new T.Group()
  root.add(wreck)
  wreck.rotation.set(0.21, 0.45, 0.168)
  wreck.scale.setScalar(0.2)
  preloadLandmark(3).then((layers) => {
    if (!layers) return
    const [skin, power] = layers
    const metal = new T.MeshStandardMaterial({
      vertexColors: true,
      map: paintwork(),
      color: 0xd3c2a6,
      roughness: 0.69,
    })
    plating(metal)
    finish(metal, false)
    const burn = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    const scale = new T.Vector2(2.36, 2.36)
    metal.map.repeat.copy(scale)
    metal.map.wrapS = metal.map.wrapT = T.RepeatWrapping
    wreck.add(new T.Mesh(skin, metal), new T.Mesh(power, burn))
    root.userData.loaded = true
  })
  const old = root.userData.animate
  root.userData.animate = (t, k) => {
    old(t, k)
    wreck.rotation.x = 0.18 + 0.022 * Math.sin(t * 0.064)
  }
  return root
}

export function landmark(i) {
  return [null, lift, gantry, pilgrim, heliostat, observatory][i]()
}

// Interferometer with a segmented parabolic reflector and three focal
// feeds. Repeated dishes are rigid members of one tracking assembly.
function observatory() {
  const b = yard(19213)
  const { metal: m, light: l, lamp: glare, choose } = b
  m.tower(0, 0, -621, 77, 52, 117, iron, true, 16)
  crown(b, -284, 186, 97, 15, ember)
  crown(b, -123, 264, 86, 19, lamp)
  for (let a = 0; a < tau - 0.01; a += tau / 4) {
    truss(b, a, 82, 462, -318, 27, 10, 7)
    m.beam(pos(a, 70, -596), pos(a, 421, -344), 7, chrome)
    for (let j = -2; j <= 2; j++) {
      m.radial(a + j * 0.055, 466, -315, 119, 37, 17, choose(tint), true)
    }
    glare(pos(a, 533, -317), alarm, 42, 0.88)
  }
  // The shaded back of the dish has deep structural ribs.
  const curve = (r) => 46 + 0.00046 * r * r
  for (let j = 0; j < 32; j++) {
    const a = (tau * j) / 32,
      beta = (tau * (j + 1)) / 32
    for (let i = 0; i < 8; i++) {
      const r = 92 + i * 66,
        y = curve(r)
      m.arc(
        r - 1,
        r + 65,
        y,
        21,
        a + 0.003,
        beta - 0.003,
        (i + j) % 9 === 1 ? gold : choose([bone, chrome, steel]),
        false,
        2,
      )
      m.arc(
        r + 61,
        r + 65,
        y + (curve(r + 66) - y) * 0.35,
        14 + curve(r + 66) - y,
        a,
        beta,
        iron,
        false,
        2,
      )
      m.beam(pos(a, r, y - 20), pos(a, r + 66, curve(r + 66) - 20), 6, shale)
    }
    if (j % 8 === 0) {
      m.beam(pos(a, 590, curve(590)), pos(a, 36, 651), 6, steel)
      m.beam(pos(a, 106, -151), pos(a, 556, curve(556) - 23), 11, zinc)
    }
    l.arc(603, 620, curve(606), 6, a, beta - 0.011, j % 4 ? lamp : ember, false, 4)
    if (j % 2 === 0) glare(pos(a, 615, curve(606)), lamp, 31)
  }
  m.tower(0, 0, 579, 692, 46, 71, shale, true, 12)
  m.tower(0, 0, 540, 578, 14, 37, chrome, false, 12)
  l.arc(41, 72, 653, 9, 0, tau, ember)
  glare([0, 701, 0], alarm, 71, 1)
  glare([0, 546, 0], lamp, 72)
  const root = b.finish(),
    step = root.userData.animate
  b.assembly.rotation.x = 0.32
  root.userData.animate = (t, k) => {
    step(t, k)
    b.assembly.rotation.z = 0.42 + Math.sin(t * 0.072) * 0.104
    b.assembly.rotation.y = 0.41 + t * 0.033
  }
  return root
}
