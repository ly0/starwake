// Shared coordinates for the reference sphere, landing zones and charts.
import { gridBasis } from './heightfield.js'
import { Crust, dot3, mix, rockNoise, saturate, unitPoint } from './crust.js'
const { sin, cos, PI, max, min } = Math
export function localPoint(frame, radius, at, height = 0) {
  const { e, n, u } = frame
  const p = unitPoint(at, radius + height)
  return [dot3(p, e), dot3(p, u) - radius, -dot3(p, n)]
}

// The equirectangular survey is generated from actual heights, with
// separate normalized elevation, green cover, outcrop and slope channels.
// Saving RGB as data keeps this independent of monitor transfer functions.
export function landAtlas(c, width) {
  const height = width / 2,
    out = new Uint8Array(width * height * 4),
    footprint = (PI * c.R) / height
  const xs = new Float64Array(width),
    zs = new Float64Array(width)
  for (let i = 0; i < width; i++) {
    const a = ((i + 0.5) / width) * 2 * PI - PI
    xs[i] = sin(a)
    zs[i] = cos(a)
  }
  for (let row = 0; row < height; row++) {
    const lat = PI * (0.5 - (row + 0.5) / height)
    const r = c.R * cos(lat),
      y = c.R * sin(lat)
    for (let x = 0; x < width; x++) {
      const px = xs[x] * r,
        pz = zs[x] * r
      const h = c.solid ? c.height(px, y, pz, footprint) : 0
      const i = (row * width + x) * 4
      out[i] = Math.round(saturate(0.5 + h / 3760) * 255)
      out[i + 1] = Math.round(saturate(0.45 + rockNoise(c.seed + 9, px, y, pz, c.R * 0.035) * 0.63) * 255)
      out[i + 2] = Math.round(saturate(0.5 + rockNoise(c.seed + 37, px, y, pz, c.R * 0.13) * 0.58) * 255)
      out[i + 3] = 255
    }
  }
  return { width, height, out }
}
export function makeSurveyMap(c, atlas) {
  const { width: w, height: h, out } = atlas
  const pixels = new Uint8ClampedArray(out.length)
  const ramp = [
    [
      [5, 27, 46],
      [38, 128, 151],
      [142, 125, 88],
      [58, 110, 71],
      [217, 197, 151],
    ],
    [
      [54, 44, 32],
      [81, 67, 51],
      [109, 96, 89],
      [142, 105, 78],
      [220, 201, 166],
    ],
    [
      [118, 25, 6],
      [255, 127, 42],
      [91, 65, 53],
      [104, 80, 77],
      [215, 172, 144],
    ],
    [
      [12, 55, 79],
      [40, 134, 173],
      [125, 181, 207],
      [180, 222, 236],
      [241, 248, 251],
    ],
    [
      [19, 23, 29],
      [55, 61, 69],
      [91, 88, 91],
      [135, 135, 134],
      [226, 222, 208],
    ],
    [
      [50, 37, 31],
      [93, 47, 34],
      [164, 95, 57],
      [174, 123, 79],
      [239, 210, 147],
    ],
    [
      [20, 30, 42],
      [28, 54, 60],
      [55, 116, 135],
      [121, 171, 176],
      [235, 232, 202],
    ],
    [
      [4, 19, 37],
      [19, 76, 99],
      [133, 137, 83],
      [74, 116, 73],
      [213, 211, 181],
    ],
  ][c.terrain]
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const i = (row * w + col) * 4
      const height = (out[i] / 255 - 0.5) * 3760
      const rel =
        (2 * out[i] - out[(row * w + ((col + w - 1) % w)) * 4] - out[(max(0, row - 1) * w + col) * 4]) *
        0.0065
      const tone = out[i + 1] / 255,
        reef = out[i + 2] / 255
      let s = 2 + height * 0.0015 + tone * 0.42
      if (c.liquid)
        s =
          height < -6
            ? min(1.33, 1 + height * 0.0018 + reef * 0.26)
            : 2 + min(2, height * 0.0019 + tone * 0.29)
      if (!c.solid)
        s = 1.68 + Math.sin(row * 0.18 + reef * 0.64) * 0.6 + 0.66 * Math.cos(row * 0.077) + tone * 0.88
      s = max(0, min(s, 3.9999))
      const v = Math.floor(s),
        light = 0.93 + min(0.27, max(-0.21, rel)) + tone * 0.17
      for (let k = 0; k < 3; k++) pixels[i + k] = mix(ramp[v][k], ramp[v + 1][k], s - v) * light
      pixels[i + 3] = 255
    }
  }
  return pixels
}
export function chartData(chart) {
  return new Crust(chart)
}

// A low-frequency contact field lives in the worker with the rock/forest
// instances. Real shadow maps still resolve moving machines and nearby
// branches. At a distance we preserve the density of their undergrowth.
export const contactSize = 1024
export const contactLand = 8192
export function contactField(c, at, props, x0, z0, stride, projected = true) {
  const dim = contactSize,
    k = dim / contactLand
  const field = new Uint8Array(dim * dim)
  const frame = gridBasis(at),
    star = unitPoint(c.chart.sun)
  const [x, z] = [-dot3(frame.e, star), dot3(frame.n, star)]
  const length = Math.hypot(x, z) || 1
  const east = x / length,
    south = z / length
  const stretch = max(0, min(1.43, length * 1.21))
  for (let i = 0; i < props.length; i += stride) {
    const forest = props[i + 3] === 1
    const w = props[i + 5] * (forest ? 2.47 : 2.18) * k
    const h = min(w * 1.41, props[i + 4] * stretch * k) * 0.59
    // Sample on the same rays as the height grid. A rock on a high ledge
    // can move several texels in the horizontal plane when we rebase.
    // Keep the old coordinates for tabs with an older ground shader.
    const scale = projected ? c.R / (c.R + props[i + 1]) : 1
    const ax = (props[i] * scale - x0) * k + dim / 2 - 0.5 + east * h * 0.57,
      ay = (props[i + 2] * scale - z0) * k + dim / 2 - 0.5 + south * h * 0.57
    const b = Math.ceil(w + h)
    const u = 1 / (w * w),
      v = 1 / ((w + h) * (w + h))
    const amp = forest ? 144 : 105
    for (let y = max(0, Math.ceil(ay - b)); y < min(dim, Math.floor(ay + b) + 1); y++) {
      for (let x = max(0, Math.ceil(ax - b)); x < min(dim, Math.floor(ax + b) + 1); x++) {
        const dx = x - ax,
          dz = y - ay
        const a = dx * east + dz * south,
          t = dx * south - dz * east
        const s = 1 - a * a * v - t * t * u
        if (s <= 0) continue
        const j = y * dim + x
        field[j] = min(242, field[j] + Math.round(s * s * amp * (1 - field[j] / 255)))
      }
    }
  }
  return field
}
