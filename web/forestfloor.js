// A draw per specimen, independent of the number and arrangement of
// meadow cells. Choose members outside the fade, never inside it.
import { brushRows } from './woodline.js'
import { frost } from './snowfall.js'
import { glade, carpetEdge } from './glade.js'
import * as T from 'three'
import { wetland, seatCrowns, rushDraw, reedAttributes, reedMotion, reedSurface } from './marsh.js'
import { forestMaterials } from './thicket.js'
import { litterStride, firstCoastal, coastalShapes } from './litter.js'
import { coastalSprig, bladeSurface } from './sprout.js'
import { bladeReach, vergeSize, vergeFade } from './stand.js'

const stratum = `
 #include <begin_vertex>
 vec3 anchor=(modelMatrix*instanceMatrix[3]).xyz;
 float reach=length(anchor.xz);
 float weight=(1.-smoothstep(49.,${bladeReach}.0,reach))*(1.-smoothstep(75.,${vergeFade}.0,abs(anchor.y)));
 #ifdef GROVE
   // The detailed layers include individual fern pinnae. Fold early,
   // matching the portraits even in a steep overhead dive.
   weight=1.-smoothstep(26.,48.,max(reach,abs(anchor.y)*.81));
 #endif
 #ifdef RUSH
   ${reedMotion}
 #elif defined(STEM)
   float tip=max(0.,position.y);
   float bend=sin(breeze*1.13+dot(instanceMatrix[0].xz,vec2(18.2,7.42)));
   transformed.x+=tip*(.043*bend+.019*sin(breeze*2.3+4.5*tip));
   float gust=showers.x*(.78+.22*sin(.61*breeze+position.y));
   transformed.z+=tip*(.017*bend)*(1.+gust);
   transformed.x+=tip*gust*(.094*bend+.023);
   transformed.y-=gust*tip*.036;
 #endif
 transformed*=weight;
`
function surface(bundle, clock, leaf, stems = false, grove = false, awns = false) {
  const m = new T.MeshStandardMaterial({
    map: stems ? null : bundle.color,
    vertexColors: stems,
    normalMap: stems ? null : bundle.normal,
    side: leaf ? T.DoubleSide : T.FrontSide,
    alphaTest: leaf && !stems ? 0.32 : 0,
    normalScale: new T.Vector2(leaf ? 0.43 : 0.8, leaf ? 0.43 : 0.8),
    roughness: leaf ? 0.69 : 0.84,
  })
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: leaf && !stems ? bundle.color : null,
    alphaTest: m.alphaTest,
    side: m.side,
  })
  function move(s) {
    s.uniforms.breeze = clock
    s.uniforms.showers = clock.storm
    s.vertexShader =
      (stems && !grove ? reedAttributes : '') +
      'uniform float breeze;\nuniform vec4 showers;\n' +
      s.vertexShader.replace('#include <begin_vertex>', stratum)
  }
  if (leaf) {
    m.defines.STEM = 1
    depth.defines = { ...depth.defines, STEM: 1 }
  }
  if (grove) {
    m.defines.GROVE = 1
    depth.defines.GROVE = 1
  }
  if (stems && !grove) {
    m.defines.RUSH = depth.defines.RUSH = 1
    if (awns) m.defines.AWNS = depth.defines.AWNS = 1
  }
  depth.onBeforeCompile = move
  m.onBeforeCompile = (s) => {
    move(s)
    if (grove) bladeSurface(s)
    frost(s, clock.flurry, 'brush')
    s.fragmentShader =
      'uniform vec4 showers;\n' +
      s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      roughnessFactor*=1.-.51*showers.z;
      diffuseColor.rgb*=1.-showers.z*.135;
    `,
      )
    if (stems && !grove) reedSurface(s)
    // The BC3 atlas contains sRGB colors and linear leaf opacity.
    if (!stems)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor *= sRGBTransferEOTF(texture2D(map,vMapUv));',
      )
    if (leaf)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      float thin=smoothstep(.035,.32,diffuseColor.g);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.17,.28,.083)*(.46+.54*thin);
    `,
      )
  }
  return { m, depth }
}

export function forestFloor(c, gl, data, center, storm = { value: new T.Vector4(0, 0, 0, 0) }, flurry) {
  const atlas = forestMaterials(gl, data)
  const extras = []
  for (let i = 0; i < 4; i++) atlas.shapes.push(wetland(i, extras))
  if (c.terrain === 0) {
    for (let n = 0; n < coastalShapes; n++) atlas.shapes.push(coastalSprig(n))
  }
  const portraits = glade(gl, atlas, center, c.R)
  const group = new T.Group()
  group.name = 'Forest floor'
  const wind = { value: 0, storm, flurry }
  const leaf = surface(atlas, wind, true),
    stone = surface(atlas, wind, false),
    awns = surface(atlas, wind, true, true, false, true),
    reeds = surface(atlas, wind, true, true),
    grove = c.terrain === 0 && surface(atlas, wind, true, true, true)
  const batches = atlas.shapes.map((geo, id) => {
    const close = [],
      entries = [],
      distant = []
    const plane = new T.InstancedMesh(portraits.shapes[id], portraits.material, 0)
    plane.name = 'Understory at distance ' + id
    plane.renderOrder = 0.7
    plane.frustumCulled = plane.visible = false
    plane.receiveShadow = true
    group.add(plane)
    const material = id >= firstCoastal ? grove : geo.hasAttribute('color') ? reeds : id < 8 ? leaf : stone
    // Pack the complete meadow in portrait order, grouping the two
    // geometric ranges before the distant roots. They reuse the same
    // transforms even when only a subset is submitted to the renderer.
    let pads, stems, floretsNear, shade
    const detail = material === reeds ? new T.InstancedMesh(extras[id - 16], awns.m, 0) : null
    if (detail) {
      detail.name = 'Florets ' + id
      detail.frustumCulled = detail.visible = false
      detail.castShadow = detail.receiveShadow = true
      detail.customDepthMaterial = awns.depth
      group.add(detail)
    }
    function mesh(n) {
      const o = new T.InstancedMesh(geo, material.m, n)
      o.name = 'Understory ' + id
      o.count = 0
      o.castShadow = o.receiveShadow = true
      o.visible = o.frustumCulled = false
      o.customDepthMaterial = material.depth
      o.setColorAt(0, new T.Color())
      o.instanceMatrix.setUsage(T.DynamicDrawUsage)
      o.instanceColor.setUsage(T.DynamicDrawUsage)
      group.add(o)
      return o
    }
    function reservePortraits(n) {
      plane.geometry.setAttribute(
        'stemShift',
        new T.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(T.DynamicDrawUsage),
      )
      function buffer(stride) {
        return new T.InstancedBufferAttribute(new Float32Array(n * stride), stride).setUsage(
          T.DynamicDrawUsage,
        )
      }
      plane.instanceMatrix = buffer(16)
      plane.instanceColor = buffer(3)
      if (detail) {
        pads = new Float32Array(n * 3)
        geo.setAttribute('crownPads', buffer(3))
        detail.geometry.setAttribute('crownPads', buffer(3))
        detail.instanceMatrix = buffer(16)
        detail.instanceColor = buffer(3)
      }
    }
    let layer = mesh(240)
    if (!detail) shade = mesh(240)
    reservePortraits(240)
    function fill() {
      const florets = close.length / 2,
        fine = florets + entries.length / 2
      const n = fine + distant.length / 2
      if (n > plane.instanceMatrix.count) {
        if (detail) {
          detail.dispose()
          detail.geometry.dispose()
          geo.dispose()
        }
        plane.dispose()
        plane.geometry.dispose()
        reservePortraits(Math.ceil(n * 1.5))
      }
      // Do not size two near passes for a whole horizon of portraits.
      const capacity = detail ? n : fine
      if (capacity > layer.instanceMatrix.count) {
        shade?.removeFromParent()
        shade?.dispose()
        layer.removeFromParent()
        layer.dispose()
        layer = mesh(Math.ceil(capacity * 1.5))
        if (!detail) shade = mesh(layer.instanceMatrix.count)
      }
      if (detail) {
        detail.count = florets
        detail.visible = florets > 0
      }
      if (shade) {
        shade.visible = false
        shade.count = 0
      }
      layer.count = fine
      layer.visible = fine > 0
      plane.count = n
      plane.visible = n > 0
      if (!n) {
        stems = floretsNear = undefined
        return
      }
      const matrix = plane.instanceMatrix,
        color = plane.instanceColor
      const rise = plane.geometry.getAttribute('stemShift')
      let offset = 0
      for (const group of [close, entries, distant]) {
        for (let j = 0; j < group.length; j += 2) {
          const tile = group[j],
            data = tile.understory,
            at = group[j + 1]
          for (let k = 0; k < 16; k++) matrix.array[16 * offset + k] = data[at + k]
          if (pads && offset < fine) seatCrowns(c.R, tile, at, geo.userData.bases, pads, offset * 3)
          color.setXYZ(offset, data[at + 16], data[at + 17], data[at + 18])
          rise.setX(offset, data[at + 19])
          offset++
        }
        group.length = 0
      }
      if (detail) {
        stems = rushDraw(layer, plane, pads, fine, bladeReach, vergeFade)
        floretsNear = rushDraw(detail, plane, pads, florets, 31, 31 / 0.83)
      } else {
        const coastal = id >= firstCoastal
        stems = fine
          ? brushRows(layer, shade, plane, fine, coastal ? 48 : bladeReach, coastal ? 48 / 0.81 : vergeFade)
          : undefined
      }
      for (const attr of [matrix, color, rise]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    return {
      close,
      entries,
      distant,
      fill,
      trim(frame, views) {
        stems?.(frame, views)
        floretsNear?.(frame, views)
      },
      dispose() {
        detail?.dispose()
        detail?.geometry.dispose()
        layer.dispose()
        shade?.dispose()
        plane.dispose()
      },
    }
  })
  let origin,
    cx,
    cz,
    refill = true
  const block = 20
  // The furthest point in the current block is just over fourteen
  // metres from its centre. Refresh while all changed roots are hidden.
  const cover = carpetEdge + block * Math.SQRT1_2 + 3
  const floretRange = 31 + block * Math.SQRT1_2 + 3
  const near = bladeReach + block * Math.SQRT1_2 + 3
  const groveRange = 48 + block * Math.SQRT1_2 + 3
  function update(t, at, x, z, cells) {
    wind.value = t
    const u = Math.round(x / block) * block,
      v = Math.round(z / block) * block
    if (origin === at && cx === u && cz === v && !refill) return
    origin = at
    cx = u
    cz = v
    refill = false
    for (const tile of cells.values()) {
      if (Math.abs(tile.x - u) > cover + vergeSize * 0.5 || Math.abs(tile.z - v) > cover + vergeSize * 0.5)
        continue
      const roots = tile.understory
      if (!roots) continue
      for (let i = 0; i < roots.length; i += litterStride) {
        const rx = roots[i + 12],
          rz = roots[i + 14]
        const project = c.R / (c.R + roots[i + 13])
        const dx = rx * project - u,
          dz = rz * project - v
        const dist = dx * dx + dz * dz
        if (dist > cover * cover) continue
        const batch = batches[roots[i + 20]]
        const limit = roots[i + 20] >= firstCoastal ? groveRange : near
        const output =
          roots[i + 20] >= 16 && roots[i + 20] < firstCoastal && dist <= floretRange * floretRange
            ? batch.close
            : dist <= limit * limit
              ? batch.entries
              : batch.distant
        output.push(tile, i)
      }
    }
    for (const batch of batches) batch.fill()
  }
  return {
    atlas,
    group,
    update,
    trim(frame, views) {
      for (const batch of batches) batch.trim(frame, views)
    },
    refresh() {
      refill = true
    },
    dispose() {
      for (const b of batches) b.dispose()
      for (const p of [leaf, stone, reeds, awns, grove]) {
        if (!p) continue
        p.depth.dispose()
        p.m.dispose()
      }
      group.clear()
      portraits.dispose()
      atlas.dispose()
    },
  }
}
