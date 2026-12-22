// Simplify one continuous, painted hide in bind space. The two distance
// meshes use a subset of the same vertices to keep the joints in sync.
import { MeshoptSimplifier as reducer } from 'three/addons/libs/meshopt_simplifier.module.js'
import { readFileSync } from 'node:fs'
const { vertices, indices, sizes } = JSON.parse(readFileSync(0))
await reducer.ready
const points = new Float32Array(vertices)
const full = new Uint32Array(indices)
function verify(a) {
  const n = points.length / 3
  const edges = new Set()
  let faults = 0
  for (let j = 0; j < a.length; j += 3)
    for (let k = 0; k < 3; k++) {
      const u = a[j + k],
        v = a[j + ((k + 1) % 3)]
      if (u === v || edges.has(n * u + v)) faults++
      edges.add(n * u + v)
    }
  console.error('Pelt', a.length / 3, faults)
  return faults === 0
}
verify(full)
const levels = sizes.map((triangles) => {
  if (full.length <= 3 * triangles) return indices
  for (const flags of [['RegularizeLight'], ['Regularize'], []]) {
    for (const extra of [0, 74, 234, 640, 1120, 1688]) {
      const [tris] = reducer.simplify(full, points, 3, (triangles + extra) * 3, 1, flags)
      if (verify(tris)) return Array.from(tris)
    }
  }
  throw new Error('open simplification')
})
process.stdout.write(JSON.stringify(levels))
