// Lift a wildlife camera over a passing neighbour. A grazing head,
// the two racks and the tips of a moving tail have different heights.
// Form one box per joint in bind space, shared by all ages and LODs.
import * as T from 'three'

function jointBoxes(model) {
  const { position, skinIndex, skinWeight } = model.geometry.attributes
  const boxes = model.joints.map(() => new T.Box3())
  // The packed weights total 255. A tiny influence at the far end
  // of a shoulder should not grow a whole leg box by that distance.
  const cut = 30
  const fringe = model.joints.map(() => new T.Box3())
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    for (let k = 4 * i; k < 4 * i + 4; k++) {
      const w = skinWeight.array[k]
      if (w) (w >= cut ? boxes : fringe)[skinIndex.array[k]].expandByPoint(p)
    }
  }
  boxes.forEach((box, i) => {
    if (box.isEmpty()) box.copy(fringe[i])
  })
  // Project each weakly influenced point back onto the corresponding
  // box. Keep a bound on the summed, weighted lengths of the offsets.
  let error = 0
  for (let i = 0; i < position.count; i++) {
    let offset = 0
    p.fromBufferAttribute(position, i)
    for (let k = 4 * i; k < 4 * i + 4; k++) {
      const w = skinWeight.array[k]
      if (w && w < cut) offset += w * boxes[skinIndex.array[k]].distanceToPoint(p)
    }
    error = Math.max(error, offset / 255)
  }
  const parts = []
  boxes.forEach((box, index) => {
    if (box.isEmpty()) return
    const center = box.getCenter(new T.Vector3())
    const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
    parts.push({ index, center, half })
  })
  return { parts, error }
}

// Each plane has a vertical coefficient of one. Its signed value
// measures the rise needed at the eye without changing its bearing.
const slope = 1.28
const planes = [[0, 0, 1]]
for (let i = 0; i < 8; i++) {
  const a = (Math.PI * i) / 4
  planes.push([slope * Math.sin(a), slope * Math.cos(a), Math.hypot(1, slope)])
}

export function herdRoom(models, units) {
  const shapes = new Map()
  for (const kind of [3, 4]) {
    const model = models[kind]
    if (model) shapes.set(model.geometry.attributes.position, jointBoxes(model))
  }
  const bounds = new Float64Array(planes.length)
  const stretch = new Float64Array(planes.length)
  const m = new T.Matrix4()
  const displacement = new T.Vector3()
  function above(node, mesh, { parts, error }, eye, radius) {
    node.updateMatrixWorld(true)
    const { bones, boneInverses } = mesh.skeleton
    bounds.fill(-Infinity)
    stretch.fill(0)
    for (const { index, center, half } of parts) {
      // With attached skinning, the mesh transform cancels the inverse
      // bind transform. The current bones already carry juvenile scale.
      m.multiplyMatrices(bones[index].matrixWorld, boneInverses[index]).multiply(mesh.bindMatrix)
      displacement.copy(center).applyMatrix4(m).sub(eye)
      const e = m.elements
      for (let i = 0; i < planes.length; i++) {
        const [x, z] = planes[i]
        const dx = x * e[0] + e[1] + z * e[2]
        const dy = x * e[4] + e[5] + z * e[6]
        const dz = x * e[8] + e[9] + z * e[10]
        stretch[i] = Math.max(stretch[i], dx * dx + dy * dy + dz * dz)
        const support =
          x * displacement.x +
          displacement.y +
          z * displacement.z +
          Math.abs(dx) * half.x +
          Math.abs(dy) * half.y +
          Math.abs(dz) * half.z
        bounds[i] = Math.max(bounds[i], support)
      }
    }
    // The projected skin lies inside the convex hull of the boxes.
    // A bind-space offset d contributes at most |M^T n| |d| along n.
    // The largest factor across joints covers scaling as well as rotation.
    let lift = Infinity
    for (let i = 0; i < planes.length; i++)
      lift = Math.min(lift, bounds[i] + error * Math.sqrt(stretch[i]) + radius * planes[i][2])
    return lift
  }
  return (camera, subject) => {
    const edge = Math.tan((Math.PI * camera.fov) / 360) / camera.zoom
    const radius = camera.near * Math.hypot(1, edge, edge * camera.aspect) + 0.12
    let lift = -Infinity
    for (const [id, { node, mesh }] of units) {
      if (id === subject || !node.visible) continue
      const shape = shapes.get(mesh.geometry.attributes.position)
      if (!shape) continue
      lift = Math.max(lift, above(node, mesh, shape, camera.position, radius))
    }
    // Join the unchanged orbit to the clearance floor with a quadratic
    // that stays above both curves and has matching slopes at both ends.
    const fade = 0.85
    if (lift > -fade) camera.position.y += lift >= fade ? lift : (lift + fade) ** 2 / (4 * fade)
  }
}
