// Floating-origin terrain. The nested rings meet on even-numbered posts.
// Odd vertices on each outer rim lie on the coarser chord, so the water
// and rock meshes stay closed even at the poles and viewed from below.
import { basis, Crust, dot3, mix, scatter, rockNoise, saturate, smooth, unitPoint } from './crust.js'
const { sin, cos, sqrt, abs, PI, max, min, hypot } = Math
export function terrainGrid(half = 36, levels = 11) {
  const points = [],
    triangles = [],
    seams = [],
    width = half * 2 + 1,
    posts = []
  const addresses = new Int32Array(width * width)
  for (let depth = 0; depth < levels; depth++) {
    const step = 2 ** depth
    for (let z = -half; z <= half; z++)
      for (let x = -half; x <= half; x++) {
        const r = max(abs(x), abs(z))
        if (depth && r < half / 2) continue
        const k = (z + half) * width + x + half
        const id = points.length / 2
        addresses[k] = id
        points.push(x * step, z * step)
        if (z === -half || x === -half) continue
        if (depth && max(abs(x - 0.5), abs(z - 0.5)) < half / 2) continue
        const a = addresses[k - width - 1],
          b = addresses[k - 1],
          c = addresses[k - width]
        if ((x + z) & 1) triangles.push(a, b, c, b, id, c)
        else triangles.push(a, b, id, a, id, c)
      }
    posts.push(addresses.slice())
    if (depth < levels - 1)
      for (let i = 1; i < half * 2; i += 2) {
        for (const v of [0, half * 2]) {
          const k = v * width + i,
            m = i * width + v
          seams.push(addresses[k], addresses[k - 1], addresses[k + 1])
          seams.push(addresses[m], addresses[m - width], addresses[m + width])
        }
      }
  }
  return {
    half,
    posts,
    points: Float32Array.from(points),
    triangles: points.length < 131072 ? Uint16Array.from(triangles) : Uint32Array.from(triangles),
    seams,
  }
}
export function localPoint(frame, radius, at, height = 0) {
  const { e, n, u } = frame
  const p = unitPoint(at, radius + height)
  return [dot3(p, e), dot3(p, u) - radius, -dot3(p, n)]
}

export function terrainPatch(c, at, spacing, grid) {
  const R = c.R,
    { points, seams } = grid
  const frame = basis(at),
    { e, n, u } = frame
  const count = points.length / 2
  const place = new Float32Array(count * 3),
    data = new Float32Array(count * 4),
    sea = c.liquid ? new Float32Array(count * 3) : null
  const coords = unitPoint(at, R)
  for (let i = 0; i < count; i++) {
    const x = points[i * 2] * spacing,
      z = points[i * 2 + 1] * spacing
    const inv = R / sqrt(R * R + x * x + z * z)
    const px = (coords[0] + e[0] * x - n[0] * z) * inv
    const py = (coords[1] + e[1] * x - n[1] * z) * inv
    const pz = (coords[2] + e[2] * x - n[2] * z) * inv
    const h = c.height(px, py, pz)
    const k = inv * (1 + h / R)
    place[i * 3] = x * k
    place[i * 3 + 1] = R * (k - 1)
    place[i * 3 + 2] = z * k
    if (sea) {
      sea[i * 3] = x * inv
      sea[i * 3 + 1] = R * (inv - 1)
      sea[i * 3 + 2] = z * inv
    }
    data[i * 4] = h
    data[i * 4 + 1] = rockNoise(c.seed + 28, px, py, pz, 349)
    data[i * 4 + 2] = rockNoise(c.seed + 210, px, py, pz, 970)
    data[i * 4 + 3] = rockNoise(c.seed + 70, px, py, pz, 76)
  }
  for (let j = 0; j < seams.length; j += 3) {
    const i = seams[j],
      a = seams[j + 1],
      b = seams[j + 2]
    for (let off = 0; off < 3; off++) {
      place[i * 3 + off] = (place[a * 3 + off] + place[b * 3 + off]) * 0.5
      if (sea) sea[i * 3 + off] = (sea[a * 3 + off] + sea[b * 3 + off]) * 0.5
    }
    for (let off = 0; off < 4; off++) data[i * 4 + off] = (data[a * 4 + off] + data[b * 4 + off]) * 0.5
  }
  // Area-weighted normals from the local, centred grid. No subtraction
  // of multi-million metre positions in the GPU.
  const normals = new Float32Array(count * 3)
  const idx = grid.triangles
  for (let j = 0; j < idx.length; j += 3) {
    const a = idx[j] * 3,
      b = idx[j + 1] * 3,
      d = idx[j + 2] * 3
    const x = place[b] - place[a],
      y = place[b + 1] - place[a + 1],
      z = place[b + 2] - place[a + 2]
    const m = place[d] - place[a],
      n = place[d + 1] - place[a + 1],
      u = place[d + 2] - place[a + 2]
    const p = y * u - z * n,
      q = z * m - x * u,
      s = x * n - y * m
    normals[a] += p
    normals[a + 1] += q
    normals[a + 2] += s
    normals[b] += p
    normals[b + 1] += q
    normals[b + 2] += s
    normals[d] += p
    normals[d + 1] += q
    normals[d + 2] += s
  }
  for (let j = 0; j < normals.length; j += 3) {
    const x = normals[j],
      y = normals[j + 1],
      z = normals[j + 2]
    const r = 1 / sqrt(max(1e-15, x * x + y * y + z * z))
    normals[j] = x * r
    normals[j + 1] = y * r
    normals[j + 2] = z * r
  }
  return { at, spacing, place, data, sea, normals }
}
// At distance the exact floor and its triangulation can differ on
// steep cliffs. Attach the visible roots to those same three vertices.
export function meshFloor(grid, patch, R, x, h, z) {
  const { place, spacing } = patch,
    { half, posts } = grid,
    side = 2 * half + 1
  const scale = R / ((h + R) * spacing)
  const d = max(abs(x), abs(z)) * scale
  const level = max(0, Math.ceil(Math.log2(d / half)))
  if (level >= posts.length) return h
  const span = scale / 2 ** level
  const vx = x * span,
    vz = z * span
  const i = min(half - 1, Math.floor(vx)),
    j = min(half - 1, Math.floor(vz))
  const q = vx - i,
    s = vz - j,
    p = (j + half) * side + i + half
  const map = posts[level]
  const a = place[3 * map[p] + 1],
    b = place[3 * map[p + side] + 1],
    k = place[3 * map[p + 1] + 1],
    t = place[3 * map[p + side + 1] + 1]
  if ((i + j) & 1)
    return q + s < 1 ? a + q * (k - a) + s * (b - a) : t + (1 - q) * (b - t) + (1 - s) * (k - t)
  return q < s ? a + s * (b - a) + q * (t - b) : a + q * (k - a) + s * (t - k)
}
export function terrainProps(c, at, radius, patch, grid) {
  const instances = [],
    frame = basis(at)
  scatter(c, at, radius, (v) => {
    const [x, h, z] = localPoint(frame, c.R, v.at, v.h)
    instances.push(
      x,
      grid ? meshFloor(grid, patch, c.R, x, h, z) : h,
      z,
      v.kind,
      v.rise,
      v.width,
      v.salt / 4294967296,
    )
  })
  return Float32Array.from(instances)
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
export const contactSize = 512
export const contactLand = 3520
export function contactField(c, at, props) {
  const dim = contactSize,
    k = dim / contactLand
  const field = new Uint8Array(dim * dim)
  const frame = basis(at),
    star = unitPoint(c.chart.sun)
  const [x, z] = [-dot3(frame.e, star), dot3(frame.n, star)]
  const length = Math.hypot(x, z) || 1
  const east = x / length,
    south = z / length
  const stretch = max(0, min(1.43, length * 1.21))
  for (let i = 0; i < props.length; i += 7) {
    const forest = props[i + 3] === 1
    const w = props[i + 5] * (forest ? 2.47 : 2.18) * k
    const h = min(w * 1.41, props[i + 4] * stretch * k) * 0.59
    const ax = props[i] * k + dim / 2 - 0.5 + east * h * 0.57,
      ay = props[i + 2] * k + dim / 2 - 0.5 + south * h * 0.57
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
