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
// A texel covers kilometres on an overview map. Low-pass the surveyed
// heights before thresholding the shore, or single samples of small islands
// turn into black and white speckle. Keep the original flight field intact.
function chartHeights({ width: w, height: h, out }) {
  const surface = new Float32Array(w * h),
    rows = new Float32Array(w * h)
  for (let k = 0; k < surface.length; k++) surface[k] = out[k * 4]
  for (let step = 1; step <= Math.max(1, w / 930); step *= 2) {
    for (let y = 0; y < h; y++) {
      const k = y * w
      const d = Math.min(w - 1, Math.round(step / Math.max(0.22, Math.sin((PI * (y + 0.5)) / h))))
      for (let x = 0; x < w; x++) {
        const a = x - d < 0 ? x - d + w : x - d,
          b = x + d >= w ? x + d - w : x + d
        rows[k + x] = (surface[k + a] + 2 * surface[k + x] + surface[k + b]) * 0.25
      }
    }
    for (let y = 0; y < h; y++) {
      const a = max(0, y - step) * w,
        b = min(h - 1, y + step) * w,
        k = y * w
      for (let x = 0; x < w; x++) surface[k + x] = (rows[a + x] + 2 * rows[k + x] + rows[b + x]) * 0.25
    }
  }
  return surface
}

export function makeSurveyMap(c, atlas) {
  const { width: w, height: h, out } = atlas
  const pixels = new Uint8ClampedArray(out.length)
  const field = chartHeights(atlas)
  const type = c.terrain
  // Deep, shelf, coastal plain, upland and high plateau. The melt and
  // water ramps are disjoint at the same zero datum used by the pilot.
  const ramp = [
    [
      [6, 24, 47],
      [19, 125, 147],
      [181, 164, 111],
      [56, 107, 76],
      [208, 190, 152],
    ],
    [
      [54, 44, 32],
      [81, 67, 51],
      [109, 96, 89],
      [142, 105, 78],
      [220, 201, 166],
    ],
    [
      [182, 43, 5],
      [255, 139, 46],
      [67, 55, 59],
      [113, 88, 81],
      [216, 185, 149],
    ],
    [
      [12, 55, 79],
      [47, 108, 149],
      [105, 156, 183],
      [182, 215, 228],
      [229, 240, 247],
    ],
    [
      [22, 24, 29],
      [55, 60, 68],
      [96, 93, 94],
      [146, 139, 135],
      [226, 222, 208],
    ],
    [
      [58, 32, 27],
      [102, 45, 32],
      [143, 72, 47],
      [180, 123, 79],
      [244, 212, 149],
    ],
    [
      [20, 30, 42],
      [28, 54, 60],
      [55, 116, 135],
      [121, 171, 176],
      [235, 232, 202],
    ],
    [
      [5, 21, 39],
      [22, 95, 110],
      [160, 157, 101],
      [64, 105, 76],
      [219, 219, 210],
    ],
  ][type]
  const edge = type === 2 ? [255, 167, 53] : [122, 235, 218]
  const d = Math.max(1, Math.round(w / 780))
  for (let row = 0; row < h; row++) {
    const k = row * w,
      north = max(0, row - d) * w,
      south = min(h - 1, row + d) * w
    const extent = Math.sin((PI * (row + 0.5)) / h)
    const span = Math.min(w - 1, Math.round(d / Math.max(0.25, extent)))
    for (let x = 0; x < w; x++) {
      const j = k + x,
        i = 4 * j
      const a = field[k + (x - span < 0 ? x - span + w : x - span)],
        b = field[k + (x + span >= w ? x + span - w : x + span)]
      const u = field[north + x],
        v = field[south + x]
      const grade = (b - a) * 0.017 + (v - u) * 0.021
      const ridge = field[j] - (a + b + u + v) * 0.25
      const detail = out[i] - field[j]
      const tone = out[i + 1] / 255,
        reef = out[i + 2] / 255
      const height = (field[j] + detail * 0.145 - 127.5) * (3760 / 255)
      let s = 2 + height * 0.00165 + tone * 0.44
      if (type === 4) s = 1.45 + height * 0.0022 + tone * 0.63
      if (c.liquid)
        s =
          height < 0
            ? max(0, 1 + height * 0.00174 + reef * 0.11)
            : 2 + min(2, height * (type === 2 ? 0.00208 : 0.00239) + tone * 0.34)
      if (!c.solid) s = 1.68 + sin(row * 0.18 + reef * 0.64) * 0.6 + 0.66 * cos(row * 0.077) + tone * 0.88
      s = max(0, min(s, 3.9999))
      const index = Math.floor(s)
      const sun = (0.34 * grade) / Math.sqrt(1 + grade * grade)
      const ao = min(0.12, max(-0.15, ridge * 0.012 + detail * 0.004))
      const wet = c.liquid && height < 0
      const light = 0.898 + tone * 0.15 + reef * 0.065 + (sun + ao) * (wet ? 0.48 : 1)
      const shore = wet ? 0.52 * saturate(1 + height / 104) ** 2 : 0
      for (let z = 0; z < 3; z++) {
        const albedo = mix(ramp[index][z], ramp[index + 1][z], s - index)
        pixels[i + z] = mix(albedo * light, edge[z], shore)
      }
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
