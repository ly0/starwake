// All large features correspond to radar objects. Distant silhouettes,
// close bark, scarps and ice are different meshes of the same instance.
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { conifer, treeBark } from './evergreen.js'
import { groundCover, plantingFrame } from './fringe.js'
import { chartMatrix } from './underfoot.js'
import { gravel } from './gravel.js'
import { jitter, saturate, rangeBearing } from './crust.js'
import { treeStride, apron, reach } from './stand.js'
import { morphLo, morphHi } from './heightfield.js'
// Hold the most expensive branch and rock geometry through a turn
// without submitting the full 4 km survey as near-field triangles.
const detailMargin = Math.min(apron, 228)
const nearSquared = (399 + detailMargin) ** 2
const middleSquared = (832 + detailMargin) ** 2
const { sin, cos, PI } = Math
const vec = (...p) => new T.Vector3(...p)
const color = (h) => new T.Color(h)
const tower = (a, r, y, x = 0, z = 0) => vec(x + cos(a) * r, y, z + sin(a) * r)
function stamp(c, kind, lod, variety) {
  let next = c.seed + variety * 6781 + kind * 164,
    noise = () => jitter(++next)
  const points = [],
    tints = []
  function face(a, b, d, q, s = 1) {
    points.push(...a.toArray(), ...b.toArray(), ...d.toArray())
    for (const v of [a, b, d]) {
      const lit = s * (0.46 + 0.54 * saturate(1.16 * v.y + 0.14))
      tints.push(lit * q.r, lit * q.g, lit * q.b)
    }
  }
  function stack(sides, profile, tone, rough = 0.16) {
    let ring = []
    const fault = Array.from({ length: sides }, () => noise())
    for (let k = 0; k < profile.length; k++) {
      const [y, r, x = 0, z = 0, slope = 0] = profile[k]
      const row = []
      for (let i = 0; i < sides; i++) {
        const a = (i * PI * 2) / sides
        row.push(tower(a, r * (1 + (fault[i] + noise() * 0.37) * rough), y + noise() * slope, x, z))
      }
      if (k)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides
          const t = Array.isArray(tone) ? tone[k - 1] : tone
          face(ring[i], row[i], row[j], t, 1 + noise() * 0.116)
          face(ring[i], row[j], ring[j], t, 1 + noise() * 0.135)
        }
      ring = row
    }
    for (let j = 2; j < sides; j++)
      face(ring[0], ring[j], ring[j - 1], Array.isArray(tone) ? tone.at(-1) : tone)
  }
  if (kind === 1) return conifer(c, lod, variety)
  if (kind === 2 || kind === 4) {
    const ice = kind === 2
    const core = ice ? color(0x316c98) : color(0x52505a)
    const faceColor = ice ? color(0x84c9dd) : color([0xc57837, 0x55a2c4, 0xe4a843, 0x96af89][variety % 4])
    const edge = ice ? color(0xf0fafb) : color(0xf1c473)
    const n = lod === 0 ? 11 : lod === 1 ? 5 : 2
    for (let j = 0; j < n; j++) {
      const a = j * 2.39996,
        r = j === 0 ? 0 : 0.64 + 0.17 * noise()
      const h = j === 0 ? 1 : 0.56 + 0.3 * noise(),
        w = j === 0 ? 0.491 : 0.26 + 0.088 * noise()
      const x = cos(a) * r,
        z = sin(a) * r,
        dx = 0.15 * noise(),
        dz = 0.115 * noise()
      stack(
        lod === 0 ? 7 : 5,
        [
          [-0.31, w * 1.26, x, z],
          [h * 0.42, w, x, z, 0.022],
          [h * 0.78, w * 0.8, x + dx, z + dz, 0.048],
          [h * 0.987, 0.044, x + dx * 0.81, z + dz * 0.9, 0.025],
        ],
        [core, faceColor, edge],
        0.156,
      )
    }
  } else {
    const base = color(
      [0x7d7061, 0x5c5852, 0x392c29, 0x94aabb, 0x737171, 0xa85b36, 0x43484d, 0x777467][c.terrain],
    )
    const sediment = base.clone().multiplyScalar(1.37)
    if (kind === 3) {
      for (let j = 0; j < (lod === 2 ? 2 : lod === 1 ? 5 : 12); j++) {
        const a = j * 2.39996,
          r = j === 0 ? 0 : 0.64
        const h = j === 0 ? 0.966 : 0.59 + 0.27 * noise(),
          w = j === 0 ? 0.6 : 0.245 + 0.08 * noise()
        const x = cos(a) * r,
          z = sin(a) * r
        stack(
          6,
          [
            [-0.34, w * 1.24, x, z],
            [h * 0.49, w * 1.08, x, z, 0.052],
            [h * 0.81, w * 0.95, x, z, 0.034],
            [h, w * 0.85, x, z, 0.066],
          ],
          [base, sediment, base],
          0.13,
        )
      }
    } else {
      const x = noise() * 0.21,
        z = noise() * 0.23
      stack(
        lod === 2 ? 6 : 10,
        [
          // Carry the base of an outcrop down into a steep face even
          // where the downhill edge is much lower than the centre.
          [-1.56, 0.52],
          [-0.14, 0.859],
          [0.22, 0.84, 0, 0, 0.162],
          [0.69, 0.655, x * 0.78, z * 0.78, 0.168],
          [0.923, 0.36, x, z, 0.075],
        ],
        [base, base, base, sediment],
        0.143,
      )
      if (lod === 0)
        for (let i = 0; i < 4; i++) {
          const a = i * 2.46,
            h = 0.315 + noise() * 0.24,
            r = 0.232 + 0.091 * noise()
          const x = cos(a) * 0.69,
            z = sin(a) * 0.69
          stack(
            5,
            [
              [-0.28, r, x, z],
              [0.067, r * 1.4, x, z, 0.047],
              [h, r * 0.36, x, z, 0.057],
            ],
            base,
            0.27,
          )
        }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  g.computeVertexNormals()
  return g
}
const branchVisibility = `
      // Overlapping branches share a trunk. Retire only the branches
      // that are becoming sub-pixel. Use an intact crown behind them
      // instead of alternating full tree meshes pixel by pixel.
      bool fine=upperRoot.w<.5;
      bool medium=upperRoot.w==1.||upperRoot.w==4.;
      float spread=1.;
      if(fine)spread=1.-smoothstep(194.,354.,distanceToEye+bough*43.);
      else if(medium)spread=1.-smoothstep(424.,760.,distanceToEye+max(-1.,bough)*70.);
      else if(upperRoot.w<3.)spread=smoothstep(202.,571.,distanceToEye);
      transformed.xz*=spread;
      coverage=vec2(0.,spread>0.?fade:0.);
`
const rockVisibility = `
      float lo=1.-smoothstep(301.,399.,distanceToEye);
      float mid=1.-smoothstep(690.,832.,distanceToEye);
      coverage=upperRoot.w<.5?vec2(0.,lo):(upperRoot.w<1.5?vec2(lo,mid):vec2(mid,fade));
      // Upper tiers can be missing after a long worker delay or a
      // sudden reversal. Keep drawing the best available silhouette.
      if(upperRoot.w>2.5)coverage=vec2(0.,fade);
      if(upperRoot.w==4.)coverage=vec2(0.,mid);
`
function stoneLayer(c, center, wood = false, coastal = false) {
  const m = wood
    ? new T.MeshLambertMaterial({
        vertexColors: true,
        map: treeBark(coastal),
        side: T.DoubleSide,
        alphaTest: 0.288,
        alphaToCoverage: true,
      })
    : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.026 })
  m.customProgramCacheKey = () => (wood ? 'crown' : 'rock')
  const clearScope = (m.userData.clearScope = { value: false })
  m.onBeforeCompile = (s) => {
    fadeSunShadow(s)
    s.uniforms.clearScope = clearScope
    s.uniforms.clipCenter = center
    s.uniforms.planRadius = { value: c.R }
    s.fragmentShader =
      'varying vec2 coverage;\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
      #include <clipping_planes_fragment>
      float pattern=fract(52.982*(fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))));
      if(pattern<coverage.x||pattern>=coverage.y)discard;
    `,
      )
    if (!wood) s.uniforms.chips = { value: gravel() }
    s.vertexShader =
      (wood ? 'attribute float bough;\n' : '') +
      `uniform bool clearScope;
       uniform vec2 clipCenter;
       uniform float planRadius;
       attribute vec3 lowerRoot;
       attribute vec4 upperRoot;
       varying vec2 coverage;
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
      ${wood ? branchVisibility : rockVisibility}

    `,
        )
        .replace(
          '#include <project_vertex>',
          `
      #include <project_vertex>
      if(coverage.x>=coverage.y)gl_Position=vec4(0.,0.,-2.,1.);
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
    if (wood) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', 'diffuseColor*=texture2D(map,vMapUv,vMapUv.x>.5 ? 1.23 : .78);')
        .replace(
          '#include <alphatest_fragment>',
          `
          #ifdef ALPHA_TO_COVERAGE
            diffuseColor.a=smoothstep(.192,.677,diffuseColor.a);
            if(diffuseColor.a<.01)discard;
          #else
            if(diffuseColor.a<alphaTest)discard;
          #endif
        `,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        diffuseColor.rgb*=(1.17+.22*instancePoint.y)*(vMapUv.x>.5 ? .86 : 1.);`,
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
    s.fragmentShader =
      'uniform sampler2D chips;varying vec3 instancePoint;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       vec2 at=instancePoint.xz+vec2(.72,-.37)*instancePoint.y;
       vec3 coarse=texture2D(chips,at*.73).rgb;
       vec3 fine=texture2D(chips,at*4.2).rgb;
       diffuseColor.rgb*=.65+coarse.r*.49+fine.r*.319-.23*coarse.g;
    `,
      )
  }
  return m
}
export function wilderness(c) {
  const root = new T.Group()
  root.matrixAutoUpdate = false
  const center = { value: new T.Vector2() }
  const stone = stoneLayer(c, center),
    wood = c.terrain === 7 || c.terrain === 0 ? stoneLayer(c, center, true, c.terrain === 0) : stone,
    table = new Map(),
    groups = new Map()
  const trees = plantingFrame(c.R),
    tone = new T.Color()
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
      }
    }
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
        const geom = stamp(c, kind, lod, key % 10)
        layer = new T.InstancedMesh(
          geom,
          kind === 1 ? wood : stone,
          Math.max(32, Math.ceil(indices.length * 1.48)),
        )
        const size = layer.instanceMatrix.count
        geom.setAttribute('lowerRoot', new T.InstancedBufferAttribute(new Float32Array(size * 3), 3))
        geom.setAttribute('upperRoot', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4))
        layer.boundingSphere = new T.Sphere(new T.Vector3(), 1e6)
        layer.castShadow = lod === 0
        layer.receiveShadow = lod === 0 || (kind === 1 && lod === 1)
        layer.frustumCulled = false
        root.add(layer)
        table.set(key, layer)
      }
      if (!layer) continue
      layer.visible = !!indices.length
      layer.count = indices.length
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
    wood.userData.clearScope.value = stone.userData.clearScope.value = scope
    if (cover) {
      cover.mesh.visible = meadow === origin && h < 1900 && h - c.level(at) < 250
      if (meadow === origin && meadow) cover.tick(t, at)
    }
    root.visible = !!origin && h < 7900 && rangeBearing(at, origin, c.R).range < 102000
    if (!root.visible) return
    chartMatrix(root.matrix, c, at, origin, h)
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
      if (wood !== stone) {
        wood.map.dispose()
        wood.dispose()
      }
      for (const v of table.values()) {
        v.geometry.dispose()
        v.dispose()
      }
    },
  }
}
