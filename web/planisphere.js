// The charts all use the great circle and true north. The polar azimuthal
// inset deliberately keeps the same metres per pixel in both directions.
import {
  basis,
  unitPoint,
  dot3,
  polar,
  headingDelta,
  saturate,
  smooth,
  tau,
  offsetPoint,
  rangeBearing,
} from './geodesy.js'
const { PI, abs, max, min, sqrt, atan2, round, floor, cos, sin } = Math
export function projection(mode, w, h, center, radius, scale = 1) {
  const { e, n, u } = basis(center)
  const radiusPX = min(w, h) * 0.424 * scale
  const axis = min(w * 0.468, h * 0.884) * scale
  const metres = 9400 / (min(w, h) * scale)
  const mid = [w * 0.5, h * 0.5]
  const limit = mode === 'flat' ? max(0, (PI / 2) * (1 - h / axis)) : 0
  const latitude = max(-limit, min(limit, center[0]))
  function xyz(x, y) {
    const l = (x - mid[0]) / radiusPX,
      b = (mid[1] - y) / radiusPX
    const gap = 1 - l * l - b * b
    if (gap < 0) return
    const r = sqrt(gap)
    return [e[0] * l + n[0] * b + u[0] * r, e[1] * l + n[1] * b + u[1] * r, e[2] * l + n[2] * b + u[2] * r, r]
  }
  function pick(x, y) {
    if (mode === 'globe') {
      const a = xyz(x, y)
      return a && polar(a)
    }
    if (mode === 'flat') {
      const lat = latitude + ((mid[1] - y) * PI) / axis,
        lon = ((x - mid[0]) * PI) / axis
      if (abs(lat) > PI / 2 || abs(lon) > PI) return
      return [lat, headingDelta(lon, -center[1])]
    }
    return offsetPoint(center, (x - mid[0]) * metres, (mid[1] - y) * metres, radius)
  }
  function place(at) {
    if (!at) return
    if (mode === 'globe') {
      const p = unitPoint(at)
      if (dot3(p, u) < 0) return
      return [mid[0] + radiusPX * dot3(p, e), mid[1] - radiusPX * dot3(p, n)]
    }
    if (mode === 'flat')
      return [
        mid[0] + (axis * headingDelta(at[1], center[1])) / PI,
        mid[1] - ((at[0] - latitude) * axis) / PI,
      ]
    const d = rangeBearing(center, at, radius)
    return [mid[0] + (sin(d.az) * d.range) / metres, mid[1] - (cos(d.az) * d.range) / metres]
  }
  return {
    mode,
    point: mode === 'flat' ? [latitude, center[1]] : center,
    latitude,
    limit,
    zoom: scale,
    radius,
    width: w,
    height: h,
    radiusPX,
    axis,
    metres,
    xyz,
    place,
    pick,
  }
}

// Paint from the same atlas uploaded to the 3D air shader. Re-project only
// on a camera change. Route, heading and transponders are separate overlays.
export function mapGlobe(chart, map, dim) {
  const { width, height, point, mode, zoom } = dim
  const out = new Uint8ClampedArray(width * height * 4)
  const globe = projection(mode, width, height, point, chart.radius, zoom)
  const sun = unitPoint(chart.sun)
  const { xs, ys, pixels } = map
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let p,
        v,
        cosine = 1
      if (mode === 'globe') {
        v = globe.xyz(x + 0.5, y + 0.5)
        if (!v) continue
        cosine = v[3]
        p = polar(v)
      } else {
        p = globe.pick(x + 0.5, y + 0.5)
        if (!p) continue
        v = unitPoint(p)
      }
      const k = (y * width + x) * 4
      const xx = min(xs - 1, max(0, floor(xs * (p[1] / tau + 0.5)))),
        yy = min(ys - 1, max(0, floor(ys * (0.5 - p[0] / PI))))
      const j = (yy * xs + xx) * 4
      const night = dot3(v, sun)
      const limb = (1 - cosine) ** 3
      const light = (0.51 + 0.49 * saturate(0.43 + night * 1.86)) * (0.81 + 0.26 * cosine)
      const glow = limb * (0.52 + 0.37 * night)
      out[k] = pixels[j] * light + 80 * glow
      out[k + 1] = pixels[j + 1] * light + 178 * glow
      out[k + 2] = pixels[j + 2] * light + 222 * glow + 6
      out[k + 3] = 255
    }
  return out
}
export function mapLocal(crust, dim) {
  const { width, height, point, zoom } = dim
  const { e, n, u } = basis(point)
  const metres = dim.step || projection('local', width, height, point, crust.R, zoom).metres
  const out = new Uint8ClampedArray(width * height * 4)
  // A one-cell apron keeps slope lighting identical on either side of
  // the cached rectangle. Brightness uses the central surface normal.
  const stride = width + 2,
    depth = new Float32Array(stride * (height + 2))
  const water = crust.channels ? new Float32Array(depth.length) : null,
    hit = { water: 0 }
  const contour = [5, 10, 20, 40, 100, 200, 400].find((s) => s >= metres * 1.55) || 800
  for (let y = 0; y < height + 2; y++) {
    const dy = (height * 0.5 - y + 0.5) * metres
    for (let x = 0; x < width + 2; x++) {
      // Direct exponential map, without a round trip through geographic
      // angles for every height sample. This also works at either pole.
      const dx = (x - 0.5 - width * 0.5) * metres
      const t = sqrt(dx * dx + dy * dy) / crust.R
      const a = crust.R * cos(t),
        b = t ? sin(t) / t : 1
      depth[y * stride + x] = crust.height(
        a * u[0] + b * (e[0] * dx + n[0] * dy),
        a * u[1] + b * (e[1] * dx + n[1] * dy),
        a * u[2] + b * (e[2] * dx + n[2] * dy),
        0,
        hit,
      )
      if (water) water[y * stride + x] = hit.water
    }
  }
  const hot = crust.terrain === 2
  const sea = hot ? [89, 33, 25] : [7, 36, 60]
  const low = crust.terrain === 3 ? [99, 143, 166] : crust.liquid && !hot ? [49, 101, 94] : [89, 87, 81]
  const ridge = hot ? [171, 114, 91] : [142, 158, 158]
  function ink(here, level, delta) {
    if (delta > level || delta < 0.02) return 0
    const d = abs(level * round(here / level) - here)
    return (1 - smooth(d / (delta * 0.96))) * (1 - smooth((delta / level - 0.26) / 0.67))
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4,
        j = (y + 1) * stride + x + 1
      const h = depth[j]
      const dx = (depth[j + 1] - depth[j - 1]) * 0.5
      const dy = (depth[j + stride] - depth[j - stride]) * 0.5
      const delta = sqrt(dx * dx + dy * dy)
      const submerged = (water ? water[j] : 0) - h
      if (crust.liquid && submerged > 0) {
        const shelf = smooth(1 - submerged / 172)
        const edge = 0.65 * (1 - smooth(submerged / max(1, 1.31 * delta)))
        out[k] = sea[0] + shelf * (hot ? 62 : 10) + 42 * edge
        out[k + 1] = sea[1] + shelf * (hot ? 28 : 43) + 84 * edge
        out[k + 2] = sea[2] + shelf * (hot ? 11 : 37) + 76 * edge
      } else {
        // Fade sub-pixel contours on cliffs. A major line remains legible
        // after the closer contours can no longer be resolved at this zoom.
        const sun = (0.72 * metres + 0.52 * dx + 0.48 * dy) / sqrt(metres * metres + delta * delta)
        const tint = smooth(0.18 + h / 1350)
        const shadow =
          (0.66 + 0.51 * sun) * (1 - max(0.245 * ink(h, contour, delta), 0.38 * ink(h, 5 * contour, delta)))
        const ice = hot ? 0 : smooth((h - 1080) / 680) * 34
        for (let i = 0; i < 3; i++) out[k + i] = (low[i] + tint * (ridge[i] - low[i]) + ice) * shadow
      }
      out[k + 3] = 255
    }
  return out
}
