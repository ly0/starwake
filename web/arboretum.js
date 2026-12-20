// All large features correspond to radar objects. Distant silhouettes,
// close bark, scarps and ice are different meshes of the same instance.
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { branchCount, branchShadows } from './branchrange.js'
import { crownPlane, crownViews, faceCrown, crownVertex, sampleCrown } from './crownviews.js'
import { conifer, treeBark } from './evergreen.js'
import { groundCover, plantingFrame } from './fringe.js'
import { chartMatrix } from './underfoot.js'
import { gravel } from './gravel.js'
import { rangeBearing } from './crust.js'
import { outcrop, stoneVertex, stoneDetail, weatherStone } from './outcrop.js'
import { treeStride, apron, reach } from './stand.js'
import { morphLo, morphHi } from './heightfield.js'
// Hold the most expensive branch and rock geometry through a turn
// without submitting the full 4 km survey as near-field triangles.
const detailMargin = Math.min(apron, 228)
const nearSquared = (399 + detailMargin) ** 2
const middleSquared = (832 + detailMargin) ** 2
const { PI } = Math
const branchVisibility = `
      // Overlapping branches share a trunk. Retire only the branches
      // that are becoming sub-pixel. Use an intact crown behind them
      // instead of alternating full tree meshes pixel by pixel.
      bool fine=upperRoot.w<.5;
      float spread=fine ? 1.-smoothstep(194.,354.,distanceToEye+bough*43.) :
          1.-smoothstep(424.,760.,distanceToEye+max(-1.,bough)*70.);
      // Close the two fans on their own stem. Do not drag the tips to
      // the axis of the trunk when their detail becomes sub-pixel.
      transformed+=(spine-position)*(1.-spread);
      coverage=fade*smoothstep(0.,.18,spread);
`
function placeLayer(s, c, center, clearScope, wood, distant) {
  s.uniforms.clearScope = clearScope
  s.uniforms.clipCenter = center
  s.uniforms.planRadius = { value: c.R }
  s.vertexShader =
    (distant ? crownVertex : wood ? 'attribute float bough;\nattribute vec3 spine;\n' : stoneVertex) +
    `uniform bool clearScope;
       uniform vec2 clipCenter;
       uniform float planRadius;
       attribute vec3 lowerRoot;
       attribute vec4 upperRoot;
       varying float coverage;
       varying vec3 instancePoint;
       float band(float v){
         return smoothstep(${morphLo}.0,${morphHi}.0,v);
       }
     ` +
    s.vertexShader
      .replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      instancePoint=position;
      vec3 mount=instanceMatrix[3].xyz;
      vec2 below=abs(mount.xz*(planRadius/(planRadius+mount.y))-clipCenter);
      float span=max(below.x,below.y)*.5;
      float h=mix(lowerRoot.x,lowerRoot.y,band(span));
      h=mix(h,lowerRoot.z,band(span*.5));
      h=mix(h,upperRoot.x,band(span*.25));
      h=mix(h,upperRoot.y,band(span*.125));
      h=mix(h,upperRoot.z,band(span*.0625));
      float lift=(h-mount.y)*length(vec3(mount.x,planRadius+mount.y,mount.z))/(planRadius+mount.y);
      transformed.y+=lift/max(.01,length(instanceMatrix[1].xyz));
      vec3 under=(modelMatrix*vec4(mount,1.)).xyz;
      float groundDistance=length(under.xz);
      float distanceToEye=max(groundDistance,abs(under.y)*.71);
      float fade=1.-smoothstep(2990.,${reach}.0,distanceToEye);
      ${distant ? faceCrown : wood ? branchVisibility : stoneDetail}

    `,
      )
      .replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      if(coverage<=0.)gl_Position=vec4(0.,0.,-2.,1.);
      else if(clearScope){
         vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
         vec2 camera=cameraPosition.xz;
         float reach=clamp(dot(base.xz,camera)/max(.1,dot(camera,camera)),0.,1.);
         float crossing=mix(2.7,cameraPosition.y,reach);
         float radius=length(instanceMatrix[0].xyz);
         float high=base.y+1.14*length(instanceMatrix[1].xyz);
         if(high>crossing-1.96&&length(base.xz-camera*reach)<radius*.93+1.46)gl_Position=vec4(0.,0.,-2.,1.);
      }
    `,
      )
}
function branchShadow(c, center, bark) {
  // Use the same height morph and branch fold in the sun's view. A
  // canopy without its trunk casts a detached shadow on the hillside.
  const m = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: bark,
    alphaTest: 0.34,
    side: T.DoubleSide,
  })
  m.onBeforeCompile = (s) => placeLayer(s, c, center, { value: false }, true, false)
  return m
}
function stoneLayer(c, center, clearScope, bark, distant = false) {
  const wood = !!bark
  const m = wood
    ? new T.MeshLambertMaterial({
        vertexColors: !distant,
        map: bark,
        side: T.DoubleSide,
        alphaTest: 0.288,
        alphaToCoverage: !distant,
      })
    : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.026 })
  // Depth test the silhouette against the terrain and blend its last
  // few hundred metres. Do not punch holes in distant trees and rocks.
  m.transparent = !wood || distant
  m.forceSinglePass = true
  if (wood && distant) m.defines = { LEAF_BLEND: 1 }
  m.customProgramCacheKey = () => (wood ? (distant ? 'woodline' : 'crown') : 'rock')
  m.onBeforeCompile = (s) => {
    fadeSunShadow(s)
    s.fragmentShader =
      'varying float coverage;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #include <opaque_fragment>
      gl_FragColor.a*=coverage;
    `,
      )
    if (!wood) s.uniforms.chips = { value: gravel() }
    placeLayer(s, c, center, clearScope, wood, distant)
    if (wood) {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          '#include <map_pars_fragment>\n' + (distant ? sampleCrown : ''),
        )
        .replace(
          '#include <map_fragment>',
          distant ? 'diffuseColor*=crownAt(vMapUv);' : 'diffuseColor*=texture2D(map,vMapUv,1.32);',
        )
        .replace(
          '#include <alphatest_fragment>',
          `
          #if defined(ALPHA_TO_COVERAGE) || defined(LEAF_BLEND)
            diffuseColor.a=smoothstep(.138,.815,diffuseColor.a);
            if(diffuseColor.a<.01)discard;
          #else
            if(diffuseColor.a<alphaTest)discard;
          #endif
        `,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        diffuseColor.rgb*= ${distant ? '.96' : '(1.17+.22*instancePoint.y)'};`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        if(!gl_FrontFacing)normal=-normal;
       `,
        )
      s.fragmentShader = 'varying vec3 instancePoint;\n' + s.fragmentShader
      return
    }
    weatherStone(s, c)
  }
  return m
}
export function wilderness(c, gl) {
  const root = new T.Group()
  root.matrixAutoUpdate = false
  const center = { value: new T.Vector2() }
  const clearScope = { value: false }
  const bark = c.terrain === 7 || c.terrain === 0 ? treeBark(c.terrain === 0) : null
  const crowns = bark && crownViews(gl, c, bark)
  const shadeMap = bark && branchShadow(c, center, bark)
  const stone = stoneLayer(c, center, clearScope),
    wood = bark && stoneLayer(c, center, clearScope, bark),
    skyline = crowns && stoneLayer(c, center, clearScope, crowns.texture, true),
    table = new Map(),
    groups = new Map()
  const trees = plantingFrame(c.R),
    tone = new T.Color()
  const branches = [],
    bounds = new WeakMap()
  let origin, cover, meadow
  if (c.terrain === 7 || c.terrain === 0) {
    cover = groundCover(c)
    root.add(cover.mesh)
  }
  function populate(at, items, clipCenter, cx, cz) {
    center.value = clipCenter
    origin = at
    trees.orient(at)
    for (const list of groups.values()) list.length = 0
    for (let i = 0; i < items.length; i += treeStride) {
      const kind = items[i + 3],
        d2 = (items[i] - cx) ** 2 + (items[i + 2] - cz) ** 2
      const key = kind * 100 + Math.floor(items[i + 6] * 3.9999)
      for (let lod = 0; lod <= 2; lod++) {
        if (kind === 4 && lod !== 0) continue
        if (kind !== 4 && ((lod === 0 && d2 > nearSquared) || (lod === 1 && d2 > middleSquared))) continue
        const k = key + lod * 10
        if (!groups.has(k)) groups.set(k, [])
        groups.get(k).push(i)
        // Rock layers are nested. Trees draw the branch sets together.
        if (kind !== 1) break
      }
    }
    branches.length = 0
    const range2 = (i) => (items[i] - cx) ** 2 + (items[i + 2] - cz) ** 2
    for (const [key, indices] of groups) {
      const kind = Math.floor(key / 100),
        lod = Math.floor(key / 10) % 10
      let layer = table.get(key)
      if (indices.length > (layer?.instanceMatrix.count || 0)) {
        if (layer) {
          root.remove(layer)
          layer.dispose()
        }
        if (layer) layer.geometry.dispose()
        const geom =
          kind === 1
            ? lod === 2
              ? crownPlane(key % 10)
              : conifer(c, lod, key % 10)
            : outcrop(c, kind, lod, key % 10)
        layer = new T.InstancedMesh(
          geom,
          kind === 1 ? (lod === 2 ? skyline : wood) : stone,
          Math.max(32, Math.ceil(indices.length * 1.48)),
        )
        const size = layer.instanceMatrix.count
        geom.setAttribute('lowerRoot', new T.InstancedBufferAttribute(new Float32Array(size * 3), 3))
        geom.setAttribute('upperRoot', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4))
        layer.boundingSphere = new T.Sphere(new T.Vector3(), 1e6)
        layer.castShadow = kind === 1 ? lod < 2 : lod === 0
        if (kind === 1 && lod < 2) {
          layer.customDepthMaterial = shadeMap
          bounds.set(layer, branchShadows(layer, c.R))
        }
        layer.receiveShadow = lod === 0 || (kind === 1 && lod === 1)
        layer.frustumCulled = false
        root.add(layer)
        table.set(key, layer)
      }
      if (!layer) continue
      layer.visible = !!indices.length
      layer.count = indices.length
      if (kind === 1 && lod < 2 && indices.length) {
        indices.sort((a, b) => range2(a) - range2(b))
        branches.push({ layer, count: indices.length, range: lod === 0 ? 399 : 832 })
      }
      const bound = bounds.get(layer)
      let j = 0
      for (const i of indices) {
        const x = items[i],
          y = items[i + 1],
          z = items[i + 2],
          h = items[i + 4],
          w = items[i + 5],
          seed = items[i + 6]
        const matrix = trees.place(x, y, z, seed * PI * 2, w, h)
        const attrs = layer.geometry.attributes
        attrs.lowerRoot.setXYZ(j, items[i + 7], items[i + 8], items[i + 9])
        // 0..2 are the regular tiers, 3 the unchanging sample deposit.
        // 4/5 mark mid or distant instances with no finer neighbour.
        const d2 = (x - cx) ** 2 + (z - cz) ** 2
        const tier =
          kind === 4 ? 3 : lod === 1 && d2 > nearSquared ? 4 : lod === 2 && d2 > middleSquared ? 5 : lod
        attrs.upperRoot.setXYZW(j, items[i + 10], items[i + 11], items[i + 12], tier)
        layer.setMatrixAt(j, matrix)
        bound?.(j, items, i)
        const shade = 0.76 + seed * 0.42
        tone.setRGB(shade, shade * (0.95 + 0.14 * seed), shade * (0.98 + 0.096 * seed))
        layer.setColorAt(j, tone)
        j++
      }
      layer.geometry.attributes.lowerRoot.needsUpdate = true
      layer.geometry.attributes.upperRoot.needsUpdate = true
      layer.instanceMatrix.needsUpdate = true
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true
    }
  }
  function update(at, h, t, scope) {
    clearScope.value = scope
    if (cover) {
      cover.mesh.visible = meadow === origin && h < 1900 && h - c.level(at) < 250
      if (meadow === origin && meadow) cover.tick(t, at)
    }
    root.visible = !!origin && h < 7900 && rangeBearing(at, origin, c.R).range < 102000
    if (!root.visible) return
    chartMatrix(root.matrix, c, at, origin, h)
    for (const { layer, count, range } of branches) {
      layer.count = branchCount(layer, count, range, root.matrix)
      layer.visible = layer.count > 0
    }
    root.matrixWorldNeedsUpdate = true
  }
  return {
    root,
    populate,
    grass(payload, at) {
      meadow = at
      cover?.grow(payload, at)
    },
    update,
    dispose() {
      cover?.dispose()
      stone.dispose()
      bark?.dispose()
      crowns?.dispose()
      shadeMap?.dispose()
      wood?.dispose()
      skyline?.dispose()
      for (const v of table.values()) {
        v.geometry.dispose()
        v.dispose()
      }
    },
  }
}
