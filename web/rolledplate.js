import * as T from 'three'
import { plateStream } from './castings.js'
import { objectScale } from './proportions.js'
import { stationDesignCount } from './harbours.js'

// Each elevation uses one continuous metre scale. Old UV islands identify
// the faces that the architect marked as inhabited. The unused interval
// on the negative U axis keeps metal cladding separate under repetition.
export function wallCoordinates(geometry, scale) {
  const { uv, position } = geometry.attributes
  const length = (i, j) =>
    Math.hypot(
      position.getX(i) - position.getX(j),
      position.getY(i) - position.getY(j),
      position.getZ(i) - position.getZ(j),
    )
  for (let i = 0; i < position.count; i += 4) {
    const inhabited = uv.getY(i) < 0.49
    // Whole repeats preserve phase at 256 m and 512 m, while addressing
    // different precincts within the 8.192 km sheet on neighbouring faces.
    const district = Math.imul(i / 4 + 1, 0x9e3779b1) >>> 24
    const tile = 1 + (district & 15)
    const v = (district >> 4) + ((Math.imul(i + 1, 16749103) >>> 0) % 128) / 128
    const width = ((length(i, i + 1) + length(i + 3, i + 2)) * 0.5 * scale) / 512
    const height = ((length(i, i + 3) + length(i + 1, i + 2)) * 0.5 * scale) / 512
    // Repetition preserves the texture phase after a whole-tile shift.
    // Keep the entire face on one side of the shader's glass boundary,
    // including armour panels wider than 32 repeated tiles (16.384 km).
    const anchor = uv.getX(i) + (inhabited ? tile : -Math.ceil(width + uv.getX(i)) - tile)
    // Round the endpoint of larger magnitude first. The small endpoint
    // can absorb its rounding error at much finer Float32 resolution.
    const u = inhabited ? Math.fround(anchor + width) - width : Math.fround(anchor)
    const top = Math.fround(v + height)
    uv.setXY(i, u, top-height)
    uv.setXY(i + 1, u + width, top-height)
    uv.setXY(i + 2, u + width, top)
    uv.setXY(i + 3, u, top)
  }
}
let task, texture, cabin, street, lanes, label, precinct, blocks
export function foundry(group, mesh, key) {
  if (typeof document === 'undefined' || !key) return
  ensureStock()
  if (!blocks) {
    blocks = new Promise((resolve) => {
      precinct = new T.TextureLoader().load(
        new URL('./media/yards/precincts.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      precinct.wrapS = precinct.wrapT = T.RepeatWrapping
      precinct.anisotropy = 4
      precinct.name = 'Industrial decks and service corridors, 8 m'
    })
  }
  applyFixture(group, mesh, key)
}
function ensureStock() {
  if (!task) {
    task = new Promise((resolve) => {
      texture = new T.TextureLoader().load(
        new URL('./media/yards/basalt.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      texture.anisotropy = 4
    })
  }
  if (!lanes) {
    lanes = new Promise((resolve) => {
      label = new T.TextureLoader().load(
        new URL('./media/yards/service.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      label.wrapS = label.wrapT = T.RepeatWrapping
      label.anisotropy = 4
      label.name = 'Coatings, task lamps and micro shadow'
    })
  }
  if (!street) {
    street = new Promise((resolve) => {
      cabin = new T.TextureLoader().load(
        new URL('./media/yards/windows.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      cabin.wrapS = cabin.wrapT = T.RepeatWrapping
      cabin.anisotropy = 4
      cabin.name = 'Habitation decks and glass'
    })
  }
}
export function plateStock() {
  ensureStock()
  return { texture, label, cabin, ready: Promise.all([task, lanes, street]) }
}
function applyFixture(group, mesh, key) {
  const scale = objectScale({ kind: key.startsWith('port') ? 'station' : 'gate' }, Number(key.slice(4)))
  wallCoordinates(mesh.geometry, scale)
  const mat = mesh.material
  mat.emissiveMap = cabin
  mat.normalMap = texture
  mat.roughnessMap = label
  mat.customProgramCacheKey = () => 'SWRigid3'
  const state = {
    plate: { value: 0 },
    baked: { value: 0 },
    district: { value: 0 },
    trim: { value: 0 },
    blocks: { value: 0 },
  }
  const rays = plateStream(group, mesh, key, stationDesignCount).then((ok) => {
    state.baked.value = Number(ok)
    return ok
  })
  const metal = task.then((ok) => {
    state.plate.value = Number(ok)
    return ok
  })
  const lamps = street.then((ok) => {
    state.district.value = Number(ok)
    return ok
  })
  const trim = lanes.then((ok) => {
    state.trim.value = Number(ok)
    return ok
  })
  const streets = blocks.then((ok) => {
    state.blocks.value = Number(ok)
    return ok
  })
  group.userData.detail = Promise.all([rays, metal, lamps, trim, streets]).then((values) => values.every(Boolean))
  params.set(mat, state)
}
// A successful load can make a plate available well before its first
// visible draw. Let the current renderer stagger the GPU uploads.
export function preparePlates(queue) {
  if (!task) return
  task.then((ok) => ok && queue(texture))
  street.then((ok) => ok && queue(cabin))
  lanes.then((ok) => ok && queue(label))
  blocks?.then((ok) => ok && queue(precinct))
}
const params = new WeakMap()
const surface = `
varying vec2 leafUV,leafSpan,leafShade;
varying float facingGlass;
varying vec4 easedEdges;
`
const vertex = `
  facingGlass=step(0.,uv.x);
  int tip=gl_VertexID&3;
  leafUV=vec2(tip==1||tip==2?1.:0.,tip>1?1.:0.);
  leafSpan=exp2(vec2(mod(swPress.y,256.),swPress.z)/16.-4.);
  leafShade=vec2(floor(swPress.x/256.),mod(swPress.x,256.))/255.;
  vec4 codes=mod(floor(floor(swPress.y/256.)/vec4(1.,4.,16.,64.)),4.);
  easedEdges=mix(vec4(0.),vec4(-.48),step(.5,codes))
    +1.01*step(1.5,codes)+.41*step(2.5,codes);
`
const fragment = `
  // Width in actual metres. The silhouette, docking limits and sensor
  // points remain the vertices of the mechanical drawing.
  float rib=min(leafSpan.x,leafSpan.y);
  float width=min(.81,.066*rib+.07);
  vec4 dist=vec4(leafUV.y,1.-leafUV.x,1.-leafUV.y,leafUV.x)*leafSpan.yxyx;
  vec4 fp=max(vec4(.001),fwidth(dist));
  vec4 weight=width/(width+.38*fp);
  vec4 slope=easedEdges*weight*(1.-smoothstep(vec4(0.),vec4(width*1.64)+fp*.55,dist));
  vec2 chamfer=vec2(slope.y-slope.w,slope.z-slope.x);
  float polish=length(chamfer)*pressedSurface;
  float shelter=mix(1.,.31+.69*sqrt(max(0.,dot(leafShade,vec2(.65,.35)))),pressedSurface);
  vec4 plateInfo=texture2D(normalMap,vNormalMapUv*2.);
  vec4 stripe=texture2D(roughnessMap,vRoughnessMapUv*2.);
  vec4 cabins=texture2D(emissiveMap,vEmissiveMapUv);
  vec2 blockUV=vNormalMapUv*(1./16.);
  vec4 block=texture2D(precinctAtlas,blockUV);
  vec2 pixel=fwidth(blockUV);
  float coverage=pressedBlocks*pressedSurface*smoothstep(24.,108.,rib)
        *(1.-smoothstep(.009,.066,length(pixel)));
  // Use the same mip footprint for the height gradient. At distance it
  // integrates to a flat surface, with no unresolved one-texel highlights.
  vec2 pitch=max(vec2(1./1024.),pixel*.64);
  vec2 roof=vec2(texture2D(precinctAtlas,blockUV+vec2(pitch.x,0.)).a,
                 texture2D(precinctAtlas,blockUV+vec2(0.,pitch.y)).a);
  vec2 bevel=(block.a-roof)*coverage*2.4/(1024.*pitch);
  float deck=facingGlass*pressedDistrict;
  float glass=cabins.b*deck;
  float exposed=plateInfo.b*pressedAtlas;
  diffuseColor.rgb*=.835+.27*polish+.096*exposed;
  float ground=(1.-.84*deck)*pressedTrim;
  float damage=mix(1.,stripe.a,ground);
  shelter*=damage;
  diffuseColor.rgb*=mix(1.,plateInfo.a*1.36,pressedAtlas*(1.-deck*.57));
  diffuseColor.rgb*=mix(1.,cabins.a*1.1,deck);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.266,.054),stripe.r*ground*.91);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.87,.92),stripe.g*ground*.81);
  diffuseColor.rgb*=damage*mix(1.,1.72*block.r,coverage);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.046,.071),glass*.84);
`
export function press(shader, material) {
  const state = params.get(material)
  if (!state) return
  shader.uniforms.pressedSurface = state.baked
  shader.uniforms.pressedAtlas = state.plate
  shader.uniforms.pressedDistrict = state.district
  shader.uniforms.pressedTrim = state.trim
  shader.uniforms.pressedBlocks = state.blocks
  shader.uniforms.precinctAtlas = { value: precinct }
  shader.vertexShader =
    surface +
    'attribute vec3 swPress;\n' +
    shader.vertexShader.replace('#include <project_vertex>', vertex + '\n#include <project_vertex>')
  shader.fragmentShader =
    surface +
    'uniform float pressedSurface,pressedAtlas,pressedDistrict,pressedTrim,pressedBlocks;\n' +
    'uniform sampler2D precinctAtlas;\n' +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        fragment +
          `
   float roughnessFactor=clamp(roughness+.101-.19*exposed-.23*polish-.163*glass,.176,.76);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor=clamp(metalness+.246*exposed+.21*polish+.14*glass,.142,.89);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
   vec2 detail=(plateInfo.xy-vec2(128./255.))*1.9*pressedAtlas*(1.-deck*.54);
   vec3 mapped=tbn*normalize(vec3(chamfer*pressedSurface+detail+bevel,1.));
   normal=normalize(mapped);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance*=deck*(vec3(.91,.455,.172)*cabins.r+vec3(.353,.762,1.)*cabins.g)+ground*stripe.b*vec3(.92,1.81,2.32);
   totalEmissiveRadiance+=coverage*mix(.44,1.,deck)*
     (vec3(2.31,1.09,.37)*block.g+vec3(.71,1.63,2.46)*block.b);`,
      )
      .replace(
        '#include <aomap_fragment>',
        `
    #include <aomap_fragment>
    reflectedLight.indirectDiffuse*=shelter;
    reflectedLight.indirectSpecular*=shelter;`,
      )
      .replace('float yardShadow=eclipseAt', 'yardAmbient=shelter;\nfloat yardShadow=eclipseAt')
}
