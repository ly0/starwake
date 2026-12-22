// Match the slope of each triangle in the same two-metre lattice as
// the flight surface. No world-space height offset is guessed here.
import * as T from 'three'
import { shrinkStone } from './rockfoot.js'
import { forestMaterials } from './thicket.js'
import { plantingFrame } from './planting.js'
import { gridBasis, planePoint } from './heightfield.js'
import { vergeEdge, vergeSize } from './stand.js'

export function groundTilt(row, j, inclines, sample = j) {
  const k = 16 * j,
    a = inclines[2 * sample] / 12288,
    b = inclines[2 * sample + 1] / 12288
  // Add the tilt along the root's radial direction, including
  // its two horizontal components in this chart. Keep the
  // existing curvature in columns 0 and 2 of the planting frame.
  const r = 1 / row[k + 5]
  const dx = row[k + 4] * r,
    dz = row[k + 6] * r
  for (let col = k; col <= k + 8; col += 8) {
    const d = row[col] * a + row[col + 2] * b
    row[col] += d * dx
    row[col + 1] += d
    row[col + 2] += d * dz
  }
}

// A different turn gives each stone its own alignment, independent
// of which tile delivered it. Neither identity nor size depend on a
// transient instance number or a chart-relative coordinate.
const breadth = [0.214, 0.256, 0.113, 0.175, 0.081, 0.098, 0.098]
const spread = [1.42, 0.985, 1.84, 1.62, 2.16, 1.85, 1.99]
const far = 96
export function rubblePose(tile, j, out, index, place) {
  const row = tile.instances,
    i = j * 6
  const key = row[i + 3]
  const hash = key * 11.321 + 0.68
  const kind = Math.floor(7 * (hash - Math.floor(hash)))
  const mass = 0.22 + 0.773 * row[i + 4]
  const drift = row[i + 5]
  const size = spread[kind] * mass
  const x = row[i] + (tile.relative ? tile.x : 0)
  const z = row[i + 2] + (tile.relative ? tile.z : 0)
  place(out, index, x, row[i + 1], z, key, size, size * (0.786 + 0.116 * drift), size * (1 - 0.16 * drift))
  groundTilt(out, index, tile.inclines, j)
  return [kind, breadth[kind] * size]
}

// Radius in apparent stone widths. Keep the 1184-triangle silhouette
// down to about 15 pixels at a 900-line display and the 378-triangle
// one down to six. The last 92 faces contract into the existing foot.
export function rubbleLevel(width, d) {
  if (d > far || d > 719 * width) return -1
  return d < 66 * width ? 0 : d < 176 * width ? 1 : 2
}
function mineral(bundle) {
  const mat = new T.MeshStandardMaterial({
    map: bundle.color,
    normalMap: bundle.normal,
    normalScale: new T.Vector2(0.89, 0.89),
    roughness: 1,
  })
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  // The per-instance colour also carries physical width. This avoids
  // another instanced attribute for the projected-area cut.
  const vertex = `
 #include <begin_vertex>
${shrinkStone}
 `
  function move(s) {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', vertex)
  }
  depth.onBeforeCompile = move
  mat.onBeforeCompile = (s) => {
    move(s)
    s.vertexShader = s.vertexShader.replace(
      '#include <color_vertex>',
      `
     #include <color_vertex>
     vColor.rgb=mix(vec3(.68,.644,.639),vec3(1.319,1.285,1.254),instanceColor.g);
   `,
    )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
     vec4 plate=texture2D(map,vMapUv);
     diffuseColor.rgb*=sRGBTransferEOTF(plate).rgb;
   `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(plate.a,.51,.99);
   `,
      )
  }
  return { mat, depth }
}
// Secondary fans form around larger stones. 35^2 heights are provided
// by the worker, sharing the same posts even over the edge of a tile.
// During high speed flight this does not revisit procedural terrain.
export function secondary(tile, block, place, R) {
  const side = vergeSize / 2 + 3
  const grid = tile.loose
  const cap = 8 * block.count
  const rows = new Float32Array(cap * 16)
  const types = new Uint8Array(cap),
    widths = new Float32Array(cap),
    tone = new Float32Array(cap)
  const slope = new Float32Array(2)
  let count = 0
  for (let n = 0; n < block.count; n++) {
    const b = 16 * n
    const key = tile.instances[6 * n + 3]
    let seed = Math.floor((key + Math.PI) * 65723)
    const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const members = Math.floor(next() * 6 + Math.min(2.99, block.widths[n] * 13))
    const x = block.rows[b + 12],
      z = block.rows[b + 14]
    const yaw = next() * 6.2832
    const tint = block.tone[n]
    for (let child = 0; child < members; child++) {
      const az = yaw + child * 2.39996 + 0.617 * (next() - 0.5)
      const radial = 0.091 + block.widths[n] * 0.44 + next() ** 2 * 0.741
      const reach = radial / Math.hypot(block.rows[b], block.rows[b + 2])
      const co = Math.cos(az) * reach,
        si = Math.sin(az) * reach
      const k = R / (R + block.rows[b + 13])
      const u = (x + block.rows[b] * co - block.rows[b + 2] * si) * k
      const v = (z + block.rows[b + 2] * co + block.rows[b] * si) * k
      const gx = (u - tile.x) * 0.5 + (side - 1) * 0.5,
        gz = (v - tile.z) * 0.5 + (side - 1) * 0.5
      const i = Math.floor(gx),
        j = Math.floor(gz)
      const fx = gx - i,
        fz = gz - j,
        q = side * j + i
      const a = grid[q],
        b0 = grid[q + 1],
        c0 = grid[q + side],
        d = grid[q + side + 1]
      const dx = 0.5 * (fx < fz ? d - c0 : b0 - a),
        dz = 0.5 * (fx < fz ? c0 - a : d - b0)
      const h = a + 2 * (dx * fx + dz * fz)
      const curve = (R + h) / (R * R + u * u + v * v)
      slope[0] = (dx + u * curve) * 12288
      slope[1] = (dz + v * curve) * 12288
      const kind = Math.floor(next() * 7)
      const w = 0.023 + 0.104 * next() ** 2 * (1 - 0.5 * radial)
      const size = w / breadth[kind]
      const bearing = next() * 2 * Math.PI
      const press = 0.638 + 0.201 * next()
      const hue = next() * 0.528 + tint * 0.472
      if (slope[0] ** 2 + slope[1] ** 2 > 0.72 * 12288 ** 2) continue
      place(rows, count, u * (1 + h / R), h, v * (1 + h / R), bearing, size, press * size, size)
      groundTilt(rows, count, slope, 0)
      types[count] = kind
      widths[count] = w
      tone[count] = hue
      count++
    }
  }
  return { rows, types, widths, tone, count }
}
export function rocks(tile, place) {
  const count = tile.instances.length / 6
  const rows = new Float32Array(count * 16)
  const types = new Uint8Array(count)
  const widths = new Float32Array(count),
    tone = new Float32Array(count)
  for (let j = 0; j < count; j++) {
    const [kind, w] = rubblePose(tile, j, rows, j, place)
    types[j] = kind
    widths[j] = w
    tone[j] = 0.5 + 0.5 * tile.instances[6 * j + 5]
  }
  return { rows, types, widths, tone, count }
}
export function rubbleFloor(c, gl, data) {
  const mesh = new T.Group()
  mesh.name = 'Regolith'
  const bundle = forestMaterials(gl, data)
  const { mat, depth } = mineral(bundle)
  const layers = bundle.shapes.map((geometry) => {
    const layer = new T.InstancedMesh(geometry, mat, 0)
    layer.count = 0
    layer.frustumCulled = layer.visible = false
    layer.castShadow = layer.receiveShadow = true
    layer.customDepthMaterial = depth
    mesh.add(layer)
    return layer
  })
  const cells = new Map()
  const groups = layers.map(() => [])
  let origin,
    frame,
    place,
    dirty = false,
    wasX,
    wasZ,
    wasH
  function grow(payload, at) {
    if (origin !== at) {
      cells.clear()
      origin = at
      frame = gridBasis(at)
      place = plantingFrame(c.R, at)
      dirty = true
    }
    const edge = vergeEdge + (payload.buffer || 0)
    for (const [key, cell] of cells) {
      if (Math.abs(cell.tile.x - payload.x) >= edge || Math.abs(cell.tile.z - payload.z) >= edge) {
        cells.delete(key)
        dirty = true
      }
    }
    for (const tile of payload.cells) {
      const key = tile.x + ':' + tile.z
      if (!cells.has(key)) {
        cells.set(key, { tile })
        dirty = true
      }
    }
  }
  function capacity(layer, n) {
    const current = layer.instanceMatrix.count
    if (n <= current) return
    const k = Math.max(48, Math.ceil(1.5 * n))
    layer.dispose()
    const attribute = (size) =>
      new T.InstancedBufferAttribute(new Float32Array(k * size), size).setUsage(T.DynamicDrawUsage)
    layer.instanceMatrix = attribute(16)
    layer.instanceColor = attribute(3)
  }
  function tick(t, at, h) {
    if (!mesh.visible) return
    const [x, z] = planePoint(frame, c.R, at)
    if (!dirty && (x - wasX) ** 2 + (z - wasZ) ** 2 + (h - wasH) ** 2 < 0.071) return
    dirty = false
    wasX = x
    wasZ = z
    wasH = h
    for (const g of groups) g.length = 0
    function append(block) {
      const { rows, types, widths, count } = block
      for (let j = 0; j < count; j++) {
        const k = 16 * j
        const d2 = (rows[k + 12] - x) ** 2 + (rows[k + 13] - h) ** 2 + (rows[k + 14] - z) ** 2
        if (d2 > far * far) continue
        const rank = rubbleLevel(widths[j], Math.sqrt(d2))
        if (rank >= 0) groups[3 * types[j] + rank].push(block, j)
      }
    }
    for (const cell of cells.values()) {
      const { tile } = cell
      if (!tile.instances.length) continue
      const distance = Math.max(Math.abs(x - tile.x), Math.abs(z - tile.z)) - vergeSize * 0.5
      if (distance > far + 2) {
        if (distance > far + 34) cell.block = cell.small = null
        continue
      }
      const block = (cell.block ??= rocks(tile, place))
      append(block)
      if (tile.loose) append((cell.small ??= secondary(tile, block, place, c.R)))
    }
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i],
        layer = layers[i]
      const n = g.length / 2
      capacity(layer, n)
      layer.visible = n > 0
      layer.count = n
      if (!n) continue
      const a = layer.instanceMatrix,
        b = layer.instanceColor
      for (let j = 0; j < n; j++) {
        const block = g[2 * j],
          id = g[2 * j + 1]
        const rows = block.rows
        for (let v = 0; v < 16; v++) a.array[16 * j + v] = rows[16 * id + v]
        b.setXYZ(j, block.widths[id], block.tone[id], 1)
      }
      for (const attr of [a, b]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
  return {
    mesh,
    scanned: layers,
    rubble: bundle,
    grow,
    tick,
    trim() {},
    dispose() {
      for (const layer of layers) layer.dispose()
      bundle.dispose()
      mat.dispose()
      depth.dispose()
      cells.clear()
      mesh.clear()
      for (const g of groups) g.length = 0
    },
  }
}
