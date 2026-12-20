import * as T from 'three'
import { jitter } from './crust.js'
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
  const leaf = new T.Object3D(),
    light = new T.Color()
  function grow(items) {
    const n = Math.min(items.length / 6, cap)
    for (let j = 0; j < n; j++) {
      const i = j * 6
      leaf.position.fromArray(items, i)
      leaf.rotation.y = items[i + 3]
      const mult = items[i + 4]
      leaf.scale.set(mult * 1.23, mult * 0.83, mult * 1.31)
      leaf.updateMatrix()
      mesh.setMatrixAt(j, leaf.matrix)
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
