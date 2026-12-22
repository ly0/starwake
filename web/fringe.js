import { spalls, screePaint } from './spalls.js'
import { frost } from './snowfall.js'
import { washInputs, washGroup, bendStalk } from './downwash.js'
import { meadowPlants } from './sward.js'
import { forestFloor } from './forestfloor.js'
import * as T from 'three'
import { seedGrass, grassTuft } from './meadow.js'
import { gridBasis, planePoint } from './heightfield.js'
import { vergeEdge, vergeSize, vergeFade, bladeReach } from './stand.js'
import { plantingFrame } from './standbuffer.js'

function grassSurface(gl, map) {
  const m = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.238,
    alphaToCoverage: true,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const context = gl.getContext()
  const samples = context.getParameter(context.SAMPLES)
  if (samples > 1) m.defines = { GRASS_SAMPLES: samples.toFixed(1) }
  return m
}
export function groundCover(
  c,
  gl,
  data,
  center,
  storm = { value: new T.Vector4(0, 0, 0, 0) },
  flurry,
  field = washGroup().spread,
  sedimentFlow,
) {
  const ice = c.terrain === 3
  const lava = c.terrain === 2
  const scree = ice || lava || c.terrain === 5
  const wind = { value: 0 }
  const g = scree ? spalls(c.seed, ice, lava) : grassTuft(c.seed)
  const map = scree ? null : seedGrass(c.seed)
  const { m, depth } = scree ? screePaint(ice, lava) : { m: grassSurface(gl, map) }
  if (!scree)
    m.onBeforeCompile = (s) => {
      frost(s, flurry, 'grass')
      Object.assign(s.uniforms, field)
      s.uniforms.breeze = wind
      s.uniforms.showers = storm
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;',
      )
      // Apply coverage to the continuous blade profile, independent of
      // the two-by-two derivative group containing a pixel. Some drivers
      // resolve fractional alpha using a different pattern on each row.
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
      #ifdef GRASS_SAMPLES
       diffuseColor.a=smoothstep(.089,.79,diffuseColor.a);
       if(diffuseColor.a<.01)discard;
      #else
       if(diffuseColor.a<alphaTest)discard;
      #endif
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      #include <opaque_fragment>
      #ifdef GRASS_SAMPLES
        gl_FragColor.a=floor(gl_FragColor.a*GRASS_SAMPLES+.5)/GRASS_SAMPLES;
      #endif
    `,
        )
      s.vertexShader =
        washInputs +
        'uniform float breeze;\nuniform vec4 showers;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
       #include <begin_vertex>
       float phase=breeze*1.41+dot(instanceMatrix[0].xz,vec2(4.2,2.7));
       float lean=sin(phase)+.34*sin(2.3*phase+length(instanceMatrix[1].xyz)*17.47);
       transformed.x+=max(0.,position.y)*max(0.,position.y)*(lean*.105+showers.x*(.074+.163*lean));
       vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
       float tip=max(0.,position.y);
       vec3 anchor=base;
       ${bendStalk}
       transformed*=smoothstep(4.5,12.,max(length(base.xz),abs(base.y)*.608));
       transformed*=1.-smoothstep(48.,${bladeReach}.0,length(base.xz));
       transformed*=1.-smoothstep(81.,${vergeFade}.0,abs(base.y));
    `,
        )
    }
  // Keep the blades and their wind phase on a fixed grid, but only
  // submit cells whose footprints intersect the visible circle.
  const mesh = new T.Group(),
    cells = new Map(),
    pool = []
  const live = scree ? null : meadowPlants(c, wind, storm, flurry, field)
  if (live) mesh.add(live.root)
  const floor = data && forestFloor(c, gl, data, center, storm, flurry)
  if (floor) mesh.add(floor.group)
  mesh.name = ice ? 'Snow fins' : lava ? 'Clinker chips' : scree ? 'Loose stones' : 'Meadow'
  const light = new T.Color()
  let origin, frame, place
  function allocate(n) {
    const layer = new T.InstancedMesh(g, m, Math.max(2160, n))
    layer.count = 0
    layer.visible = layer.frustumCulled = false
    layer.receiveShadow = true
    if (scree) {
      layer.castShadow = true
      layer.customDepthMaterial = depth
      sedimentFlow?.bind(layer)
    }
    layer.setColorAt(0, light)
    layer.instanceMatrix.setUsage(T.DynamicDrawUsage)
    layer.instanceColor.setUsage(T.DynamicDrawUsage)
    mesh.add(layer)
    return layer
  }
  pool.push(allocate(0))
  function fill(tile) {
    const items = tile.instances,
      n = items.length / 6
    let layer = pool.pop()
    if (layer && layer.instanceMatrix.count < n) {
      mesh.remove(layer)
      layer.dispose()
      layer = null
    }
    layer ??= allocate(n)
    // The renderer combines this translation with the chart matrix
    // before passing floats to the GPU. Always reset a recycled layer.
    layer.position.set(tile.x, 0, tile.z)
    const ox = tile.relative ? tile.x : 0,
      oz = tile.relative ? tile.z : 0
    for (let j = 0; j < n; j++) {
      const i = j * 6,
        mult = items[i + 4]
      place(
        layer.instanceMatrix.array,
        j,
        items[i] + ox,
        items[i + 1],
        items[i + 2] + oz,
        items[i + 3],
        scree ? mult : 0.59 + mult * 0.62,
        scree ? mult * (0.812 + 0.164 * items[i + 5]) : mult * (0.71 + 0.173 * items[i + 5]),
        scree ? mult * (1 - 0.308 * items[i + 5]) : 0.63 + mult * 0.624,
        tile,
      )
      if (tile.inclines) {
        const row = layer.instanceMatrix.array,
          k = 16 * j,
          a = tile.inclines[2 * j] / 12288,
          b = tile.inclines[2 * j + 1] / 12288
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
      const pale = 0.28 + 0.13 * items[i + 5]
      if (ice) {
        const glass = items[i + 5] * 0.5 + 0.5
        light.setRGB(0.21 + 0.51 * glass, 0.468 + 0.286 * glass, 0.635 + 0.188 * glass)
      } else if (lava) {
        const rust = 0.5 + items[i + 5] * 0.5
        light.setRGB(0.029 + 0.158 * rust * rust, 0.024 + 0.056 * rust, 0.034 + 0.026 * rust)
      } else if (scree) {
        const buff = items[i + 5] * 0.5 + 0.5
        const flint = buff ** 3
        light.setRGB(
          0.115 + buff * 0.356 + flint * 0.22,
          0.055 + buff * 0.083 + flint * 0.384,
          0.043 + buff * 0.038 + flint * 0.303,
        )
      } else light.setRGB(pale * (0.84 - 0.25 * items[i + 5]), pale, 0.074 + 0.054 * items[i + 5])
      layer.setColorAt(j, light)
    }
    layer.count = n
    layer.instanceMatrix.needsUpdate = layer.instanceColor.needsUpdate = true
    tile.layer = layer
  }
  function grow(payload, at) {
    floor?.refresh()
    const edge = vergeEdge + (payload.buffer || 0)
    for (const [key, tile] of cells) {
      if (origin === at && Math.abs(tile.x - payload.x) < edge && Math.abs(tile.z - payload.z) < edge)
        continue
      if (tile.layer) {
        tile.layer.visible = false
        pool.push(tile.layer)
      }
      cells.delete(key)
    }
    if (origin !== at) {
      origin = at
      frame = gridBasis(at)
      place = plantingFrame(c.R, at)
    }
    for (const tile of payload.cells) {
      const key = tile.x + ':' + tile.z
      // A cached cell can return after a reversal. Its recycled GPU
      // layer belongs only to this display, not to the cached payload.
      if (!cells.has(key)) cells.set(key, { ...tile })
    }
  }
  function tick(t, at, height) {
    wind.value = t
    const [x, z] = planePoint(frame, c.R, at)
    if (mesh.visible) {
      floor?.update(t, origin, x, z, cells)
      live?.update(origin, x, z, height, cells)
    }
    let nearest,
      range = Infinity
    for (const tile of cells.values()) {
      if (!tile.instances.length) continue
      const dx = Math.max(0, Math.abs(tile.x - x) - vergeSize * 0.5)
      const dz = Math.max(0, Math.abs(tile.z - z) - vergeSize * 0.5)
      const d = dx * dx + dz * dz
      const visible = d < (bladeReach + 3) ** 2
      if (!tile.layer) {
        if (visible && mesh.visible) fill(tile)
        else if (d < range && d < 150 * 150) {
          nearest = tile
          range = d
        }
      }
      if (tile.layer) tile.layer.visible = visible
    }
    // Prepare one more neighbouring cell each frame while it is still
    // out of range. A slow upload never hides a cell under the aircraft.
    if (nearest) fill(nearest)
  }
  return {
    timber: floor?.atlas,
    trim: live?.trim || (() => {}),
    mesh,
    grow,
    tick,
    dispose() {
      live?.root.removeFromParent()
      live?.dispose()
      depth?.dispose()
      if (floor) {
        floor.group.removeFromParent()
        floor.dispose()
      }
      for (const layer of mesh.children) layer.dispose()
      cells.clear()
      pool.length = 0
      mesh.clear()
      map?.dispose()
      g.dispose()
      m.dispose()
    },
  }
}
