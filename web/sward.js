// Near field in small patches. The survey owns the outer set of roots.
// Each new blade group samples the same two-metre triangle under its own
// base, including the thin strip on the other side of a tile boundary.
import { washInputs, washGroup, bendStalk } from './downwash.js'
import { caughtRain } from './dew.js'
import { frost } from './snowfall.js'
import * as T from 'three'
import { jitter } from './crust.js'
import { gridBasis } from './heightfield.js'
import { plantingFrame } from './planting.js'
import { floorSampler, vergeSize } from './stand.js'
import { meadowTypes, sprig } from './sprigs.js'
import { floweringPatches } from './flowerlens.js'
import { fadeSunShadow } from './shadowfade.js'

const radius = 14,
  margin = 18
const stride = 20
const { round, abs, sqrt, min, max, sin, cos } = Math
const placement = `
  vec3 anchor=(modelMatrix*instanceMatrix[3]).xyz;
  float w=(1.-smoothstep(6.,${radius}.0,length(anchor.xz)))*(1.-smoothstep(13.,31.,abs(anchor.y)));
  float phase=breeze*1.47+dot(instanceMatrix[0].xz,vec2(3.02,4.27));
  float rattle=sin(phase)+.37*sin(2.33*phase+transformed.x*6.);
  float tip=max(0.,transformed.y);
  float gust=showers.x*(.76+.24*sin(.79*phase+breeze*.1));
  transformed.x+=tip*tip*((.15+gust*.173)*rattle+.257*gust);
  transformed.z+=tip*tip*(.082*cos(phase*1.61)+gust*.09);
  transformed.y-=tip*tip*gust*.101;
  ${bendStalk}
  transformed*=w;
`

function surfaces(wind, storm, flurry, field) {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide, depthPacking: T.RGBADepthPacking })
  function bend(s) {
    Object.assign(s.uniforms, field)
    s.uniforms.breeze = wind
    s.uniforms.showers = storm
    s.vertexShader =
      washInputs +
      'uniform float breeze;uniform vec4 showers;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + placement)
  }
  depth.onBeforeCompile = bend
  m.onBeforeCompile = (s) => {
    frost(s, flurry, 'grass')
    bend(s)
    fadeSunShadow(s)
    // Preserve bright detail in the petal folds on the eight-bit
    // target, before the close lens separates near and distant layers.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        float petalPeak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        float high=max(petalPeak-.43,0.);
        float closeGain=1.-smoothstep(1.15,1.85,length(vViewPosition));
        outgoingLight*=1.-closeGain*high*(1.-1./(1.+2.2*high))/max(.43,petalPeak);
        #include <opaque_fragment>
      `,
    )
    // A leaning tuft has a sheared height axis. The default shortcut
    // for perpendicular instance axes fails on it. Transform the
    // normal by the cofactor matrix (positive scale cancels later).
    s.vertexShader = s.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `
      #include <defaultnormal_vertex>
      #ifdef HOOF_GRASS
        mat3 roots=mat3(instanceMatrix);
        if(abs(dot(roots[0],roots[1]))+abs(dot(roots[2],roots[1]))>.00001){
          vec3 folded=cross(roots[1],roots[2])*objectNormal.x
            +cross(roots[2],roots[0])*objectNormal.y
            +cross(roots[0],roots[1])*objectNormal.z;
          transformedNormal=normalMatrix*folded;
        }
      #endif
    `,
    )
    s.fragmentShader =
      'uniform vec4 showers;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal*=faceDirection;',
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb*=1.-showers.z*.216;',
        )
        .replace(
          /(getDirectionalLightInfo\( directionalLight, directLight \);[^]*?)(RE_Direct\( directLight,)/,
          `$1
        #if UNROLLED_LOOP_INDEX == 0
          float grazing=max(0.,-dot(geometryViewDir,directLight.direction));
          float sheen=pow(max(0.,dot(normal,normalize(directLight.direction+geometryViewDir))),21.);
          reflectedLight.indirectDiffuse+=directLight.color*diffuseColor.rgb*(.042+.219*grazing*grazing*grazing);
          reflectedLight.indirectDiffuse+=directLight.color*sheen*(.014+.129*showers.z);
        #endif
        $2`,
        )
  }
  return { m, depth }
}

export function meadowPlants(c, wind, storm, flurry, field = washGroup().spread) {
  const root = new T.Group()
  root.name = 'Grass blades'
  const { m, depth } = surfaces(wind, storm, flurry, field)
  if (c.terrain === 7) m.defines = { ...m.defines, HOOF_GRASS: 1 }
  // With the guard narrower than half a tile the near field can
  // touch at most two neighbouring columns and rows. Keep their
  // local translations unchanged as the aircraft moves between them.
  const shapes = meadowTypes.map((_, i) => sprig(i, c.seed))
  function batch(shape, name, group, n) {
    const item = new T.InstancedMesh(shape, m, n)
    item.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(
      T.DynamicDrawUsage,
    )
    item.instanceMatrix.setUsage(T.DynamicDrawUsage)
    item.name = 'Meadow ' + name + ' ' + group
    item.frustumCulled = item.visible = false
    item.count = 0
    item.castShadow = item.receiveShadow = true
    item.customDepthMaterial = depth
    root.add(item)
    return item
  }
  const layers = Array.from({ length: 4 }, (_, group) =>
    meadowTypes.map((name, id) => batch(shapes[id], name, group, id <= 1 ? 3072 : 512)),
  ).flat()
  // Keep ordinary batches intact until a player selects a flower. In that
  // view exactly one row moves across, sharing the wind and depth uniforms.
  const close = []
  let selected
  function detail(type) {
    if (!close[type]) {
      const shape = sprig(type, c.seed, true)
      shapes.push(shape)
      const layer = batch(shape, meadowTypes[type], 'close', 1)
      layers.push(layer)
      close[type] = layer
    }
    return close[type]
  }
  let frame,
    foot,
    place,
    at,
    lastX,
    lastZ,
    lastH,
    cache = new Map()
  let ox, oz
  const horizonAxes = new Float64Array(16)
  function brood(tile, i) {
    const items = tile.instances,
      mult = items[i + 4],
      pale = items[i + 5]
    let key = ((items[i + 3] * 1e8) | 0) ^ c.seed
    const rnd = () => 0.5 + 0.5 * jitter(++key)
    const x = items[i] + (tile.relative ? tile.x : 0),
      z = items[i + 2] + (tile.relative ? tile.z : 0)
    const roll = rnd(),
      straw = rnd()
    const n = 11 + Math.floor(rnd() * 6)
    const row = new Float32Array(n * stride)
    let used = 0
    // Offsets follow true east and south even when a chart has been
    // transported across the pole. Reproject before sampling the floor.
    place(horizonAxes, 0, x, items[i + 1], z, 0, 1, 1)
    const ax = horizonAxes
    const theta = items[i + 3]
    const wide = 0.864 + 0.259 * min(1, mult)
    for (let k = 0; k < n; k++) {
      const f = (k + rnd() * 0.57) / n,
        d = wide * sqrt(f) * (0.77 + 0.387 * rnd())
      const a = theta + 2.39996 * k + 0.36 * rnd()
      const east = d * cos(a),
        south = d * sin(a)
      const project = c.R / (c.R + items[i + 1] + east * ax[1] + south * ax[9])
      const u = (x + east * ax[0] + south * ax[8]) * project
      const v = (z + east * ax[2] + south * ax[10]) * project
      const h = foot.blade(u, v)
      const type = rnd()
      const id =
        k === 0 && roll < 0.197
          ? pale > 0
            ? 4
            : 5
          : type < 0.105
            ? 3
            : type < 0.149 + 0.051 * straw
              ? 2
              : type < 0.565 + 0.171 * pale
                ? 1
                : 0
      const growth = 0.273 + mult * 1.219
      const y = (0.73 + 0.5 * rnd()) * growth * (1.104 - 0.38 * f)
      const w = (0.857 + 0.57 * rnd()) * (0.68 + 0.41 * growth)
      // Draws for a missing sprig still advance the sequence. Every
      // other leaf retains its colour and position across the break.
      const turn = a + rnd() * 6.283
      const tint = 0.823 + 0.396 * rnd()
      if (h === null) continue
      const at = used
      used += stride
      const burial = 0.008 * min(y, 1) + 0.002
      const r = 1 + (h - burial) / c.R
      place(row.subarray(at, at + 16), 0, u * r, h - burial, v * r, turn, w, y, w, tile)
      row[at + 16] = tint * (1 - 0.139 * pale)
      row[at + 17] = tint * (1 + 0.065 * pale)
      row[at + 18] = tint * (1 + 0.173 * pale)
      row[at + 19] = id
    }
    return used === row.length ? row : row.subarray(0, used)
  }
  function grow(layer) {
    const count = layer.count
    layer.dispose()
    const expand = (attr) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(attr.array.length * 2), attr.itemSize)
      a.setUsage(T.DynamicDrawUsage)
      a.array.set(attr.array)
      return a
    }
    layer.instanceMatrix = expand(layer.instanceMatrix)
    layer.instanceColor = expand(layer.instanceColor)
    layer.count = count
  }
  const selection = [],
    view = new T.Frustum(),
    shadow = new T.Vector3(),
    tip = new T.Vector3(),
    transform = new T.Matrix4()
  const horizon = new T.Matrix4(),
    box = new T.Matrix4()
  let dirty = true
  const light = new T.Vector3()
  const rain =
    c.terrain === 7
      ? caughtRain(c.seed, wind, storm, light, field, {
          inputs: washInputs,
          bend: placement,
        })
      : null
  function updateDrops() {
    const layer = selected && close[selected.type]
    rain?.select(layer?.visible ? layer : undefined)
  }
  // Bound the extrusion along the shadow ray too. A tall bloom just
  // outside a zoomed-in frame can still throw its shadow on camera.
  function trim(frame, camera, day, press) {
    box.copy(frame)
    if (camera) transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (
      !dirty &&
      !press &&
      camera &&
      camera.userData?.bloom === selected &&
      transform.equals(horizon) &&
      box.equals(previous) &&
      (!day || light.equals(day))
    )
      return updateDrops()
    if (camera) {
      horizon.copy(transform)
      view.setFromProjectionMatrix(transform)
    }
    selected = camera?.userData?.bloom
    previous.copy(box)
    if (day) light.copy(day)
    // A stationary camera also needs the last frame of the grass
    // returning upright after the final hoof has left.
    dirty = !camera || !day || !!press
    // Include nearby relief in the projection. If the sun is low
    // keep the complete near field for the shadow pass.
    const clip = camera && (!day || day.y <= 0 || day.y > 0.19)
    if (clip) {
      if (day?.y > 0) shadow.copy(day).multiplyScalar(-2.3 / day.y)
      else shadow.set(0, 0, 0)
      for (const p of view.planes) p.constant += max(0, p.normal.dot(shadow)) + 1.99
    }
    for (const layer of layers) layer.count = 0
    for (let i = 0; i < selection.length; i += 3)
      write(selection[i], selection[i + 1], selection[i + 2], clip, press)
    for (const layer of layers) {
      layer.visible = layer.count > 0
      if (layer.visible)
        for (const attr of [layer.instanceMatrix, layer.instanceColor]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, layer.count * attr.itemSize)
          attr.needsUpdate = true
        }
    }
    updateDrops()
  }
  const previous = new T.Matrix4()
  function write(row, dx, dz, clip, press) {
    const slot = meadowTypes.length * (((dx / vergeSize) & 1) + 2 * ((dz / vergeSize) & 1))
    for (let j = 0; j < row.length; j += stride) {
      tip.set(row[j + 12] + dx, row[j + 13], row[j + 14] + dz).applyMatrix4(box)
      if (
        tip.x * tip.x + tip.z * tip.z > (radius + 0.125) ** 2 ||
        abs(tip.y) > 31.125 ||
        (clip && !view.containsPoint(tip))
      )
        continue
      const type = row[j + 19]
      const layer =
        selected &&
        selected.type === type &&
        row[j + 12] + dx === selected.soilX &&
        row[j + 14] + dz === selected.soilZ
          ? detail(type)
          : layers[slot + type]
      if (!layer.count) layer.position.set(dx, 0, dz)
      if (layer.count === layer.instanceMatrix.count) grow(layer)
      const i = layer.count++,
        a = layer.instanceMatrix.array,
        b = i * 16
      for (let k = 0; k < 16; k++) a[b + k] = row[j + k]
      if (press) press(tip, a, b, box)
      layer.instanceColor.setXYZ(i, row[j + 16], row[j + 17], row[j + 18])
    }
  }
  function update(origin, x, z, elevation, cells) {
    const cx = round(x * 0.5) * 2,
      cz = round(z * 0.5) * 2,
      ch = round(elevation / 6) * 6
    if (at === origin && cx === lastX && cz === lastZ && ch === lastH) return
    if (at !== origin) {
      at = origin
      frame = gridBasis(origin)
      foot = floorSampler(c, frame, false)
      place = plantingFrame(c.R, origin)
      cache.clear()
      ox = cx
      oz = cz
    }
    if (abs(ox - cx) > 80 || abs(oz - cz) > 80) {
      foot.clear()
      ox = cx
      oz = cz
    }
    lastX = cx
    lastZ = cz
    lastH = ch
    selection.length = 0
    dirty = true
    const keep = new Map()
    for (const tile of cells.values()) {
      if (abs(tile.x - cx) > vergeSize * 0.5 + margin || abs(tile.z - cz) > vergeSize * 0.5 + margin)
        continue
      const items = tile.instances
      const old = cache.get(items),
        current = new Map()
      const dx = tile.relative ? tile.x : 0,
        dz = tile.relative ? tile.z : 0
      for (let i = 0; i < items.length; i += 6) {
        const u = items[i] + dx,
          v = items[i + 2] + dz,
          h = c.R + items[i + 1]
        const px = (u * c.R) / h - cx,
          pz = (v * c.R) / h - cz
        if (px * px + pz * pz > margin * margin || abs(sqrt(u * u + h * h + v * v) - c.R - ch) > 41)
          continue
        const row = old?.get(i) || brood(tile, i)
        current.set(i, row)
        selection.push(row, tile.x, tile.z)
      }
      if (current.size) keep.set(items, current)
    }
    cache = keep
  }
  return {
    root,
    update,
    trim,
    rainProgram: rain?.program,
    blooms: (matrix) => floweringPatches(shapes, selection, stride, matrix.clone(), foot, c.R),
    dispose() {
      cache.clear()
      selection.length = 0
      rain?.dispose()
      for (const layer of layers) layer.dispose()
      for (const shape of shapes) shape.dispose()
      root.clear()
      m.dispose()
      depth.dispose()
    },
  }
}
