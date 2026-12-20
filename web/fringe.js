import * as T from 'three'
import { jitter } from './crust.js'
import { gridBasis } from './heightfield.js'

// Align every instance with its own vertical. A chart change may rotate
// the renderer's axes, but never the plant or its wind phase in the world.
export function plantingFrame(radius) {
  const up = new T.Vector3(),
    north = new T.Vector3(),
    east = new T.Vector3(),
    south = new T.Vector3()
  const matrix = new T.Matrix4()
  function orient(at) {
    const axes = gridBasis(at)
    north.set(axes.e[1], axes.u[1], -axes.n[1])
  }
  function place(x, y, z, yaw, w, h, depth = w) {
    up.set(x, radius + y, z).normalize()
    east.crossVectors(north, up)
    if (east.lengthSq() < 1e-20) east.set(1, 0, 0)
    east.normalize()
    south.crossVectors(east, up)
    const u = Math.cos(yaw),
      v = Math.sin(yaw)
    return matrix.set(
      (east.x * u - south.x * v) * w,
      up.x * h,
      (east.x * v + south.x * u) * depth,
      x,
      (east.y * u - south.y * v) * w,
      up.y * h,
      (east.y * v + south.y * u) * depth,
      y,
      (east.z * u - south.z * v) * w,
      up.z * h,
      (east.z * v + south.z * u) * depth,
      z,
      0,
      0,
      0,
      1,
    )
  }
  return { orient, place }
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
       float lean=sin(breeze*.75+length(instanceMatrix[1].xyz)*37.47);
       transformed.x+=max(0.,position.y)*lean*.14;
       vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
       transformed*=1.-smoothstep(48.,79.,length(base.xz));
       transformed*=1.-smoothstep(81.,126.,abs(base.y));
    `,
      )
  }
  const cap = 31360,
    mesh = new T.InstancedMesh(g, m, cap)
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.receiveShadow = true
  const leaf = plantingFrame(c.R),
    light = new T.Color()
  function grow(items, at) {
    leaf.orient(at)
    const n = Math.min(items.length / 6, cap)
    for (let j = 0; j < n; j++) {
      const i = j * 6
      const mult = items[i + 4]
      mesh.setMatrixAt(
        j,
        leaf.place(items[i], items[i + 1], items[i + 2], items[i + 3], mult * 1.23, mult * 0.83, mult * 1.31),
      )
      const pale = 0.28 + 0.13 * items[i + 5]
      light.setRGB(pale * 0.74, pale, 0.092 + 0.076 * items[i + 5])
      mesh.setColorAt(j, light)
    }
    mesh.count = n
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
