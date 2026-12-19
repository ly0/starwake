import { shadowFor } from './hullshadow.js'
// A gate's projected lower edge is the part most likely to merge with
// the pilot's silhouette. Solve for a clear strip above the hull. All
// distances below are camera distances in km. Nothing is moved in space.
function vertical({ points, delta, yaw, pitch, range, w, h, cx, cy, fov }, shadow) {
  const [x, y, z] = delta
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  const small = w / h < 1.15
  const f = h / (2 * Math.tan((fov * Math.PI) / 360))
  const left = f / (cx - w * 0.068),
    right = f / (w * (small ? 0.94 : 0.773) - cx)
  const top = cy - h * (small ? 0.112 : 0.115)
  const a = Math.atan2(top, f)
  const sinTop = Math.sin(a)
  const shape = []
  for (const [east, south, up] of points) {
    const v = y + up,
      horizontal = (x + east) * s - (z + south) * c
    if (horizontal <= 0) return null
    const col = (x + east) * c + (z + south) * s
    shape.push({
      v,
      z: horizontal,
      r: Math.hypot(v, horizontal),
      phi: Math.atan2(v, horizontal),
      side: Math.max(-left * col, right * col, 0.08),
    })
  }
  // For the edge at screen displacement f*tan(a), pitched coordinates
  // satisfy R sin(pitch + phi - a) = dolly sin(a). Solve the two edges
  // at every support point before trying a more distant viewpoint.
  const air = small ? 0.023 : 0.024
  const fit = (d) => {
    let lo = pitch,
      hi = 1.21
    for (const pt of shape)
      hi = Math.min(hi, a + Math.asin(Math.min(1, (d * sinTop) / pt.r)) - pt.phi)
    if (lo > hi) return null
    for (let count = 0; count < 6; count++) {
      const b = Math.atan(shadow(lo, d, 0, 1) + (h * air) / f),
        sinB = Math.sin(b)
      const prev = lo
      for (const pt of shape) {
        lo = Math.max(lo, b + Math.asin(Math.min(1, (d * sinB) / pt.r)) - pt.phi)
        if (lo > hi) return null
      }
      if (lo - prev < 0.0001) break
    }
    const sv = Math.sin(lo),
      cv = Math.cos(lo)
    for (const pt of shape) if (pt.z * cv - pt.v * sv + d < pt.side) return null
    return { pitch: lo, range: d }
  }
  const same = fit(range)
  if (same) return same
  let lower = range,
    upper = range + 4.5
  let best = fit(upper)
  if (!best) return null
  for (let j = 0; j < 10; j++) {
    const d = (lower + upper) / 2,
      trial = fit(d)
    if (trial) {
      best = trial
      upper = d
    } else lower = d
  }
  return best
}

// A tall inter-region gantry can fill the vertical space over the pilot.
// On wide displays also try composing the two subjects side by side.
// A separating screen-space plane keeps the entire convex gate envelope
// off the hull silhouette for every allowed idle heading.
const edges = [0.32, 0.64, 0.94, 1.21, Math.PI * 0.5].map((t) => [Math.cos(t), Math.sin(t)])
function lateral(box, current, shadow) {
  const { points, delta, yaw, range, w, h, cx, cy, fov } = box
  if (w / h < 0.79 || current?.range < 1.25 * range) return current
  const focal = 0.5 / Math.tan((fov * Math.PI) / 360)
  const [x, y, z] = delta
  const top = focal / (cy / h - 0.105),
    bottom = focal / (0.821 - cy / h)
  const small = w / h < 1.15
  let best = current,
    penalty = current ? current.range / range : 8
  const projected = new Float64Array(points.length * 3)
  for (const side of [1, -1]) {
    const low = (0.121 * w - cx) / h,
      high = ((small ? 0.917 : 0.76) * w - cx) / h
    const minShift = side > 0 ? -0.225 : 0,
      maxShift = side < 0 ? 0.194 : 0
    const left = focal / (maxShift - low),
      right = focal / (high - minShift)
    for (const turn of [0.205, 0.25, 0.285, 0.325, 0.36, 0.397, 0.435, 0.47, 0.518, 0.567, 0.62]) {
      const az = yaw - side * turn,
        c = Math.cos(az),
        s = Math.sin(az)
      for (const pitch of [0.28, 0.24, 0.205, 0.166, 0.125, 0.08, 0.032]) {
        const sv = Math.sin(pitch),
          cv = Math.cos(pitch)
        let d = range
        let k = 0
        for (let i = 0; i < points.length; i++) {
          const p = points[i]
          const east = x + p[0],
            up = y + p[2],
            south = z + p[1]
          const col = east * c + south * s,
            depth = east * s - south * c
          const row = up * cv + depth * sv
          const front = depth * cv - up * sv
          d = Math.max(
            d,
            Math.max(col * right, -col * left, row * top, -row * bottom, 0.08) - front,
          )
          projected[k++] = col * side
          projected[k++] = row
          projected[k++] = front
        }
        if (d / range >= penalty) continue
        for (const growth of [1, 1.15, 1.35, 1.68, 2.12]) {
          const dolly = d * growth
          if (dolly / range >= penalty) break
          // Compute the interval of permissible horizontal principal point
          // offsets for both objects in the same image. Every transformed
          // vertex adds one lower and one upper bound.
          const safe = focal * shadow(pitch, dolly, 1, 0) + 0.006
          let lo = Math.max(minShift, (0.071 * w - cx) / h + safe),
            hi = Math.min(maxShift, high - safe)
          for (let i = 0; lo <= hi && i < projected.length; i += 3) {
            const x = (side * focal * projected[i]) / (projected[i + 2] + dolly)
            lo = Math.max(lo, low - x - 1e-9)
            hi = Math.min(hi, high - x + 1e-9)
          }
          if (lo > hi) continue
          const slide = Math.max(lo, Math.min(hi, 0))
          let gap = -1
          for (const [sn, up] of edges) {
            const pilot = focal * shadow(pitch, dolly, sn, up) + 0.018
            let margin = 1
            for (let i = 0; i < projected.length; i += 3) {
              const dist =
                (focal * (sn * projected[i] + up * projected[i + 1])) / (projected[i + 2] + dolly) -
                pilot
              margin = Math.min(dist, margin)
              if (margin < 0) break
            }
            gap = Math.max(gap, margin)
          }
          if (gap < 0) continue
          const score =
            dolly / range +
            0.6 * Math.abs(slide) +
            0.5 * Math.abs(turn - 0.327) +
            0.68 * Math.abs(pitch - 0.2) +
            0.024 * (side < 0) +
            0.35 * Math.max(0, 0.036 - gap)
          if (score < penalty) {
            best = { range: dolly, pitch, yaw: az, slide }
            penalty = score
          }
          break
        }
      }
    }
  }
  return best
}
export function entryLens(box) {
  const scale = box.w / box.h < 1.15 ? Math.max(1, (0.88 * box.h) / box.w) : 1
  const shadow = shadowFor(box.hull ?? 0, (box.ratio * 0.164) / scale)
  const upright = vertical(box, shadow)
  return lateral(box, upright, shadow)
}
