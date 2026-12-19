// A single light-space depth pass follows the object being examined.
// Work in its own rigid frame. A 48 m launch and a 300 km citadel use the
// same light-map precision, irrespective of the camera or world position.
import * as T from 'three'
import { syncPlating } from './hullpass.js'

const lighting = T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
    if (UNROLLED_LOOP_INDEX == reliefLamp) directLight.color *= reliefTransmission;`,
)

// Analytic receiver-plane depth at each texel, followed by a separable
// quadratic B-spline. The footprint is fixed to the casting, never the lens.
const filter = `
  varying vec3 reliefPoint;
  uniform sampler2D reliefField;
  uniform int reliefLamp;
  uniform float reliefStep;
  vec3 reliefWeights(float v) {
    vec2 edge=.5*pow(vec2(.5-v,.5+v),vec2(2.));
    return vec3(edge.x,1.-edge.x-edge.y,edge.y);
  }
  float lightAdmission(){
    vec3 dx=dFdx(reliefPoint),dy=dFdy(reliefPoint);
    vec3 n=cross(dx,dy);
    vec2 slope=clamp(-n.xy*(sign(n.z)/max(abs(n.z),1.e-22)),vec2(-7.),vec2(7.));
    vec2 p=reliefPoint.xy/reliefStep;
    ivec2 tile=ivec2(floor(p));
    vec2 v=fract(p)-.5;
    vec3 a=reliefWeights(v.x),b=reliefWeights(v.y);
    float margin=reliefStep*(.40+.16*length(slope));
    float point=reliefPoint.z-margin;
    float blocked=0.;
    for(int j=0;j<3;j++){
      for(int i=0;i<3;i++){
        ivec2 offset=ivec2(i-1,j-1);
        float surface=point+dot(slope,(vec2(offset)-v)*reliefStep);
        float limit=texelFetch(reliefField,tile+offset,0).x;
        blocked+=a[i]*b[j]*smoothstep(0.,.48*reliefStep,surface-limit);
      }
    }
    return 1.-.96*blocked;
  }
`
function enamel(original, u) {
  const m = original.clone()
  m.onBeforeRender = (...args) => {
    original.onBeforeRender(...args)
    m.bumpScale = original.bumpScale
  }
  m.customProgramCacheKey = () => original.customProgramCacheKey() + '-relief-1'
  m.onBeforeCompile = (shader, renderer) => {
    original.onBeforeCompile(shader, renderer)
    Object.assign(shader.uniforms, u)
    shader.vertexShader =
      `uniform mat4 viewToRelief;
    varying vec3 reliefPoint;
    ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    reliefPoint=(viewToRelief*mvPosition).xyz;`,
      )
    shader.fragmentShader =
      filter +
      shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        `float reliefTransmission=lightAdmission();
       ${lighting}`,
      )
  }
  return m
}
function mapTarget(n) {
  const depth = new T.DepthTexture(n, n, T.UnsignedIntType)
  depth.magFilter = depth.minFilter = T.NearestFilter
  depth.generateMipmaps = false
  const target = new T.WebGLRenderTarget(n, n, {
    format: T.RedFormat,
    type: T.UnsignedByteType,
    depthTexture: depth,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
  })
  target.texture.name = 'Hull relief'
  return target
}
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const matrix = () => new T.Matrix4()
const bias = matrix().makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
export function angularFrame(n, last) {
  const right = last ? last.clone().projectOnPlane(n) : vec()
  if (right.lengthSq() < 1e-6) right.copy(Math.abs(n.y) > 0.95 ? vec(0, 0, 1) : vec(0, 1, 0)).cross(n)
  right.normalize()
  const up = vec().crossVectors(n, right)
  return { right, basis: matrix().makeBasis(right, up, n) }
}

// Only one subject owns the map. Flight, berth and inspection share it.
// Never put a renderer-specific texture on a material shared with a
// different window, and never change a peer ship with the same livery.
export function reliefPass(renderer) {
  let size = Math.min(1536, renderer.capabilities.maxTextureSize)
  const layer = new T.Scene(),
    lampCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const depth = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true })
  const u = {
    viewToRelief: { value: matrix() },
    reliefField: { value: null },
    reliefStep: { value: 1 / size },
    reliefLamp: { value: -1 },
  }
  const frame = matrix(),
    inverse = matrix(),
    local = matrix()
  const sun = vec(),
    prior = vec(),
    center = vec(),
    extent = vec()
  const box = new T.Box3(),
    piece = new T.Box3()
  const records = [],
    active = [],
    pigments = new Map()
  let target = null,
    lastRoot = null,
    axis = null,
    writes = 0
  const stale = () => {
    lastRoot = null
  }
  renderer.domElement.addEventListener('webglcontextrestored', stale)
  function publish() {
    const before = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    try {
      if (!target) {
        target = mapTarget(size)
        u.reliefField.value = target.depthTexture
      }
      renderer.setRenderTarget(target)
      if (!renderer.autoClear || !renderer.autoClearDepth) renderer.clear(false, true, false)
      renderer.render(layer, lampCam)
      writes++
    } finally {
      renderer.setRenderTarget(before, face, mip)
    }
  }
  function record(root, light) {
    root.updateWorldMatrix(true, true)
    inverse.copy(root.matrixWorld).invert()
    sun.subVectors(light.position, light.target.position).transformDirection(inverse)
    let dirty = root.id !== lastRoot || prior.distanceToSquared(sun) > 0.095 / (size * size)
    let count = 0
    root.traverseVisible((mesh) => {
      if (
        !mesh.isMesh ||
        !mesh.material?.isMeshStandardMaterial ||
        mesh.material.transparent ||
        mesh.geometry.isInstancedBufferGeometry ||
        mesh.isInstancedMesh ||
        mesh.isSkinnedMesh
      )
        return
      const at = count++
      let item = records[at]
      if (!item) {
        const cast = new T.Mesh(mesh.geometry, depth)
        cast.frustumCulled = false
        cast.matrixAutoUpdate = false
        layer.add(cast)
        item = records[at] = { cast }
        dirty = true
      }
      item.mesh = mesh
      item.base = mesh.material
      active.push(item)
      const cast = item.cast
      local.multiplyMatrices(inverse, mesh.matrixWorld)
      if (syncPlating(cast, mesh) || !cast.visible) dirty = true
      if (!dirty) {
        for (let i = 0; i < 16; i++)
          if (Math.abs(cast.matrix.elements[i] - local.elements[i]) > 1e-6) {
            dirty = true
            break
          }
      }
      if (dirty) {
        cast.matrix.copy(local)
        cast.matrixWorldNeedsUpdate = true
      }
      cast.visible = true
    })
    for (let i = count; i < records.length; i++) {
      const cast = records[i].cast
      if (cast.visible) {
        dirty = true
        cast.visible = false
        cast.geometry = null
      }
    }
    if (!count) return false
    if (dirty) {
      box.makeEmpty()
      for (let i = 0; i < count; i++) {
        const { geometry, matrix } = records[i].cast
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        box.union(piece.copy(geometry.boundingBox).applyMatrix4(matrix))
      }
      const radius = box.getSize(extent).length() * 0.506
      if (!(radius > 1e-6 && Number.isFinite(radius))) return false
      box.getCenter(center)
      const next = angularFrame(sun, lastRoot === root.id ? axis : null)
      lampCam.left = lampCam.bottom = -radius
      lampCam.right = lampCam.top = radius
      lampCam.far = 2 * radius
      lampCam.updateProjectionMatrix()
      lampCam.position.copy(center).addScaledVector(sun, radius)
      lampCam.quaternion.setFromRotationMatrix(next.basis)
      lampCam.updateMatrixWorld(true)
      publish()
      prior.copy(sun)
      lastRoot = root.id
      axis = next.right
      frame.multiplyMatrices(bias, lampCam.projectionMatrix).multiply(lampCam.matrixWorldInverse)
    }
    return true
  }
  function coat(world, eye, light, root) {
    if (!root?.visible || !light || !light.visible || light.intensity < 0.04) return
    // The procedural mesh is used while the detailed model is in flight.
    // Its material may be rebuilt in place when the normal map arrives.
    if (root.userData.modelState && root.userData.modelState !== 'ready') return
    let index = 0,
      found = false
    for (const a of world.children) {
      if (a === light) {
        found = true
        break
      }
      if (a.isDirectionalLight && a.visible) index++
    }
    if (!found) return
    const edge = Math.min(
      renderer.domElement.width < 1152 ? 1024 : 1536,
      renderer.capabilities.maxTextureSize,
    )
    if (size !== edge) {
      target?.dispose()
      target = null
      lastRoot = null
      size = edge
      u.reliefStep.value = 1 / size
    }
    if (!record(root, light)) return
    u.reliefLamp.value = index
    eye.updateMatrixWorld(true)
    u.viewToRelief.value.multiplyMatrices(frame, inverse).multiply(eye.matrixWorld)
    for (const { mesh, base } of active) {
      let cached = pigments.get(base)
      // The cloned maps, shader hooks and program defines must all belong
      // to the same revision, even when a material is shared by two ships.
      if (!cached || cached.version !== base.version || cached.compile !== base.onBeforeCompile) {
        cached?.material.dispose()
        cached = { material: enamel(base, u), version: base.version, compile: base.onBeforeCompile }
        pigments.set(base, cached)
      }
      mesh.material = cached.material
    }
  }
  function release() {
    for (const entry of active) {
      entry.mesh.material = entry.base
      entry.base = entry.mesh = null
    }
    active.length = 0
    while (pigments.size > 24) {
      const stock = pigments.keys().next().value
      pigments.get(stock).material.dispose()
      pigments.delete(stock)
    }
  }
  function dispose() {
    release()
    renderer.domElement.removeEventListener('webglcontextrestored', stale)
    for (const { material } of pigments.values()) material.dispose()
    pigments.clear()
    depth.dispose()
    target?.dispose()
    layer.clear()
    records.length = 0
    target = u.reliefField.value = lastRoot = null
  }
  return {
    coat,
    release,
    dispose,
    stats: () => ({
      size,
      writes,
      active: active.length,
      pigments: pigments.size,
      source: u.reliefLamp.value,
    }),
  }
}
