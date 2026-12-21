import { basis, scatter, tau, jitter, unitPoint } from './crust.js'
import { contactField, localPoint } from './terrainkit.js'
import { mountainBand, steep } from './escarpment.js'
import { gridBasis, fromPlane, planePoint, pitch, morphLo, morphHi } from './heightfield.js'

// Radius is an actual extra apron behind the last visible trees. The
// 160 m placement grid is not also a border for altitude or visibility.
export const standSize = 160,
  apron = 350,
  reach = 3650,
  horizon = reach + apron,
  surveyRadius = horizon + 835,
  treeStride = 13
export const standIndex = (v) => Math.round(v / standSize) * standSize

// Roots sample the same triangles as the ground. The vertex shader
// blends the per-level heights with the terrain's distance weights.
export function floorSampler(c, frame, detailed = true) {
  const { R } = c,
    { e, n, u } = frame
  const lattice = new Map()
  function post(x, z) {
    const id = x * 4294967296 + z
    const old = lattice.get(id)
    if (old !== undefined) return old
    const scale = R / Math.sqrt(R * R + x * x + z * z)
    const h = c.height(
      (R * u[0] + x * e[0] - z * n[0]) * scale,
      (R * u[1] + x * e[1] - z * n[1]) * scale,
      (R * u[2] + x * e[2] - z * n[2]) * scale,
    )
    const y = R * (scale * (1 + h / R) - 1)
    lattice.set(id, y)
    return y
  }
  // Tree roots sample up through 64 m. The second split starts at 128 m,
  // beyond the last tree. Use the same float posts as the mesh decision.
  function split(x, z, d) {
    return steep(
      Math.fround(post(x, z)),
      Math.fround(post(x + d, z)),
      Math.fround(post(x, z + d)),
      Math.fround(post(x + d, z + d)),
      d,
    )
  }
  function at(x, z, d) {
    const i = Math.floor(x / d) * d,
      j = Math.floor(z / d) * d
    const sx = (x - i) / d,
      sz = (z - j) / d
    if (detailed && mountainBand(d) && split(i, j, d)) {
      // Project from the centre onto the nearest edge. The adjacent
      // square determines whether that edge has its own midpoint.
      const dist = Math.min(sx, sz, 1 - sx, 1 - sz)
      const vertical = dist === sx || dist === 1 - sx
      const right = vertical && sx > 0.5,
        down = !vertical && sz > 0.5
      const x0 = i + (right ? d : 0),
        z0 = j + (down ? d : 0)
      const u = vertical ? 0 : d,
        v = vertical ? d : 0
      const along = vertical ? sz : sx,
        near = 1 - dist - along,
        far = along - dist
      const center = 2 * dist * post(i + d / 2, j + d / 2)
      const start = post(x0, z0),
        end = post(x0 + u, z0 + v)
      if (!split(i + (right ? 1 : -1) * v, j + (down ? 1 : -1) * u, d))
        return center + near * start + far * end
      const mid = post(x0 + u * 0.5, z0 + v * 0.5)
      return center + 2 * Math.min(near, far) * mid + Math.abs(near - far) * (along < 0.5 ? start : end)
    }
    const a = post(i, j),
      t = post(i + d, j + d)
    return sx < sz
      ? a + (t - a) * sx + (post(i, j + d) - a) * (sz - sx)
      : a + (t - a) * sz + (post(i + d, j) - a) * (sx - sz)
  }
  return { at, clear: () => lattice.clear() }
}
export function forestCache(c, origin, detailed = true) {
  const frame = gridBasis(origin),
    floor = floorSampler(c, frame, detailed)
  let data,
    count = 0,
    oldX,
    oldZ
  function replenish(x, z) {
    const at = fromPlane(frame, c.R, x, z)
    oldX = x
    oldZ = z
    floor.clear()
    const features = [],
      hazards = []
    scatter(c, at, surveyRadius, (v) => {
      // Keep the actual survey height, even outside the current level
      // of detail. Include service towers rendered by the port, too.
      const p = unitPoint(v.at, c.R)
      hazards.push(p[0], p[1], p[2], v.h + v.rise, v.width, v.kind)
      if (v.kind === 5) return
      const [px, y, pz] = localPoint(frame, c.R, v.at, v.h)
      const [u, n] = planePoint(frame, c.R, v.at)
      features.push(
        px,
        y,
        pz,
        v.kind,
        v.rise,
        v.width,
        v.salt / 4294967296,
        u,
        n,
        NaN,
        NaN,
        NaN,
        NaN,
        NaN,
        NaN,
      )
    })
    data = new Float64Array(features)
    count = data.length / 15
    return { at, points: new Float64Array(hazards) }
  }
  function update(x, z) {
    const soundings = !data || Math.hypot(x - oldX, z - oldZ) > 740 ? replenish(x, z) : null
    const items = new Float32Array(count * treeStride)
    let used = 0
    for (let i = 0; i < data.length; i += 15) {
      const u = data[i + 7],
        v = data[i + 8]
      const dx = u - x,
        dz = v - z
      if (dx * dx + dz * dz > horizon * horizon) continue
      const r = Math.max(Math.abs(dx), Math.abs(dz))
      for (let k = 0; k < 7; k++) items[used + k] = data[i + k]
      for (let k = 0; k < 6; k++) {
        const d = pitch(k)
        const j = i + 9 + k
        if (
          !Number.isFinite(data[j]) &&
          r <= morphHi * d + apron + 8 &&
          (!k || r >= morphLo * d * 0.5 - apron - 8)
        )
          data[j] = floor.at(u, v, d)
        items[used + 7 + k] = Number.isFinite(data[j]) ? data[j] : data[i + 1]
      }
      used += treeStride
    }
    const instances = items.subarray(0, used)
    const shade = contactField(c, origin, instances, x, z, treeStride)
    return { x, z, instances, shade, soundings }
  }
  return { update }
}

// Roots use globally addressed cells, so a patch crossing cannot change
// an individual tuft. The ornamental blades fit below skid clearance.
function service(x, z) {
  const d = Math.hypot(x, z)
  if (d < 51) return true
  if (d > 111) return false
  for (const [a, b, u, v] of [
    [-29, -33, -75, -38],
    [-27, 36, -68, 47],
    [32, -27, 74, -42],
    [27, 35, 83, 29],
    [0, -44, 0, -91],
  ]) {
    const p = u - a,
      q = v - b
    const s = Math.max(0, Math.min(1, ((x - a) * p + (z - b) * q) / (p * p + q * q)))
    if (Math.hypot(x - a - s * p, z - b - s * q) < 4.25) return true
  }
  return false
}

// Grass fades by 79 m. Retain nine cells on each axis so a turn
// does not expose the edge. Only the entering cells cross the worker.
export const vergeSize = 64,
  vergeRings = 4,
  vergeEdge = (vergeRings + 0.5) * vergeSize
export const vergeIndex = (x) => Math.round(x / vergeSize) * vergeSize
export function vergeCache(c, origin) {
  const frame = gridBasis(origin),
    floor = floorSampler(c, frame)
  const radius = c.R,
    r = vergeSize * Math.SQRT1_2,
    inc = 1.16
  const rows = Math.ceil((Math.PI * radius) / inc),
    step = Math.PI / rows
  const half = Math.ceil(r / (step * radius)) + 2
  const pads = c.chart.sites.map((v) => ({ pos: localPoint(frame, radius, v.at, v.h), axis: basis(v.at) }))
  function cell(cx, cz) {
    const at = fromPlane(frame, c.R, cx, cz)
    const row = Math.floor((at[0] + Math.PI * 0.5) / step)
    const zone = pads.find(({ pos: p }) => Math.hypot(p[0] - cx, p[2] - cz) < r + 116)
    const roots = []
    for (let i = Math.max(0, row - half); i <= Math.min(rows - 1, row + half); i++) {
      const count = Math.max(1, Math.round((tau * radius * Math.sin((i + 0.5) * step)) / inc))
      const dw = tau / count,
        col = Math.floor((at[1] + Math.PI) / dw)
      const extent = Math.abs(at[0]) + (2 * r) / radius > Math.PI * 0.5 ? count : half * 2
      for (let j = 0; j < Math.min(extent * 2 + 1, count); j++) {
        const k = (((col - extent + j) % count) + count) % count
        const id = c.seed + Math.imul(i, 0x5d9b9cf3) + Math.imul(k, 0x63d83595)
        if (jitter(id) < -0.23) continue
        const p = [
          (i + 0.5 + jitter(id + 1) * 0.49) * step - Math.PI * 0.5,
          (k + 0.5 + jitter(id + 2) * 0.49) * dw - Math.PI,
        ]
        const [u, v] = planePoint(frame, radius, p)
        if (vergeIndex(u) !== cx || vergeIndex(v) !== cz) continue
        if (zone) {
          const [x, , z] = localPoint(zone.axis, radius, p)
          if (service(x, z)) continue
        }
        const h = floor.at(u, v, 2)
        const elev = Math.sqrt((radius + h) ** 2 * (1 + (u * u + v * v) / (radius * radius))) - radius
        if (elev < 4 || elev > 721) continue
        roots.push(
          u * (1 + h / radius),
          h,
          v * (1 + h / radius),
          3.14 * jitter(id + 31),
          0.5 + 0.36 * jitter(id + 8),
          jitter(id + 9),
        )
      }
    }
    return { x: cx, z: cz, instances: new Float32Array(roots) }
  }
  let lastX, lastZ
  function update(x, z, complete = false) {
    const cells = []
    floor.clear()
    for (let i = -vergeRings; i <= vergeRings; i++) {
      for (let j = -vergeRings; j <= vergeRings; j++) {
        const cx = x + i * vergeSize,
          cz = z + j * vergeSize
        if (!complete && Math.abs(lastX - cx) < vergeEdge && Math.abs(lastZ - cz) < vergeEdge) continue
        cells.push(cell(cx, cz))
      }
    }
    lastX = x
    lastZ = z
    return { x, z, cells }
  }
  return { update }
}

// Forecast replies may arrive before a turn. Keep a short history of
// complete footprints, then show the one nearest the aircraft. Shared
// cells retain their instance buffers; a returning strip costs no upload
// request. The worker still describes changes from its last reply.
export function coverQueue(limit) {
  const frames = []
  let active
  function reset() {
    frames.length = 0
    active = undefined
  }
  function push(payload) {
    const last = frames.at(-1)
    if (payload.cells) {
      const side = vergeRings * 2 + 1
      if (last && payload.cells.length < side * side) {
        const overlap = last.cells.filter(
          (q) => Math.abs(q.x - payload.x) < vergeEdge && Math.abs(q.z - payload.z) < vergeEdge,
        )
        payload = { ...payload, cells: overlap.concat(payload.cells) }
      }
    } else if (!payload.soundings && last) payload = { ...payload, soundings: last.soundings }
    frames.push(payload)
    if (frames.length > limit) frames.shift()
  }
  function has(x, z) {
    return (active?.x === x && active.z === z) || frames.some((p) => p.x === x && p.z === z)
  }
  function take(x, z) {
    let pick = active
    const dist = (p) => Math.hypot(x - p.x, z - p.z)
    let best = pick ? dist(pick) : Infinity
    for (const f of frames) {
      const d = dist(f)
      if (d + 2 < best) {
        best = d
        pick = f
      }
    }
    if (pick !== active) {
      active = pick
      return pick
    }
  }
  return { has, push, take, reset }
}
