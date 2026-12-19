// The workshop spins about local Y after applying roll and pitch.
// A point traces a horizontal circle of radius r at a fixed height h.
// In a perspective view the limiting point is generally *not* at 90°.
// For each edge the clipping inequality is affine in the eye distance.
// Maximising A cos(t) + B sin(t) exactly avoids a breathing camera.
export const workshopAxis = [-0.59, 0.09, 1]
export const workshopRoll = 0.072
const s = workshopAxis[1] / Math.hypot(...workshopAxis)
const c = Math.sqrt(1 - s * s)
const cosRoll = Math.cos(workshopRoll)
const sinRoll = Math.sin(workshopRoll)

export function orbitDistance(parts, projection, pitch, inset = 0.065) {
  const m = projection.elements
  const extent = 1 - inset
  const side = m[0] / (extent - Math.abs(m[8]))
  const top = m[5] / (extent + m[9])
  const bottom = m[5] / (extent - m[9])
  const sideR = Math.hypot(side, c)
  const topR = Math.abs(c - top * s)
  const bottomR = Math.abs(c + bottom * s)
  const topH = s + top * c
  const bottomH = s - bottom * c
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  let distance = 0
  // calibrate() gives each rigid layer a uniform scale. Shader meshes
  // represent transparent lens effects, not structural extremities.
  for (const part of parts) {
    if (!part.isMesh || part.material.isShaderMaterial) continue
    const pos = part.geometry.attributes.position
    let required = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const x1 = cosRoll * x - sinRoll * y
      const y1 = sinRoll * x + cosRoll * y
      const h = cp * y1 - sp * z
      const z1 = sp * y1 + cp * z
      const r = Math.sqrt(x1 * x1 + z1 * z1)
      required = Math.max(required, sideR * r + s * h, topR * r + topH * h, bottomR * r + bottomH * h)
    }
    distance = Math.max(distance, required * part.scale.x)
  }
  return distance
}

// Re-evaluate only after switching assemblies, changing the vertical
// viewpoint or resizing the viewport. A slow spin changes none of these.
export function orbitFramer() {
  let lastRig, lastProjection, lastPitch, distance
  return (rig, camera, pitch) => {
    if (!rig?.userData.rigidLength) return 0
    if (rig !== lastRig || pitch !== lastPitch || !camera.projectionMatrix.equals(lastProjection)) {
      lastRig = rig
      lastPitch = pitch
      lastProjection = camera.projectionMatrix.clone()
      distance = orbitDistance(rig.children, lastProjection, pitch)
    }
    return distance
  }
}
