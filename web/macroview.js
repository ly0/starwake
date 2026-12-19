// Long lens for the simulated exterior. All intersections use the assembled,
// installed mesh in km. Neither the glowing throat nor the point sprites are
// metal. They cannot return a range through an otherwise empty aperture.
import * as T from 'three'
const V = (...a) => new T.Vector3(...a)
const forward = V(0, 0, -1)
const cross = { x: 0, y: 0.08 }
const align = (a, b) => new T.Quaternion().setFromUnitVectors(a, b)
const tangent = (fov) => Math.tan((fov * Math.PI) / 360)

function solids(model) {
  const meshes = []
  model.updateWorldMatrix(true, true)
  model.traverseVisible((o) => {
    if (o.isMesh && o.material.visible && !o.material.transparent && o.material.depthWrite)
      meshes.push(o)
  })
  return meshes
}

function beam(cam, meshes, ndc) {
  const ray = new T.Raycaster()
  ray.setFromCamera(ndc, cam)
  ray.near = cam.near
  ray.far = cam.far
  return ray.intersectObjects(meshes, false)[0]
}

// Choose a real visible deck for keyboard/touch entry. Prefer a broad
// inhabited wall near the centre of the frame, or a section of the rim.
// A final raycast still tests the lamps and structures in front of it.
function aimAtYard(cam, model, meshes) {
  const centre = V().setFromMatrixPosition(model.matrixWorld).project(cam)
  let target,
    cost = Infinity
  const pt = V(),
    normal = V(),
    best = V()
  for (const mesh of meshes) {
    const { position, normal: n, uv } = mesh.geometry.attributes
    if (!n || !uv) continue
    const eye = mesh.worldToLocal(cam.position.clone())
    const matrix = new T.Matrix4()
      .multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      .multiply(mesh.matrixWorld)
    const step = Math.max(1, Math.floor(position.count / 13000)) * 4
    for (let i = 0; i < position.count; i += step) {
      pt.fromBufferAttribute(position, i)
        .add(normal.fromBufferAttribute(position, i + 1))
        .add(normal.fromBufferAttribute(position, i + 2))
        .multiplyScalar(1 / 3)
      const cos = normal.fromBufferAttribute(n, i).dot(best.copy(eye).sub(pt).normalize())
      if (cos < 0.15) continue
      pt.applyMatrix4(matrix)
      if (Math.abs(pt.x) > 1 || Math.abs(pt.y) > 1 || Math.abs(pt.z) > 1) continue
      const d2 = ((pt.x - centre.x) * cam.aspect + 0.064) ** 2 + (pt.y - centre.y - 0.028) ** 2
      const score = d2 + 0.016 * (1 - cos) + (uv.getX(i) >= 0 ? 0 : 0.013)
      if (score >= cost) continue
      cost = score
      target = pt.clone()
    }
  }
  return target && beam(cam, meshes, target)
}

export function acquire(cam, model, ndc, previous) {
  const meshes = solids(model)
  const hit = ndc?.auto ? aimAtYard(cam, model, meshes) : beam(cam, meshes, ndc)
  if (!hit) return null
  const direction = hit.point
    .clone()
    .sub(cam.position)
    .normalize()
    .applyQuaternion(cam.quaternion.clone().invert())
  return {
    eye: cam.position.clone(),
    aim: cam.quaternion.clone().multiply(align(forward, direction)),
    power: previous?.power ?? 8,
    tan: 0,
    revision: (previous?.revision ?? 0) + 1,
  }
}
export function steer(close, x, y) {
  close.aim
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(y * close.tan, x * close.tan, 0, 'YXZ')))
    .normalize()
  close.revision++
}

export function magnify(cam, close) {
  const tan = (close.tan = tangent(cam.fov) / close.power)
  const reticle = V(0, cross.y * tan, -1).normalize()
  cam.position.copy(close.eye)
  cam.quaternion.copy(close.aim).multiply(align(reticle, forward))
  cam.fov = (360 / Math.PI) * Math.atan(tan)
}

export function measureDeck(cam, model, height) {
  const hit = beam(cam, solids(model), cross)
  const field = { fov: cam.fov, at: (1 - cross.y) / 2 }
  if (!hit) return field
  const point = hit.point
  const depth = -point.clone().applyMatrix4(cam.matrixWorldInverse).z
  // A scale in the plane perpendicular to the optical axis through this hit.
  // It should not be used to infer length on a foreshortened hull face.
  const metresPerPixel = (2000 * depth * tangent(cam.fov)) / height
  const span = 88 * metresPerPixel
  const unit = 10 ** Math.floor(Math.log10(span))
  const width = unit * (span / unit >= 5 ? 5 : span / unit >= 2 ? 2 : 1)
  return {
    ...field,
    point,
    range: hit.distance,
    beacon: point.length(),
    depth,
    width,
    pixels: width / metresPerPixel,
  }
}
