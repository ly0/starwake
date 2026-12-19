import { hullAxes } from './hullaxes.js'
import { convex } from './quayprofile.js'

// Input is projection * view * hull-root world matrix. The baked
// outlines use units of 10^-7 of the same mesh as the camera.
export function silhouette(model, m, w, h, pad = 4, boundsOnly = false) {
  const data = hullAxes[model]
  if (!data) return null
  const samples = boundsOnly ? null : []
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (let i = 0; i < data.length; i += 3) {
    const a = data[i] * 1e-7,
      b = data[i + 1] * 1e-7,
      c = data[i + 2] * 1e-7
    const z = m[3] * a + m[7] * b + m[11] * c + m[15]
    if (z < 1e-5) continue
    const x = 0.5 * w * (1 + (m[0] * a + m[4] * b + m[8] * c + m[12]) / z)
    const y = 0.5 * h * (1 - (m[1] * a + m[5] * b + m[9] * c + m[13]) / z)
    if (!Number.isFinite(x + y)) continue
    samples?.push({ x, y })
    left = Math.min(x, left)
    right = Math.max(x, right)
    top = Math.min(y, top)
    bottom = Math.max(y, bottom)
  }
  if (right + pad < 0 || bottom + pad < 0 || left - pad > w || top - pad > h) return null
  if (boundsOnly) return { left: left - pad, right: right + pad, top: top - pad, bottom: bottom + pad }
  if (samples.length < 3) return null
  const border = convex(samples)
  const corners = []
  for (const { x, y } of border) {
    corners.push(
      { x: x - pad, y: y - pad },
      { x: x + pad, y: y - pad },
      { x: x + pad, y: y + pad },
      { x: x - pad, y: y + pad },
    )
  }
  return convex(corners)
}
export function reserveHulls(ctx, rect, hulls) {
  for (const contour of hulls || []) {
    if (!contour || contour.length < 3) continue
    // Clip each silhouette separately. Overlapping holes in one even/odd
    // path would put the intersection back into the paintable region.
    ctx.beginPath()
    ctx.rect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
    for (const [i, p] of contour.entries()) {
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.clip('evenodd')
  }
}
