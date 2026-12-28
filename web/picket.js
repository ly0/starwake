import * as T from 'three'
import { rackVolumes } from './picketshade.js'
import { picketPaint, skinChart } from './picketpaint.js'

// The picket is a free-flying structure with its own collar, heat
// radiators and trainable launch head. Bake each rigid part once.
let tooling
function cast() {
  const volume = rackVolumes()
  const box = new T.BoxGeometry(),
    drum = new T.CylinderGeometry(0.5, 0.5, 1, 12)
  const bevel = new T.CylinderGeometry(0.38, 0.5, 1, 12),
    oct = new T.CylinderGeometry(0.5, 0.5, 1, 8)
  const lamp = new T.SphereGeometry(0.5, 8, 6)
  const ink = 0x253038,
    steel = 0x667583,
    pale = 0xc1c9c7,
    scale = 0x40505a,
    brass = 0xd38343,
    orange = 0xf29943

  const lit = new T.MeshBasicMaterial({ vertexColors: true })
  const loose = new T.Vector3(),
    rotate = new T.Euler(),
    transform = new T.Matrix4()
  const quat = new T.Quaternion(),
    norm = new T.Matrix3(),
    dim = new T.Vector3(),
    rgb = new T.Color()
  function batch(draw) {
    const points = [],
      normals = [],
      colors = [],
      index = [],
      stock = []
    function put(shape, tint, x, y, z, w, h, l, pitch = 0, yaw = 0, roll = 0, shade = 1) {
      const first = points.length / 3
      quat.setFromEuler(rotate.set(pitch, yaw, roll, 'YXZ'))
      transform.compose(loose.set(x, y, z), quat, dim.set(w, h, l))
      norm.getNormalMatrix(transform)
      rgb.setHex(tint)
      const a = shape.attributes
      if (draw === main || draw === head) volume.include(shape, transform)
      skinChart(stock, shape, dim, first, shade + (draw === head ? 2 : 0))
      for (let i = 0; i < a.position.count; i++) {
        loose.fromBufferAttribute(a.position, i).applyMatrix4(transform).toArray(points, points.length)
        loose.fromBufferAttribute(a.normal, i).applyNormalMatrix(norm).toArray(normals, normals.length)
        rgb.toArray(colors, colors.length)
      }
      if (shape.index) for (const j of shape.index.array) index.push(first + j)
      else for (let j = 0; j < a.position.count; j++) index.push(first + j)
    }
    draw(put)
    const g = new T.BufferGeometry()
    g.setIndex(index)
    for (const [key, buf] of [
      ['position', points],
      ['normal', normals],
      ['color', colors],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(buf, 3))
    g.setAttribute('chart', new T.Float32BufferAttribute(stock, 4))
    g.computeBoundingSphere()
    return g
  }
  const axis = Math.PI / 2
  function main(p, distant = false) {
    p(oct, scale, 0, -0.017, 0, 0.61, 0.42, 0.61)
    p(bevel, pale, 0, -0.34, 0, 0.516, 0.27, 0.516, Math.PI)
    p(drum, ink, 0, -0.515, 0, 0.32, 0.12, 0.32)
    p(drum, steel, 0, 0.2, 0, 0.54, 0.08, 0.54)
    p(drum, brass, 0, -0.194, 0, 0.632, 0.045, 0.632)
    for (const sign of [-1, 1]) {
      p(box, steel, 0.53 * sign, -0.11, 0, 0.65, 0.106, 0.11)
      p(box, ink, 0.65 * sign, -0.105, 0, 0.397, 0.076, 0.777)
      p(box, steel, 0, -0.072, 0.283 * sign, 0.28, 0.225, 0.202)
      p(box, pale, 0, -0.08, 0.38 * sign, 0.204, 0.157, 0.071)
      if (distant) continue
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const z = side * (0.063 + 0.049 * i)
          p(box, i === 0 ? brass : 0x476078, 0.652 * sign, -0.106, z, 0.377, 0.087, 0.043)
          p(box, 0x1c3549, 0.652 * sign, -0.106, z, 0.35, 0.09, 0.032)
        }
        for (const off of [-1, 1])
          p(box, steel, (0.649 + 0.194 * off) * sign, -0.104, side * 0.2, 0.014, 0.087, 0.385)
        p(box, ink, 0.35 * sign, -0.104, side * 0.182, 0.172, 0.075, 0.083, 0, -side * sign * 0.48)
        p(box, brass, 0.221 * sign, -0.362, 0.073 * side, 0.032, 0.194, 0.036, 0, 0, -sign * 0.17)
        p(box, pale, 0.22 * sign, 0.016, 0.22 * side, 0.164, 0.28, 0.082, 0, side * sign * 0.785)
        p(box, steel, 0.244 * sign, 0.003, 0.244 * side, 0.122, 0.218, 0.066, 0, side * sign * 0.785)
        p(box, brass, 0.252 * sign, 0.046, 0.252 * side, 0.119, 0.044, 0.063, 0, side * sign * 0.785)
      }
      p(box, pale, 0.654 * sign, -0.095, 0, 0.451, 0.123, 0.062)
      p(box, orange, 0.582 * sign, -0.094, 0, 0.043, 0.126, 0.067)
      p(drum, ink, 0.399 * sign, -0.1, 0, 0.19, 0.081, 0.19, 0, 0, axis)
      p(box, scale, 0, -0.06, 0.419 * sign, 0.161, 0.079, 0.012)
      p(box, ink, 0.316 * sign, 0.004, 0, 0.085, 0.19, 0.262)
      for (let i = 0; i < 4; i++) p(box, pale, 0.354 * sign, 0.061 - i * 0.042, 0, 0.023, 0.018, 0.208)
      p(drum, steel, 0.09 * sign, -0.613, 0, 0.043, 0.138, 0.043)
      p(drum, pale, 0.09 * sign, -0.718, 0, 0.011, 0.092, 0.011)
    }
    if (distant) return
    // Inspection catwalk around the turntable. Paired feed pipes run
    // into the octagonal body. Each radiator has its own service rail.
    for (let n = 0; n < 24; n++) {
      const a = (n * Math.PI) / 12,
        si = Math.sin(a),
        co = Math.cos(a)
      const radial = (t, r, y, w, h, d) => p(box, t, r * si, y, r * co, w, h, d, 0, a)
      radial(scale, 0.283, 0.185, 0.071, 0.016, 0.042)
      radial(detail, 0.297, 0.187, 0.033, 0.021, 0.009)
      radial(ink, 0.245, 0.225, 0.051, 0.081, 0.056)
      radial(n % 4 === 0 ? brass : steel, 0.251, 0.224, 0.04, 0.069, 0.054)
      radial(steel, 0.219, 0.279, 0.023, 0.049, 0.023)
      radial(scale, 0.224, -0.39, 0.033, 0.122, 0.03)
      radial(pale, 0.223, -0.408, 0.014, 0.111, 0.043)
      radial(ink, 0.155, -0.521, 0.024, 0.064, 0.02)
    }
    for (const [y, r] of [
      [-0.371, 0.234],
      [-0.437, 0.231],
      [-0.472, 0.209],
      [-0.498, 0.176],
      [-0.562, 0.175],
      [0.206, 0.263],
      [0.282, 0.215],
    ]) {
      p(drum, y < -0.45 ? scale : steel, 0, y, 0, r * 2, 0.009, r * 2)
    }
    p(drum, scale, 0, -0.6, 0, 0.091, 0.092, 0.091)
    p(drum, brass, 0, -0.664, 0, 0.072, 0.018, 0.072)
    for (const sign of [-1, 1]) {
      p(casing, scale, 0, -0.076, 0.416 * sign, 0.18, 0.123, 0.045)
      p(box, ink, 0, -0.061, 0.439 * sign, 0.15, 0.068, 0.008)
      p(box, detail, 0, -0.041, 0.448 * sign, 0.178, 0.008, 0.023)
      for (let k = -5; k <= 5; k++) p(box, steel, k * 0.013, -0.114, 0.443 * sign, 0.006, 0.033, 0.008)
      for (const side of [-1, 1]) {
        for (const z of [0.066, 0.145]) {
          p(drum, ink, 0.187 * sign, 0.013, z * side, 0.023, 0.319, 0.023)
          p(drum, detail, 0.18 * sign, -0.253, z * side, 0.019, 0.225, 0.019, 0, 0, -sign * 0.084)
        }
        p(box, ink, 0.651 * sign, -0.11, side * 0.382, 0.397, 0.105, 0.022)
        p(box, steel, 0.651 * sign, -0.109, side * 0.395, 0.384, 0.086, 0.015)
        p(box, detail, 0.716 * sign, -0.11, 0.401 * side, 0.185, 0.046, 0.014)
        p(box, brass, 0.481 * sign, -0.109, 0.401 * side, 0.036, 0.093, 0.023)
        for (let i = 0; i < 7; i++) {
          const z = side * (0.063 + 0.049 * i)
          p(box, ink, 0.656 * sign, -0.052, z, 0.371, 0.01, 0.029)
          p(box, 0x527081, 0.656 * sign, -0.048, z, 0.356, 0.006, 0.012)
          p(box, scale, 0.848 * sign, -0.107, z, 0.018, 0.104, 0.032)
          p(box, detail, 0.84 * sign, -0.054, z, 0.033, 0.01, 0.026)
        }
        for (const x of [0.52, 0.73, 0.784])
          p(box, 0x788c99, x * sign, -0.11, side * 0.213, 0.007, 0.13, 0.307)
        for (const x of [0.501, 0.712, 0.811]) {
          p(box, ink, x * sign, -0.095, 0, 0.042, 0.133, 0.069)
          p(box, steel, x * sign, -0.097, 0, 0.021, 0.141, 0.071)
        }
        p(drum, scale, 0.394 * sign, -0.105, side * 0.088, 0.022, 0.243, 0.022, 0, 0, axis)
        p(drum, brass, 0.394 * sign, -0.084, side * 0.121, 0.012, 0.251, 0.012, 0, 0, axis)
      }
    }
    p(drum, ink, 0, 0.154, 0, 0.632, 0.037, 0.632)
    p(drum, brass, 0, 0.25, 0, 0.484, 0.019, 0.484)
    p(drum, ink, 0, 0.285, 0, 0.416, 0.068, 0.416)
    p(drum, steel, 0, -0.228, 0, 0.564, 0.029, 0.564)
    p(drum, ink, 0, -0.442, 0, 0.48, 0.025, 0.48)
    p(drum, brass, 0, -0.55, 0, 0.341, 0.023, 0.341)
    p(drum, ink, 0, -0.689, 0, 0.036, 0.25, 0.036)
    p(drum, pale, 0, -0.831, 0, 0.012, 0.145, 0.012)
  }
  // A folded trunk with actual chamfers. The caps and bevels stay in
  // the same rigid batch as the chassis, including the rotating rack.
  const contour = new T.Shape()
  for (const [i, [x, y]] of [
    [-0.39, -0.479],
    [0.39, -0.479],
    [0.479, -0.39],
    [0.479, 0.39],
    [0.39, 0.479],
    [-0.39, 0.479],
    [-0.479, 0.39],
    [-0.479, -0.39],
  ].entries())
    contour[i ? 'lineTo' : 'moveTo'](x, y)
  contour.closePath()
  const casing = new T.ExtrudeGeometry(contour, {
    depth: 0.951,
    bevelEnabled: true,
    bevelThickness: 0.0245,
    bevelSize: 0.021,
    bevelSegments: 1,
  }).translate(0, 0, -0.4755)
  const lip = new T.LatheGeometry(
    [
      [0.497, -0.5],
      [0.5, 0.31],
      [0.463, 0.5],
      [0.392, 0.5],
      [0.373, 0.317],
      [0.373, -0.5],
    ].map((v) => new T.Vector2(...v)),
    20,
  )
  const detail = 0xabb6be,
    oxide = 0xac5529
  function head(p) {
    // Upper race, crosshead, encoder and slotted tracking aerial.
    p(drum, pale, 0, 0.329, 0, 0.36, 0.105, 0.36)
    p(drum, ink, 0, 0.348, 0, 0.377, 0.051, 0.377)
    p(drum, brass, 0, 0.328, 0, 0.379, 0.008, 0.379)
    p(drum, steel, 0, 0.363, 0, 0.383, 0.013, 0.383)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      p(box, steel, 0.187 * Math.sin(a), 0.349, 0.187 * Math.cos(a), 0.017, 0.049, 0.01, 0, a)
    }
    p(casing, ink, 0, 0.382, 0, 0.566, 0.135, 0.216)
    p(casing, steel, 0, 0.417, -0.019, 0.218, 0.156, 0.245)
    p(casing, brass, 0, 0.476, -0.035, 0.146, 0.091, 0.152)
    p(drum, ink, 0, 0.493, -0.03, 0.128, 0.061, 0.128)
    p(drum, scale, 0, 0.55, -0.03, 0.055, 0.087, 0.055)
    p(drum, detail, 0, 0.552, -0.03, 0.067, 0.027, 0.067)
    p(casing, ink, 0, 0.62, -0.037, 0.259, 0.104, 0.036, -0.25)
    for (const s of [-1, 1]) {
      p(box, steel, 0, 0.62 + s * 0.045, -0.037 - s * 0.011, 0.289, 0.014, 0.059, -0.25)
      p(box, detail, s * 0.119, 0.62, -0.037, 0.024, 0.108, 0.048, -0.25)
      p(box, scale, s * 0.042, 0.552, -0.029, 0.014, 0.135, 0.022, 0, 0, -s * 0.86)
      p(box, ink, s * 0.079, 0.456, 0.094, 0.021, 0.126, 0.028, -0.32)
      p(box, steel, s * 0.079, 0.477, 0.136, 0.031, 0.137, 0.024, -0.03)
    }
    for (let k = -7; k <= 7; k++) {
      p(box, scale, k * 0.015, 0.617, -0.059, 0.005, 0.079, 0.018, -0.25)
      p(box, steel, k * 0.012, 0.414, 0.11, 0.009, 0.053, 0.019, -0.21)
    }
    p(casing, ink, 0, 0.52, 0.13, 0.15, 0.053, 0.08)
    p(casing, 0x1e4859, 0, 0.521, 0.173, 0.112, 0.027, 0.013)
    // Build in the cassette frame. Keep the ribs, blast lips, access
    // doors and cable guards aligned even as the upper bearing turns.
    const rake = -0.24,
      c = Math.cos(rake),
      s = Math.sin(rake)
    for (const side of [-1, 1]) {
      const x = side * 0.299
      const cell = (shape, tint, u, y, z, w, h, d, a = 0, damp = 1) =>
        p(shape, tint, x + u, 0.466 + c * y - s * z, s * y + c * z, w, h, d, rake + a, 0, 0, damp)
      cell(casing, scale, 0, 0, -0.02, 0.294, 0.245, 0.388)
      cell(casing, pale, 0, 0.014, -0.029, 0.307, 0.236, 0.37)
      cell(casing, ink, 0, 0.018, 0.153, 0.289, 0.237, 0.051)
      cell(casing, steel, 0, 0.008, -0.21, 0.285, 0.226, 0.034)
      cell(casing, ink, 0, 0.01, -0.232, 0.251, 0.189, 0.011)
      for (let i = -5; i <= 5; i++) {
        cell(box, 0x394956, 0, 0.01 + i * 0.014, -0.241, 0.23, 0.007, 0.017, 0.18)
      }
      for (const z of [-0.157, 0.072, 0.134]) {
        cell(casing, ink, 0, 0.01, z, 0.319, 0.25, 0.037)
        cell(casing, z < 0 ? oxide : steel, 0, 0.01, z, 0.322, 0.252, 0.022)
        cell(casing, z < 0 ? brass : detail, 0, 0.01, z + 0.011, 0.324, 0.253, 0.007)
        for (const u of [-1, 1]) {
          cell(box, ink, u * 0.102, 0.139, z, 0.031, 0.016, 0.049)
          cell(box, detail, u * 0.102, 0.147, z, 0.019, 0.009, 0.037)
        }
      }
      for (const u of [-1, 1]) {
        cell(box, steel, 0.135 * u, 0.128, -0.035, 0.017, 0.022, 0.371)
        cell(box, scale, 0.135 * u, -0.105, -0.035, 0.018, 0.036, 0.371)
        for (const v of [-0.072, 0.094]) {
          cell(box, scale, u * 0.158, v, -0.03, 0.018, 0.026, 0.379)
          cell(box, detail, u * 0.165, v, -0.057, 0.009, 0.019, 0.275)
        }
        for (let k = 0; k < 5; k++) {
          cell(box, scale, 0.157 * u, -0.052 + 0.016 * k, -0.073, 0.022, 0.011, 0.104)
        }
      }
      cell(box, ink, 0, 0.137, -0.037, 0.154, 0.023, 0.243)
      cell(box, scale, 0, 0.147, -0.054, 0.16, 0.013, 0.168)
      for (let i = -4; i <= 4; i++) cell(box, detail, 0, 0.158, -0.056 + i * 0.015, 0.139, 0.011, 0.006)
      for (let i = -1; i <= 1; i++)
        for (const j of [-1, 1]) {
          // The barrel is hollow all the way to the recessed shutter.
          // Interior shells darken with depth even in unshadowed previews.
          const u = i * 0.084,
            y = 0.014 + 0.051 * j
          cell(lip, ink, u, y, 0.206, 0.082, 0.067, 0.082, axis, 0.58)
          cell(lip, steel, u, y, 0.222, 0.084, 0.033, 0.084, axis, 0.71)
          cell(lip, scale, u, y, 0.245, 0.078, 0.024, 0.078, axis)
          cell(lip, j < 0 ? 0xb86a34 : detail, u, y, 0.252, 0.079, 0.008, 0.079, axis)
          cell(drum, 0x080c12, u, y, 0.183, 0.062, 0.007, 0.062, axis, 0.36)
          cell(drum, 0x88512b, u, y, 0.189, 0.046, 0.014, 0.046, axis, 0.52)
          cell(drum, 0x3c3835, u, y, 0.197, 0.039, 0.009, 0.039, axis, 0.65)
          for (const dir of [-1, 1]) {
            cell(box, steel, u + dir * 0.031, y + 0.031, 0.201, 0.009, 0.011, 0.048)
            cell(box, steel, u + dir * 0.031, y - 0.031, 0.201, 0.009, 0.011, 0.048)
          }
        }
      p(drum, ink, side * 0.46, 0.455, 0, 0.132, 0.063, 0.132, 0, 0, axis)
      p(drum, steel, side * 0.493, 0.455, 0, 0.113, 0.02, 0.113, 0, 0, axis)
      p(drum, brass, side * 0.5, 0.455, 0, 0.088, 0.017, 0.088, 0, 0, axis)
      p(drum, ink, side * 0.51, 0.455, 0, 0.067, 0.013, 0.067, 0, 0, axis)
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI * 0.2
        p(
          box,
          detail,
          side * 0.503,
          0.455 + 0.047 * Math.cos(a),
          0.047 * Math.sin(a),
          0.009,
          0.012,
          0.007,
          a,
        )
      }
    }
  }
  const hull = batch(main),
    rack = batch(head),
    low = batch((p) => {
      main(p, true)
      p(box, pale, 0, 0.406, 0, 0.781, 0.244, 0.399)
    })
  const glass = batch((p) => {
    for (const side of [-1, 1]) {
      for (const i of [-1, 0, 1]) p(box, 0x8eeaff, i * 0.043, -0.059, 0.445 * side, 0.031, 0.013, 0.008)
      p(lamp, 0x7fd6ff, side * 0.892, -0.09, 0, 0.029, 0.029, 0.029)
    }
    p(lamp, 0xff883b, 0, -0.91, 0, 0.019, 0.021, 0.019)
  })
  const strip = batch((p) => {
    p(box, 0xffffff, 0, 0.618, -0.015, 0.205, 0.009, 0.024, -0.25)
    for (const side of [-1, 1]) p(box, 0xffffff, 0.472 * side, 0.532, -0.01, 0.007, 0.009, 0.152, -0.24)
  })
  for (const g of [box, drum, bevel, oct, lamp, lip, casing]) g.dispose()
  const colors = Object.fromEntries(
    Object.entries({ armed: 0xff6929, standby: 0x5affdb, building: 0xffc763, offline: 0x424d59 }).map(
      ([k, color]) => [k, new T.MeshBasicMaterial({ color })],
    ),
  )
  return { hull, rack, glass, strip, low, lit, colors, volume: volume.finish() }
}

export function picketModel(e, scale) {
  const t = (tooling ||= cast())
  const root = new T.Group(),
    lod = new T.LOD()
  const { metal, bearing } = picketPaint(t.volume)
  const hull = new T.Mesh(t.hull, metal),
    rack = new T.Mesh(t.rack, metal)
  const lamp = new T.Mesh(t.strip, t.colors.standby)
  rack.add(lamp)
  hull.add(rack, new T.Mesh(t.glass, t.lit))
  lod.addLevel(hull, 0)
  lod.addLevel(new T.Mesh(t.low, metal), scale * 70, 0.07)
  root.add(lod)
  root.rotation.z = -0.18
  root.rotation.x = 0.16
  let active = false
  root.userData.cast = e.variant
  root.userData.loaded = Promise.all([metal.userData.ready, metal.userData.occlusion])
  let closed = false
  root.userData.release = () => {
    if (closed) return
    closed = true
    metal.dispose()
  }
  root.userData.read = (a, reduced) => {
    active = !reduced && a.machinery === 'armed'
    lamp.material = t.colors[a.machinery] || t.colors.offline
    rack.visible = a.machinery !== 'building'
    bearing.z = Number(rack.visible)
  }
  root.userData.animate = (time) => {
    if (active && hull.visible) {
      rack.rotation.y = time * 0.32
      bearing.x = Math.cos(rack.rotation.y)
      bearing.y = Math.sin(rack.rotation.y)
    }
  }
  root.userData.read(e, false)
  return root
}
