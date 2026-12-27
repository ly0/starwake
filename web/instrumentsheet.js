// Keep all tick marks, UVs and touch coordinates in the original logical
// units. The two cockpits have different aspect ratios but share this pen.
import * as T from 'three'
export function instrumentSheet(rows) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = rows
  const ctx = canvas.getContext('2d', { alpha: false })
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  let dense = false,
    smallSince
  function refocus(height, fov, zoom, saver, t) {
    const focal = (height * 0.5 * zoom) / Math.tan((fov * Math.PI) / 360)
    // A normal glance at a dial should not reallocate on both ends of
    // the movement. Use different thresholds and delay the reduction.
    if (dense && focal < 565) {
      if (smallSince === undefined || t < smallSince) smallSince = t
    } else smallSince = undefined
    const wanted = !saver && (dense ? smallSince === undefined || t - smallSince < 1 : focal >= 748)
    if (wanted === dense) return false
    const scale = wanted ? 2 : 1
    // WebGL textures have immutable storage. Release the old dimensions
    // before the new paint, keeping the material and bindings intact.
    atlas.dispose()
    canvas.width = 1024 * scale
    canvas.height = rows * scale
    ctx.scale(scale, scale)
    dense = wanted
    return true
  }
  return { ctx, atlas, refocus }
}
