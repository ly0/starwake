// Local metres east / up / south. The map uses the same azimuthal
// projection as the paper survey. Keep the radial datum and the terrain
// height separate, including at the poles and across the date line.
import { basis, offsetPoint, rangeBearing } from './geodesy.js'
import { scatter } from './crust.js'
import { crownPlan, stonePlan } from './mapobjects.js'

export function onSheet(point, at, radius) {
  const { range, az } = rangeBearing(point, at, radius)
  return [Math.sin(az) * range, -Math.cos(az) * range]
}

export function surveyTile(c, centre, radius, cells, skirt = radius) {
  const { e, n, u } = basis(centre)
  const size = cells + 1
  const axis = new Float32Array(size)
  // Concentrate posts at the subject. Leave a coarser apron behind the
  // camera's target, so turning a corner does not request a new patch.
  for (let i = 0; i <= cells; i++) {
    const a = (2 * i) / cells - 1
    // A slanted view sees further than the largest edge of the chart.
    // The skirt fills the four corners without spending close-range posts.
    const tail = Math.max(0, (Math.abs(a) - 0.8) * 5)
    axis[i] = radius * a * (0.57 + 0.43 * a * a) + Math.sign(a) * tail * tail * tail * (skirt - radius)
  }
  const vertices = new Float32Array(size * size * 3)
  const depth = new Float32Array(size * size)
  let low = Infinity,
    high = -Infinity,
    sea = false
  const hit = { water: 0 }
  const step = axis[cells / 2 + 1]
  const footprint = Math.max(0, step * 0.57 - 4)
  for (let j = 0; j < size; j++) {
    const z = axis[j]
    for (let i = 0; i < size; i++) {
      const x = axis[i]
      const a = Math.sqrt(x * x + z * z) / c.R
      const b = c.R * Math.cos(a),
        k = a ? Math.sin(a) / a : 1
      const bed = c.height(
        b * u[0] + k * (e[0] * x - n[0] * z),
        b * u[1] + k * (e[1] * x - n[1] * z),
        b * u[2] + k * (e[2] * x - n[2] * z),
        footprint,
        hit,
      )
      const water = c.liquid ? hit.water - bed : -10000
      if (water > 0 && hit.water === 0 && Math.abs(x) < radius && Math.abs(z) < radius) sea = true
      const h = bed + Math.max(0, water)
      const at = j * size + i
      vertices[3 * at] = x
      vertices[3 * at + 1] = h
      vertices[3 * at + 2] = z
      depth[at] = water
      low = Math.min(low, h)
      high = Math.max(high, h)
    }
  }
  const props = []
  if (radius < 2100 && c.pads) {
    scatter(c, centre, Math.min(radius * 1.32, 1600), (f) => {
      if (f.kind === 5 || f.width < step * 0.73 || f.stage >= f.h + f.rise) return
      const [x, z] = onSheet(centre, f.at, c.R)
      if (Math.max(Math.abs(x), Math.abs(z)) > radius) return
      const plan = f.kind === 1 ? crownPlan(c, f) : stonePlan(c, f)
      props.push({ x, z, y: f.h, w: f.width, h: f.rise, seed: f.salt, kind: f.kind, plan })
    })
  }
  return { centre, radius, skirt: axis[cells], sea, cells, axis, vertices, depth, props, low, high, step }
}

// Triangles share the diagonal from (east,north) to (west,south).
// Picking and labels read the displayed triangles, not a height-mixed
// extrapolation across the mouth of a channel.
function cell(axis, x) {
  let i = 0,
    j = axis.length - 1
  while (i + 1 < j) {
    const m = (i + j) >> 1
    if (x < axis[m]) j = m
    else i = m
  }
  return i
}
export function surfaceAt(tile, x, z) {
  const { skirt: radius, axis, cells, vertices: p } = tile
  if (Math.max(Math.abs(x), Math.abs(z)) > radius) return
  const i = cell(axis, x),
    j = cell(axis, z)
  const a = (x - axis[i]) / (axis[i + 1] - axis[i]),
    b = (z - axis[j]) / (axis[j + 1] - axis[j])
  const k = (j * (cells + 1) + i) * 3 + 1,
    l = k + (cells + 1) * 3
  return a + b <= 1
    ? p[k] + a * (p[k + 3] - p[k]) + b * (p[l] - p[k])
    : p[l + 3] + (1 - a) * (p[l] - p[l + 3]) + (1 - b) * (p[k + 3] - p[l + 3])
}

export function facesFor(cells) {
  const list = new (cells > 254 ? Uint32Array : Uint16Array)(6 * cells * cells)
  let k = 0
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i,
        b = a + cells + 1
      list[k++] = a
      list[k++] = b
      list[k++] = a + 1
      list[k++] = a + 1
      list[k++] = b
      list[k++] = b + 1
    }
  return list
}

// Trace from the near side through successive grid cells. Within one cell
// the ray crosses at most two planar triangles. Split at the diagonal, so
// even a narrow ridge between two crossings is selectable on its near face.
function trace(tile, x, z, dx, dz, y) {
  const { low, high, skirt: radius, axis, cells } = tile
  let top = high,
    bottom = low
  for (const [p, d] of [
    [x, dx],
    [z, dz],
  ]) {
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > radius) return
    } else {
      const a = y + (-radius - p) / d,
        b = y + (radius - p) / d
      top = Math.min(top, Math.max(a, b))
      bottom = Math.max(bottom, Math.min(a, b))
    }
  }
  if (top < bottom) return
  const limit = (p) => Math.min(radius, Math.max(-radius, p))
  const u = (h) => limit(x + (h - y) * dx),
    v = (h) => limit(z + (h - y) * dz)
  let i = cell(axis, u(top)),
    j = cell(axis, v(top))
  const diff = (h) => h - surfaceAt(tile, u(h), v(h))
  let a = diff(top)
  if (Math.abs(a) < 1e-6) return [u(top), v(top)]
  function cross(end) {
    const b = diff(end)
    if (a >= 0 && b <= 0) {
      const h = top + ((end - top) * a) / (a - b || 1)
      return [u(h), v(h)]
    }
    a = b
    top = end
  }
  while (i >= 0 && j >= 0 && i < cells && j < cells && top > bottom) {
    const tx = dx ? y + (axis[i + (dx < 0 ? 1 : 0)] - x) / dx : -Infinity
    const tz = dz ? y + (axis[j + (dz < 0 ? 1 : 0)] - z) / dz : -Infinity
    const end = Math.max(bottom, tx, tz)
    const w = axis[i + 1] - axis[i],
      h = axis[j + 1] - axis[j]
    const k = dx / w + dz / h
    const diagonal = k ? y + (1 - (x - axis[i]) / w - (z - axis[j]) / h) / k : NaN
    const hit = (diagonal < top && diagonal > end && cross(diagonal)) || cross(end)
    if (hit) return hit
    if (tx >= tz) i -= Math.sign(dx)
    if (tz >= tx) j -= Math.sign(dz)
  }
}

export function reliefFrame(tile, view, yaw, elevation, lift = 0, fit = true) {
  const { point, width, height, metres, radius } = view
  const [cx, cz] = onSheet(tile.centre, point, radius)
  const cy = (surfaceAt(tile, cx, cz) ?? tile.high) + lift
  if (fit) {
    // Every ray starts above the highest post and exits below the lowest
    // one. Raise the camera only when the requested pitch would expose a
    // missing edge on a steep slope. The bound works for every azimuth.
    const reach = Math.max(0, tile.skirt - Math.hypot(cx, cz) - width * metres * 0.5)
    const relief = Math.max(tile.high - cy, cy - tile.low)
    const margin = Math.min(1, (height * metres * 0.5) / Math.max(0.001, Math.hypot(reach, relief)))
    elevation = Math.max(elevation, Math.min(1.554, Math.atan2(relief, reach) + Math.asin(margin)))
  }
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = Math.cos(elevation),
    b = Math.sin(elevation)
  function project(x, h, z) {
    const u = x - cx,
      v = z - cz
    return [
      width * 0.5 + (c * u - s * v) / metres,
      height * 0.5 + ((s * u + c * v) * b - (h - cy) * a) / metres,
    ]
  }
  function place(at, altitude) {
    if (!at) return
    const [x, z] = onSheet(tile.centre, at, radius)
    const y = altitude ?? surfaceAt(tile, x, z)
    if (y == null) return
    return project(x, y, z)
  }
  function base(u, v) {
    const right = (u - width * 0.5) * metres,
      down = ((v - height * 0.5) * metres) / b
    return [cx + c * right + s * down, cz - s * right + c * down]
  }
  function pick(u, v) {
    const [x, z] = base(u, v)
    const q = trace(tile, x, z, (s * a) / b, (c * a) / b, cy)
    return q && offsetPoint(tile.centre, q[0], -q[1], radius)
  }
  function shift(x, y) {
    const [u, v] = base(width * 0.5 - x, height * 0.5 - y)
    return offsetPoint(tile.centre, u, -v, radius)
  }
  return {
    ...view,
    place,
    pick,
    shift,
    project,
    yaw,
    elevation,
    target: [cx, cy, cz],
    direction: [s * a, b, c * a],
  }
}
