// Match the prime meridian and the pole used by the planet material.
// Only solid production worlds have a survey grid. Gas giants retain
// their ring plane, and the separate orbital defence diagram is schematic.
const half = Math.PI / 2, tau = Math.PI * 2
export const surfaceTurn = key => (key * 0.2147188) % 1
export const axialTilt = key => 0.4 * Math.cos(key)

// Invert the material's longitude, latitude and axial rotation. Catalogue
// coordinates are east/depth/up, while the shader uses east/up/depth.
export function surveyFrame(system, way, point, spin = 0, pitch = 0) {
  const key = system * 73 + way * 51
  const tilt = axialTilt(key)
  const a = Math.cos(tilt), b = Math.sin(tilt)
  const axis = (x, y, z) => [x * a + y * b, z, y * a - x * b]
  const vector = ([u, v], dx = 0, dy = 0) => {
    const lon = (u / 10000 - surfaceTurn(key)) * tau + dx
    const lat = Math.max(-half, Math.min(half, (5000 - v) * Math.PI / 10000 + dy))
    const s = Math.sin(lon), c = Math.cos(lon)
    const p = Math.sin(lat), q = Math.cos(lat)
    return {
      right: axis(c, 0, s),
      down: axis(s * p, -q, -c * p),
      toward: axis(s * q, p, -c * q),
    }
  }
  const frame = vector(point, -spin, pitch)
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  function project(cell, x, y, radius) {
    const n = vector(cell).toward
    if (dot(frame.toward, n) < 0) return
    return [x + radius * dot(frame.right, n), y + radius * dot(frame.down, n)]
  }
  return { frame, project }
}
