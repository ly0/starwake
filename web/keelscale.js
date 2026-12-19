// Fleet and Courier share a ten-unit length convention in flight. The
// physical length is the foremost to aftmost rigid vertex, including
// lights and antennae. Preserve the artist's origin and aspect ratio.
export function calibrate(parts) {
  let aft = Infinity,
    fore = -Infinity
  for (const part of parts.children) {
    if (!part.isMesh || part.material.isShaderMaterial) continue
    const geo = part.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    aft = Math.min(aft, geo.boundingBox.min.x)
    fore = Math.max(fore, geo.boundingBox.max.x)
  }
  if (!(fore > aft)) return
  const factor = 10 / (fore - aft)
  for (const p of parts.children) p.scale.setScalar(factor)
  parts.userData.rigidLength = fore - aft
  return factor
}
