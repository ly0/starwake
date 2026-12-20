// The charts all use the great circle and true north. The polar azimuthal
// inset deliberately keeps the same metres per pixel in both directions.
import {
  basis,
  unitPoint,
  dot3,
  polar,
  headingDelta,
  saturate,
  tau,
  offsetPoint,
  rangeBearing,
} from './crust.js'
const { PI, abs, max, min, sqrt, atan2, round, floor, cos, sin } = Math
export function projection(mode, w, h, center, radius, scale = 1) {
  const { e, n, u } = basis(center)
  const radiusPX = min(w, h) * 0.424 * scale
  const axis = min(w * 0.468, h * 0.884) * scale
  const metres = 9400 / (min(w, h) * scale)
  const mid = [w * 0.5, h * 0.5]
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
      const lat = ((mid[1] - y) * PI) / axis,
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
      return [mid[0] + (axis * headingDelta(at[1], center[1])) / PI, mid[1] - (at[0] * axis) / PI]
    const d = rangeBearing(center, at, radius)
    return [mid[0] + (sin(d.az) * d.range) / metres, mid[1] - (cos(d.az) * d.range) / metres]
  }
  return { width: w, height: h, radiusPX, axis, metres, xyz, place, pick }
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
  const p = projection('local', width, height, point, crust.R, zoom)
  const out = new Uint8ClampedArray(width * height * 4)
  const depth = new Float32Array(width)
  const contour = [10, 20, 40, 100, 200].find((x) => x > p.metres * 0.89) || 400
  const sea = crust.terrain === 2 ? [93, 44, 36] : [9, 52, 76]
  const gain = 1 / p.metres
  for (let y = 0; y < height; y++) {
    let west
    for (let x = 0; x < width; x++) {
      const at = p.pick(x + 0.5, y + 0.5)
      const h = crust.at(at),
        north = y ? depth[x] : h
      const elev = crust.liquid && h < 0
      const left = x ? west : h
      const slope = (h - left + h - north) * gain
      const k = (y * width + x) * 4
      if (elev) {
        const shallow = saturate(1 + h / 108)
        out[k] = sea[0] + shallow * 10
        out[k + 1] = sea[1] + shallow * 28
        out[k + 2] = sea[2] + shallow * 22
      } else {
        const line =
          floor(h / contour) !== floor(north / contour) || floor(h / contour) !== floor(left / contour)
        const light = max(-0.31, min(0.53, slope * 0.46)) + saturate(0.28 + h / 1280) * 0.5
        const shade = line ? 0.75 : 1
        out[k] = (56 + 101 * light) * shade
        out[k + 1] = (88 + 117 * light) * shade
        out[k + 2] = (89 + 101 * light) * shade
      }
      out[k + 3] = 255
      west = depth[x] = h
    }
  }
  return out
}
