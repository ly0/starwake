// A 64 px silhouette per view is enough once a bush is smaller than
// a cockpit indicator. Draw the actual scans into the sheet once, then
// interpolate neighbouring bearings including the view from overhead.
import { morphLo, morphHi } from './heightfield.js'
import * as T from 'three'
import { pastureShade } from './pasture.js'
import { contactLand } from './terrainkit.js'
import { vergeReach } from './stand.js'

const edge = 64,
  columns = 17
export const carpetEdge = vergeReach
function portrait(id, j, center, width) {
  const angle = ((j % 8) * Math.PI) / 4,
    tilt = j === 16 ? Math.PI / 2 : ((j >> 3) * Math.PI) / 4
  const c = Math.cos(angle),
    s = Math.sin(angle),
    h = Math.cos(tilt),
    v = Math.sin(tilt)
  return new T.Matrix4()
    .makeTranslation(j, id, 0)
    .multiply(new T.Matrix4().makeScale(1 / width, 1 / width, 1 / width))
    .multiply(new T.Matrix4().set(c, 0, -s, 0, -s * v, h, -c * v, 0, s * h, v, c * h, 0, 0, 0, 0, 1))
    .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z))
}
export function glade(renderer, bundle, center, radius, grass = false) {
  const rows = bundle.shapes.length
  const target = new T.WebGLRenderTarget(edge * columns, edge * rows, {
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  })
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-0.5, columns - 0.5, rows - 0.5, -0.5, 1, 8)
  cam.position.z = 4
  const bake = new T.MeshBasicMaterial({ map: bundle.color, alphaTest: 0.29, side: T.DoubleSide })
  const reeds = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    ...(grass && { map: bundle.color, alphaTest: 0.238 }),
  })
  reeds.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      diffuseColor=sRGBTransferOETF(diffuseColor);
    `,
    )
  }
  const shapes = bundle.shapes.map((shape, id) => {
    shape.computeBoundingBox()
    const box = shape.boundingBox
    const center = box.getCenter(new T.Vector3())
    const width = box.getSize(new T.Vector3()).length() * 1.06
    const mesh = new T.InstancedMesh(shape, shape.hasAttribute('color') ? reeds : bake, columns)
    for (let j = 0; j < columns; j++) mesh.setMatrixAt(j, portrait(id, j, center, width))
    mesh.frustumCulled = false
    scene.add(mesh)
    const plane = new T.PlaneGeometry(1, 1)
    plane.setAttribute(
      'stemFrame',
      new T.Float32BufferAttribute(
        Array(4)
          .fill([...center, width])
          .flat(),
        4,
      ),
    )
    plane.setAttribute('stemId', new T.Float32BufferAttribute(Array(4).fill(id), 1))
    return plane
  })
  const prior = renderer.getRenderTarget(),
    tint = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha()
  try {
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(scene, cam)
  } finally {
    renderer.setRenderTarget(prior)
    renderer.setClearColor(tint, alpha)
    for (const o of scene.children) o.dispose()
    bake.dispose()
    reeds.dispose()
  }
  const m = new T.MeshLambertMaterial({
    map: target.texture,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: true,
  })
  if (grass) {
    m.depthWrite = false
    m.defines = { ...m.defines, TUSSOCKS: 1 }
  }
  m.customProgramCacheKey = () => (grass ? 'meadow-portraits' : 'forest-floor-portraits')
  m.onBeforeCompile = (s) => {
    s.uniforms.clipCenter = center
    s.uniforms.planRadius = { value: radius }
    s.vertexShader =
      `uniform vec2 clipCenter;
     uniform float planRadius;
     #ifdef TUSSOCKS
       attribute vec3 pasture;
     #else
       attribute float stemShift;
     #endif
     attribute vec4 stemFrame;
     attribute float stemId;
     flat varying vec4 angles;
     flat varying vec3 sunTurn;
   ` +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
    #include <beginnormal_vertex>
    objectNormal=vec3(0.,1.,0.);
   `,
        )
        .replace(
          '#include <begin_vertex>',
          `
    #include <begin_vertex>
    mat4 stem=modelMatrix*instanceMatrix;
    vec3 sizes=vec3(dot(stem[0].xyz,stem[0].xyz),dot(stem[1].xyz,stem[1].xyz),dot(stem[2].xyz,stem[2].xyz));
    vec3 ref=(stem*vec4(stemFrame.xyz,1.)).xyz;
    vec3 ray=normalize(((cameraPosition-ref)*mat3(stem))/sizes);
    vec2 bearing=length(ray.xz)<.00001?vec2(0.,1.):normalize(ray.xz);
    vec3 right=vec3(bearing.y,0.,-bearing.x);
    vec3 up=cross(ray,right);
    #ifdef TUSSOCKS
      float horizontal=length(stem[3].xz);
      float high=abs(stem[3].y);
      float intake=max(smoothstep(40.,74.,horizontal),smoothstep(80.,120.,high));
      float cover=intake*(1.-smoothstep(112.,${carpetEdge}.0,horizontal))*(1.-smoothstep(103.,126.,high));
    #else
    float outer=max(length(stem[3].xz),abs(stem[3].y)*1.04);
    float intake=stemId<19.5?smoothstep(41.,64.,max(length(stem[3].xz),abs(stem[3].y)*.66)):
      smoothstep(23.,39.,max(length(stem[3].xz),abs(stem[3].y)*.81));
    float cover=(1.-smoothstep(147.,${carpetEdge}.0,outer))*intake;
    #endif
    transformed=stemFrame.xyz+stemFrame.w*(right*position.x+up*position.y)*step(.001,cover);
    vec3 foot=instanceMatrix[3].xyz;
    #ifdef TUSSOCKS
      foot.xz+=pasture.yz;
    #endif
    vec2 raySlope=foot.xz/(planRadius+foot.y);
    vec2 below=abs(raySlope*planRadius-clipCenter);
    float weight=smoothstep(${morphLo}.0,${morphHi}.0,.5*max(below.x,below.y));
    #ifdef TUSSOCKS
      transformed.y+=pasture.x*weight/instanceMatrix[1].y;
    #else
    vec3 lift=stemShift*weight*vec3(raySlope.x,1.,raySlope.y);
    transformed+=(lift*mat3(instanceMatrix))/sizes;
    #endif
    angles=vec4(atan(bearing.x,bearing.y)*1.273239545,clamp(asin(clamp(ray.y,0.,1.))*1.273239545,0.,2.),stemId,cover);
    sunTurn=vec3(bearing.y,bearing.x,stemId<7.5?1.:0.);
   `,
        )
    s.fragmentShader =
      `
     flat varying vec4 angles;
     flat varying vec3 sunTurn;
     vec4 viewOfPlant(sampler2D im,vec2 point,float lod,float j){
       vec2 uv=(vec2(j,angles.z)+.5+point)/vec2(${columns}.,${rows}.);
       return textureLod(im,uv,lod);
     }
     vec4 plantPair(sampler2D im,vec2 point,float lod,float level){
       float u=floor(angles.x);
       return mix(viewOfPlant(im,point,lod,mod(u,8.)+8.*level),
                  viewOfPlant(im,point,lod,mod(u+1.,8.)+8.*level),fract(angles.x));
     }
   ` +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
     vec2 p=vMapUv-.5;
     vec2 dx=dFdx(p)*${edge}.,dy=dFdy(p)*${edge}.;
     float lod=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))),0.,2.1);
     vec4 card=plantPair(map,p,lod,1.);
     if(angles.y<1.)card=mix(plantPair(map,p,lod,0.),card,angles.y);
     else{
       vec2 polar=mat2(sunTurn.x,sunTurn.y,-sunTurn.y,sunTurn.x)*p;
       vec4 top=max(abs(polar.x),abs(polar.y))>.47?vec4(0.):viewOfPlant(map,polar,lod,16.);
       card=mix(card,top,angles.y-1.);
     }
     #ifdef TUSSOCKS
       float strength=smoothstep(.034,.827,card.a)*angles.w*mix(.94,.455,angles.y*.5);
     #else
       float strength=smoothstep(.062,.64,card.a)*angles.w;
     #endif
     if(strength<.028)discard;
     card.rgb/=max(card.a,.01);
     diffuseColor.rgb*=sRGBTransferEOTF(vec4(card.rgb,1.)).rgb*mix(.76,.95,sunTurn.z);
     diffuseColor.a*=strength;
   `,
      )
    if (grass) pastureShade(s, grass, radius, contactLand)
  }
  return {
    material: m,
    shapes,
    dispose() {
      for (const s of shapes) s.dispose()
      m.dispose()
      target.dispose()
    },
  }
}
