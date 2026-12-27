// On the way into a valley the lander can see the very same tree from
// above, edge on, or even from below. Bake the actual boughs once per
// surface. Two instanced draws cover each species and its branch sets. The airframe and the survey never need to know about these views.
import * as T from 'three'
import { conifer } from './evergreen.js'

import { crownGirth as girth, skyLattice, skyProbes } from './skylattice.js'
const columns = 16
const frame = 1.38
// 5 rings at 30 degree steps plus the two poles. Reserve a multiple of
// a row per variant so the lookup never straddles two species.
const stride = 48
function projection(v, i) {
  const index = v * stride + i
  const yaw = i < 40 ? (i % 8) * Math.PI * 0.25 : 0
  const pitch = i < 40 ? ((Math.floor(i / 8) - 2) * Math.PI) / 6 : ((i === 40 ? -1 : 1) * Math.PI) / 2
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    u = Math.sin(pitch),
    w = Math.cos(pitch)
  const a = girth / frame,
    b = 1 / frame
  // Normalised trunk axis [0, 1], origin at its foot. Keep an empty
  // border on all sides of a tile for trilinear texture filtering.
  return new T.Matrix4().set(
    a * c,
    0,
    -a * s,
    index % columns,
    -a * s * u,
    b * w,
    -a * c * u,
    Math.floor(index / columns) - b * w * 0.5,
    a * s * w,
    b * u,
    a * c * w,
    -b * u * 0.5,
    0,
    0,
    0,
    1,
  )
}
export function crownTileSize(species, limit) {
  // Preserve the 42-view layout on smaller WebGL implementations.
  const rows = (species * stride) / columns
  return Math.max(8, Math.min(96, 8 * Math.floor(limit / (8 * Math.max(columns, rows)))))
}
function recordLight(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 windowLight; varying vec4 probe;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n probe=windowLight;')
    // Include alpha here, before mip generation. The main atlas owns
    // coverage for both targets, including empty margins of a tile.
    s.fragmentShader =
      'layout(location=1) out highp vec4 lightTransfer; varying vec4 probe;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #include <opaque_fragment>
      lightTransfer=probe*gl_FragColor.a;`,
      )
  }
}
export function crownViews(gl, c, bark, island, skies, catchment) {
  const count = island || c.terrain === 7 ? 10 : 6
  const rows = (count * stride) / columns
  const pixels = crownTileSize(count, gl.capabilities.maxTextureSize)
  const atlas = new T.WebGLRenderTarget(columns * pixels, rows * pixels, {
    colorSpace: T.SRGBColorSpace,
    count: skies ? 2 : 1,
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  if (skies) atlas.textures[1].colorSpace = T.NoColorSpace
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-0.5, columns - 0.5, rows - 0.5, -0.5, 1, 8)
  camera.position.z = 4
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    map: bark,
    // Preserve fine gaps and the outer sprays when solid branches recede.
    // The canted views of a needle cluster retain less alpha than a palm.
    alphaTest: skies ? 0.405 : 0.34,
    side: T.DoubleSide,
  })
  if (skies) recordLight(material)
  const leaves = island && material.clone()
  if (leaves) leaves.map = island
  const previous = gl.getRenderTarget()
  const clear = gl.getClearColor(new T.Color()),
    alpha = gl.getClearAlpha()
  try {
    for (let v = 0; v < count; v++) {
      const views = Array.from({ length: 42 }, (_, i) => projection(v, i))
      const pieces = [0, 1].map((lod) => conifer(c, lod, v, true))
      if (skies) skies[v] = skyLattice(pieces, catchment)
      for (const shape of pieces) {
        if (skies) skyProbes(skies[v], shape)
        const piece = new T.InstancedMesh(shape, leaves && v >= 6 ? leaves : material, views.length)
        piece.frustumCulled = false
        views.forEach((matrix, i) => piece.setMatrixAt(i, matrix))
        scene.add(piece)
      }
    }
    gl.setRenderTarget(atlas)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(scene, camera)
    return atlas
  } catch (error) {
    atlas.dispose()
    throw error
  } finally {
    gl.setRenderTarget(previous)
    gl.setClearColor(clear, alpha)
    for (const piece of scene.children) {
      piece.dispose()
      piece.geometry.dispose()
    }
    leaves?.dispose()
    material.dispose()
  }
}

// One upright tree in the survey becomes a single camera-facing quad
// with a basis computed in the same units as the captured tree. Project
// the eye through the non-uniform instance scale (radius vs. height).
export function crownPlane(v) {
  const g = new T.PlaneGeometry(1, 1)
  for (let i = 0; i < 4; i++) g.attributes.normal.setXYZ(i, 0, 1, 0)
  g.setAttribute('species', new T.Float32BufferAttribute([v, v, v, v], 1))
  return g
}

export const crownVertex = `
  attribute float species;
  flat varying vec3 atlasView;
  flat varying vec2 poleRotation;
`
export const faceCrown = `
  // Keep the full profile behind the real boughs through the 194-354 m fold.
  coverage=fade*smoothstep(153.,342.,distanceToEye);
  vec3 hinge=vec3(0.,.5+transformed.y-position.y,0.);
  mat4 trunk=modelMatrix*instanceMatrix;
  vec3 toEye=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):
    cameraPosition-(trunk*vec4(hinge,1.)).xyz;
  mat3 axis=mat3(trunk);
  vec3 sizes=vec3(dot(axis[0],axis[0]),dot(axis[1],axis[1]),dot(axis[2],axis[2]));
  const vec3 scale=vec3(${girth},1.,${girth});
  vec3 ray=normalize((toEye*axis)*scale/sizes);
  float side=length(ray.xz);
  vec2 az=side>1e-5 ? ray.xz/side : vec2(0.,1.);
  vec3 right=vec3(az.y,0.,-az.x);
  vec3 up=cross(ray,right);
  transformed=hinge+(position.x*right+position.y*up)*${frame}/scale;
  atlasView=vec3(atan(az.x,az.y)*1.273239544735,
     clamp(atan(ray.y,side)*1.9098593171,-3.,3.),species*${stride}.);
  poleRotation=az.yx;
`

export const sampleCrown = `
  flat varying vec3 atlasView;
  flat varying vec2 poleRotation;
  vec4 leafTile(sampler2D bufferMap, float index,vec2 p,float level){
    vec2 res=vec2(textureSize(map,0));
    vec2 size=res*(${columns}./res.x);
    index=floor(index+.5);
    vec2 cell=vec2(mod(index,${columns}.),floor(index/${columns}.));
    // Rotated views of the polar tile can leave its square.
    vec2 inset=abs(p);
    if(max(inset.x,inset.y)>.5-4./(res.x/${columns}.))return vec4(0.);
    return textureLod(bufferMap,(cell+.5+p)/size,level);
  }
  vec4 leafRing(sampler2D bufferMap,float row,vec2 point,float level){
    if(abs(row)>2.5){
      vec2 q=poleRotation;
      q.y*=sign(row);
      return leafTile(bufferMap,atlasView.z+(row<0.?40.:41.),mat2(q.x,q.y,-q.y,q.x)*point,level);
    }
    float origin=atlasView.z+8.*(2.+row);
    float a=floor(atlasView.x);
    vec4 first=leafTile(bufferMap,origin+mod(a,8.),point,level);
    vec4 next=leafTile(bufferMap,origin+mod(a+1.,8.),point,level);
    return mix(first,next,fract(atlasView.x));
  }
  vec4 sampleRing(sampler2D bufferMap,vec2 uv){
    vec2 point=uv-.5;
    float span=max(length(dFdx(uv)),length(dFdy(uv)));
    float tileSide=float(textureSize(map,0).x)/${columns}.;
    float level=clamp(log2(max(span*tileSide,1.)),0.,3.);
    float ring=floor(atlasView.y);
    vec4 a=leafRing(bufferMap,ring,point,level);
    vec4 b=leafRing(bufferMap,ring+1.,point,level);
    return mix(a,b,fract(atlasView.y));
  }
  vec4 crownAt(vec2 uv){
    vec4 pixels=sampleRing(map,uv);
    // Mipmaps include the transparent background. Unpremultiply after
    // blending to keep the outside needles from acquiring a dark halo.
    return vec4(pixels.rgb/max(pixels.a,.035),pixels.a);
  }
`
