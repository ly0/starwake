// A cutter illuminates the first face it can see from its own aperture.
// Use the drawn triangles including the crystal clusters, never the
// decorative gravel, a bounding sphere or a screen-space depth guess.
import * as T from 'three'

function chunks(core) {
  const result = []
  const point = new T.Vector3()
  const transform = new T.Matrix4()
  // The displaced icosphere is indexed in strips on each of the original
  // twenty faces. Keep each strip short. A prism is one compact strip.
  for (const body of [core, ...core.children]) {
    if (!body.isMesh) continue
    const source = body.geometry.attributes.position
    const index = body.geometry.index.array
    const copies = body.isInstancedMesh ? body.count : 1
    const size = body.isInstancedMesh ? index.length : 32 * 3
    for (let n = 0; n < copies; n++) {
      let xyz = source.array
      if (body.isInstancedMesh) {
        body.getMatrixAt(n, transform)
        xyz = new Float32Array(source.count * 3)
        for (let j = 0; j < source.count; j++) {
          point
            .fromBufferAttribute(source, j)
            .applyMatrix4(transform)
            .toArray(xyz, j * 3)
        }
      }
      for (let start = 0; start < index.length; start += size) {
        const bound = new T.Box3()
        const end = Math.min(index.length, start + size)
        for (let j = start; j < end; j++) bound.expandByPoint(point.fromArray(xyz, 3 * index[j]))
        result.push({ bound, xyz, index, start, end, crystal: body !== core })
      }
    }
  }
  return result
}

export function contactPoint() {
  return {
    point: new T.Vector3(),
    normal: new T.Vector3(),
    local: new T.Vector3(),
    crystal: false,
  }
}

// Static in core space. The same index also works when a cached rock is
// reused on another grid. Build lazily so flying by a belt costs nothing.
export function oreFace(core) {
  const inverse = new T.Matrix4(),
    ray = new T.Ray(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    p = new T.Vector3()
  let regions
  function strike(from, through, hit) {
    if (!regions) regions = chunks(core)
    core.updateWorldMatrix(true, false)
    inverse.copy(core.matrixWorld).invert()
    ray.origin.copy(from).applyMatrix4(inverse)
    ray.direction.copy(through).applyMatrix4(inverse).sub(ray.origin).normalize()
    if (!ray.direction.lengthSq()) return false
    let nearest = Infinity
    for (const { bound, xyz, index, start, end, crystal } of regions) {
      if (!ray.intersectsBox(bound)) continue
      for (let j = start; j < end; j += 3) {
        a.fromArray(xyz, index[j] * 3)
        b.fromArray(xyz, index[j + 1] * 3)
        c.fromArray(xyz, index[j + 2] * 3)
        if (!ray.intersectTriangle(a, b, c, true, p)) continue
        const d = ray.origin.distanceToSquared(p)
        if (d >= nearest) continue
        nearest = d
        hit.local.copy(p)
        hit.crystal = crystal
        T.Triangle.getNormal(a, b, c, hit.normal)
      }
    }
    if (nearest === Infinity) return false
    hit.point.copy(hit.local).applyMatrix4(core.matrixWorld)
    // Rigid rotation and uniform scale from asteroid to world space.
    hit.normal.transformDirection(core.matrixWorld)
    return true
  }
  return { strike }
}
