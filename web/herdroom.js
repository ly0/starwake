// Lift a wildlife camera over a passing neighbour. A grazing head,
// the two racks and the tips of a moving tail have different heights.
// Form one box per joint in bind space, shared by all ages and LODs.
import * as T from 'three'

function jointBoxes(model) {
  const { position, skinIndex, skinWeight } = model.geometry.attributes
  const boxes = model.joints.map(() => new T.Box3())
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    for (let k = 4 * i; k < 4 * i + 4; k++)
      if (skinWeight.array[k]) boxes[skinIndex.array[k]].expandByPoint(p)
  }
  const parts = []
  boxes.forEach((box, index) => {
    if (box.isEmpty()) return
    const center = box.getCenter(new T.Vector3())
    const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
    parts.push({ index, center, half })
  })
  return parts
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
  const m = new T.Matrix4()
  const displacement = new T.Vector3()
  function above(node, mesh, parts, eye, radius) {
    node.updateMatrixWorld(true)
    const { bones, boneInverses } = mesh.skeleton
    bounds.fill(-Infinity)
    for (const { index, center, half } of parts) {
      // With attached skinning, the mesh transform cancels the inverse
      // bind transform. The current bones already carry juvenile scale.
      m.multiplyMatrices(bones[index].matrixWorld, boneInverses[index]).multiply(mesh.bindMatrix)
      displacement.copy(center).applyMatrix4(m).sub(eye)
      const e = m.elements
      for (let i = 0; i < planes.length; i++) {
        const [x, z] = planes[i]
        const support =
          x * displacement.x +
          displacement.y +
          z * displacement.z +
          Math.abs(x * e[0] + e[1] + z * e[2]) * half.x +
          Math.abs(x * e[4] + e[5] + z * e[6]) * half.y +
          Math.abs(x * e[8] + e[9] + z * e[10]) * half.z
        bounds[i] = Math.max(bounds[i], support)
      }
    }
    // Skin weights sum to one. A plane clearing every contributing
    // box also clears the blended vertices and their triangles.
    let lift = Infinity
    for (let i = 0; i < planes.length; i++) lift = Math.min(lift, bounds[i] + radius * planes[i][2])
    return lift
  }
  return (camera, subject) => {
    const edge = Math.tan((Math.PI * camera.fov) / 360) / camera.zoom
    const radius = camera.near * Math.hypot(1, edge, edge * camera.aspect) + 0.12
    let lift = -Infinity
    for (const [id, { node, mesh }] of units) {
      if (id === subject || !node.visible) continue
      const parts = shapes.get(mesh.geometry.attributes.position)
      if (!parts) continue
      lift = Math.max(lift, above(node, mesh, parts, camera.position, radius))
    }
    // Join the unchanged orbit to the clearance floor with a quadratic
    // that stays above both curves and has matching slopes at both ends.
    const fade = 0.85
    if (lift > -fade) camera.position.y += lift >= fade ? lift : (lift + fade) ** 2 / (4 * fade)
  }
}
