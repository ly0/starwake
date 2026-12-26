import { silversides, shoalRadius } from './silversides.js'
import { apparentShelf } from './waterlens.js'
// Render the colonies as opaque geometry before the water copy. This
// supplies both the submerged colour and depth to the refraction pass.
// Nothing is painted over the finished surface.
import * as T from 'three'
import { seabedShade } from './reefshade.js'
import { chartMatrix } from './underfoot.js'
import { grassBeds } from './seagrass.js'
import { reefBounds, reefDatum, reefSpan, grassRadius, grassStride } from './reefscape.js'
import { reefChart, reefRadius } from './reefchart.js'
import { corallum, growthForms, profileOf, reefParents } from './corallum.js'
import { smooth } from './geodesy.js'

function build({ positions, colors, indices }) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  const palette = new T.InterleavedBuffer(colors, 4)
  geo.setAttribute('color', new T.InterleavedBufferAttribute(palette, 3, 0))
  geo.setAttribute('growth', new T.InterleavedBufferAttribute(palette, 1, 3))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  return geo
}

// Store the projected position, normal and pigment of the coarser
// mesh once. Every instance in a batch has its own transition weight.
function couple(geo, shape, target, lower) {
  const pins = reefParents(shape, lower)
  const positions = new Float32Array(shape.positions)
  const normals = new Float32Array(geo.attributes.normal.array)
  const colors = new Float32Array(shape.colors)
  const farNormals = target.attributes.normal.array
  for (const part of shape.parts) {
    const end = part.first + part.sides * part.rows + 1
    for (let i = part.first; i < end; i++) {
      const index = pins[i]
      if (index < 0) {
        positions.set(part.origin, 3 * i)
        continue
      }
      for (let j = 0; j < 3; j++) {
        positions[3 * i + j] = lower.positions[index * 3 + j]
        normals[3 * i + j] = farNormals[index * 3 + j]
      }
      for (let j = 0; j < 4; j++) colors[4 * i + j] = lower.colors[index * 4 + j]
    }
  }
  geo.setAttribute('outerPosition', new T.BufferAttribute(positions, 3))
  geo.setAttribute('outerNormal', new T.BufferAttribute(normals, 3))
  geo.setAttribute('outerTint', new T.BufferAttribute(colors, 4))
}

function grow(s) {
  s.vertexShader =
    `
    attribute float detailWeight;
    attribute vec3 outerPosition,outerNormal;
    attribute vec4 outerTint;
  ` +
    s.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `
      #include <beginnormal_vertex>
      objectNormal=mix(outerNormal,objectNormal,detailWeight);
    `,
      )
      .replace(
        '#include <color_vertex>',
        `
      #include <color_vertex>
      vColor.rgb=mix(outerTint.rgb*instanceColor,vColor.rgb,detailWeight);
    `,
      )
      .replace(
        'polyp=vec4(position,growth);',
        `
      transformed=mix(outerPosition,transformed,detailWeight);
      polyp=vec4(transformed,mix(outerTint.w,growth,detailWeight));
    `,
      )
}

function reefSkin(uniforms, transition) {
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.874, metalness: 0 })
  skin.name = 'Shallow coral tissue'
  skin.customProgramCacheKey = () => (transition ? 'reef-tissue' : 'reef-distant')
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float growth; varying vec4 polyp;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       polyp=vec4(position,growth);
    `,
      )
    if (transition) grow(s)
    apparentShelf(s, uniforms)
    s.fragmentShader =
      'varying vec4 polyp;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       // Ivory tips and shallow cups. Fade individual cups before
       // their spacing reaches a pixel, including at grazing incidence.
       vec3 p=polyp.xyz;
       float cell=1.-smoothstep(.006,.047,length(fwidth(p)));
       float rind=0.;
       if(cell>.001){
          vec2 q=vec2(p.x+p.z*.44,p.z+p.y*.713)*19.;
          q.y+=.113*sin(q.x*1.21+q.y);
          q.x+=.5*mod(floor(q.y),2.);
          float g=length(fract(q)-.5);
          rind=(smoothstep(.13,.28,g)-smoothstep(.31,.455,g))*.22
                      -.36*(1.-smoothstep(.08,.26,g))-.021;
       }
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.806,.607),.757*polyp.w);
       diffuseColor.rgb*=1.+cell*rind;
    `,
      )
  }
  return skin
}

const pigments = [
  [0xb97d39, 0xfeb95b, 0xcc613c, 0xb8ac55],
  [0x825676, 0xd47568, 0xe7b279, 0x8d6c92],
  [0x436d35, 0xb7ba73, 0xc59569, 0x65a28b],
  [0xb44850, 0xeb8576, 0xdd9357, 0x9c8150],
  [0x7954a7, 0xab79b5, 0xff9451, 0x7b668c],
  [0x865451, 0xc29f5c, 0x93ae50, 0x847648],
  [0x7c6942, 0xcba657, 0xadd080, 0xd89354],
].map((values) => values.map((v) => new T.Color(v)))

function batches(root, material, distant) {
  const layers = []
  for (let kind = 0; kind < growthForms.length; kind++) {
    const forms = [0, 1, 2].map((lod) => corallum(kind, lod))
    const meshes = forms.map(build)
    for (let lod = 0; lod < 3; lod++) {
      const geometry = meshes[lod]
      if (lod < 2) couple(geometry, forms[lod], meshes[lod + 1], forms[lod + 1])
      layers.push({ geometry, kind, lod, selected: [], capacity: 0 })
    }
  }
  function allocate(layer, n) {
    if (layer.capacity >= n) return layer.mesh
    if (layer.mesh) {
      root.remove(layer.mesh)
      layer.mesh.dispose()
      if (layer.lod < 2) layer.geometry.dispose()
    }
    layer.capacity = 2 ** Math.ceil(Math.log2(Math.max(n, layer.lod === 2 ? 512 : 64)))
    if (layer.lod < 2) {
      const weights = new T.InstancedBufferAttribute(new Float32Array(layer.capacity), 1)
      layer.geometry.setAttribute('detailWeight', weights.setUsage(T.DynamicDrawUsage))
    }
    const mesh = (layer.mesh = new T.InstancedMesh(
      layer.geometry,
      layer.lod === 2 ? distant : material,
      layer.capacity,
    ))
    mesh.name = 'Reef ' + growthForms[layer.kind] + ' ' + layer.lod
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0, pigments[layer.kind][0])
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const paint = new T.Color()
  function submit() {
    for (const layer of layers) {
      const selected = layer.selected,
        n = selected.length
      if (!n) {
        if (layer.mesh) layer.mesh.visible = false
        continue
      }
      const mesh = allocate(layer, n)
      const positions = mesh.instanceMatrix.array
      const weights = mesh.geometry.attributes.detailWeight
      mesh.visible = true
      mesh.count = n
      for (let i = 0; i < n; i++) {
        const item = selected[i],
          j = i * 16
        const r = item.size * item.open
        const u = r * Math.cos(item.yaw),
          v = r * Math.sin(item.yaw)
        positions[j] = u
        positions[j + 2] = -v
        positions[j + 5] = item.top * item.open
        positions[j + 8] = v * item.aspect
        positions[j + 10] = u * item.aspect
        positions[j + 12] = item.x
        positions[j + 13] = item.y - 0.036
        positions[j + 14] = item.z
        const hue = item.hue * 3,
          k = Math.floor(hue)
        const colors = pigments[layer.kind]
        paint
          .copy(colors[k])
          .lerp(colors[k + 1], hue - k)
          .multiplyScalar(item.light)
        mesh.setColorAt(i, paint)
        if (weights) weights.array[i] = item.detail
      }
      selected.length = 0
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor, weights]) {
        if (!attr) continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
  // A real instance during program preparation includes vertex colours,
  // terrain shadows and the instance transform in the compiler's key.
  allocate(layers[0], 1)
  allocate(layers[2], 1)
  return {
    layers,
    submit,
    dispose() {
      for (const { mesh, geometry } of layers) {
        mesh?.dispose()
        geometry.dispose()
      }
      root.clear()
    },
  }
}

export function livingReef(c, uniforms, gl) {
  if (c.terrain !== 0 || !c.solid) return
  const root = new T.Group()
  root.name = 'Shallow reef'
  root.matrixAutoUpdate = false
  const material = reefSkin(uniforms, true)
  const distant = reefSkin(uniforms, false)
  const shade = seabedShade(uniforms)
  const plants = grassBeds(root, uniforms)
  const fish = silversides(root, uniforms, c.R)
  const local = new T.Matrix4()
  const { layers, submit, dispose } = batches(root, material, distant)
  const vp = new T.Matrix4(),
    view = new T.Matrix4(),
    window = new T.Frustum(),
    ball = new T.Sphere()
  const eye = new T.Vector3(),
    // Daughter colonies can extend seven metres past the tile. Include
    // the crown's width, the reach of the foot and the apparent depth.
    tileRadius = reefSpan * Math.SQRT1_2 + 12
  let origin,
    tiles,
    time,
    closed = false
  function update(at, h, camera, high, now, height, day) {
    root.visible = false
    if (closed || !high || h > 980) return shade.clear()
    const port = reefDatum(c, at)
    if (!port) return shade.clear()
    if (origin !== port) {
      tiles?.dispose()
      origin = port
      tiles = reefChart(c, port)
    }
    const grid = tiles.update(at)
    if (h > reefRadius + 80) return shade.clear()
    chartMatrix(root.matrix, c, at, origin, h)
    root.matrixWorldNeedsUpdate = true
    view.multiplyMatrices(camera.matrixWorldInverse, root.matrix)
    vp.multiplyMatrices(camera.projectionMatrix, view)
    window.setFromProjectionMatrix(vp)
    eye.setFromMatrixPosition(view.invert())
    const pixels = camera.projectionMatrix.elements[5] * height * 0.5
    const elapsed = time === undefined ? 0.01 : Math.min(0.075, Math.max(0.001, now - time))
    time = now
    let drawn = 0,
      settled = 0
    for (const entry of grid.tiles.values()) {
      if (!entry.rows?.length && !entry.grass?.length) continue
      entry.age = Math.min(1, entry.age + elapsed * 2.45)
      settled += Math.floor(4 * entry.age) * (entry.rows.length + (entry.grass?.length ?? 0) / grassStride)
      const x = (entry.i + 0.5) * reefSpan,
        z = (entry.k + 0.5) * reefSpan
      const y = -6.5 - (x * x + z * z) / (2 * c.R)
      ball.center.set(x, y, z)
      ball.radius = tileRadius
      if (
        ball.center.distanceToSquared(eye) > (reefRadius + tileRadius) ** 2 ||
        !window.intersectsSphere(ball)
      )
        continue
      const start = smooth(entry.age)
      if (entry.grass?.length && ball.center.distanceToSquared(eye) < (grassRadius + tileRadius) ** 2)
        plants.select(entry.grass, eye, window, pixels, start)
      if (entry.fish?.length && ball.center.distanceToSquared(eye) < (shoalRadius + tileRadius) ** 2)
        fish.select(entry.fish, eye, window, pixels, start, now)
      for (const item of entry.rows) {
        reefBounds(ball, item, uniforms.shelfView.value.z)
        if (!window.intersectsSphere(ball)) continue
        const range = ball.center.set(item.x, item.y, item.z).distanceTo(eye)
        const width = (pixels * item.size) / Math.max(0.1, range)
        const extent = reefRadius - 28 * item.depth - 36 * item.phase
        const gain = start * smooth((extent - range) / 71) * smooth((width - 0.74) / 1.6)
        if (gain < 0.024) continue
        const size = width * (0.86 + 0.31 * item.phase)
        const lod = size > (item.lod === 0 ? 32 : 38) ? 0 : size > (item.lod === 1 ? 10 : 12) ? 1 : 2
        // Hysteresis is inside a region where adjacent meshes coincide.
        // Both directions of travel therefore see the same surface.
        item.detail = lod === 0 ? smooth((size - 38) / 18) : lod === 1 ? smooth((size - 12) / 7) : 1
        item.lod = lod
        item.open = gain
        layers[profileOf(item) * 3 + lod].selected.push(item)
        drawn++
      }
    }
    submit()
    const swimmers = fish.flush()
    drawn += plants.flush() + swimmers
    root.visible = drawn > 0
    if (root.visible)
      shade.update(gl, grid.tiles, eye, settled, local.copy(root.matrix).invert(), day, swimmers)
    else shade.clear()
  }
  return {
    root,
    update,
    dispose() {
      if (closed) return
      closed = true
      tiles?.dispose()
      dispose()
      plants.dispose()
      fish.dispose()
      shade.dispose()
      material.dispose()
      distant.dispose()
    },
  }
}
