// The close paper chart uses symbols centred on registered obstacles,
// not the additional tufts and small stones drawn by vegetation shaders.
// Surface heights always come from the survey, never from these symbols.
import { rockTurn, rockVariety, remnantSeed } from './stoneform.js'
import { riverCode } from './riffle.js'
import { crownSide, crownPrints, rockSide, rockPrints } from './roofprints.js'
import { treeSeed, groveCode, treeTurn, groveBits, treeVariety, treeDepth, tintTree } from './greenwood.js'
import { jitter, scatter, unitPoint } from './crust.js'
import { rangeBearing, smooth, saturate } from './geodesy.js'

const { abs, sin, cos, ceil, floor, max, min, sqrt } = Math
const granite = [133, 131, 112],
  slab = [116, 110, 91],
  island = [111, 119, 103]
const ice = [157, 196, 215],
  ridge = [143, 99, 76],
  lode = [175, 141, 94]
const colored = [island, slab, slab, ice, granite, ridge, slab, granite]

// Pre-filter once per crown, averaging height premultiplied by coverage.
// A transparent cell cannot darken a needle along the silhouette.
const library = []
function leafMaps(index) {
  if (library[index]) return library[index]
  const bytes = atob(crownPrints[index])
  let n = crownSide
  const levels = []
  for (; n >= 5; n /= 2) {
    const opacity = new Float32Array(n * n),
      ink = new Float32Array(n * n)
    const high = levels.at(-1)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * n + i
        if (high) {
          const a = j * n * 4 + i * 2,
            b = a + n * 2
          const o = high.opacity,
            u = high.ink
          opacity[k] = 0.25 * (o[a] + o[a + 1] + o[b] + o[b + 1])
          ink[k] = 0.25 * (u[a] + u[a + 1] + u[b] + u[b + 1])
        } else {
          const v = bytes.charCodeAt(k)
          opacity[k] = (v >> 4) / 15
          ink[k] = opacity[k] * (0.54 + 0.89 * ((v & 15) / 15))
        }
      }
    levels.push({ opacity, ink, n })
  }
  return (library[index] = levels)
}
const leafInk = [
  [51, 97, 80],
  [57, 92, 65],
  [75, 100, 63],
  [45, 88, 81],
  [166, 143, 66],
  [77, 122, 70],
  [47, 82, 67],
  [59, 85, 60],
  [90, 119, 65],
  [90, 94, 70],
  [50, 98, 72],
  [60, 88, 66],
  [80, 106, 63],
  [40, 90, 80],
  [170, 147, 68],
  [81, 129, 76],
  [55, 98, 69],
  [83, 138, 85],
  [58, 100, 69],
  [70, 114, 62],
]
export function crownPlan(c, f) {
  const seed = Math.fround(
    c.terrain === 7 ? groveCode(c.seed, f, unitPoint(f.at, c.R)) : treeSeed(c.terrain, f),
  )
  const height = Math.fround(f.rise),
    bits = groveBits(seed)
  const index = treeVariety(seed, height) + (c.terrain === 0 ? 10 : 0)
  const yaw = treeTurn(seed, height, bits) * Math.PI * 2
  const tint = [1, 1, 1]
  if (bits >= 0) tintTree(tint, 0, bits)
  const rgb = leafInk[index].map((q, i) => q * (0.55 + 0.45 * tint[i]))
  return { index, yaw, depth: treeDepth(bits), rgb }
}
function sample(values, u, v, n) {
  const i = floor(u),
    j = floor(v),
    k = j * n + i
  if (i < -1 || j < -1 || i >= n || j >= n) return 0
  const a = u - i,
    b = v - j
  if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) {
    const x0 = i >= 0 ? 1 - a : 0,
      x1 = i < n - 1 ? a : 0
    const y0 = j >= 0 ? 1 - b : 0,
      y1 = j < n - 1 ? b : 0
    return (
      (x0 * (values[k] || 0) + x1 * (values[k + 1] || 0)) * y0 +
      (x0 * (values[k + n] || 0) + x1 * (values[k + n + 1] || 0)) * y1
    )
  }
  return (
    ((1 - a) * values[k] + a * values[k + 1]) * (1 - b) +
    ((1 - a) * values[k + n] + a * values[k + n + 1]) * b
  )
}
function leaves(plan, pixels, w, h, x, y, r, alpha, shadow = false) {
  const { rgb, yaw, index, depth } = plan
  const east = cos(yaw),
    south = sin(yaw)
  const level = min(3, max(0, Math.round(Math.log2(crownSide / (2 * r)))))
  const { n, opacity, ink } = leafMaps(index)[shadow ? min(3, level + 1) : level]
  const width = r + 1
  for (let j = max(0, ceil(y - width)); j <= min(h - 1, y + width); j++)
    for (let i = max(0, ceil(x - width)); i <= min(w - 1, x + width); i++) {
      const dx = (i - x) / r,
        dy = (j - y) / r
      const u = (1 + dx * east - dy * south) * n * 0.5 - 0.5
      const v = (1 + (dy * east + dx * south) / depth) * n * 0.5 - 0.5
      const coverage = sample(opacity, u, v, n)
      if (!coverage) continue
      if (shadow) {
        const dim = 1 - 0.32 * alpha * coverage
        const k = (j * w + i) * 4
        pixels[k] *= dim
        pixels[k + 1] *= dim
        pixels[k + 2] *= dim
        continue
      }
      const density = min(1, 1.21 * coverage) * 0.97 * alpha
      const ramp = (sample(ink, u, v, n) / coverage) * (1 - 0.28 * (dx + dy))
      const k = (j * w + i) * 4
      for (let l = 0; l < 3; l++) pixels[k + l] += (rgb[l] * ramp - pixels[k + l]) * density
    }
}

// Keep procedurally seeded mineral deposits as symbols. Fixed reliefs
// have a normalized top elevation and can be cut to the mean water line.
const exposed = []
export function blockPlan(c, f) {
  const kind = f.kind
  const base =
    kind === 2
      ? 18
      : kind === 3
        ? c.terrain === 2
          ? 22
          : 26
        : kind !== 0
          ? -1
          : c.terrain === 7
            ? 0
            : c.terrain === 0
              ? 10
              : c.terrain === 4
                ? 14
                : -1
  if (base < 0) return
  const { variety, yaw } = stonePlan(c, f)
  const depth = Number.isFinite(f.stage) ? saturate((f.stage - f.h) / f.rise) : 0
  return { index: base + variety, yaw, depth }
}

export function stonePlan(c, f) {
  const kind = f.kind
  const tag = Math.fround(
    Number.isFinite(f.stage)
      ? (f.ledge ? -1 : 1) * riverCode(f)
      : kind === 3 && c.terrain === 5
        ? remnantSeed(f)
        : f.salt / 4294967296,
  )
  const variety = rockVariety(kind, tag, c.terrain === 0)
  const yaw = rockTurn(kind, tag, c.terrain === 0) * Math.PI * 2
  return { variety, yaw }
}
function blocks(b, pixels, w, h, x, y, r, rise, rgb, alpha, shadow) {
  const { index, yaw, depth } = b
  const slab = (exposed[index] ??= Float32Array.from(atob(rockPrints[index]), (q) => q.charCodeAt(0) / 255))
  const east = cos(yaw),
    south = sin(yaw),
    n = rockSide
  const half = n / (2 * r)
  const width = r + 0.6
  for (let j = max(0, ceil(y - width)); j <= min(h - 1, y + width); j++)
    for (let i = max(0, ceil(x - width)); i <= min(w - 1, x + width); i++) {
      const dx = (i - x) * half,
        dy = (j - y) * half
      const u = n * 0.5 - 0.5 + dx * east - dy * south
      const v = n * 0.5 - 0.5 + dy * east + dx * south
      const top = sample(slab, u, v, n),
        high = top - depth
      if (high <= 0) continue
      const margin = saturate(high * max(5, min(36, (rise * 1.28) / (1 - depth))))
      const k = (j * w + i) * 4
      if (shadow) {
        const shade = 1 - 0.37 * margin * alpha
        for (let l = 0; l < 3; l++) pixels[k + l] *= shade
        continue
      }
      const du = sample(slab, u + 1, v, n) - sample(slab, u - 1, v, n)
      const dv = sample(slab, u, v + 1, n) - sample(slab, u, v - 1, n)
      const contrast = du * (east - south) + dv * (south + east)
      const light = 0.76 + 0.37 * top + (0.54 * contrast) / sqrt(0.034 + du * du + dv * dv)
      for (let l = 0; l < 3; l++) pixels[k + l] += (rgb[l] * light - pixels[k + l]) * alpha * margin
    }
}

export function measuredCover(c, dim, metres, add) {
  const { point, width: w, height: h } = dim
  const radius = 0.5 * sqrt(w * w + h * h) * metres
  const weight = (1 - smooth((radius - 918) / 355)) * (1 - smooth((metres - 1.35) / 0.69))
  if (weight < 0.001 || !c.solid || !c.pads) return
  scatter(c, point, radius + 80, (f) => {
    if (f.kind === 5) return
    const tree = f.kind === 1
    const wet = f.stage === undefined ? 0 : f.stage - f.h
    const rise = f.rise - max(0, wet)
    if (rise <= 0) return
    const r = f.width / metres
    if (r < 0.5) return
    const q = rangeBearing(point, f.at, c.R)
    const x = w * 0.5 - 0.5 + (sin(q.az) * q.range) / metres
    const y = h * 0.5 - 0.5 - (cos(q.az) * q.range) / metres
    if (x < -r - 6 || x > w + r + 6 || y < -r - 6 || y > h + r + 6) return
    const shade = f.kind === 4 ? lode : colored[c.terrain]
    const alpha = weight * smooth((r - 0.42) / 1.22)
    add(
      x,
      y,
      r,
      rise / metres,
      f.salt,
      tree ? crownPlan(c, f) : null,
      shade,
      alpha,
      tree ? null : blockPlan(c, f),
    )
  })
}

export function mapObjects(c, dim, m, pixels) {
  const { width: w, height: h } = dim
  measuredCover(c, dim, m, (x, y, r, rise, salt, tree, rgb, alpha, rock) => {
    const angle = jitter(salt + 441) * Math.PI
    const east = cos(angle),
      south = sin(angle)
    const stretch = 0.84 + 0.16 * jitter(salt + 731)
    const tint = jitter(salt + 124) * 0.15
    const radius = r + 0.85
    const baseX = max(0, ceil(x - radius)),
      baseY = max(0, ceil(y - radius))
    const lastX = min(w - 1, floor(x + radius)),
      lastY = min(h - 1, floor(y + radius))
    const shade = min(r * 0.83, rise * 0.25)
    if (tree) {
      leaves(tree, pixels, w, h, x + shade * 0.77, y + shade * 0.77, r, alpha, true)
      leaves(tree, pixels, w, h, x, y, r, alpha)
      return
    }
    if (rock) {
      blocks(rock, pixels, w, h, x + shade, y + shade, r, rise, rgb, alpha, true)
      blocks(rock, pixels, w, h, x, y, r, rise, rgb, alpha, false)
      return
    }
    // Symbol for an ore body or a procedurally varied fragment. Draw into the worker's
    // cached ground plate once instead of redrawing symbols while panning.
    for (let j = max(0, ceil(y - r + shade)); j <= min(h - 1, y + r + shade); j++) {
      const sy = (j - y - shade) / r
      for (let i = max(0, ceil(x - r + shade)); i <= min(w - 1, x + r + shade); i++) {
        const sx = (i - x - shade) / r,
          t = sx * sx + sy * sy
        if (t > 1) continue
        const k = (j * w + i) * 4
        const dim = 1 - 0.39 * alpha * saturate((1 - t) * 3)
        pixels[k] *= dim
        pixels[k + 1] *= dim
        pixels[k + 2] *= dim
      }
    }
    for (let py = baseY; py <= lastY; py++)
      for (let px = baseX; px <= lastX; px++) {
        const dx = (px - x) / r,
          dy = (py - y) / r
        const u = abs(dx * east + dy * south),
          v = abs(dy * east - dx * south) / stretch
        const d = max(u + 0.28 * v, v + 0.14 * u, (v + u) * 0.76)
        if (d > 1 + 0.5 / r) continue
        const slope = -0.16 * (dx + dy) + 0.06 * (v > u ? -1 : 1)
        const ink = 0.98 + tint + slope + 0.21 * (1 - d) - 0.24 * smooth((d - 0.66) * 3.5)
        const k = (py * w + px) * 4
        const coverage = saturate(0.5 + (1 - d) * r) * alpha * 0.91
        for (let i = 0; i < 3; i++) pixels[k + i] += (rgb[i] * ink - pixels[k + i]) * coverage
      }
  })
}
