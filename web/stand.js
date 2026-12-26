import { riverCode } from './riffle.js'
import { parentHeight, parentMask } from './pasture.js'
import { service } from './yardroads.js'
import { plantingFrame } from './planting.js'
import { groveCode } from './greenwood.js'
import { forestStamps, understory, litterStride, firstCoastal } from './litter.js'
import { basis, scatter, tau, jitter, unitPoint, rockNoise } from './crust.js'
import { contactField, localPoint } from './terrainkit.js'
import { mountainBand, refineCell } from './escarpment.js'
import {
  gridBasis,
  fromPlane,
  planePoint,
  pitch,
  morphLo,
  morphHi,
  springReverse,
  springOuter,
  springBounds,
  baseStep,
} from './heightfield.js'

import {
  standSize,
  apron,
  bankMargin,
  rapidMargin,
  horizon,
  surveyRadius,
  treeStride,
} from './standlimits.js'
export * from './standlimits.js'
const standBuffer = (wide, rapid) => (wide ? (rapid ? rapidMargin : bankMargin) : 0)
export const standIndex = (v) => Math.round(v / standSize) * standSize

function sampleHeight(c, frame) {
  const { R } = c,
    { e, n, u } = frame
  return (x, z) => {
    const scale = R / Math.sqrt(R * R + x * x + z * z)
    const h = c.height(
      (R * u[0] + x * e[0] - z * n[0]) * scale,
      (R * u[1] + x * e[1] - z * n[1]) * scale,
      (R * u[2] + x * e[2] - z * n[2]) * scale,
    )
    return R * (scale * (1 + h / R) - 1)
  }
}
// Roots sample the same triangles as the ground. The vertex shader
// blends the per-level heights with the terrain's distance weights.
export function floorSampler(c, frame, detailed = true, close = true) {
  const inset = springBounds(c, frame)
  const read = sampleHeight(c, frame),
    lattice = new Map()
  function post(x, z) {
    const id = x * 4294967296 + z
    const old = lattice.get(id)
    if (old !== undefined) return old
    const y = read(x, z)
    lattice.set(id, y)
    return y
  }
  // Tree roots sample up through 64 m. The second split starts at 128 m,
  // beyond the last tree. Use the same float posts as the mesh decision.
  const bed = (x, z) => Math.fround(post(x, z))
  function split(x, z, d) {
    return refineCell(bed, x, z, d, d)
  }
  function at(x, z, d, blade = false) {
    // The inner two-metre triangles and their diagonal choice persist
    // across every near sheet. Only the outer stitching strip and the
    // 64 m parent follow the reduced grid.
    const shelf =
      inset &&
      d <= springOuter &&
      x >= inset.x0 + baseStep &&
      x < inset.x1 - baseStep &&
      z >= inset.z0 + baseStep &&
      z < inset.z1 - baseStep
    if (shelf) d = baseStep
    const west = Math.floor(x / d) * d,
      j = Math.floor(z / d) * d
    const reverse = shelf && springReverse((west - inset.x0) / d, (j - inset.z0) / d)
    const along = reverse ? -d : d
    const i = reverse ? west + d : west
    const sx = (x - i) / along,
      sz = (z - j) / d
    if (!shelf && !blade && detailed && mountainBand(d, close) && split(i, j, d)) {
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
      t = post(i + along, j + d)
    const south = sx < sz
    const b = south ? post(i, j + d) : post(i + along, j)
    const h = south ? a + (t - a) * sx + (b - a) * (sz - sx) : a + (t - a) * sz + (b - a) * (sx - sz)
    if (blade) {
      // A sprig can land on the opposite triangle or in another cell.
      // Remove the radial component before checking its actual footing.
      const curvature = (c.R + h) / (c.R * c.R + x * x + z * z)
      const gx = (south ? t - b : b - a) / along + x * curvature
      const gz = (south ? b - a : t - b) / d + z * curvature
      if (gx * gx + gz * gz >= grassLimit) return null
    }
    return h
  }
  return { at, blade: (x, z) => at(x, z, 2, true), clear: () => lattice.clear() }
}
export function surveySeed(seed, salt) {
  const index = (salt - seed) >>> 0
  // A margin on either side keeps all five slots distinct, including
  // a chart with a salt straddling the end of uint32.
  const spin = (Math.imul((salt ^ (salt >>> 16)) >>> 0, 0x9e3779b1) >>> 0) / 4294967296
  return (index + 0.04 + 0.92 * spin) / 5
}
// A sandstone window needs a long enough lintel and sound piers.
// Most of the remaining, narrow formations are unbroken fins.
export function remnantSeed(feature) {
  const a = feature.salt / 4294967296
  if (a < 0.5 || a >= 0.75) return a
  const ratio = feature.rise / feature.width
  if (a >= 0.67 && a < 0.71 && ratio >= 1.23 && ratio <= 2.74) return 0.504 + 0.242 * ((a - 0.67) / 0.04)
  const pick = jitter(feature.salt + 135792)
  const slot = pick < -0.673 ? 0 : pick > 0.39 ? 3 : 1
  return (slot + 0.016 + 0.968 * ((a - 0.5) * 4)) / 4
}
// Set the lowland flag before the tangent frame and float32 conversion.
// A coastal summit on the edge of the biome must keep its species on a
// rebase. Keep the server salt in [0,1) for every other placement.
export function treeSeed(terrain, feature) {
  const seed = feature.salt / 4294967296
  if (terrain === 0 && feature.h < 123 + 71 * jitter(feature.salt + 10047)) return -1 - seed
  return seed
}
export function forestCache(c, origin, detailed = true, close = true, projected = true) {
  const frame = gridBasis(origin),
    floor = floorSampler(c, frame, detailed, close)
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
        // Geological sites use consecutive uint32 salts. Encode their
        // survey slots before the worker narrows the array to float32.
        v.kind === 4
          ? surveySeed(c.seed, v.salt)
          : v.kind === 3 && c.terrain === 5
            ? remnantSeed(v)
            : v.kind === 1
              ? c.terrain === 7
                ? groveCode(c.seed, v, p)
                : treeSeed(c.terrain, v)
              : Number.isFinite(v.stage)
                ? v.ledge
                  ? -riverCode(v)
                  : riverCode(v)
                : v.salt / 4294967296,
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
  function update(x, z, complete = false, wide = false, rapid = false) {
    // Refill the survey one buffer sooner so its far edge still covers
    // every tree and obstacle included in the larger stand.
    const buffer = standBuffer(wide, rapid)
    const cover = horizon + buffer
    const zone = apron + buffer
    const soundings =
      !data || complete || Math.hypot(x - oldX, z - oldZ) > 740 - buffer ? replenish(x, z) : null
    const items = new Float32Array(count * treeStride)
    let used = 0
    for (let i = 0; i < data.length; i += 15) {
      const u = data[i + 7],
        v = data[i + 8]
      const dx = u - x,
        dz = v - z
      if (dx * dx + dz * dz > cover * cover) continue
      const r = Math.max(Math.abs(dx), Math.abs(dz))
      for (let k = 0; k < 7; k++) items[used + k] = data[i + k]
      for (let k = 0; k < 6; k++) {
        const d = pitch(k)
        const j = i + 9 + k
        if (
          !Number.isFinite(data[j]) &&
          r <= morphHi * d + zone + 8 &&
          (!k || r >= morphLo * d * 0.5 - zone - 8)
        )
          data[j] = floor.at(u, v, d)
        items[used + 7 + k] = Number.isFinite(data[j]) ? data[j] : data[i + 1]
      }
      used += treeStride
    }
    const instances = items.subarray(0, used)
    const shade = contactField(c, origin, instances, x, z, treeStride, projected)
    return { x, z, instances, shade, soundings, projected, buffer }
  }
  return { update }
}

// Keep a halo beyond the blade fade. The outer cells are CPU data only,
// shared between forecast replies and uploaded near the camera.
// The outer foliage silhouettes need two more 64 m cells per side.
// Leave at least the former 337 m of turn reserve beyond their fade.
// Grass thins on the shoulders above a 1:2 grade. Allow narrow benches
// on a steep hillside, but never a root above a 1:1 grade.
const grassLimit = 1
export const bladeReach = 79,
  vergeReach = 204,
  vergeTop = 721,
  vergeFade = 126,
  vergeCeiling = vergeTop + vergeFade + 2,
  vergeSize = 64,
  vergeRings = 8,
  vergeExtra = 2,
  vergeEdge = (vergeRings + 0.5) * vergeSize
const spareRings = (wide, rapid) => (wide ? vergeExtra + Number(rapid) : 0)
export const vergeIndex = (x) => Math.round(x / vergeSize) * vergeSize
export function vergeCache(c, origin, rings = vergeRings, relative = true, close = true) {
  const ice = c.terrain === 3
  const lava = c.terrain === 2
  const lunar = c.terrain === 4
  const scree = ice || lava || lunar || c.terrain === 5
  const baseEdge = (rings + 0.5) * vergeSize
  const frame = gridBasis(origin),
    read = sampleHeight(c, frame)
  // The grass always uses the two-metre grid. All points in a cell
  // share these 33 by 33 posts, including the far east and south edges.
  const side = vergeSize / 2 + 1
  const grid = new Float64Array(side * side)
  function post(index, x, z) {
    if (Number.isNaN(grid[index])) grid[index] = read(x, z)
    return grid[index]
  }
  let dx, dz
  function ground(x, z, cx, cz) {
    const i = Math.floor(x / 2) * 2,
      j = Math.floor(z / 2) * 2
    const sx = (x - i) * 0.5,
      sz = (z - j) * 0.5
    const idx = ((j - cz + vergeSize * 0.5) * side + i - cx + vergeSize * 0.5) / 2
    const a = post(idx, i, j),
      t = post(idx + side + 1, i + 2, j + 2)
    if (sx < sz) {
      const s = post(idx + side, i, j + 2)
      dx = (t - s) * 0.5
      dz = (s - a) * 0.5
      return a + (t - a) * sx + (s - a) * (sz - sx)
    }
    const e = post(idx + 1, i + 2, j)
    dx = (e - a) * 0.5
    dz = (t - e) * 0.5
    return a + (t - a) * sz + (e - a) * (sx - sz)
  }
  const radius = c.R,
    r = vergeSize * Math.SQRT1_2,
    inc = 1.16
  const rows = Math.ceil((Math.PI * radius) / inc),
    step = Math.PI / rows
  const half = Math.ceil(r / (step * radius)) + 2
  const pads = c.chart.sites.map((v) => ({ pos: localPoint(frame, radius, v.at, v.h), axis: basis(v.at) }))
  // The second pass uses 4 m posts. The outermost portrait retires
  // at 204 m, ahead of the next split at 236 m. Both grids share the
  // cell's original samples, including the diagonal at its boundary.
  let tileX, tileZ, splits
  function edge(x, z) {
    return read(tileX + x * 4 - vergeSize * 0.5, tileZ + z * 4 - vergeSize * 0.5)
  }
  function vertex(x, z) {
    return post((z * side + x) * 2, tileX + x * 4 - vergeSize * 0.5, tileZ + z * 4 - vergeSize * 0.5)
  }
  function resolve() {
    if (close === true && !splits) splits = parentMask(vergeSize, vertex, edge)
    return splits
  }
  function parent(x, z) {
    return parentHeight(
      vertex,
      resolve(),
      (x - tileX + vergeSize * 0.5) * 0.25,
      (z - tileZ + vergeSize * 0.5) * 0.25,
    )
  }
  const stamp = forestStamps(radius, plantingFrame(radius, origin), parent)
  function looseGrid(cx, cz) {
    // One extra post outside each side lets grass or a loose fragment land
    // across a tile edge without waiting for a neighbour to arrive.
    // Store the same interpolated surface as the visible triangle grid.
    const field = new Float32Array((side + 2) ** 2)
    for (let i = -1; i <= side; i++) {
      for (let j = -1; j <= side; j++) {
        const x = cx + 2 * j - vergeSize * 0.5,
          z = cz + 2 * i - vergeSize * 0.5
        field[(i + 1) * (side + 2) + j + 1] =
          i < 0 || i === side || j < 0 || j === side ? read(x, z) : post(i * side + j, x, z)
      }
    }
    return field
  }
  function hasRushes(floor) {
    for (let j = 20; j < floor.length; j += litterStride) {
      if (floor[j] >= 16 && floor[j] < firstCoastal) return true
    }
    return false
  }
  function cell(cx, cz) {
    splits = undefined
    tileX = cx
    tileZ = cz
    const at = fromPlane(frame, c.R, cx, cz)
    const row = Math.floor((at[0] + Math.PI * 0.5) / step)
    const polar = Math.abs(at[0]) + (2 * r) / radius > Math.PI * 0.5
    const zone = pads.find(({ pos: p }) => Math.hypot(p[0] - cx, p[2] - cz) < r + 116)
    grid.fill(NaN)
    const roots = [],
      inclines = [],
      floor = [],
      bars = []
    for (let i = Math.max(0, row - half); i <= Math.min(rows - 1, row + half); i++) {
      const count = Math.max(1, Math.round((tau * radius * Math.sin((i + 0.5) * step)) / inc))
      const dw = tau / count,
        col = Math.floor((at[1] + Math.PI) / dw)
      // The inverse gnomonic projection is a contraction. A disk around
      // this cell contains all its roots, even at the edge of the chart.
      // Bound longitude with the haversine identity and a half-row of
      // latitude jitter. Keep full circles at the poles.
      const latitude = (i + 0.5) * step - Math.PI * 0.5
      const gap = Math.max(0, Math.abs(latitude - at[0]) - 0.5 * step)
      const room = (r / (2 * radius)) ** 2 - Math.sin(gap * 0.5) ** 2
      if (room < 0) continue
      const cross = Math.cos(at[0]) * Math.cos(Math.abs(latitude) + 0.5 * step)
      const angle = cross <= room ? Math.PI : 2 * Math.asin(Math.sqrt(room / cross))
      const extent = polar ? count : count <= 4 * half + 1 ? half * 2 : Math.ceil(angle / dw) + 1
      for (let j = 0; j < Math.min(extent * 2 + 1, count); j++) {
        const k = (((col - extent + j) % count) + count) % count
        const id = c.seed + Math.imul(i, 0x5d9b9cf3) + Math.imul(k, 0x63d83595)
        if (jitter(id) < (ice ? 0.113 : lunar ? -0.16 : scree ? 0.178 : -0.23)) continue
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
        const h = ground(u, v, cx, cz)
        if (scree) {
          // Wind sweeps the fine sand clean in patches. Keep the chips
          // under the skids and taper their weight up a gully side.
          // The same geography is sampled on either side of a chart cut.
          const curvature = (radius + h) / (radius * radius + u * u + v * v)
          const gx = dx + u * curvature,
            gz = dz + v * curvature
          const grade = gx * gx + gz * gz
          if (grade > 0.44 || (lava && c.liquid && h < 0.125)) continue
          const [x, y, z] = unitPoint(p, radius)
          const patch = rockNoise(c.seed + 278, x, y, z, 11.48)
          const field = rockNoise(c.seed + 515, x, y, z, 65.4)
          const cover = 0.79 * patch + 0.47 * field + Math.min(0.48, grade * 3.9)
          if (cover < (lunar ? -0.056 : 0.062) + 0.371 * jitter(id + 539)) continue
          const run = 0.5 + 0.5 * jitter(id + 45)
          const stretch = ice
            ? 0.188 + 0.75 * run * run
            : lava
              ? 0.195 + 1.04 * run * run
              : 0.19 + (0.83 + 0.38 * Math.min(0.871, cover)) * run * run
          roots.push(
            u * (1 + h / radius) - (relative ? cx : 0),
            h,
            v * (1 + h / radius) - (relative ? cz : 0),
            ice ? 0.51 + 0.41 * field + 0.269 * jitter(id + 19) : Math.PI * jitter(id + 19),
            stretch,
            Math.min(1, Math.max(-1, jitter(id + 9) * 0.821 + field * 0.46)),
          )
          inclines.push(Math.round(gx * 12288), Math.round(gz * 12288))
          continue
        }
        const altitude = Math.sqrt((radius + h) ** 2 * (1 + (u * u + v * v) / (radius * radius))) - radius
        const elev = altitude - (c.channels ? c.bank(p, altitude) : 0)
        understory(floor, c, p, id, u, h, v, elev, dx, dz, stamp, altitude)
        // Small lenses of gravel in the splash zone. Keep only the
        // anchor in the worker reply. The local grid has a two-metre
        // border so every displaced pebble can sample its own triangle.
        if ((c.terrain === 7 || c.terrain === 0) && elev > -1.74 && elev < 4.85 && dx * dx + dz * dz < 0.89) {
          const q = unitPoint(p, radius)
          const patch = rockNoise(c.seed + 1544, ...q, 12.41) + 0.48 * rockNoise(c.seed + 1547, ...q, 3.71)
          const distance = Math.abs(elev - 0.39)
          const exposed = c.terrain === 0 && altitude - elev < 2.8
          const bank = (0.87 + 0.77 * patch - 0.089 * distance) * (exposed ? 0.51 : 1)
          if (0.565 + 0.565 * jitter(id + 339) < bank)
            bars.push(u - cx, v - cz, id >>> 8, Math.max(0.1, Math.min(1.32, bank)), altitude - elev, h)
        }
        if (elev < 4 || elev > vergeTop) continue
        // Wet hollows grow dense, pale meadow. Dry crests and steep
        // shoulders break it into patches. The climate follows the
        // same planet-wide field as the ferns, even across a chart edge.
        const [east, high, north] = unitPoint(p, radius)
        const moisture = rockNoise(c.seed + 130, east, high, north, 13.5)
        // Subtract the chart's own slope (up to 15 mm per metre)
        // before measuring exposure or packing a gradient. An origin
        // change otherwise resizes and tilts every blade in the view.
        const curvature = (radius + h) / (radius * radius + u * u + v * v)
        const gx = dx + u * curvature,
          gz = dz + v * curvature
        const exposure = gx * gx + gz * gz
        if (exposure > 0.25 && exposure >= 0.25 + (grassLimit - 0.25) * (0.5 + 0.5 * jitter(id + 982)))
          continue
        const vigour = Math.max(0.05, Math.min(1.64, 0.88 + 0.86 * moisture - 0.53 * exposure))
        inclines.push(
          Math.round(Math.max(-32767, Math.min(32767, 12288 * gx))),
          Math.round(Math.max(-32767, Math.min(32767, 12288 * gz))),
        )
        // Subtract the centre in double precision. A blade near the end
        // of a 56 km chart would otherwise lose millimetres here and
        // again when projected in the vertex shader.
        roots.push(
          u * (1 + h / radius) - (relative ? cx : 0),
          h,
          v * (1 + h / radius) - (relative ? cz : 0),
          3.14 * jitter(id + 31),
          (0.49 + 0.317 * jitter(id + 8)) * (0.263 + 0.811 * vigour),
          jitter(id + 9),
        )
      }
    }
    return {
      x: cx,
      z: cz,
      relative,
      ...(!scree && roots.length && { splits: resolve() }),
      ...((((lunar || !scree) && roots.length) || bars.length || hasRushes(floor)) && {
        loose: looseGrid(cx, cz),
      }),
      ...(bars.length && { bars: new Float32Array(bars) }),
      instances: new Float32Array(roots),
      inclines: new Int16Array(inclines),
      understory: new Float32Array(floor),
    }
  }
  // The outgoing strip overlaps the old square, even if the new square
  // is larger or smaller. No cell is generated twice on a resize.
  let lastX, lastZ, lastEdge
  function update(x, z, complete = false, wide = false, rapid = false) {
    const cells = []
    const extra = spareRings(wide, rapid)
    const count = rings + extra
    const buffer = extra * vergeSize
    for (let i = -count; i <= count; i++) {
      for (let j = -count; j <= count; j++) {
        const cx = x + i * vergeSize,
          cz = z + j * vergeSize
        if (!complete && Math.abs(lastX - cx) < lastEdge && Math.abs(lastZ - cz) < lastEdge) continue
        cells.push(cell(cx, cz))
      }
    }
    lastX = x
    lastZ = z
    lastEdge = baseEdge + buffer
    return { x, z, cells, buffer }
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
      const edge = vergeEdge + (payload.buffer || 0)
      const side = (2 * edge) / vergeSize
      if (last && payload.cells.length < side * side) {
        const overlap = last.cells.filter(
          (q) => Math.abs(q.x - payload.x) < edge && Math.abs(q.z - payload.z) < edge,
        )
        payload = { ...payload, cells: overlap.concat(payload.cells) }
      }
    } else if (!payload.soundings && last) payload = { ...payload, soundings: last.soundings }
    // Resize replies are relative to the previous footprint. Finish
    // assembling the new one before releasing its duplicate at rest.
    if (last && last.x === payload.x && last.z === payload.z) frames.pop()
    frames.push(payload)
    if (frames.length > limit) frames.shift()
  }
  function has(x, z) {
    return (active?.x === x && active.z === z) || frames.some((p) => p.x === x && p.z === z)
  }
  function take(x, z, wide, rapid = false) {
    let pick = active
    // Grass fills a square. A strip that is closer in a straight line
    // may still end sooner along the axis facing the camera.
    const dist = (p) =>
      p.cells ? Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) : Math.hypot(x - p.x, z - p.z)
    let best = pick ? dist(pick) : Infinity
    const mismatch = (f) => {
      const requested = f.cells ? vergeSize * spareRings(wide, rapid) : standBuffer(wide, rapid)
      return Math.abs(requested - (f.buffer || 0))
    }
    for (const f of frames) {
      const d = dist(f)
      // A launch may request both larger sizes before either arrives.
      // Use the intermediate reply immediately on a tie, and prefer
      // the requested width once it is ready (also when shrinking).
      if (d + 2 < best || (d === best && mismatch(f) < mismatch(pick))) {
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
