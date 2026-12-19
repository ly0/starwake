// Rigid yards and relays are built in metres, rendered in km and can
// be viewed under a distance-preserving projection during a fold.
// Use the source mesh's own units for the light map in all three cases.
import * as T from 'three'

const registry = new WeakMap()
const cache = new WeakMap()
const support = new WeakMap()
const ray = new T.Vector3()
const inv = new T.Matrix4()
const tint = new T.Vector3()
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function guardWidth(geometry) {
  if (support.has(geometry)) return support.get(geometry)
  const pos = geometry.attributes.position.array
  let extent = 0
  for (let i = 0; i < pos.length; i += 3)
    extent = Math.max(extent, pos[i] * pos[i] + pos[i + 1] * pos[i + 1] + pos[i + 2] * pos[i + 2])
  const width = 2 * Math.sqrt(extent) * 1.025
  support.set(geometry, width)
  return width
}
// A stable right-handed frame even for an axial source. A small change
// of direction must not cause a 180-degree turn of the filter kernel.
export function receiverFrame(geometry, n, previous = null) {
  const z = n.clone().normalize()
  let x = previous?.right.clone().projectOnPlane(z)
  if (!x || x.lengthSq() < 1e-6) x = (Math.abs(z.y) < 0.97 ? V(0, 1, 0) : V(0, 0, 1)).cross(z)
  x.normalize()
  const y = z.clone().cross(x)
  const width = guardWidth(geometry)
  const basis = new T.Matrix4().makeBasis(x, y, z)
  const projection = new T.Matrix3()
    .setFromMatrix4(basis)
    .transpose()
    .multiplyScalar(1 / width)
  return { projection, width, basis, normal: z, right: x }
}
function sheet(size) {
  const tex = new T.DepthTexture(size, size, T.UnsignedIntType)
  tex.magFilter = tex.minFilter = T.NearestFilter
  tex.generateMipmaps = false
  const target = new T.WebGLRenderTarget(size, size, {
    format: T.RedFormat,
    type: T.UnsignedByteType,
    depthTexture: tex,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    stencilBuffer: false,
    depthBuffer: true,
  })
  target.texture.name = 'Structure light pass'
  const scene = new T.Scene()
  const material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true })
  const rig = new T.Mesh(new T.BufferGeometry(), material)
  rig.frustumCulled = false
  scene.add(rig)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let frame, last
  function write(renderer, geometry, n, stamps) {
    if (geometry === last && frame && frame.normal.dot(n) > 1 - 0.06 / (size * size)) return frame
    const next = receiverFrame(geometry, n, last === geometry ? frame : null)
    const h = next.width / 2
    camera.left = camera.bottom = -h
    camera.right = camera.top = h
    camera.far = 2 * h
    camera.updateProjectionMatrix()
    camera.position.copy(next.normal).multiplyScalar(h)
    camera.quaternion.setFromRotationMatrix(next.basis)
    rig.geometry = geometry
    const before = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    try {
      renderer.setRenderTarget(target)
      if (!renderer.autoClear || !renderer.autoClearDepth) renderer.clear(false, true, false)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(before, face, mip)
    }
    stamps.passes++
    frame = next
    last = geometry
    return frame
  }
  return {
    size,
    prime(geometry, compile) {
      guardWidth(geometry)
      compile(new T.Mesh(geometry, material), scene, camera)
    },
    write,
    tex,
    dispose: () => {
      target.dispose()
      material.dispose()
    },
    invalidate: () => {
      frame = null
    },
  }
}
function context(renderer) {
  let cell = cache.get(renderer)
  if (!cell) {
    cell = { sheets: [], passes: 0, seen: [], sources: [], store: [], registered: 0 }
    cache.set(renderer, cell)
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      for (const item of cell.sheets) item.invalidate()
    })
  }
  return cell
}
function slotAt(renderer, cell, id, compact) {
  let slot = cell.sheets[id]
  const size = Math.min(renderer.capabilities.maxTextureSize, compact ? 768 : 1536)
  if (!slot || slot.size !== size) {
    slot?.dispose()
    cell.sheets[id] = slot = sheet(size)
  }
  return slot
}
// Precompute only invariant geometry and the depth shader. The actual
// light direction and occultations must be evaluated at undock time.
export function prepareSun(renderer, model, compact, compile) {
  let receiver
  model.traverse((obj) => {
    if (!receiver && obj.isMesh && registry.has(obj.material)) receiver = obj.geometry
  })
  if (receiver) slotAt(renderer, context(renderer), 0, compact).prime(receiver, compile)
}
export function releaseSun(renderer) {
  const cell = cache.get(renderer)
  if (!cell) return
  for (const item of cell.sheets) item.dispose()
  cell.sheets.length = 0
}
export function sourceInModel(mesh, light, out = V()) {
  mesh.updateWorldMatrix(true, false)
  inv.extractRotation(mesh.matrixWorld).transpose()
  return out.copy(light.position).sub(light.target.position).applyMatrix4(inv).normalize()
}
function bindLight(u, mesh, light, local) {
  u.anchorPower.value = light?.full ?? -1
  const line = light?.boundary
  const pixels = line?.curve
  const previous = u.silhouette.value
  if (previous?.image.data !== pixels) {
    previous?.dispose()
    let tex = null
    if (pixels) {
      tex = new T.DataTexture(pixels, pixels.length / 2, 1, T.RGFormat, T.UnsignedByteType)
      tex.name = 'Visible fraction of stellar disk'
      tex.unpackAlignment = 1
      tex.needsUpdate = true
    }
    u.silhouette.value = tex
  }
  if (!light) return
  const toModel = (v, out) => out.copy(v).applyMatrix3(local).applyMatrix4(inv)
  u.sourceWorld.value.copy(light.axis).applyMatrix3(local)
  ray.copy(u.sourceWorld.value).applyMatrix4(inv).normalize()
  const origin = tmp.copy(light.offset).applyMatrix4(inv)
  u.foot.value.set(origin.x, origin.y, origin.z, light.scale)
  u.path.value.set(line?.along ?? 0, line?.inv ?? 0, line?.alpha ?? 0, light.fraction)
  if (!line) return
  toModel(line.arm, tmp)
  u.occulter.value.set(tmp.x, tmp.y, tmp.z, line.radius)
  toModel(line.bend, tmp)
  u.sweep.value.set(tmp.x, tmp.y, tmp.z, line.discriminant)
}
const tmp = new T.Vector3()
// Call immediately before colour rendering. Do not transfer any transform
// from the observatory to the flight scene, even on a shared renderer.
export function exposeStructures(
  renderer,
  world,
  source,
  {
    half = 0,
    enabled = true,
    compact = false,
    profile = null,
    local = null,
    diagnostic = null,
    lamps = null,
  } = {},
) {
  const cell = context(renderer)
  const { seen, sources } = cell
  seen.length = sources.length = 0
  world.traverseVisible((obj) => {
    if (obj.isMesh && registry.has(obj.material)) seen.push(obj)
    if (obj.isDirectionalLight) sources.push(obj)
  })
  // Same stable light order as Three's uniform arrays. Never apply a
  // solar mask to a work lamp, sky fill, or the light reflected by a moon.
  const priority = (o) => 2 * Number(!!o.castShadow) + Number(!!o.map)
  sources.sort((a, b) => priority(b) - priority(a))
  const index = sources.indexOf(source)
  const show = enabled && index >= 0
  let count = 0
  for (const mesh of seen) {
    const u = registry.get(mesh.material)
    u.stellarIndex.value = -1
    u.beam.value = 0
    u.anchorPower.value = -1
    u.levels.value.set(0, 0)
    u.keyNumber.value = u.bounceNumber.value = u.planetNumber.value = -1
    if (!show) continue
    const light = local && profile?.(mesh)
    sourceInModel(mesh, source, ray)
    bindLight(u, mesh, light, local)
    if (light && lamps?.key && lamps?.bounce) {
      // The flight renderer exposes the player's local lighting to ships
      // and traffic. Restore the site's ambient rig on the structure only.
      u.keyNumber.value = sources.indexOf(lamps.key)
      u.bounceNumber.value = sources.indexOf(lamps.bounce)
      u.planetNumber.value = sources.indexOf(lamps.planet)
      u.siteKey.value.copy(lamps.key.color).multiplyScalar(lamps.vault * light.key)
      u.siteBounce.value.copy(lamps.bounce.color).multiplyScalar(lamps.reflected * light.bounce)
      u.sitePlanet.value.copy(light.planet)
      u.planetDirection.value.copy(light.side).applyMatrix3(local)
    }
    if (light?.boundary && diagnostic)
      u.levels.value.set(diagnostic.dark.fraction, diagnostic.light.fraction)
    u.stellarIndex.value = index
    u.sourceLocal.value.copy(ray)
    u.starTint.value.copy(tint.set(source.color.r, source.color.g, source.color.b))
    const power = light?.full ?? source.intensity
    if (power <= 1e-6 || (light && !light.boundary && !light.fraction)) continue
    const slot = slotAt(renderer, cell, count, compact)
    const f = slot.write(renderer, mesh.geometry, ray, cell)
    u.sunProjection.value.copy(f.projection)
    u.sunDepth.value = slot.tex
    u.sunStep.value = 1 / slot.size
    u.sunSlope.value = Math.min(0.11, Math.tan(light?.half ?? half))
    u.beam.value = Math.min(1.45, power / 2.6)
    count++
  }
  cell.registered = seen.length
  seen.length = sources.length = 0
  return cell
}
export function shadowData(material) {
  return registry.get(material)
}
export function structureMaterial(material) {
  const data = {
    keyNumber: { value: -1 },
    bounceNumber: { value: -1 },
    planetNumber: { value: -1 },
    siteKey: { value: new T.Color() },
    siteBounce: { value: new T.Color() },
    sitePlanet: { value: new T.Color() },
    planetDirection: { value: V() },
    levels: { value: new T.Vector2() },
    foot: { value: new T.Vector4() },
    occulter: { value: new T.Vector4() },
    sweep: { value: new T.Vector4() },
    path: { value: new T.Vector4() },
    anchorPower: { value: -1 },
    sourceWorld: { value: V() },
    silhouette: { value: null },
    sunProjection: { value: new T.Matrix3() },
    sunDepth: { value: null },
    sunStep: { value: 1 / 768 },
    sourceLocal: { value: V(0, 0, 1) },
    starTint: { value: V(1, 1, 1) },
    sunSlope: { value: 0 },
    beam: { value: 0 },
    stellarIndex: { value: -1 },
  }
  material.addEventListener('dispose', () => {
    data.silhouette.value?.dispose()
    data.silhouette.value = null
  })
  registry.set(material, data)
  return data
}

// The depth attachment is conventional (0 at the light, 1 at the far
// clip). Receiver Z increases toward the source. Correct sample bias at
// each texel on a sloping surface before comparing against the blocker.
const receiver = `
varying vec3 lightPos;
uniform mat3 sunProjection;
uniform sampler2D sunDepth;
uniform vec3 sourceLocal, starTint;
uniform float sunStep, sunSlope, beam;
uniform int stellarIndex,keyNumber,bounceNumber,planetNumber;
uniform vec3 siteKey,siteBounce,sitePlanet,planetDirection;
uniform vec4 foot, occulter, sweep, path;
uniform vec2 levels;
uniform float anchorPower;
uniform vec3 sourceWorld;
uniform sampler2D silhouette;
float lookupDisk(float index){
  vec2 packedRG=texture2D(silhouette,vec2((index+.5)/257.,.5)).rg;
  return dot(packedRG,vec2(256.,1.))/257.;
}
// Stable expanded discriminant for the planet-star cone, in model
// coordinates. See deckshadow.fieldShift for the double precision form.
float diskAt(vec3 p, out float phase) {
  phase=0.;
  if(anchorPower<0.)return 1.;
  if(path.z<=0.)return path.w;
  vec3 x=foot.xyz+p*foot.w;
  vec3 t=cross(x,sweep.xyz);
  float c=dot(x,sourceLocal);
  float e=dot(x,x)*path.y;
  float k=(2.*c-e)*path.y;
  float r=occulter.w;
  float g=(sweep.w+2.*dot(occulter.xyz,t)+dot(t,t)+r*r*k)/(1.-k);
  float w=sqrt(1.-k);
  float along=(path.x-2.*c-dot(x,sweep.xyz)+e)/w;
  float perp=sqrt(max(0.,g+r*r));
  float ratio=g/(perp*sqrt(max(0.,along*along+g))+along*r);
  float a=abs(ratio)<.03 ? ratio*(1.+ratio*ratio/6.) : asin(clamp(ratio,-1.,1.));
  float z=a*w/path.z;
  phase=z;
  float pixel=fwidth(z);
  float u=128.*(1.+clamp(z,-1.,1.));
  float i=min(255.,floor(u));
  float visible=mix(lookupDisk(i),lookupDisk(i+1.),u-i);
  // A pulsar can cast a centimetre-wide penumbra across a 5 km dock.
  // In that limit integrate the unresolved edge over the pixel footprint.
  float area=clamp(.5+z/max(.001,pixel),0.,1.);
  return mix(visible,area,smoothstep(1.,3.,pixel));
}
float gapAt(vec2 du,vec2 gradient) {
  vec2 center = (floor((lightPos.xy+du)/sunStep)+.5)*sunStep;
  float plane = lightPos.z - dot(center-lightPos.xy,gradient);
  return 1. - texture2D(sunDepth,center).x - plane;
}
float eclipseAt(vec3 n) {
  float nd=dot(n,sourceLocal);
  if(stellarIndex<0 || beam<.00001 || nd<=.001)return 0.;
  vec3 surface=normalize(sunProjection*n);
  vec2 grad=clamp(surface.xy/max(.05,surface.z),vec2(-6.),vec2(6.));
  float bias=sunStep*(.35+.08*length(grad));
  // The geometric penumbra radius is the tangent of the observed
  // angular half-width times the separation along the shadow beam.
  float blockage=max(0.,gapAt(vec2(0.),grad)-bias);
  float estimate=blockage>0.?1.:0.;
  for(int j=0;j<4;j++) {
    vec2 corner=vec2(float(j%2)-.5,float(j/2)-.5)*3.;
    float dist=max(0.,gapAt(corner*sunStep,grad)-bias);
    blockage+=dist;
    estimate+=dist>0.?1.:0.;
  }
  if(estimate<.5)return 0.;
  float radius=min(17.5*sunStep,sunSlope*blockage/estimate);
  float kernel=max(1.16*sunStep,radius);
  float count=0.;
  // Paired, fixed samples do not crawl across a panel as the camera turns.
  vec2 point=vec2(.8660254,.5);
  for(int j=0;j<8;j++){
    float r=(float(j)+.5)/8.;
    vec2 d=kernel*point*sqrt(r);
    count+=step(bias,gapAt( d,grad));
    count+=step(bias,gapAt(-d,grad));
    point=mat2(.36237489,.93203242,-.93203242,.36237489)*point;
  }
  return count/16.;
}
`
const illumination = T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
  if( UNROLLED_LOOP_INDEX == stellarIndex ) {
    if(anchorPower>=0.){
      directLight.direction=mat3(viewMatrix)*sourceWorld;
      directLight.color=starTint*(anchorPower*localFraction);
    }
    directLight.color *= 1. - yardShadow;
  }else if( UNROLLED_LOOP_INDEX == keyNumber )directLight.color=siteKey;
   else if( UNROLLED_LOOP_INDEX == bounceNumber )directLight.color=siteBounce;
   else if( UNROLLED_LOOP_INDEX == planetNumber ){
     directLight.direction=mat3(viewMatrix)*planetDirection;
     directLight.color=sitePlanet;
   }
  if(UNROLLED_LOOP_INDEX != stellarIndex)directLight.color*=yardAmbient;`,
)
export function directionalPass(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader =
    `uniform mat3 sunProjection; varying vec3 lightPos;\n` +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       lightPos=sunProjection*position+.5;`,
    )
  shader.fragmentShader =
    receiver +
    shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      `float diskPhase;
    float localFraction=diskAt(yardPoint,diskPhase);
    float yardAmbient=1.;
    float yardShadow=eclipseAt(normalize(yardNormal));
    ${illumination}`,
    )
}
