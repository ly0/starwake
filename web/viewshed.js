// Cull the camera draw in terrain-chart coordinates. Each 16x16 patch
// contains both endpoints of the geomorph, the entire water displacement
// and the additional shoreline posts. Keep the original triangle order
// for the wet film, including the diagonal joins at finer grid levels.
import * as T from 'three'
import { half, line, stride, indices } from './heightfield.js'

const span = 16
const across = (line - 1) / span
const blocks = across * across
const cells = line - 1
let regular

function offset(rows, x, z) {
  return rows ? rows[z * line + x] : 6 * (z * cells + x)
}

function scan(box, mesh, i, marked, water, radius, terrain) {
  const { vertices: a, faces, rows } = mesh
  const left = (i % across) * span,
    top = Math.floor(i / across) * span
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity
  let seaMin = Infinity,
    seaMax = -Infinity,
    low = 0,
    high = 0
  const size = terrain ? terrain.span : span
  // Scan the same topology for visibility and the lower bound on
  // ridge elevation. Refine only those sheets that can hide clouds.
  for (let row = top; row < top + span; row += size) {
    for (let column = left; column < left + span; column += size) {
      let lowY = Infinity,
        highY = -Infinity
      const id = terrain ? (row / size) * terrain.across + column / size : i
      for (let z = row; z < row + size; z++) {
        const end = offset(rows, column + size, z)
        for (let k = offset(rows, column, z); k < end; k++) {
          const v = faces[k]
          if (marked[v] === id + 1) continue
          marked[v] = id + 1
          const p = v * stride
          x0 = Math.min(x0, a[p], a[p + 10])
          x1 = Math.max(x1, a[p], a[p + 10])
          lowY = Math.min(lowY, a[p + 1], a[p + 11])
          highY = Math.max(highY, a[p + 1], a[p + 11])
          z0 = Math.min(z0, a[p + 2], a[p + 12])
          z1 = Math.max(z1, a[p + 2], a[p + 12])
          if (water) {
            seaMin = Math.min(seaMin, a[p + 1] - a[p + 3], a[p + 11] - a[p + 13])
            seaMax = Math.max(seaMax, a[p + 1] - a[p + 3], a[p + 11] - a[p + 13])
            low = Math.min(low, a[p + 3], a[p + 13])
            high = Math.max(high, a[p + 3], a[p + 13])
          }
        }
      }
      if (terrain) {
        terrain.layers[2 * id] = lowY
        terrain.layers[2 * id + 1] = highY
      }
      y0 = Math.min(y0, lowY)
      y1 = Math.max(y1, highY)
    }
  }
  // The two meshes share vertices, but not their final positions.
  // Keep the opaque surface tight around both ends of the geomorph.
  if (!Number.isFinite(x0 + y0 + z0 + x1 + y1 + z1 + high + low + radius)) {
    box.makeEmpty()
    water?.makeEmpty()
    return
  }
  const depth = Math.max(high, -low)
  const up = radius + y0
  const x = Math.max(-x0, x1),
    z = Math.max(-z0, z1)
  const guard = 2 + Math.max(x, z, -y0, y1, depth) * 0.00001
  box.min.set(x0, y0, z0)
  box.max.set(x1, y1, z1)
  box.expandByScalar(guard)
  if (!water) return
  // For p=mix(position,parent,t) and bed=mix(h,hParent,t), p.y-bed
  // is affine in t. The only vertical remainder before wave motion
  // is bed*(1-normal.y); bound it by the steepest radial direction.
  const sx = depth * (up > 0 ? Math.min(1, x / up) : 1)
  const sz = depth * (up > 0 ? Math.min(1, z / up) : 1)
  const bend = up > 0 ? 1 - up / Math.sqrt(up * up + x * x + z * z) : 2
  water.min.set(x0 - sx, seaMin + low * bend, z0 - sz)
  water.max.set(x1 + sx, seaMax + high * bend, z1 + sz)
  water.expandByScalar(guard)
  // Either height sample can be the active one during a LOD transition.
  // Leave room for the moving crest at a nearly dry shoreline.
  return low <= 1.35
}

// Cover the projected sub-pixel gaps between one edge and its two
// half-edges. Connect only points coincident at full geomorph. An odd
// post that exists on BOTH grids follows the surveyed peak instead.
export function seamFaces(vertices, posts, storage = new Uint32Array(cells * 18)) {
  let n = 0
  const w = 2 * cells + 1
  function bridge(a, b, c) {
    for (let k = 10; k <= 12; k++)
      if (
        Math.fround((vertices[a * stride + k] + vertices[c * stride + k]) * 0.5) !==
        vertices[b * stride + k]
      )
        return
    storage[n++] = a
    storage[n++] = b
    storage[n++] = c
  }
  function connect(i, d, j, t) {
    bridge(i, i + d, i + 2 * d)
    if (!posts) return
    const left = posts[j + t],
      right = posts[j + 3 * t]
    if (left > 0) bridge(i, left, i + d)
    if (right > 0) bridge(i + d, right, i + 2 * d)
  }
  for (let i = 0; i < cells; i += 2) {
    connect(i, 1, 2 * i, 1)
    connect(cells * line + i + 2, -1, 2 * (cells * w + i + 2), -1)
    connect(line * (i + 2), -line, 2 * (i + 2) * w, -w)
    connect(line * i + cells, line, 2 * (i * w + cells), w)
  }
  return storage.subarray(0, n)
}

function stitch(out, source, mask) {
  const { faces, rows } = source
  let first = 0,
    index = 0,
    skip = true
  for (let z = 0; z < cells; z++) {
    const base = Math.floor(z / span) * across
    for (let i = 0; i < across; i++) {
      const visible = mask[base + i]
      if (skip !== !!visible) continue
      const p = offset(rows, i * span, z)
      if (visible) first = p
      else {
        out.set(faces.subarray(first, p), index)
        index += p - first
      }
      skip = !visible
    }
  }
  if (!skip) {
    const end = offset(rows, cells, cells - 1)
    out.set(faces.subarray(first, end), index)
    index += end - first
  }
  return index
}

export function screenSheet(geometry, hillsize = 0) {
  const bounds = Array.from({ length: blocks }, () => new T.Box3())
  let sea
  function bucket() {
    return { mask: new Uint8Array(blocks), wanted: new Uint8Array(blocks), screen: null, dirty: true }
  }
  const wetted = new Uint8Array(blocks)
  const reflected = bucket(),
    shore = bucket(),
    ocean = bucket(),
    sun = bucket()
  const terrain = hillsize
    ? { span: hillsize, across: cells / hillsize, layers: new Float32Array(2 * (cells / hillsize) ** 2) }
    : null
  let data,
    marked,
    next = blocks
  const edges = terrain ? new Uint32Array(cells * 18) : null
  function load({ vertices, faces, rows }, posts) {
    if (!faces) regular ??= indices()
    const seams = edges ? seamFaces(vertices, posts, edges) : null
    data = { vertices, faces: faces || regular, rows, seams }
    reflected.dirty = shore.dirty = ocean.dirty = sun.dirty = true
    next = 0
  }
  function build(budget, radius, wet) {
    if (!data || next === blocks || budget <= 0) return 0
    const count = data.vertices.length / stride
    if (!marked || marked.length < count)
      marked = terrain ? new Uint16Array(count) : new Uint8Array(count)
    else if (!next) marked.fill(0)
    if (wet) sea ??= Array.from({ length: blocks }, () => new T.Box3())
    const first = next,
      end = Math.min(blocks, first + budget)
    for (; next < end; next++)
      wetted[next] = scan(bounds[next], data, next, marked, wet ? sea[next] : undefined, radius, terrain) ? 1 : 0
    return next - first
  }
  geometry.addEventListener('dispose', () => {
    for (const bin of [shore, ocean, sun, reflected]) {
      bin.screen?.dispose()
      bin.screen = null
    }
    data = undefined
    marked = undefined
    next = blocks
  })
  const combined = new T.Box3()
  function select(frustum, x, z, part = 'both', margin) {
    const bin = part === 'sun' ? sun : part === 'liquid' ? ocean : part === 'mirror' ? reflected : shore
    // Only the camera closes the short edges between grid levels.
    // Preserve the shadow caster's original topology on every cut.
    const seams = bin !== sun && data?.seams
    let shared = bin === ocean && !shore.dirty && shore.screen
    const { mask, wanted } = bin
    let { screen } = bin
    // The outer seam also covers a freshly loaded sheet, while the
    // interior visibility bounds are still being built over several frames.
    if (!data || (next < blocks && !seams) || !geometry.index || geometry.drawRange.count === 0)
      return geometry
    const hole = x != null
    const left = hole ? half / 2 + x : 0,
      top = hole ? half / 2 + z : 0
    if (hole && (!Number.isInteger(left / span) || !Number.isInteger(top / span))) return geometry
    let rejected = 0,
      needed = 0,
      missing = 0,
      surplus = 0,
      extra = 0
    for (let i = 0; i < blocks; i++) {
      const u = (i % across) * span,
        v = Math.floor(i / across) * span
      const active = !(hole && u >= left && u < left + half && v >= top && v < top + half)
      const surface =
        part === 'both' && sea && next === blocks
          ? combined.copy(bounds[i]).union(sea[i])
          : bin === ocean && sea
            ? sea[i]
            : bounds[i]
      const keep = active && (next < blocks || surface.isEmpty() || frustum.intersectsBox(surface))
      if (keep) {
        needed++
        if (!mask[i]) missing++
      } else {
        if (active) rejected++
        if (mask[i]) surplus++
      }
      const ahead = margin && active && !keep && margin.intersectsBox(surface)
      wanted[i] = keep ? 1 : ahead ? 2 : 0
      if (ahead) extra++
    }
    if (rejected < 8 && !seams) return geometry
    // The predicted field is only a hint. Always check coverage with
    // the actual camera. A newly exposed cell, a fresh survey or a
    // different hole for the finer level cannot reuse this index.
    const budget = needed ? Math.max(4, Math.ceil(needed * 0.28)) : 0
    if (
      margin &&
      screen &&
      !bin.dirty &&
      next === blocks &&
      bin.previousX === x &&
      bin.previousZ === z &&
      !missing &&
      surplus <= budget
    )
      return screen
    bin.previousX = x
    bin.previousZ = z
    for (let i = 0; i < blocks; i++) {
      const value = Number(wanted[i] === 1 || (wanted[i] === 2 && extra <= budget))
      if (shared && shore.mask[i] !== value) shared = null
      if (mask[i] !== value) {
        mask[i] = value
        bin.dirty = true
      }
    }
    if (shared) return shared
    if (!screen) {
      const index = geometry.index
      screen = bin.screen = new T.BufferGeometry()
      screen.attributes = geometry.attributes
      screen.boundingSphere = geometry.boundingSphere
      screen.setIndex(
        new T.BufferAttribute(
          new index.array.constructor(index.count + (hillsize ? cells * 18 : 0)),
          1,
        ).setUsage(T.DynamicDrawUsage),
      )
    }
    if (bin.dirty) {
      const index = screen.index
      let count = stitch(index.array, data, mask)
      if (count && seams) {
        index.array.set(seams, count)
        count += seams.length
      }
      index.clearUpdateRanges()
      if (count) {
        index.addUpdateRange(0, count)
        index.needsUpdate = true
      }
      screen.setDrawRange(0, count)
      bin.dirty = false
    }
    return screen
  }
  function hills() {
    if (data && next === blocks && geometry.index && geometry.drawRange.count !== 0) return terrain
  }
  function nearWater(view, eye, distance) {
    if (!data || !geometry.index || !geometry.drawRange.count) return false
    if (next < blocks) return true
    if (!sea) return false
    for (let i = 0; i < blocks; i++) {
      if (wetted[i] && sea[i].distanceToPoint(eye) < distance && view.intersectsBox(sea[i])) return true
    }
    return false
  }
  return { load, build, select, hills, nearWater }
}

// The fixed light projection has a different horizon from the camera.
// Its index must survive camera and water draws between shadow passes.
export function sunSheets(tiles) {
  const frustum = new T.Frustum()
  return (renderer, scene, camera, ground) => {
    frustum.setFromProjectionMatrix(ground)
    const layers = scene.children
    try {
      for (let i = 0; i < layers.length; i++) {
        const v = tiles[i]
        layers[i].geometry = v.limits.select(frustum, v.left, v.top, 'sun', frustum)
      }
      renderer.render(scene, camera)
    } finally {
      for (let i = 0; i < layers.length; i++) layers[i].geometry = tiles[i].geometry
    }
  }
}

// Reflections use a fourth index so a changing mirror frustum never
// invalidates the main camera or sun masks. All vertex data stays shared.
export function waterSheets(root, tiles) {
  const view = new T.Frustum()
  const grid = new T.Matrix4()
  const eye = new T.Vector3()
  function project(camera) {
    grid.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrix)
    view.setFromProjectionMatrix(grid)
  }
  function visible(camera, distance) {
    if (!root.visible) return false
    project(camera)
    eye.copy(camera.position).applyMatrix4(grid.copy(root.matrix).invert())
    return tiles.some((tile) => tile.limits.nearWater(view, eye, distance))
  }
  function render(renderer, scene, camera) {
    project(camera)
    try {
      for (const tile of tiles)
        tile.stone.geometry = tile.limits.select(view, tile.left, tile.top, 'mirror', view)
      renderer.render(scene, camera)
    } finally {
      for (const tile of tiles) tile.stone.geometry = tile.geometry
    }
  }
  return { visible, render }
}

// Bound CPU work while climbing or crossing many tile boundaries. Draw
// unpruned geometry until the last patch is ready. The original mesh
// remains available to the terrain survey and its worker updates.
export function sightLines(root, tiles, radius) {
  const clip = new T.Matrix4(),
    frustum = new T.Frustum(),
    margin = new T.Frustum(),
    heading = new T.Vector3()
  let cursor = 0
  return function draw(renderer, scene, camera) {
    if (!root.visible) return renderer.render(scene, camera)
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrix)
    frustum.setFromProjectionMatrix(clip)
    // Project the preceding look direction through the new camera.
    // Extend the leading side by up to six frames of a steady pan.
    // The row of W is the current forward axis in chart coordinates.
    const m = clip.elements
    for (let k = 0; k < 2; k++) {
      const motion = heading.x * m[k] + heading.y * m[k + 4] + heading.z * m[k + 8]
      const bias = Math.max(-0.24, Math.min(0.24, -3 * motion))
      const scale = 1 / (1 + Math.abs(bias))
      for (let i = 0; i < 16; i += 4) m[i + k] = (m[i + k] - m[i + 3] * bias) * scale
    }
    heading.set(m[3], m[7], m[11])
    margin.setFromProjectionMatrix(clip)
    let remaining = 48
    for (let j = 0; j < tiles.length && remaining > 0; j++) {
      const tile = tiles[cursor]
      cursor = (cursor + 1) % tiles.length
      remaining -= tile.limits.build(remaining, radius, !!tile.lake)
    }
    try {
      for (const v of tiles) {
        v.stone.geometry = v.limits.select(frustum, v.left, v.top, 'bed', margin)
        if (v.lake && v.lake.visible !== false)
          v.lake.geometry = v.limits.select(frustum, v.left, v.top, 'liquid', margin)
      }
      renderer.render(scene, camera)
    } finally {
      for (const v of tiles) {
        v.stone.geometry = v.geometry
        if (v.lake) v.lake.geometry = v.geometry
      }
    }
  }
}
