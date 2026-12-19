import * as T from 'three'

// The normal follow camera can be several hundred metres from the ship.
// Constrain the boom, independently of flight, while crossing a structure.
// A blocked sightline swings around the ship at the existing zoom. No
// station surfaces are hidden and neither the aim point nor the FOV changes.
const batches = new WeakMap()
const indices = (g, i) => (g.index ? g.index.getX(i) : i)
const vertex = new T.Vector3()
function cluster(g) {
  if (batches.has(g)) return batches.get(g)
  const p = g.attributes.position
  const blocks = []
  // Each fabrication step emits adjacent plates in contiguous groups.
  // Cache local bounds on the shared geometry, never its world position.
  const n = (g.index || p).count
  for (let i = 0; i < n; i += 48) {
    const last = Math.min(i + 48, n)
    const box = new T.Box3()
    for (let j = i; j < last; j++) box.expandByPoint(vertex.fromBufferAttribute(p, indices(g, j)))
    blocks.push({ box, i, last })
  }
  const bins = []
  for (let i = 0; i < blocks.length; i += 12) {
    const box = new T.Box3()
    const children = blocks.slice(i, i + 12)
    for (const b of children) box.union(b.box)
    bins.push({ box, children })
  }
  batches.set(g, bins)
  return bins
}
const localSites = new WeakMap()
function plating(body) {
  if (localSites.has(body)) return localSites.get(body)
  const panels = []
  body.traverse((o) => {
    if (o.isMesh && o.material?.isMeshStandardMaterial)
      panels.push({ obj: o, groups: cluster(o.geometry), inverse: new T.Matrix4() })
  })
  localSites.set(body, panels)
  return panels
}
const facet = new T.Triangle(),
  near = new T.Vector3(),
  end = new T.Vector3(),
  hit = new T.Vector3()
const probe = new T.Box3()
const aim = new T.Ray(),
  delta = new T.Vector3(),
  testBox = new T.Box3()
function grazes(v, w, span, r2) {
  if (aim.distanceSqToSegment(v, w, hit) >= r2) return false
  return hit.distanceToSquared(aim.origin) <= span * span
}
function triangleInWay(span, r2) {
  const { a, b, c } = facet
  // Both faces matter. The eye may be inside the structure.
  if (aim.intersectTriangle(a, b, c, false, hit) && hit.distanceToSquared(aim.origin) <= span * span)
    return true
  if (facet.closestPointToPoint(end, hit).distanceToSquared(end) < r2) return true
  // For a finite segment, the remaining closest pair is on an edge or
  // the starting cap. The caller bounds the radius by that initial gap.
  return grazes(a, b, span, r2) || grazes(b, c, span, r2) || grazes(c, a, span, r2)
}

const localOrigin = new T.Vector3(),
  localAxis = new T.Vector3()
function obstruction(panels, pivot, axis, range, radius, normal) {
  let required = -2
  for (const { obj, groups, inverse } of panels) {
    const g = obj.geometry,
      p = g.attributes.position
    const k = 1 / obj.matrixWorld.getMaxScaleOnAxis()
    localOrigin.copy(pivot).applyMatrix4(inverse)
    localAxis.copy(axis).transformDirection(inverse)
    const span = range * k,
      margin = radius * k,
      span2 = (span + margin) ** 2
    aim.set(localOrigin, localAxis)
    aim.at(span, end)
    testBox.setFromCenterAndSize(localOrigin, delta.setScalar(0)).expandByPoint(end).expandByScalar(margin)
    for (const bin of groups) {
      if (!testBox.intersectsBox(bin.box)) continue
      for (const { box, i, last } of bin.children) {
        if (!testBox.intersectsBox(box) || !aim.intersectsBox(probe.copy(box).expandByScalar(margin)))
          continue
        for (let j = i; j < last; j += 3) {
          facet.a.fromBufferAttribute(p, indices(g, j))
          facet.b.fromBufferAttribute(p, indices(g, j + 1))
          facet.c.fromBufferAttribute(p, indices(g, j + 2))
          facet.closestPointToPoint(localOrigin, near)
          delta.subVectors(localOrigin, near)
          const d2 = delta.lengthSq()
          if (d2 > span2 || d2 < 1e-16) continue
          const d = Math.sqrt(d2)
          delta.multiplyScalar(1 / d)
          // Plane supporting this triangle at the point closest to the
          // hull. For a blocked boom it gives a safe arc of the sphere.
          const low = (Math.min(margin, d * 0.9) - d) / span
          const pen = low - delta.dot(localAxis)
          if (pen <= 1e-6 || pen <= required) continue
          if (!triangleInWay(span, Math.min(margin * margin, 0.81 * d2))) continue
          if (!normal) return true
          required = pen
          normal.copy(delta).transformDirection(obj.matrixWorld)
          normal.bound = low
        }
      }
    }
  }
  return required > 0
}

export function followBoom() {
  const desired = new T.Vector3(),
    axis = new T.Vector3(),
    last = new T.Vector3()
  const normal = new T.Vector3(),
    tangent = new T.Vector3(),
    orient = new T.Quaternion()
  const anchor = new T.Vector3(),
    outward = new T.Vector3(),
    test = new T.Vector3()
  let subject
  function reset() {
    subject = null
  }
  function frame(cam, pivot, body, length, dt, immediate = false) {
    const range = desired.subVectors(cam.position, pivot).length()
    if (
      !body ||
      range < 0.001 ||
      range > Math.max(2.6, length * 6) ||
      // The root is at the model's physical centre, well below a
      // station's dock. Cull by the installed site's own outer scale.
      pivot.distanceToSquared(body.position) > (range + Math.max(4, body.scale.x * 1.02 + 0.4)) ** 2
    ) {
      reset()
      return
    }
    body.updateWorldMatrix(true, true)
    const panels = plating(body.userData.solid || body)
    for (const panel of panels) panel.inverse.copy(panel.obj.matrixWorld).invert()
    const radius = Math.min(0.41 * length, 0.19 * range)
    desired.multiplyScalar(1 / range)
    axis.copy(desired)
    const returning = subject === body && !immediate && anchor.distanceToSquared(pivot) < 1
    if (returning) {
      // Ease out instead of switching back to the pilot's original pose
      // the moment a single sliver of the model comes into view.
      orient.setFromUnitVectors(last, desired)
      orient.slerp(identity, Math.exp(-dt * 4.4))
      axis.copy(last).applyQuaternion(orient)
    }
    let clipped = false,
      solved = false
    for (let i = 0; i < 6; i++) {
      if (!obstruction(panels, pivot, axis, range, radius, normal)) {
        solved = true
        break
      }
      if (!clipped) outward.copy(normal)
      clipped = true
      // Project to the clearance boundary itself. Extra angular padding
      // produces a visible sawtooth as the spring returns to this plane.
      const z = normal.bound + 1e-6
      tangent.copy(axis).addScaledVector(normal, -normal.dot(axis))
      if (tangent.lengthSq() < 1e-7) {
        if (returning) tangent.copy(last)
        else tangent.set(0, 1, 0)
        tangent.addScaledVector(normal, -normal.dot(tangent))
        if (tangent.lengthSq() < 1e-7) tangent.set(1, 0, 0).addScaledVector(normal, -normal.x)
      }
      axis
        .copy(tangent.normalize())
        .multiplyScalar(Math.sqrt(1 - z * z))
        .addScaledVector(normal, z)
    }
    if (!solved) {
      // Two neighbouring spars can disagree about the closest arc. Keep
      // the previous clear angle if possible. In a recess, prioritise
      // seeing the centre of the ship over seeing the entire exhaust.
      retry: for (const width of [radius, radius * 0.18, 0.00005]) {
        for (let j = returning ? -2 : -1; j < 16; j++) {
          if (j === -2) test.copy(last)
          else if (j === -1) test.copy(axis)
          else if (j === 0) test.copy(outward)
          else if (j === 1) test.copy(desired).negate()
          else {
            const z = (j - 1.5) / 7 - 1
            const h = Math.sqrt(1 - z * z),
              a = j * 2.39996323
            test.set(h * Math.cos(a), z, h * Math.sin(a))
          }
          if (!obstruction(panels, pivot, test, range, width)) {
            axis.copy(test)
            break retry
          }
        }
      }
    }
    if (!clipped && axis.distanceToSquared(desired) < 1e-6) {
      reset()
      return
    }
    subject = body
    anchor.copy(pivot)
    last.copy(axis)
    cam.position.copy(pivot).addScaledVector(axis, range)
    cam.lookAt(pivot)
    return clipped ? 'clearance' : 'return'
  }
  return { frame, reset }
}
const identity = new T.Quaternion()
