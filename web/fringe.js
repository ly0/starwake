import * as T from 'three'
import { basis, jitter, unitPoint, tau, smooth } from './crust.js'
import { localPoint, meshFloor } from './terrainkit.js'

// Roots use globally addressed cells, so a patch crossing cannot change
// an individual tuft. The ornamental blades fit below skid clearance.
function service(x, z) {
  const d = Math.hypot(x, z)
  if (d < 51) return true
  if (d > 111) return false
  for (const [a, b, u, v] of [
    [-29, -33, -75, -38],
    [-27, 36, -68, 47],
    [32, -27, 74, -42],
    [27, 35, 83, 29],
    [0, -44, 0, -91],
  ]) {
    const p = u - a,
      q = v - b
    const s = Math.max(0, Math.min(1, ((x - a) * p + (z - b) * q) / (p * p + q * q)))
    if (Math.hypot(x - a - s * p, z - b - s * q) < 4.25) return true
  }
  return false
}
function rushes(seed) {
  let k = seed
  const points = [],
    colors = []
  function vertex(x, y, z, v) {
    points.push(x, y, z)
    colors.push(v * 0.81, v, v * 0.69)
  }
  for (let j = 0; j < 12; j++) {
    const a = j * 2.39996,
      b = 0.83 * jitter(++k)
    const x = Math.sin(a) * b,
      z = Math.cos(a) * b
    const h = 0.54 + 0.43 * jitter(++k)
    const w = h * 0.127 + 0.014
    const dx = Math.cos(a) * w,
      dz = -Math.sin(a) * w
    vertex(x - dx, -0.056, z - dz, 0.13)
    vertex(x + dx, -0.056, z + dz, 0.26)
    vertex(x + h * 0.43 * Math.sin(a), h, z + h * 0.43 * Math.cos(a), 1.4 + 0.35 * jitter(++k))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}
export function groundCover(c) {
  const g = rushes(c.seed),
    m = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  const wind = { value: 0 }
  m.onBeforeCompile = (s) => {
    s.uniforms.breeze = wind
    s.vertexShader =
      'uniform float breeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       float lean=sin(breeze*.75+instanceMatrix[3].x*.203+instanceMatrix[3].z*.09);
       transformed.x+=max(0.,position.y)*lean*.14;
    `,
      )
  }
  const cap = 13180,
    mesh = new T.InstancedMesh(g, m, cap)
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.receiveShadow = true
  const leaf = new T.Object3D(),
    light = new T.Color()
  function grow(at, nearPatch, grid) {
    const radius = c.R,
      frame = basis(at),
      r = 80,
      inc = 1.16
    const q = c.chart.sites.map((v) => localPoint(frame, radius, v.at, v.h))
    const zone = q.find((p) => Math.hypot(p[0], p[2]) < 245)
    const rows = Math.ceil((Math.PI * radius) / inc),
      step = Math.PI / rows
    const row = Math.floor((at[0] + Math.PI * 0.5) / step)
    const half = Math.ceil(r / inc) + 1
    let index = 0
    for (let i = Math.max(0, row - half); i <= Math.min(rows - 1, row + half); i++) {
      const count = Math.max(1, Math.round((tau * radius * Math.sin((i + 0.5) * step)) / inc))
      const dw = tau / count,
        col = Math.floor((at[1] + Math.PI) / dw)
      const extent = Math.abs(at[0]) + (2 * r) / radius > Math.PI * 0.5 ? count : half * 2
      for (let j = 0; j < Math.min(extent * 2 + 1, count); j++) {
        const k = (((col - extent + j) % count) + count) % count
        const id = c.seed + Math.imul(i, 0x5d9b9cf3) + Math.imul(k, 0x63d83595)
        if (jitter(id) < -0.23) continue
        const p = [
          (i + 0.5 + jitter(id + 1) * 0.49) * step - Math.PI * 0.5,
          (k + 0.5 + jitter(id + 2) * 0.49) * dw - Math.PI,
        ]
        const [x, , z] = localPoint(frame, radius, p)
        const d = Math.hypot(x, z)
        if (d > r) continue
        if (zone && service(x - zone[0], z - zone[2])) continue
        const h = meshFloor(grid, nearPatch, radius, x, c.at(p), z)
        if (h < 4 || h > 721 || index >= cap) continue
        const mult = (0.5 + 0.36 * jitter(id + 8)) * (1 - smooth((d - 55) / 25))
        leaf.position.set(x, h, z)
        leaf.rotation.y = 3.14 * jitter(id + 31)
        leaf.scale.set(mult * 1.23, mult * 0.83, mult * 1.31)
        leaf.updateMatrix()
        mesh.setMatrixAt(index, leaf.matrix)
        const pale = 0.28 + 0.13 * jitter(id + 9)
        light.setRGB(pale * 0.74, pale, 0.092 + 0.076 * jitter(id + 11))
        mesh.setColorAt(index, light)
        index++
      }
    }
    mesh.count = index
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return {
    mesh,
    grow,
    tick(t) {
      wind.value = t
    },
    dispose() {
      mesh.dispose()
      g.dispose()
      m.dispose()
    },
  }
}
