import { rubbleFloor, groundTilt } from './rubble.js'
import { spalls, screePaint } from './spalls.js'
import { frost } from './snowfall.js'
import { washInputs, washGroup, bendStalk } from './downwash.js'
import { bladeRows, pastureBounds } from './woodline.js'
import { glade, carpetEdge } from './glade.js'
import { contactLand } from './terrainkit.js'
import { pastureShade, pastureGrid } from './pasture.js'
import { shingle } from './shingle.js'
import { meadowPlants } from './sward.js'
import { forestFloor } from './forestfloor.js'
import * as T from 'three'
import { seedGrass, grassTuft, grassCell, settleGrass } from './meadow.js'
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
  const lunar = c.terrain === 4
  if (lunar && data) return rubbleFloor(c, gl, data)
  const scree = ice || lava || lunar || c.terrain === 5
  const turf = scree ? null : {}
  const wind = { value: 0 }
  const g = scree ? spalls(c.seed, ice, lava) : grassTuft(c.seed, c.terrain === 7)
  const map = scree ? null : seedGrass(c.seed, c.terrain === 7)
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
        'attribute vec3 tussock; attribute vec4 footA,footB,footC;\nuniform float breeze;\nuniform vec4 showers;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
       #include <begin_vertex>
       int index=int(tussock.z+.5);
       float contact=index<4?footA[index]:index<8?footB[index-4]:footC[index-8];
       vec3 heel=vec3(tussock.x,contact,tussock.y);
       transformed.y+=contact;
       vec3 anchor=(modelMatrix*instanceMatrix*vec4(heel,1.)).xyz;
       float tip=max(0.,position.y);
       float phase=breeze*1.41+dot(instanceMatrix[0].xz,vec2(4.2,2.7))+dot(tussock.xy,vec2(.88,.46));
       float lean=sin(phase)+.34*sin(2.3*phase+length(instanceMatrix[1].xyz)*17.47);
       float gust=showers.x*(.78+.22*cos(phase*.84+breeze*.13));
       transformed.x+=tip*tip*(lean*.094+gust*(.074+.163*lean));
       transformed.z+=tip*tip*(.051*cos(phase*1.48)+gust*.064);
       transformed.y-=tip*tip*.042*gust;
       ${bendStalk}
       // Fade around each rooted clump. Shrinking the whole collection
       // toward a single centre makes the stems sweep across the soil.
       float visible=smoothstep(4.5,12.,max(length(anchor.xz),abs(anchor.y)*.608));
       visible*=1.-smoothstep(43.,${bladeReach}.0,length(anchor.xz));
       visible*=1.-smoothstep(81.,${vergeFade}.0,abs(anchor.y));
       transformed=heel+visible*(transformed-heel);
    `,
        )
      pastureShade(s, turf, c.R, contactLand, true)
    }
  // Keep the blades and their wind phase on a fixed grid, but only
  // submit cells whose footprints intersect the visible circle.
  const mesh = new T.Group(),
    cells = new Map(),
    pool = []
  const live = scree ? null : meadowPlants(c, wind, storm, flurry, field)
  const pasture = scree ? null : glade(gl, { shapes: [g], color: map }, center, c.R, turf)
  if (live) mesh.add(live.root)
  if (live?.rainProgram) mesh.add(live.rainProgram)
  const bars = c.terrain === 0 || c.terrain === 7 ? shingle(c, storm) : null
  if (bars) mesh.add(bars.root)
  const floor = data && !scree ? forestFloor(c, gl, data, center, storm, flurry) : null
  if (floor) mesh.add(floor.group)
  mesh.name = ice ? 'Snow fins' : lava ? 'Clinker chips' : scree ? 'Loose stones' : 'Meadow'
  const light = new T.Color()
  let origin, frame, place
  function allocate(n) {
    const capacity = Math.max(2160, n)
    const layer = new T.InstancedMesh(scree ? g : grassCell(g, capacity), m, capacity)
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
    if (pasture) {
      const card = pasture.shapes[0].clone()
      const data = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
        T.DynamicDrawUsage,
      )
      card.setAttribute('pasture', data)
      layer.geometry.setAttribute('pasture', data.clone().setUsage(T.DynamicDrawUsage))
      const field = (layer.field = new T.InstancedMesh(card, pasture.material, capacity))
      field.setColorAt(0, light)
      field.instanceMatrix.setUsage(T.DynamicDrawUsage)
      field.instanceColor.setUsage(T.DynamicDrawUsage)
      field.frustumCulled = field.visible = false
      field.receiveShadow = true
      field.renderOrder = 0.62
      field.name = 'Pasture at distance'
      mesh.add(field)
    }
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
      if (layer.field) {
        layer.field.removeFromParent()
        layer.field.geometry.dispose()
        layer.field.dispose()
      }
      if (!scree) layer.geometry.dispose()
      layer.dispose()
      layer = null
    }
    layer ??= allocate(n)
    // The renderer combines this translation with the chart matrix
    // before passing floats to the GPU. Always reset a recycled layer.
    layer.position.set(tile.x, 0, tile.z)
    const bank = layer.field || layer
    const ox = tile.relative ? tile.x : 0,
      oz = tile.relative ? tile.z : 0
    for (let j = 0; j < n; j++) {
      const i = j * 6,
        mult = items[i + 4]
      place(
        bank.instanceMatrix.array,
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
      if (tile.inclines) groundTilt(bank.instanceMatrix.array, j, tile.inclines)
      const pale = 0.28 + 0.13 * items[i + 5]
      if (ice) {
        const glass = items[i + 5] * 0.5 + 0.5
        light.setRGB(0.21 + 0.51 * glass, 0.468 + 0.286 * glass, 0.635 + 0.188 * glass)
      } else if (lava) {
        const rust = 0.5 + items[i + 5] * 0.5
        light.setRGB(0.029 + 0.158 * rust * rust, 0.024 + 0.056 * rust, 0.034 + 0.026 * rust)
      } else if (lunar) {
        const grey = 0.189 + 0.121 * items[i + 5]
        light.setRGB(grey, grey * 0.986, grey * 0.957)
      } else if (scree) {
        const buff = items[i + 5] * 0.5 + 0.5
        const flint = buff ** 3
        light.setRGB(
          0.115 + buff * 0.356 + flint * 0.22,
          0.055 + buff * 0.083 + flint * 0.384,
          0.043 + buff * 0.038 + flint * 0.303,
        )
      } else light.setRGB(pale * (0.84 - 0.25 * items[i + 5]), pale, 0.074 + 0.054 * items[i + 5])
      bank.setColorAt(j, light)
    }
    if (layer.field) {
      const field = layer.field
      field.position.copy(layer.position)
      const match = field.geometry.attributes.pasture
      const shift = pastureGrid(tile, c.R, vergeSize)
      for (let j = 0; j < n; j++) match.setXYZ(j, shift(field.instanceMatrix.array, j), tile.x, tile.z)
      field.count = n
      layer.inRange = false
      layer.fieldBounds = pastureBounds(field, layer.fieldBounds)
      match.clearUpdateRanges()
      match.addUpdateRange(0, 3 * n)
      match.needsUpdate = true
      layer.grounded = false
    }
    layer.count = n
    bank.instanceMatrix.needsUpdate = bank.instanceColor.needsUpdate = true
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
        if (tile.layer.field) tile.layer.field.visible = false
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
      bars?.update(origin, x, z, cells)
    }
    const envelope = (pasture ? carpetEdge : bladeReach) + 3
    let nearest,
      range = Infinity
    for (const tile of cells.values()) {
      if (!tile.instances.length) continue
      const dx = Math.max(0, Math.abs(tile.x - x) - vergeSize * 0.5)
      const dz = Math.max(0, Math.abs(tile.z - z) - vergeSize * 0.5)
      const d = dx * dx + dz * dz
      const visible = d < (bladeReach + 3) ** 2
      const far = d < envelope ** 2
      if (tile.layer && pasture && d > (envelope + vergeSize * 1.5) ** 2) {
        tile.layer.field.visible = tile.layer.visible = false
        pool.push(tile.layer)
        tile.layer = null
      }
      if (!tile.layer) {
        if (far && mesh.visible) fill(tile)
        else if (d < range && d < (envelope + vergeSize) ** 2) {
          nearest = tile
          range = d
        }
      }
      const layer = tile.layer
      if (layer) {
        layer.visible = visible
        if (!layer.field) continue
        layer.inRange = layer.field.visible = far
        if (!layer.grounded && d < (bladeReach + 20) ** 2) {
          settleGrass(
            tile,
            layer.field.instanceMatrix.array,
            layer.field.count,
            c.R,
            layer.geometry,
            vergeSize,
          )
          layer.blades ??= bladeRows(layer)
          layer.blades.reset()
          layer.grounded = true
        }
      }
    }
    // Prepare one more neighbouring cell each frame while it is still
    // out of range. A slow upload never hides a cell under the aircraft.
    if (nearest) fill(nearest)
  }
  return {
    turf,
    timber: floor?.atlas,
    rainProgram: live?.rainProgram,
    blooms: live?.blooms,
    trim(matrix, camera, day, views, press) {
      live?.trim(matrix, camera, day, press)
      floor?.trim(matrix, views)
      bars?.trim(matrix, camera, views?.view)
      if (!pasture) return
      for (const tile of cells.values()) {
        const layer = tile.layer
        if (layer?.inRange) layer.field.visible = !views?.view || views.view.intersectsBox(layer.fieldBounds)
        if (layer?.visible && layer.grounded) layer.blades.trim(views?.view, field)
      }
    },
    mesh,
    grow,
    tick,
    dispose() {
      live?.root.removeFromParent()
      live?.dispose()
      bars?.root.removeFromParent()
      bars?.dispose()
      depth?.dispose()
      pasture?.dispose()
      if (floor) {
        floor.group.removeFromParent()
        floor.dispose()
      }
      for (const layer of mesh.children) {
        if (!scree) layer.geometry.dispose()
        layer.dispose()
      }
      cells.clear()
      pool.length = 0
      mesh.clear()
      map?.dispose()
      g.dispose()
      m.dispose()
    },
  }
}
