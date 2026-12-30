import { wetCanopy } from './leafrain.js'
import { apparentShelf } from './waterlens.js'
// All large features correspond to radar objects. Distant silhouettes,
// close bark, scarps and ice are different meshes of the same instance.
import { finishMap } from './finishgrain.js'
import { canopyLight } from './canopylight.js'
import { skyProbes } from './skylattice.js'
import { frost } from './snowfall.js'
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { branchShadows } from './branchrange.js'
import { freeRows, shadowGeometry, standBounds, standRows, surveyViews } from './woodline.js'
import { crownPlane, crownViews, faceCrown, crownVertex, sampleCrown } from './crownviews.js'
import { nearCrown } from './closeboughs.js'
import { conifer, treeBark } from './evergreen.js'
import { forestMaterials } from './thicket.js'
import { groundCover } from './fringe.js'
import { footfalls } from './footfalls.js'
import { chartMatrix } from './underfoot.js'
import { gravel } from './gravel.js'
import { islandBark, stemShader } from './coastal.js'
import { rangeBearing } from './crust.js'
import { sampleRange } from './lode.js'
import { outcrop, stoneVertex, stoneDetail, weatherStone } from './outcrop.js'
import { reach, vergeCeiling } from './stand.js'
import { packStand, innerBranches, outerBranches } from './standbuffer.js'
import { mountFields, mountBand, mountHeight } from './rockfoot.js'

export const forestShadowLayer = 3

function upload(attribute, values) {
  attribute.array.set(values)
  // Replacing a hidden layer can precede its first draw by several
  // updates. Discard any old pending range and upload only the live rows.
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, values.length)
  attribute.needsUpdate = true
}
// Keep the leader at its surveyed elevation. The trunk reaches 0.176
// heights below the root and the lowest whorl starts above 0.098. Allow
// a little of the bare stem to emerge or sink into coarser triangles.
// Ease in the remaining correction over 0.06 heights so a steep bank
// cannot detach the trunk. Use the same offset for shadows and portraits.
const settleTrunk = `
      float spare=offsetY<0.?.12:.074;
      float travel=abs(offsetY);
      // Evaluate the lift directly. Cancelling two equal heights
      // after adding them to the vertex can change packed shadow depth.
      float excess=max(0.,travel-(spare-.03));
      float liftY=excess<.06?excess*excess/.12:excess-.03;
      transformed.y+=sign(offsetY)*liftY;
`
const branchVisibility = `
      // Overlapping branches share a trunk. Retire only the branches
      // that are becoming sub-pixel. Use an intact crown behind them
      // instead of alternating full tree meshes pixel by pixel.
      bool fine=upperRoot.w<.5;
      // Woody laterals share the live tree's wind. Retreat to its
      // primary sprays before the fine boughs begin to fold.
      float spread=upperRoot.w>5.5 ? 1.-smoothstep(48.,108.,distanceToEye+bough*9.) : fine ? 1.-smoothstep(194.,354.,distanceToEye+bough*43.) :
          1.-smoothstep(424.,760.,distanceToEye+max(-1.,bough)*70.);
      // Close the two fans on their own stem. Do not drag the tips to
      // the axis of the trunk when their detail becomes sub-pixel.
      transformed+=(spine-position)*(1.-spread);
      // Deform branches and their depth passes together. A fixed phase
      // per tree survives a change in the local chart or camera heading.
      float nearby=1.-smoothstep(88.,270.,distanceToEye);
      float phase=canopyTime*1.04+dot(instanceMatrix[0].xz,vec2(1.34,-1.19));
      float flex=nearby*smoothstep(.018,.85,position.y);
      float wave=.016*sin(phase)+.006*sin(phase*1.9+position.y*4.);
      float tip=length(position.xz)*(.006*sin(3.1*phase+bough*5.)+.004*sin(phase*5.));
      float gust=showers.x*(.76+.24*sin(.72*canopyTime+phase));
      transformed.xz+=flex*((1.+gust*1.13)*vec2(wave+tip,.41*wave-.54*tip)+gust*vec2(.011,-.005));
      coverage=fade*smoothstep(0.,.18,spread);
`
function placeLayer(s, c, center, clearScope, wood, distant, clock) {
  if (wood && !distant) {
    s.uniforms.canopyTime = clock
    s.uniforms.showers = clock.storm
  }
  s.uniforms.clearScope = clearScope
  s.uniforms.clipCenter = center
  s.uniforms.planRadius = { value: c.R }
  s.vertexShader =
    (distant
      ? crownVertex
      : wood
        ? 'uniform float canopyTime;\nuniform vec4 showers;\nattribute float bough;\nattribute vec3 spine;\n'
        : stoneVertex) +
    `uniform bool clearScope;
${mountFields}
       varying float coverage;
       varying vec3 instancePoint;
${mountBand}
     ` +
    s.vertexShader
      .replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      instancePoint=position;
${mountHeight}
      ${wood ? settleTrunk : 'transformed.y+=offsetY;'}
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
function branchShadow(c, center, bark, clock) {
  // Use the same height morph and branch fold in the sun's view. A
  // canopy without its trunk casts a detached shadow on the hillside.
  const m = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: bark,
    alphaTest: 0.34,
    side: T.DoubleSide,
  })
  m.onBeforeCompile = (s) => placeLayer(s, c, center, { value: false }, true, false, clock)
  return m
}
function stoneLayer(
  c,
  center,
  clearScope,
  bark,
  distant = false,
  samples = 0,
  minerals,
  clock,
  timber,
  rind,
) {
  const wood = !!bark
  const Plant = rind ? T.MeshStandardMaterial : T.MeshLambertMaterial
  const m = wood
    ? new Plant({
        vertexColors: !distant,
        map: bark,
        side: T.DoubleSide,
        alphaTest: 0.288,
        alphaToCoverage: !distant,
      })
    : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.026 })
  // Depth test the silhouette against the terrain and blend its last
  // few hundred metres. Do not punch holes in distant trees and rocks.
  const grain = wood ? null : finishMap(m)
  if (minerals) m.defines.BEDROCK = 1
  if (!wood && clock.rubble) {
    m.defines.STONE_SCAN = 1
    if (clock.shore) m.defines.TIDAL_SCAN = 1
    if (clock.rubble.normal) m.defines.STONE_GRAIN = 1
  }
  m.transparent = !wood || distant
  m.forceSinglePass = true
  if (wood && distant) m.defines = { LEAF_BLEND: 1 }
  // Alpha-to-coverage may alternate the sample count at adjacent
  // framebuffer pixels. Use the actual levels of the flight surface.
  // No code or thresholds change for portraits, depth or non-MSAA.
  if (wood && !distant && samples > 1) m.defines = { NEEDLE_SAMPLES: samples.toFixed(1) }
  m.customProgramCacheKey = () => (wood ? (distant ? 'woodline' : timber ? 'crown' : 'island') : 'rock')
  if (wood && clock.windows) {
    m.defines = { ...m.defines, SKY_LATTICE: 1 }
    const base = m.customProgramCacheKey()
    m.customProgramCacheKey = () => base + '-transmission'
  }
  // Without multisampling the solid trees cover more edge pixels.
  // Match the brightness of a distant crown to that same solid silhouette.
  const skylineGain = !clock.windows ? '.96' : samples > 1 ? '1.18' : '1.46'
  m.onBeforeCompile = (s) => {
    fadeSunShadow(s)
    s.fragmentShader =
      'varying float coverage;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #include <opaque_fragment>
      gl_FragColor.a*=coverage;
      #ifdef NEEDLE_SAMPLES
        // Apply the retreat of each branch before rounding. Rounding
        // the atlas value alone still flickers during the handover.
        gl_FragColor.a=floor(gl_FragColor.a*NEEDLE_SAMPLES+.5)/NEEDLE_SAMPLES;
      #endif
    `,
      )
    if (!wood) s.uniforms.chips = { value: gravel() }
    placeLayer(s, c, center, clearScope, wood, distant, clock)
    if (!wood && clock.shore) apparentShelf(s, clock.waterTable)
    if (wood) {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          '#include <map_pars_fragment>\n' + (distant ? sampleCrown : ''),
        )
        .replace(
          '#include <map_fragment>',
          distant ? 'diffuseColor*=crownAt(vMapUv);' : 'diffuseColor*=texture2D(map,vMapUv,.55);',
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
        diffuseColor.rgb*= ${distant ? skylineGain : '(1.17+.22*instancePoint.y)'};`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        if(!gl_FrontFacing)normal=-normal;
       `,
        )
      if (!distant) {
        // Read the solar term after Three has applied the forest
        // shadow map. The blue edge light must not produce backlighting.
        s.fragmentShader = s.fragmentShader.replace(
          /(getDirectionalLightInfo\( directionalLight, directLight \);[^]*?)(RE_Direct\( directLight,)/,
          `$1
          #if UNROLLED_LOOP_INDEX == 0
             // Broad leaves and sprays scatter some of the light
             // through to the shaded side facing the camera.
             float leaf=step(.5,max(vMapUv.x,vMapUv.y));
             float toward=max(0.,-dot(geometryViewDir,directLight.direction));
             float scatter=toward*toward*toward;
             float porous=smoothstep(.19,.94,diffuseColor.g*6.);
             float nearLeaf=leaf*(1.-smoothstep(69.,235.,length(vViewPosition)));
             vec3 wax=vec3(.992,1.,.686)*diffuseColor.rgb;
             vec3 lightThrough=mix(directionalLight.color,directLight.color,.672);
             reflectedLight.indirectDiffuse+=nearLeaf*lightThrough*wax*(.026+.047*porous+.258*scatter)*(.44+.56*instancePoint.y);
          #endif
          $2`,
        )
      }
      // Three can restore an already linked program after a define
      // changes. Its material still needs the very same texture slot.
      if (distant && clock.windows) s.uniforms.canopyWindows = { value: clock.windows }
      if (m.defines?.SKY_LATTICE) canopyLight(s, distant)
      if (timber && !distant) barkLayer(s, timber)
      if (rind) stemShader(s, rind)
      frost(s, clock.flurry, distant ? 'skyline' : 'conifer')
      if (m.defines?.SKY_LATTICE) wetCanopy(s, clock.storm, distant, clock.flurry)
      s.fragmentShader = 'varying vec3 instancePoint;\n' + s.fragmentShader
      return
    }
    s.uniforms.swFinishMap = grain
    weatherStone(s, c, minerals, clock.storm, clock)
    frost(s, clock.flurry, 'mineral')
  }
  return m
}
export function wilderness(
  c,
  gl,
  understory,
  stones,
  storm = { value: new T.Vector4(0, 0, 0, 0) },
  flurry,
  field,
  deposits,
  sedimentFlow,
  coast,
  rind,
  shelter,
) {
  const root = new T.Group()
  root.matrixAutoUpdate = false
  const center = { value: new T.Vector2() }
  const clearScope = { value: false }
  const bark = c.terrain === 7 || c.terrain === 0 ? treeBark(c.terrain === 0) : null
  const island = c.terrain === 0 ? islandBark() : null
  const skies = c.terrain === 7 ? [] : null
  const crowns = bark && crownViews(gl, c, bark, island, skies, shelter?.shapes)
  function tree(lod, v) {
    const geometry = conifer(c, lod, v)
    return skies ? skyProbes(skies[v], geometry) : geometry
  }
  const sweep = { value: new T.Vector4(0, 0, 0, 0) }
  const clock = { value: 0, storm, flurry, sweep, windows: skies && crowns.textures[1] }
  const cover =
    bark || c.terrain === 2 || c.terrain === 3 || c.terrain === 4 || c.terrain === 5
      ? groundCover(c, gl, understory, center, storm, flurry, field, sedimentFlow)
      : null
  if (cover) root.add(cover.mesh)
  const skerries = coast && forestMaterials(gl, coast)
  clock.rubble = skerries || cover?.rubble
  clock.shore = !!skerries
  const canopyShadow = island && branchShadow(c, center, island, clock)
  const shadeMap = bark && branchShadow(c, center, bark, clock)
  // The portrait atlas restores the cockpit framebuffer. Query it
  // once here, never while drawing a frame or a shadow pass.
  const ctx = bark && gl.getContext()
  const samples = ctx ? ctx.getParameter(ctx.SAMPLES) : 0
  const stone = stoneLayer(c, center, clearScope, null, false, 0, stones, clock),
    wood = bark && stoneLayer(c, center, clearScope, bark, false, samples, null, clock, cover.timber),
    tropical = island && stoneLayer(c, center, clearScope, island, false, samples, null, clock, null, rind),
    skyline = crowns && stoneLayer(c, center, clearScope, crowns.texture, true, samples, null, clock),
    table = new Map(),
    crownlets = new Map()
  const project = surveyViews()
  const branches = [],
    bounds = new WeakMap()
  let origin, meadow
  // Keep the two views of each batch together. Only the first survey
  // can start this work before populate, while the forest is invisible.
  let pending, cursor
  function assemble(display, deadline) {
    if (display !== pending) {
      pending = display
      cursor = 0
      branches.length = 0
      for (const d of crownlets.values()) d.align()
      for (const layer of table.values()) {
        layer.visible = false
        layer.count = 0
      }
    }
    while (cursor < display.layers.length) {
      const batch = display.layers[cursor++]
      // A boulder behind the observer may still shade a flower in
      // front of the lens. Let the two passes select independent roots.
      // Mineral targets keep their own visibility and sampling rules.
      const separate = !!batch.bounds || (batch.kind !== 1 && batch.kind !== 4 && batch.lod === 0)
      const envelope = install(batch, separate, false)
      if (separate) install(batch, separate, true, envelope)
      if (deadline && performance.now() >= deadline) return false
    }
    return true
  }
  function populate(at, data, clipCenter, cx, cz, buffer) {
    center.value = clipCenter
    origin = at
    // Forced samples and browsers without workers use the same builder.
    const display = ArrayBuffer.isView(data)
      ? packStand(c.R, at, data, cx, cz, buffer, c.terrain === 0)
      : data
    assemble(display)
    shelter?.survey(display)
    pending = undefined
  }
  function install(batch, separate, shade, envelope) {
    const { key, kind, lod, count } = batch
    // Negative keys reserve the second set of instance rows. Static
    // geometry is shared, and both lists keep the original draw order.
    const slot = shade ? -key - 1 : key
    const palm = island && kind === 1 && key % 10 >= 6
    const timber = palm ? tropical : wood
    const shadow = palm ? canopyShadow : shadeMap
    let layer = table.get(slot)
    if (!layer) {
      const geom = shade
        ? shadowGeometry(table.get(key).geometry)
        : kind === 1
          ? lod === 2
            ? crownPlane(key % 10)
            : tree(lod, key % 10)
          : ((kind === 4 ? deposits?.[key % 10]?.() : null) ??
            outcrop(c, kind, lod, key % 10, understory?.models, coast?.models))
      layer = new T.InstancedMesh(geom, kind === 1 ? (lod === 2 ? skyline : timber) : stone, 0)
      if (kind === 4) layer.name = geom.name || 'Mineral sample'
      layer.boundingSphere = new T.Sphere(new T.Vector3(), 1e6)
      layer.castShadow = kind === 1 ? lod < 2 : lod === 0
      if (kind === 1 && lod < 2) {
        layer.customDepthMaterial = shadow
      }
      layer.receiveShadow = lod === 0 || (kind === 1 && lod === 1)
      // Equal-depth transparent batches otherwise inherit creation
      // order from the first survey. Keep each variety in the same
      // slot between the ground (-2) and water (3) on every approach.
      if (layer.material.transparent) layer.renderOrder = key / 1000
      layer.frustumCulled = false
      if (shade) layer.layers.set(forestShadowLayer)
      root.add(layer)
      table.set(slot, layer)
    }
    if (count > layer.instanceMatrix.count) {
      // Transparent groups at the same depth use mesh identity for
      // their draw order. Grow the buffers without replacing the mesh.
      if (layer.instanceMatrix.count) {
        freeRows(layer)
      }
      const size = Math.max(32, Math.ceil(count * 1.48))
      const attribute = (n) =>
        new T.InstancedBufferAttribute(new Float32Array(size * n), n).setUsage(T.DynamicDrawUsage)
      layer.instanceMatrix = attribute(16)
      layer.instanceColor = attribute(3)
      layer.geometry.setAttribute('lowerRoot', attribute(3))
      layer.geometry.setAttribute('upperRoot', attribute(4))
      if (batch.bounds) bounds.set(layer, branchShadows(layer))
    }
    layer.visible = !shade
    layer.count = shade ? 0 : count
    // The shadow mesh first draws after culling. Avoid sending a whole
    // woodland to the GPU for its initial frame.
    if (separate) layer.castShadow = true
    if (!shade) {
      if (batch.bounds) bounds.get(layer).set(batch.bounds)
      upload(layer.geometry.attributes.lowerRoot, batch.lower)
      upload(layer.geometry.attributes.upperRoot, batch.upper)
      upload(layer.instanceMatrix, batch.matrix)
      upload(layer.instanceColor, batch.color)
    }
    if (kind === 1 && lod === 0) {
      if (!crownlets.has(slot)) {
        const geometry = shade ? shadowGeometry(crownlets.get(key).layer.geometry) : tree(3, key % 10)
        const d = nearCrown(geometry, timber, shadow)
        if (shade) d.layer.layers.set(forestShadowLayer)
        crownlets.set(slot, d)
        root.add(d.layer)
      }
      const twig = crownlets.get(slot)
      twig.layer.castShadow = true
      twig.align(layer, bounds.get(layer))
    }
    // A portrait is only two triangles and faces the camera.
    // Sample deposits have their own observation range.
    if (kind !== 4 && !(kind === 1 && lod === 2)) {
      const range = batch.bounds ? (lod === 0 ? innerBranches : outerBranches) : 0
      const twig = crownlets.get(slot)
      if (separate)
        envelope ??= standBounds(c.R, layer.geometry, batch, twig?.layer.geometry, !!batch.bounds)
      branches.push({
        layer,
        trim: standRows(c.R, layer, batch, bounds.get(layer), range, envelope, shade, !!batch.bounds),
        twig,
        caster: separate,
        shade,
      })
    }
    return envelope
  }
  const track = c.terrain === 7 && footfalls(c)
  function update(at, h, t, scope, camera, day, light, life, reset, mirror) {
    clock.value = t || 0
    clearScope.value = scope
    if (cover) {
      // A meadow can be within arm's reach on the uphill side while
      // there is a deep drop directly below the aircraft. Only the
      // individual tuft's displacement controls its fade.
      cover.mesh.visible =
        meadow === origin &&
        h < (c.terrain === 2 || c.terrain === 3 || c.terrain === 4 || c.terrain === 5 ? 3500 : vergeCeiling)
      if (meadow === origin && meadow) cover.tick(t, at, h)
    }
    root.visible = !!origin && h < 7900 && rangeBearing(at, origin, c.R).range < 102000
    if (!root.visible) return
    chartMatrix(root.matrix, c, at, origin, h)
    const views = project(root.matrix, camera, light, mirror)
    // Standalone viewers without a shadow-only layer retain the union.
    const separate =
      views?.shadow &&
      light.shadow.camera.layers.isEnabled(forestShadowLayer) &&
      !camera.layers.isEnabled(forestShadowLayer)
    if (views) views.shadowLayer = separate ? forestShadowLayer : null
    if (cover?.mesh.visible)
      cover.trim(root.matrix, camera, day, views, track && track(at, h, t, life, reset))
    for (const { layer, trim, twig, shade, caster } of branches) {
      if (shade && !separate) {
        layer.visible = false
        if (twig) twig.layer.visible = false
        continue
      }
      if (caster) {
        layer.castShadow = shade || !separate
        if (twig) twig.layer.castShadow = layer.castShadow
      }
      const pass = caster && separate ? (shade ? views.shadow : views.view) : null
      if (trim(root.matrix, views, pass)) twig?.align(layer, bounds.get(layer))
      twig?.update(root.matrix)
    }
    for (const [key, layer] of table) if (key >= 400 && key < 405) sampleRange(layer, root.matrix)
    root.matrixWorldNeedsUpdate = true
  }
  return {
    root,
    bark,
    waterTable(uniforms) {
      clock.waterTable = uniforms
    },
    turf: cover?.turf,
    rainProgram: cover?.rainProgram,
    blooms: () => root.visible && cover?.mesh.visible && cover.blooms?.(root.matrix),
    lithics: c.terrain === 4 ? { table, center, chips: cover?.scanned } : null,
    sweep,
    site: (i) => (root.visible ? table.get(400 + i) : null),
    populate,
    assemble,
    grass(payload, at) {
      meadow = at
      cover?.grow(payload, at)
    },
    update,
    dispose() {
      cover?.dispose()
      skerries?.dispose()
      for (const d of crownlets.values()) d.dispose()
      stone.dispose()
      island?.dispose()
      rind?.dispose()
      tropical?.dispose()
      canopyShadow?.dispose()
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

// The lower quarter of the brush atlas also holds a tile of pine bark.
// Derivatives come from the continuous coordinate, before wrapping.
function barkLayer(s, atlas) {
  s.uniforms.rind = { value: atlas.color }
  s.uniforms.rindNormal = { value: atlas.normal }
  s.vertexShader =
    'varying vec3 timberUV;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    float edge=length(instanceMatrix[0].xyz);
    float height=length(instanceMatrix[1].xyz);
    bool limb=uv.x<.46 &&uv.y<.46&&upperRoot.w>5.5;
    if(limb)timberUV=vec3(uv.x*edge*.21, -.38*length(spine.xz)*edge+uv.y*.25,1.);
    else timberUV=vec3((uv.x-.048)*edge*.66, -position.y*height*.591,bough< -1.5?1.:0.);
  `,
    )
  s.fragmentShader =
    'uniform sampler2D rind,rindNormal;\nvarying vec3 timberUV;\n' +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float stem=timberUV.z*(1.-smoothstep(68.,248.,length(vViewPosition)));
    vec2 p=timberUV.xy;
    vec2 dx=dFdx(p)*.234375,dy=dFdy(p)*.234375;
    vec2 uvStem=vec2(.5078125,.7578125)+fract(p)*.234375;
    vec2 barkNormal=vec2(0.);
    if(stem>.001){
      vec3 slice=textureGrad(rind,uvStem,dx,dy).rgb;
      vec3 grain=sRGBTransferEOTF(vec4(slice,1.)).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*clamp(6.75*grain,vec3(.13),vec3(1.76)),stem);
      ${atlas.normal ? 'barkNormal=textureGrad(rindNormal,uvStem,dx,dy).rg-.5;' : ''}
    }
  `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
    #include <normal_fragment_maps>
    vec3 axis=mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 across=cross(normal,axis);
    normal=normalize(normal+1.7*stem*(barkNormal.x*across+barkNormal.y*cross(normal,across)));
  `,
      )
}
