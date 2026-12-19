// Courier-class deep-space frigate. Hull coordinates are in decametres, X forward.
import * as T from 'three'
import { attachKeel } from './keel.js'
import { courierDrives, driveLights } from './torch.js'

const shell = 0xe2e3df,
  pearl = 0xc1ccd3,
  stone = 0x98a6b1,
  steel = 0x586979
const alloy = 0x303946,
  graphite = 0x1d2631,
  voided = 0x0a1019
const orange = 0xff6015,
  vermilion = 0xbe390b,
  bronze = 0xb08352
const ice = 0x9cf8ff,
  blue = 0x16b8ff,
  amber = 0xffb163

function randomSource() {
  let state = 9713
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
}

// Painted panels with recessed seams, serial markings, access hatches and abrasion.
// Mapping in hull space keeps the scale consistent across differently sized parts.
export function paintwork() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const n = (canvas.width = canvas.height = 1024)
  const c = canvas.getContext('2d'),
    random = randomSource()
  c.fillStyle = '#fbfbfb'
  c.fillRect(0, 0, n, n)
  for (let y = 0; y < n;) {
    const h = Math.min(n - y, 36 + Math.floor(random() * 136))
    for (let x = 0; x < n;) {
      const w = Math.min(n - x, Math.floor(70 + random() * 290))
      c.fillStyle = 'rgba(35,37,43,' + random() * 0.19 + ')'
      c.fillRect(x, y, w, h)
      c.strokeStyle = '#202631ab'
      c.lineWidth = 2.2
      c.strokeRect(x, y, w, h)
      c.fillStyle = '#ffffffbb'
      c.fillRect(x + 1, y + 1, w - 1, 2)
      c.fillStyle = '#050b1260'
      if (w > 100 && h > 42) {
        if (random() > 0.48) c.strokeRect(x + 8, y + 9, 31, 18)
        if (random() > 0.59) {
          for (let j = 0; j < 6; j++) c.fillRect(x + w - 24 - j * 5, y + 9, 2, 12)
        }
        for (let a of [x + 5, x + w - 7]) for (let b of [y + 5, y + h - 7]) c.fillRect(a, b, 2, 2)
      }
      x += w
    }
    y += h
  }
  for (let i = 0; i < 3700; i++) {
    c.fillStyle = 'rgba(43,44,52,' + (0.02 + random() ** 3 * 0.12) + ')'
    c.fillRect(n * random(), n * random(), 2 + random() ** 3 * 79, 1 + random() * 2)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

// Bake all structural parts into one mesh. Running lights are a second unlit mesh.
function batch(lit) {
  const position = [],
    color = [],
    uv = []
  const tint = new T.Color(),
    u = new T.Vector3(),
    v = new T.Vector3()
  function face(a, b, c, d, paint, shade = 1) {
    tint.setHex(paint).multiplyScalar(shade)
    u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    u.cross(v)
    const axis = Math.abs(u.y) >= Math.abs(u.z) ? 2 : 1
    const primary = Math.abs(u.x) > Math.max(Math.abs(u.y), Math.abs(u.z)) ? 2 : 0
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      position.push(p[0], p[1], p[2])
      color.push(tint.r, tint.g, tint.b)
      if (lit) uv.push(p[primary] / 2.48, p[primary ? 1 : axis] / 2.48)
    }
  }
  function skin(rings, paint, caps = true) {
    const n = rings[0].length
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i]
      const col = Array.isArray(paint) ? paint[i - 1] : paint
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n
        face(a[j], a[next], b[next], b[j], col)
      }
    }
    if (!caps) return
    const fore = rings[rings.length - 1],
      aft = rings[0]
    for (let j = 1; j < n - 1; j++) {
      face(aft[0], aft[j + 1], aft[j], null, Array.isArray(paint) ? paint[0] : paint, lit ? 0.69 : 1)
      face(fore[0], fore[j], fore[j + 1], null, Array.isArray(paint) ? paint[paint.length - 1] : paint)
    }
  }
  // Stations [x, y, z, vertical radius, lateral radius, corner fraction].
  function loft(paint, sections) {
    const rings = sections.map(([x, y, z, h, w, bevel = 0.36]) => {
      const a = (1 - bevel) * w,
        b = (1 - bevel) * h
      return [
        [x, y + h, z - a],
        [x, y + h, z + a],
        [x, y + b, z + w],
        [x, y - b, z + w],
        [x, y - h, z + a],
        [x, y - h, z - a],
        [x, y - b, z - w],
        [x, y + b, z - w],
      ]
    })
    skin(rings, paint)
  }
  function block(col, x, y, z, length, height, width, bevel = 0.22) {
    loft(col, [
      [x - length / 2, y, z, height / 2, width / 2, bevel],
      [x + length / 2, y, z, height / 2, width / 2, bevel],
    ])
  }
  function turn(col, y, z, profile, count = 24, caps = true) {
    skin(
      profile.map(([x, r]) =>
        Array.from({ length: count }, (_, i) => {
          const theta = (Math.PI * 2 * (i + 0.5)) / count
          return [x, y + r * Math.cos(theta), z + r * Math.sin(theta)]
        }),
      ),
      col,
      caps,
    )
  }
  // Profiles along the vertical axis form the swept wings and stabilisers.
  function vane(col, sections) {
    const rings = sections.map(([x, y, z, r, w]) => [
      [x + r * 0.89, y, z - w],
      [x - r * 0.89, y, z - w],
      [x - r, y, z - w * 0.54],
      [x - r, y, z + w * 0.54],
      [x - r * 0.89, y, z + w],
      [x + r * 0.89, y, z + w],
      [x + r, y, z + w * 0.54],
      [x + r, y, z - w * 0.54],
    ])
    skin(rings, col)
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    if (lit) {
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.computeVertexNormals()
    }
    const metal = lit && paintwork()
    const material = lit
      ? new T.MeshStandardMaterial({
          vertexColors: true,
          map: metal,
          bumpMap: metal,
          bumpScale: 0.003,
          roughnessMap: metal,
          roughness: 0.67,
          metalness: 0.39,
        })
      : new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    return new T.Mesh(geometry, material)
  }
  return { loft, block, turn, vane, finish }
}

function frame(body, light) {
  const { loft, block } = body
  // Pressure hull, undercarriage, and forward service bay.
  loft(graphite, [
    [-4.2, -0.12, 0, 0.33, 0.51],
    [-3.25, -0.07, 0, 0.58, 0.8],
    [-1.26, 0, 0, 0.62, 0.86],
    [1.22, 0.04, 0, 0.44, 0.74],
    [4.84, 0, 0, 0.27, 0.36],
  ])
  loft(alloy, [
    [-3.2, -0.3, 0, 0.18, 0.44],
    [-2.63, -0.52, 0, 0.28, 0.53],
    [0.9, -0.41, 0, 0.25, 0.44],
    [1.5, -0.31, 0, 0.19, 0.36],
    [3.8, -0.22, 0, 0.12, 0.2],
  ])
  loft(pearl, [
    [-2.47, -0.66, 0, 0.12, 0.4],
    [-1.65, -0.74, 0, 0.2, 0.43],
    [0.46, -0.57, 0, 0.15, 0.33],
    [0.97, -0.45, 0, 0.07, 0.17],
  ])
  loft(graphite, [
    [-3.92, 0.3, 0, 0.27, 0.44],
    [-2.36, 0.34, 0, 0.46, 0.65],
    [-0.18, 0.33, 0, 0.34, 0.57],
    [2, 0.23, 0, 0.21, 0.34],
    [4.94, 0.19, 0, 0.07, 0.19],
  ])
  loft(pearl, [
    [-4.14, 0.21, 0, 0.27, 0.5],
    [-3.42, 0.41, 0, 0.35, 0.63],
    [-2.8, 0.5, 0, 0.31, 0.62],
  ])
  loft(orange, [
    [-2.76, 0.5, 0, 0.31, 0.62],
    [-2.44, 0.53, 0, 0.305, 0.64],
  ])
  loft(shell, [
    [-2.42, 0.53, 0, 0.305, 0.64],
    [-1.42, 0.52, 0, 0.33, 0.62],
    [-0.73, 0.44, 0, 0.28, 0.56],
  ])
  loft(stone, [
    [-0.7, 0.44, 0, 0.28, 0.56],
    [0.1, 0.38, 0, 0.25, 0.46],
    [0.42, 0.35, 0, 0.24, 0.39],
  ])
  // Raised conning deck with a recessed sensor strip.
  loft(alloy, [
    [-2.24, 0.81, 0, 0.06, 0.26],
    [-1.94, 0.92, 0, 0.15, 0.36],
    [-1, 0.85, 0, 0.12, 0.34],
    [-0.45, 0.65, 0, 0.1, 0.24],
  ])
  loft(voided, [
    [-1.88, 1, 0, 0.08, 0.37],
    [-1.16, 0.97, 0, 0.072, 0.37],
    [-0.85, 0.89, 0, 0.035, 0.27],
  ])
  loft(shell, [
    [-2.17, 1, 0, 0.025, 0.26],
    [-1.87, 1.11, 0, 0.085, 0.38],
    [-1.16, 1.05, 0, 0.048, 0.38],
    [-0.84, 0.94, 0, 0.026, 0.25],
  ])
  block(steel, -1.8, 1.2, 0, 0.17, 0.04, 0.32)
  block(graphite, -1.79, 1.32, -0.05, 0.033, 0.29, 0.025)
  light.block(amber, -1.79, 1.468, -0.05, 0.038, 0.03, 0.032)
  block(alloy, -1.65, 1.23, 0.065, 0.024, 0.16, 0.02)
  for (let j = 0; j < 10; j++) block(steel, -3.69 + j * 0.083, 0.7 + j * 0.014, 0, 0.039, 0.035, 0.54)
  // The aft docking collar, rail and service lights.
  body.turn(
    [alloy, steel, graphite, alloy],
    -0.13,
    0,
    [
      [-4.57, 0.338],
      [-4.49, 0.355],
      [-4.47, 0.355],
      [-4.27, 0.381],
      [-4.08, 0.398],
    ],
    12,
  )
  body.turn(
    steel,
    -0.13,
    0,
    [
      [-4.582, 0.285],
      [-4.573, 0.31],
    ],
    12,
  )
  light.turn(
    blue,
    -0.13,
    0,
    [
      [-4.589, 0.274],
      [-4.583, 0.28],
    ],
    12,
  )
  body.turn(
    voided,
    -0.13,
    0,
    [
      [-4.603, 0.245],
      [-4.59, 0.258],
    ],
    12,
  )
  for (let i = -2; i <= 2; i++)
    block(steel, -4.612, -0.13 + i * 0.072, 0, 0.023, 0.032, 0.39 - i * i * 0.028)
  block(graphite, -4.15, 0.343, 0, 0.082, 0.187, 0.612)
  for (let i = -3; i <= 3; i++)
    light.block(i % 2 ? amber : ice, -4.194, 0.362, i * 0.079, 0.02, 0.045, 0.043)
  for (let s of [-1, 1]) {
    for (let j = 0; j < 7; j++)
      light.block(j < 5 ? ice : blue, -1.82 + j * 0.092, 0.985 - j * 0.003, 0.371 * s, 0.067, 0.028, 0.012)
    loft(shell, [
      [-3.83, -0.32, s * 0.53, 0.12, 0.19],
      [-3.25, -0.34, s * 0.65, 0.23, 0.26],
      [-0.8, -0.37, s * 0.7, 0.23, 0.24],
      [0.54, -0.29, s * 0.62, 0.2, 0.17],
      [1, -0.23, s * 0.55, 0.12, 0.12],
    ])
    loft(steel, [
      [-0.88, -0.14, s * 0.73, 0.325, 0.16],
      [1.49, -0.13, s * 0.64, 0.23, 0.17],
      [3.58, -0.12, s * 0.44, 0.195, 0.1],
      [4.68, -0.09, s * 0.32, 0.18, 0.1],
    ])
    // Structural braces and inset navigation windows.
    block(graphite, -0.18, 0.08, s * 0.82, 2.46, 0.27, 0.16)
    for (let j = 0; j < 14; j++) {
      const x = -1.34 + j * 0.158
      block(j % 4 === 0 ? steel : alloy, x, 0.065, s * 0.91, 0.049, 0.255, 0.05)
      if (j % 3) light.block(ice, x + 0.07, 0.099, s * 0.905, 0.062, 0.023, 0.018)
    }
    loft(shell, [
      [-2.38, 0.32, s * 0.66, 0.18, 0.27],
      [-1.88, 0.39, s * 0.7, 0.25, 0.29],
      [-0.29, 0.36, s * 0.68, 0.21, 0.26],
      [0.18, 0.31, s * 0.65, 0.19, 0.2],
    ])
    loft(orange, [
      [0.22, 0.306, s * 0.645, 0.19, 0.2],
      [0.56, 0.263, s * 0.62, 0.183, 0.21],
    ])
    loft(pearl, [
      [0.59, 0.26, s * 0.62, 0.184, 0.21],
      [1.29, 0.23, s * 0.57, 0.18, 0.22],
      [1.92, 0.18, s * 0.52, 0.15, 0.19],
    ])
    block(alloy, -1.04, 0.607, s * 0.67, 0.76, 0.036, 0.175)
    for (let j = 0; j < 7; j++) block(steel, -1.33 + j * 0.091, 0.63, s * 0.67, 0.037, 0.025, 0.153)
    // A split bow encloses the long-range detector shaft.
    loft(alloy, [
      [0.31, 0.23, s * 0.34, 0.23, 0.31],
      [1.16, 0.22, s * 0.39, 0.25, 0.31],
      [3.84, 0.19, s * 0.32, 0.16, 0.25],
      [4.82, 0.03, s * 0.28, 0.2, 0.16],
    ])
    loft(shell, [
      [0.39, 0.36, s * 0.26, 0.19, 0.23],
      [1.05, 0.36, s * 0.37, 0.22, 0.27],
      [2.12, 0.31, s * 0.39, 0.172, 0.25],
      [2.63, 0.27, s * 0.35, 0.16, 0.234],
    ])
    loft(orange, [
      [2.68, 0.265, s * 0.35, 0.16, 0.23],
      [2.86, 0.249, s * 0.35, 0.157, 0.226],
    ])
    loft(pearl, [
      [2.9, 0.246, s * 0.35, 0.157, 0.226],
      [3.86, 0.185, s * 0.32, 0.165, 0.245],
      [4.34, 0.16, s * 0.304, 0.145, 0.219],
    ])
    loft(shell, [
      [4.39, 0.11, s * 0.293, 0.18, 0.215],
      [4.87, 0.042, s * 0.274, 0.215, 0.17],
      [5, 0.02, s * 0.27, 0.177, 0.14],
    ])
    loft(stone, [
      [1.32, -0.225, s * 0.55, 0.148, 0.215],
      [3.57, -0.203, s * 0.446, 0.151, 0.17],
      [4.34, -0.18, s * 0.35, 0.114, 0.108],
      [4.72, -0.186, s * 0.33, 0.121, 0.095],
    ])
    block(graphite, 3.22, 0.026, s * 0.56, 1.96, 0.143, 0.075)
    for (let j = 0; j < 13; j++) {
      if (j % 5 !== 2) light.block(ice, 2.31 + j * 0.142, 0.047, s * 0.599, 0.089, 0.025, 0.016)
    }
    block(steel, 4.95, 0.08, s * 0.284, 0.135, 0.111, 0.145)
    light.block(blue, 5.019, 0.08, s * 0.285, 0.01, 0.052, 0.09)
  }
  // Exposed centre conduit, split foredeck and forward sensor windows.
  loft(alloy, [
    [-0.75, 0.6, 0, 0.112, 0.326],
    [0.38, 0.59, 0, 0.102, 0.304],
    [0.81, 0.575, 0, 0.086, 0.274],
    [1.33, 0.499, 0, 0.109, 0.204],
  ])
  loft(stone, [
    [-0.67, 0.672, 0, 0.068, 0.257],
    [0.21, 0.628, 0, 0.088, 0.22],
    [0.76, 0.623, 0, 0.067, 0.18],
  ])
  block(voided, 0.051, 0.722, 0, 0.806, 0.057, 0.19)
  for (let i = 0; i < 7; i++) block(steel, -0.302 + i * 0.111, 0.754, 0, 0.051, 0.032, 0.166)
  loft(steel, [
    [0.731, 0.5, 0, 0.09, 0.127],
    [1.564, 0.484, 0, 0.083, 0.118],
    [3.82, 0.338, 0, 0.089, 0.105],
    [4.393, 0.302, 0, 0.041, 0.073],
  ])
  loft(graphite, [
    [1.21, 0.593, 0, 0.032, 0.081],
    [1.829, 0.524, 0, 0.047, 0.084],
    [3.331, 0.423, 0, 0.047, 0.11],
  ])
  for (let i = 0; i < 7; i++) {
    const x = 1.78 + i * 0.126
    block(jointColor(i), x, 0.567 - i * 0.009, 0, 0.047, 0.052, 0.184)
  }
  for (let i = 0; i < 6; i++) light.block(ice, 0.844 + i * 0.07, 0.601, 0, 0.036, 0.013, 0.087)
  for (let s of [-1, 1]) {
    loft(steel, [
      [1.388, 0.518, s * 0.496, 0.042, 0.112],
      [1.62, 0.539, s * 0.481, 0.04, 0.111],
      [2.48, 0.448, s * 0.439, 0.045, 0.092],
      [2.667, 0.423, s * 0.423, 0.042, 0.081],
    ])
    loft(alloy, [
      [3.09, 0.386, s * 0.326, 0.021, 0.116],
      [3.62, 0.368, s * 0.324, 0.018, 0.119],
      [4.29, 0.291, s * 0.314, 0.034, 0.106],
    ])
    for (let i = 0; i < 6; i++)
      block(i % 2 ? stone : steel, 3.34 + i * 0.093, 0.406 - i * 0.008, s * 0.326, 0.038, 0.021, 0.175)
    block(alloy, -2.568, 0.853, s * 0.237, 0.406, 0.069, 0.155)
    for (let i = 0; i < 3; i++)
      light.block(amber, -2.693 + i * 0.067, 0.892, s * 0.236, 0.031, 0.017, 0.096)
  }
}

function jointColor(i) {
  return i % 3 ? stone : bronze
}

function nacelle(body, light, s) {
  const { loft, block, turn } = body,
    z = s * 1.34
  // A skeletal yoke sits below a set of removable heat shields.
  loft(alloy, [
    [-4.25, -0.07, s * 0.93, 0.19, 0.46],
    [-3.45, -0.05, s * 1.04, 0.38, 0.53],
    [-1.23, 0.02, s * 1.01, 0.3, 0.53],
    [0.68, 0.04, s * 0.79, 0.17, 0.32],
  ])
  loft(steel, [
    [-3.87, 0.29, s * 0.86, 0.11, 0.51],
    [-3.21, 0.4, s * 0.88, 0.16, 0.54],
    [-2.46, 0.4, s * 0.94, 0.15, 0.39],
    [-1.9, 0.34, s * 0.98, 0.08, 0.36],
  ])
  turn(graphite, 0, z, [
    [-4.65, 0.52],
    [-4.24, 0.59],
    [-2.74, 0.59],
    [-1.01, 0.48],
    [-0.41, 0.34],
  ])
  for (let j = 0; j < 8; j++)
    turn(j % 2 ? steel : alloy, 0, z, [
      [-4.38 + j * 0.093, 0.603],
      [-4.325 + j * 0.093, 0.603],
    ])
  for (let j = 0; j < 5; j++)
    turn(steel, 0, z, [
      [-1.54 + j * 0.102, 0.52],
      [-1.493 + j * 0.102, 0.52],
    ])
  loft(pearl, [
    [-4.38, 0.2, z, 0.224, 0.52],
    [-3.93, 0.28, z, 0.34, 0.585],
    [-3.64, 0.29, z, 0.375, 0.591],
  ])
  loft(orange, [
    [-3.6, 0.286, z, 0.38, 0.591],
    [-3.15, 0.283, z, 0.397, 0.6],
  ])
  loft(shell, [
    [-3.12, 0.28, z, 0.4, 0.6],
    [-2.17, 0.28, z, 0.405, 0.586],
    [-1.62, 0.244, z, 0.376, 0.565],
    [-1.31, 0.24, z, 0.325, 0.52],
  ])
  loft(stone, [
    [-4.32, -0.294, z, 0.209, 0.484],
    [-3.74, -0.329, z, 0.279, 0.568],
    [-2.62, -0.323, z, 0.293, 0.561],
    [-1.87, -0.28, z, 0.298, 0.521],
    [-1.6, -0.244, z, 0.27, 0.49],
  ])
  loft(pearl, [
    [-1.21, 0.06, z, 0.47, 0.51],
    [-0.74, 0.09, s * 1.23, 0.429, 0.48],
    [0.23, 0.064, s * 1.11, 0.36, 0.365],
    [0.88, 0.032, s * 0.93, 0.27, 0.262],
    [1.29, 0.031, s * 0.81, 0.182, 0.186],
  ])
  loft(graphite, [
    [-4.15, -0.11, s * 1.858, 0.122, 0.072],
    [-3.72, -0.123, s * 1.913, 0.12, 0.064],
    [-2.05, -0.115, s * 1.913, 0.11, 0.054],
    [-1.52, -0.08, s * 1.83, 0.093, 0.056],
  ])
  for (let j = 0; j < 11; j++) {
    const x = -3.69 + j * 0.151
    block(j % 3 === 0 ? stone : steel, x, -0.115, s * 1.971, 0.053, 0.182, 0.039)
    if (j % 4 !== 0) light.block(j < 2 ? blue : ice, x + 0.068, -0.103, s * 1.978, 0.055, 0.029, 0.013)
  }
  block(graphite, -2.34, 0.682, z, 0.887, 0.03, 0.287)
  for (let j = 0; j < 9; j++) block(steel, -2.7 + j * 0.09, 0.698, z, 0.035, 0.032, 0.265)
  // Armoured service panels, recessed coolant ducts and stencilled scale marks.
  loft(graphite, [
    [-3.075, 0.236, s * 1.94, 0.174, 0.027],
    [-2.33, 0.238, s * 1.94, 0.176, 0.027],
    [-1.74, 0.226, s * 1.895, 0.139, 0.036],
  ])
  loft(pearl, [
    [-3.038, 0.237, s * 1.965, 0.148, 0.033],
    [-2.62, 0.244, s * 1.968, 0.153, 0.033],
    [-2.51, 0.228, s * 1.965, 0.129, 0.031],
  ])
  for (let i = 0; i < 8; i++) {
    const x = -2.451 + i * 0.078
    block(i % 3 === 0 ? stone : steel, x, 0.228, s * (1.961 - 0.004 * i), 0.036, 0.256, 0.047)
  }
  for (let i = 0; i < 4; i++) block(alloy, -2.944 + i * 0.056, 0.316, s * 2.006, 0.032, 0.054, 0.017)
  block(orange, -2.836, 0.162, s * 2.003, 0.294, 0.038, 0.023)
  loft(alloy, [
    [-3.081, 0.024, s * 1.94, 0.039, 0.033],
    [-2.458, 0.024, s * 1.936, 0.043, 0.033],
    [-1.708, 0.031, s * 1.896, 0.043, 0.033],
  ])
  turn(
    steel,
    0.019,
    s * 1.969,
    [
      [-3.02, 0.017],
      [-2.364, 0.017],
    ],
    8,
  )
  block(vermilion, -3.388, 0.073, s * 1.948, 0.409, 0.046, 0.019)
  block(shell, -3.425, 0.396, s * 1.945, 0.241, 0.037, 0.021)
  block(shell, -3.425, 0.324, s * 1.945, 0.241, 0.019, 0.021)
  loft(alloy, [
    [-1.69, 0.385, s * 1.46, 0.099, 0.334],
    [-1.313, 0.371, s * 1.36, 0.168, 0.324],
    [-0.995, 0.327, s * 1.292, 0.177, 0.265],
  ])
  for (let i = 0; i < 5; i++) {
    block(
      jointColor(i),
      -1.594 + i * 0.112,
      0.532 - i * 0.009,
      s * (1.475 - 0.041 * i),
      0.059,
      0.044,
      0.294,
    )
  }
  loft(stone, [
    [-1.164, 0.223, s * 1.77, 0.087, 0.094],
    [-0.729, 0.216, s * 1.702, 0.101, 0.089],
    [0.184, 0.128, s * 1.471, 0.087, 0.072],
    [0.49, 0.091, s * 1.33, 0.054, 0.054],
  ])
  loft(alloy, [
    [-1.195, -0.06, s * 1.841, 0.103, 0.032],
    [-0.91, -0.053, s * 1.772, 0.128, 0.048],
    [-0.27, -0.027, s * 1.598, 0.108, 0.045],
  ])
  for (let i = 0; i < 5; i++)
    light.block(
      i === 4 ? amber : ice,
      -1.073 + i * 0.103,
      -0.026,
      s * (1.859 - 0.026 * i),
      0.047,
      0.026,
      0.025,
    )
  body.vane(
    [alloy, steel, pearl, orange],
    [
      [-1.99, -0.872, s * 2.04, 0.184, 0.041],
      [-1.844, -0.777, s * 1.971, 0.249, 0.062],
      [-1.437, -0.599, s * 1.818, 0.534, 0.082],
      [-1.21, -0.463, s * 1.731, 0.733, 0.111],
      [-0.959, -0.231, s * 1.593, 0.838, 0.132],
    ],
  )
  // Canted orange-tipped stabilisers.
  loft(stone, [
    [-4.04, 0.52, s * 1.55, 0.114, 0.125],
    [-3.66, 0.58, s * 1.55, 0.135, 0.121],
    [-2.81, 0.637, s * 1.551, 0.095, 0.131],
    [-2.48, 0.64, s * 1.56, 0.044, 0.107],
  ])
  body.vane(
    [alloy, pearl, shell, orange, graphite],
    [
      [-3.34, 0.56, s * 1.54, 0.635, 0.14],
      [-3.49, 0.68, s * 1.61, 0.623, 0.11],
      [-3.71, 0.795, s * 1.72, 0.57, 0.092],
      [-4.183, 1.058, s * 1.958, 0.35, 0.061],
      [-4.4, 1.212, s * 2.082, 0.28, 0.046],
      [-4.42, 1.232, s * 2.105, 0.275, 0.042],
    ],
  )
  light.block(s > 0 ? 0xff3c15 : ice, -4.52, 1.233, s * 2.105, 0.155, 0.019, 0.051)
  // Exposed drive stack and annular ion chamber.
  turn([alloy, steel, graphite, alloy], 0, z, [
    [-4.98, 0.528],
    [-4.9, 0.55],
    [-4.84, 0.555],
    [-4.68, 0.495],
    [-4.44, 0.557],
  ])
  turn(steel, 0, z, [
    [-4.925, 0.556],
    [-4.88, 0.557],
  ])
  turn(graphite, 0, z, [
    [-5, 0.499],
    [-4.96, 0.528],
  ])
  light.turn(blue, 0, z, [
    [-5.001, 0.426],
    [-4.983, 0.449],
  ])
  body.turn(voided, 0, z, [
    [-5.008, 0.378],
    [-5.003, 0.404],
  ])
  light.turn(ice, 0, z, [
    [-5.01, 0.337],
    [-5.008, 0.363],
  ])
  light.turn(0xf3ffff, 0, z, [
    [-5.013, 0.211],
    [-5.012, 0.264],
  ])
  for (let j = 0; j < 16; j++) {
    const t = (j * Math.PI) / 8
    const y = Math.cos(t) * 0.518,
      d = z + Math.sin(t) * 0.518
    block(j % 3 ? steel : alloy, -4.708, y, d, 0.255, 0.057, 0.063)
  }
}

export function plumes(drives = courierDrives, tint = 0x27c4ff) {
  const geometry = new T.BufferGeometry()
  const points = [],
    uv = [],
    halo = [],
    nozzle = [],
    index = []
  for (const [px, py, pz, r] of drives)
    for (let glow of [0, 1]) {
      const i = points.length / 3
      for (const v of [-1, 1])
        for (const x of [glow ? -1 : 0, 1]) {
          points.push(px, py, pz)
          nozzle.push(r * 2)
          uv.push(x, v)
          halo.push(glow)
        }
      index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('nozzle', new T.Float32BufferAttribute(nozzle, 1))
  geometry.setAttribute('halo', new T.Float32BufferAttribute(halo, 1))
  geometry.setIndex(index)
  const uniforms = {
    power: { value: 0.1 },
    overdrive: { value: 0 },
    pulse: { value: 1 },
    stream: { value: 0 },
    jetColor: { value: new T.Color(tint) },
  }
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float power;
      uniform float overdrive;
      attribute float halo;
      attribute float nozzle;
      varying vec2 plume;
      varying float bloom;
      varying float facing;
      void main() {
        plume = uv;
        bloom = halo;
        vec4 origin = modelViewMatrix * vec4(position,1.);
        vec3 flow = mat3(modelViewMatrix)*vec3(-nozzle,0.,0.);
        facing = smoothstep(-.08,.35,dot(normalize(flow),normalize(-origin.xyz)));
        if(halo>.5){
          origin.xyz += vec3(uv.x*1.95,uv.y*1.2,.51)*length(flow);
        }else{
          vec2 edge = normalize(vec2(flow.y, -flow.x) + vec2(1.e-5));
          // A parked drive shows an illuminated nozzle, not a wake.
          // The angular width is measured in nozzle diameters.
          origin.xyz += flow * uv.x * (1.38 + 15.22 * power + 8.25 * overdrive);
          origin.xy += edge * uv.y * length(flow) * mix(.81,1.,power);
        }
        gl_Position = projectionMatrix * origin;
      }`,
      fragmentShader: `
      varying vec2 plume;
      varying float bloom;
      varying float facing;
      uniform float pulse;
      uniform float power;
      uniform float stream;
      uniform float overdrive;
      uniform vec3 jetColor;
      void main() {
        float x=plume.x, y=plume.y;
        vec3 col;
        if(bloom>.5) {
          float r = x*x*2.4+y*y;
          float sheen = exp(-r*4.6)+.35*exp(-r*1.8-780.*y*y);
          col = jetColor*sheen*facing * (.185+.75*power);
        }else{
          // Faint moving striations in the sheath with a steady hot core.
          // Attenuate subpixel waves for remote ships and long lenses.
          float phase = (25.*x-4.*abs(y))-stream;
          float detail = (1.-smoothstep(.6,2.4,fwidth(phase)))*power;
          float ripple = sin(phase)*detail;
          float slope = 22.+98.*x+6.*ripple;
          float gas = exp(-y*y*slope-3.4*x);
          float haze = exp(-4.1*y*y-3.2*x)*smoothstep(0.,.125,x);
          float core = exp(-68.*y*y-6.*x);
          col = jetColor*(gas + (.56+.12*ripple)*haze)
             + mix(jetColor,vec3(1.),.77)*core;
          col *= .022+.978*smoothstep(.0,.75,power);
        }
        // Irregular pressure cells inside the hotter ion sheath. Filter
        // the cells as the jet tapers into the far distance.
        if (overdrive > .001) {
          float wave = x * 42. + 2.5 * abs(y) - stream;
          float cell = pow(.5 + .5*cos(wave), 3.) * (1. - smoothstep(.45, 1.7, fwidth(wave)));
          vec3 ions = mix(vec3(.52,.79,1.), vec3(.46,.32,1.), smoothstep(.08,.6,x));
          float heat = bloom>.5 ? .22 * exp(-6.*(x*x+y*y)) * facing :
            exp(-y*y*(19.+64.*x) - 2.85*x) * (.47+.74*cell);
          col += overdrive * (ions * heat + col * .19);
        }
        float opacity = min(1.,max(max(col.r,col.g),col.b));
        gl_FragColor = vec4(col/(opacity+.0001), opacity*pulse*(1.-smoothstep(.5,1.,abs(x)))*(1.-smoothstep(.7,1.,abs(y))));
      }`,
    }),
  )
  mesh.material.forceSinglePass = true
  mesh.frustumCulled = false
  return mesh
}

export function createShip() {
  const ship = new T.Group(),
    body = batch(true),
    light = batch(false)
  frame(body, light)
  nacelle(body, light, -1)
  nacelle(body, light, 1)
  const exhaust = plumes()
  const beacons = light.finish()
  beacons.material = driveLights(beacons.geometry, exhaust)
  ship.add(body.finish(), beacons, exhaust)
  ship.userData.detail = attachKeel(ship)
  // A fitted array changes only the hull's painted identification bands.
  const paint = ship.children[0].geometry.getAttribute('color')
  const stock = paint.array.slice()
  let current = 0
  ship.userData.setFit = (id) => {
    if (id === current) return
    current = id
    const tint = new T.Color([orange, 0xffbe30, 0x3784ff, 0x16e0bf][id] || orange)
    for (let j = 0; j < stock.length; j += 3) {
      const red = stock[j]
      if (red > 0.35 && stock[j + 1] < red * 0.17 && stock[j + 2] < red * 0.035) {
        paint.array[j] = id ? red * tint.r : red
        paint.array[j + 1] = id ? red * tint.g : stock[j + 1]
        paint.array[j + 2] = id ? red * tint.b : stock[j + 2]
      }
    }
    paint.needsUpdate = true
  }
  ship.userData.animate = (time, throttle = 0, overdrive = 0) => {
    const fx = exhaust.material.uniforms
    fx.power.value = T.MathUtils.clamp(throttle, 0, 1)
    fx.overdrive.value = T.MathUtils.clamp(overdrive, 0, 1)
    fx.stream.value = (time * 12.5) % (2 * Math.PI)
    fx.pulse.value =
      0.82 + 0.15 * fx.power.value + 0.028 * Math.sin(time * 21) + 0.017 * Math.sin(time * 47)
  }
  return ship
}
