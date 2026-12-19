// Rigid geometry only. Excludes particle sprites and animated exhaust.
import { Vector3 } from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import assert from 'node:assert/strict'

export function support(s, key, precision = 1e7) {
  const arc = new Vector3(),
    points = new Map()
  s.updateMatrixWorld()
  s.traverse((obj) => {
    if (!obj.isMesh || obj.material.transparent || obj.material.uniforms?.jetColor) return
    const p = obj.geometry.attributes.position
    for (let j = 0; j < p.count; j++) {
      arc.fromBufferAttribute(p, j).applyMatrix4(obj.matrixWorld)
      const code = [arc.x, arc.y, arc.z].map((n) => Math.round(n * precision)).join('/')
      if (!points.has(code)) points.set(code, arc.clone())
    }
  })
  const all = [...points.values()]
  const hull = new ConvexHull().setFromPoints(all)
  const verts = new Set()
  for (const face of hull.faces) {
    let e = face.edge
    do {
      verts.add(e.head().point)
      e = e.next
    } while (e !== face.edge)
  }
  const coords = Array.from(verts, (p) => p.toArray().map((n) => Math.round(precision * n)))
  const q = coords.map((a) => new Vector3(...a).multiplyScalar(1 / precision))
  let err = 0
  for (let r = 0; r < 197; r++) {
    const d = new Vector3(
      Math.cos(r * 2.39996),
      Math.sin(r * 2.39996),
      Math.tan((r - 98) * 0.01596),
    ).normalize()
    const max = (src) => {
      let far = -Infinity
      for (const p of src) far = Math.max(far, d.dot(p))
      return far
    }
    err = Math.max(err, Math.abs(max(all) - max(q)))
  }
  assert.ok(err < 2 / precision, key + ' support error ' + err)
  console.log(key, all.length, q.length, 'worst', err)
  return coords.flat()
}
