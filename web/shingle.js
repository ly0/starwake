// Small gravel runs on both sides of a waterline. The survey owns each
// patch once, even if individual stones lie across the next cell edge.
import * as T from 'three'
import { plantingFrame } from './planting.js'
import { jitter } from './crust.js'
import { vergeSize } from './stand.js'
import { fadeSunShadow } from './shadowfade.js'

const { floor, min, max, abs, hypot, sin, cos, sqrt } = Math
const half = vergeSize * 0.5
const stride = half + 3
const colors = [
  0x83725c, 0x674d37, 0xb3a38b, 0x676a66, 0x404840, 0x5d5851, 0x81786d, 0x424952, 0x67665d, 0x656459,
  0xa29677, 0x423d39,
].map((k) => new T.Color(k))

// Exact split and diagonal used by the finest terrain ring. The one-post
// border of the tile remains valid as long as offsets stay below 2 m.
export function stoneFoot(field, u, v, out) {
  const x = (u + half) * 0.5,
    z = (v + half) * 0.5
  const i = floor(x),
    j = floor(z),
    k = (j + 1) * stride + i + 1
  const dx = x - i,
    dz = z - j
  const a = field[k],
    end = field[k + 1 + stride]
  const lo = dx < dz
  const edge = field[k + (lo ? stride : 1)]
  out[0] = lo ? (end - edge) * 0.5 : (edge - a) * 0.5
  out[1] = lo ? (edge - a) * 0.5 : (end - edge) * 0.5
  return a + 2 * (out[0] * dx + out[1] * dz)
}

export function bedStones(c, tile, place, record) {
  const { bars, loose, x: cx, z: cz } = tile
  const radius = c.R
  const projected = new Float64Array(16),
    slope = [0, 0]
  for (let i = 0; i < bars.length; i += 6) {
    const u = bars[i],
      v = bars[i + 1],
      load = bars[i + 3],
      stage = bars[i + 4],
      high = bars[i + 5]
    let state = bars[i + 2] ^ c.seed
    const rnd = () => 0.5 + 0.5 * jitter(++state)
    const count = floor(6 + load * (6 + 15 * rnd()))
    const sweep = rnd() * 6.2831853,
      phase = rnd() * 6.2831853
    const width = 0.67 + 0.54 * rnd(),
      length = 0.34 + 0.53 * rnd()
    const shade = 0.692 + 0.655 * rnd()
    const scale = 0.056 + 0.098 * rnd() + 0.057 * load
    const projection = 1 + high / radius
    place(projected, 0, (cx + u) * projection, high, (cz + v) * projection, sweep, 1, 1)
    // Rotate out of east/south and back into this chart before sampling.
    for (let k = 0; k < count; k++) {
      const rho = sqrt((k + 0.66 * rnd()) / count)
      const theta = phase + 2.399963 * k + 0.51 * rnd()
      const a = width * rho * cos(theta),
        b = length * rho * sin(theta)
      const vary = 0.54 + 0.55 * rnd()
      const size = scale * vary * max(0.13, 1 - 0.764 * rho)
      const across = size * (0.53 + 0.451 * rnd())
      const up = size * (0.34 + 0.435 * rnd())
      const angle = (rnd() - 0.5) * 5.89
      const hue = colors[floor(rnd() * colors.length)]
      const tone = shade * (0.762 + 0.48 * rnd())
      const wetOffset = 0.067 * (rnd() - 0.5)
      const offset = a * projected[1] + b * projected[9]
      const project = radius / (radius + high + offset)
      const dx = u + (a * projected[0] + b * projected[8] - ((cx + u) * offset) / radius) * project
      const dz = v + (a * projected[2] + b * projected[10] - ((cz + v) * offset) / radius) * project
      const h = stoneFoot(loose, dx, dz, slope)
      const y = 1 + h / radius
      const px = (cx + dx) * y - cx,
        pz = (cz + dz) * y - cz
      const altitude = h + ((cx + px) ** 2 + (cz + pz) ** 2) / (2 * (radius + h))
      const height = altitude - stage
      if (height < -2.14 || height > 5.21) continue
      const wet = min(1, max(0, 1.12 - 1.6 * (height + up * 0.66 + wetOffset)))
      const east = projected[0] * cos(angle) + projected[8] * sin(angle)
      const south = projected[2] * cos(angle) + projected[10] * sin(angle)
      record(px, h, pz, slope[0], slope[1], east, south, size, up, across, hue, tone, wet)
    }
  }
}

// Cells cover 64 m, while a grain may disappear completely within 24 m.
// Keep small bounds for 8 m patches. The GPU receives a contiguous prefix
// of the visible patches only; a static view never uploads the same prefix.
const bins = new WeakMap()
function packRuns(m, list, origin) {
  const rows = new Map(),
    centre = new T.Vector3()
  let n = 0
  for (let i = 0; i < list.length; i += 20) {
    const x = list[i + 12],
      z = list[i + 14]
    const key = floor(x / 8) * 128 + floor(z / 8)
    let region = rows.get(key)
    if (!region) {
      region = { box: new T.Box3(), far: 0, head: -1, size: 0, active: false }
      rows.set(key, region)
    }
    region.size++
    region.box.expandByPoint(centre.set(x, list[i + 13], z))
    const r = hypot(list[i], list[i + 1], list[i + 2])
    const f = min(1, max(0, (r - 0.025) / 0.091))
    region.far = max(region.far, 24 + 47 * f * f * (3 - 2 * f))
  }
  const runs = []
  for (const region of rows.values()) {
    const sphere = region.box.getBoundingSphere(new T.Sphere())
    sphere.center.add(origin)
    sphere.radius += 0.39
    const span = { sphere, far: region.far, start: n, size: region.size, on: false }
    runs.push(span)
    region.head = n
    n += region.size
  }
  const instances = new Float32Array(16 * n),
    minerals = new Float32Array(4 * n)
  for (let i = 0; i < list.length; i += 20) {
    const key = floor(list[i + 12] / 8) * 128 + floor(list[i + 14] / 8)
    const k = rows.get(key).head++
    for (let j = 0; j < 16; j++) instances[16 * k + j] = list[i + j]
    for (let j = 0; j < 4; j++) minerals[4 * k + j] = list[i + 16 + j]
  }
  bins.set(m, { runs, instances, minerals })
  m.frustumCulled = false
  m.visible = false
  m.count = 0
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  m.geometry.attributes.mineral.setUsage(T.DynamicDrawUsage)
}

function visibleRuns(m, view, eye) {
  const { runs, instances, minerals } = bins.get(m)
  let touched = false
  for (const item of runs) {
    const { sphere, far } = item
    const on =
      eye.distanceToSquared(sphere.center) < (far + sphere.radius) ** 2 &&
      (!view || view.intersectsSphere(sphere))
    if (item.on === on) continue
    touched = true
    item.on = on
  }
  if (!touched) return
  const paint = m.geometry.attributes.mineral
  let n = 0
  for (const run of runs)
    if (run.on) {
      const { start, size } = run
      m.instanceMatrix.array.set(instances.subarray(start * 16, (start + size) * 16), n * 16)
      paint.array.set(minerals.subarray(start * 4, (start + size) * 4), n * 4)
      n += size
    }
  m.count = n
  m.visible = n > 0
  if (!n) return
  for (const attr of [m.instanceMatrix, paint]) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, attr.itemSize * n)
    attr.needsUpdate = true
  }
}

function batch(c, tile, place, geometry, material) {
  const parts = [[], []]
  const tx = new T.Vector3(),
    ty = new T.Vector3(),
    tz = new T.Vector3()
  bedStones(c, tile, place, (x, y, z, gx, gz, ex, ez, r, h, w, hue, tone, wet) => {
    const q = parts[Number(r < 0.076)]
    // Seat the centre below the surface. Derive an orthogonal basis so
    // that the renderer's inverse scale correction remains exact.
    ty.set(-gx, 1, -gz).normalize()
    tx.set(ex, gx * ex + gz * ez, ez).normalize()
    tz.crossVectors(tx, ty).multiplyScalar(w)
    ty.multiplyScalar(h)
    tx.multiplyScalar(r)
    q.push(
      tx.x,
      tx.y,
      tx.z,
      0,
      ty.x,
      ty.y,
      ty.z,
      0,
      tz.x,
      tz.y,
      tz.z,
      0,
      x,
      y - h * 0.094,
      z,
      1,
      hue.r * tone,
      hue.g * tone,
      hue.b * tone,
      wet,
    )
  })
  const group = new T.Group()
  group.position.set(tile.x, 0, tile.z)
  for (const [size, list] of parts.entries()) {
    const n = list.length / 20
    if (!n) continue
    const g = geometry[size].clone()
    const m = new T.InstancedMesh(g, material, n)
    const state = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    g.setAttribute('mineral', state)
    packRuns(m, list, group.position)
    m.name = size ? 'Waterline grains' : 'Waterline cobbles'
    m.receiveShadow = true
    group.add(m)
  }
  return group
}

function grain(fine) {
  const base = new T.IcosahedronGeometry(1, +fine)
  const raw = base.attributes.position
  const positions = [],
    indices = [],
    map = new Map()
  const p = new T.Vector3()
  for (let i = 0; i < raw.count; i++) {
    p.fromBufferAttribute(raw, i)
    const key = p
      .toArray()
      .map((q) => Math.round(q * 1e5))
      .join(',')
    if (!map.has(key)) {
      map.set(key, map.size)
      const { x, y, z } = p
      const r = 1 + 0.076 * sin(y * 6.28 + x + z * 3) + 0.058 * x * y
      positions.push(x * r, y * (1.016 - 0.104 * y * y) + 0.125 * x + 0.039 * z, z * r)
    }
    indices.push(map.get(key))
  }
  base.dispose()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function minerals(storm) {
  const m = new T.MeshStandardMaterial({ roughness: 0.78 })
  m.onBeforeCompile = (s) => {
    s.uniforms.showers = storm
    const f = 'varying vec4 gritColor;\n'
    s.vertexShader =
      f +
      'attribute vec4 mineral;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    float radius=length(instanceMatrix[0].xyz);
    float distanceToEye=length((modelViewMatrix*instanceMatrix[3]).xyz);
    float farLimit=24.+47.*smoothstep(.025,.116,radius);
    float fade=smoothstep(farLimit*.64,farLimit,distanceToEye);
    transformed*=1.-fade;
    transformed.y-=fade*.41;
    gritColor=vec4(mineral.rgb*(.46+.57*smoothstep(-.03,.87,position.y)),mineral.a);
   `,
      )
    s.fragmentShader =
      f +
      'uniform vec4 showers;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       float soaked=max(gritColor.a,showers.x*.901);
       diffuseColor.rgb*=gritColor.rgb*(1.-soaked*vec3(.49,.433,.332));
     `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=mix(.816,.301,soaked);
     `,
        )
    fadeSunShadow(s)
  }
  return m
}

export function shingle(c, storm) {
  const root = new T.Group()
  const material = minerals(storm)
  const geometry = [grain(true), grain(false)]
  const active = new Map()
  let origin, place
  root.name = 'Shingle'
  function retire(key, group) {
    root.remove(group)
    for (const m of group.children) {
      m.geometry.dispose()
      m.dispose()
    }
    active.delete(key)
  }
  function update(at, x, z, cells) {
    if (at !== origin) {
      for (const [key, group] of active) retire(key, group)
      origin = at
      place = plantingFrame(c.R, origin)
    }
    for (const [key, item] of active) {
      const tile = cells.get(key)
      if (
        !tile ||
        tile.bars !== item.userData.src ||
        abs(tile.x - x) > half + 101 ||
        abs(tile.z - z) > half + 101
      )
        retire(key, item)
    }
    for (const [key, tile] of cells) {
      if (!tile.bars || active.has(key) || abs(tile.x - x) > half + 85 || abs(tile.z - z) > half + 85)
        continue
      const layer = batch(c, tile, place, geometry, material)
      layer.userData.src = tile.bars
      root.add(layer)
      active.set(key, layer)
    }
  }
  const eye = new T.Vector3(),
    inverse = new T.Matrix4()
  function trim(matrix, camera, view) {
    if (!camera || !active.size) return
    eye.copy(camera.position).applyMatrix4(inverse.copy(matrix).invert())
    for (const layer of active.values()) for (const m of layer.children) visibleRuns(m, view, eye)
  }
  return {
    root,
    update,
    trim,
    dispose() {
      for (const [key, group] of active) retire(key, group)
      for (const g of geometry) g.dispose()
      material.dispose()
    },
  }
}
