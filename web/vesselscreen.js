import * as T from 'three'
import { syncPlating, platingPosition } from './hullpass.js'

// Build a small image of the pilot's actual, opaque hull, in exactly the
// same projection as the main pass. It is never displayed independently.
// Only visible foreground decking can reveal its obscured portion. The
// regular depth test preserves all unobstructed parts of the real hull.
const ink = `
uniform sampler2D vesselMask;
uniform vec4 vesselUV;
uniform vec2 hullRange;
vec3 transitHatch(vec3 base) {
  if(vesselUV.z<=0.)return base;
  vec2 uv=(gl_FragCoord.xy-vesselUV.xy)*vesselUV.zw+.5;
  if(max(abs(uv.x-.5),abs(uv.y-.5))>=.5)return base;
  vec4 s=texture2D(vesselMask,uv);
  if(s.a<.003)return base;
  // Fractional coverage on the silhouette interpolates the distance with
  // the empty texture. Undo it before checking the surface's eye depth.
  if(1./gl_FragCoord.w >= hullRange.x + hullRange.y * (s.b/s.a - .5))return base;
  // Perspective illumination and a restrained line pattern keep the
  // projection readable across unlit trusses and bright deck panels.
  vec2 t=vec2(1.42*max(vesselUV.z,.001953),0.);
  float nearby=min(min(texture2D(vesselMask,uv+t).a,texture2D(vesselMask,uv-t).a),
                    min(texture2D(vesselMask,uv+t.yx).a,texture2D(vesselMask,uv-t.yx).a));
  float edge=1.-nearby;
  float line=.5+.5*cos((gl_FragCoord.x*.35+gl_FragCoord.y)*1.18);
  vec3 body=mix(vec3(.022,.083,.125),vec3(.16,.52,.70),s.r);
  body*=.73+.22*line;
  body+=s.g*s.g*vec3(.24,.67,.82);
  body+=edge*vec3(.43,.97,1.03);
  return mix(base,body,s.a*(.59+.35*edge));
}
`
const painted = new WeakSet()
const mask = { value: null }
const hullRange = { value: new T.Vector2() }
const mapping = { value: new T.Vector4() }
function coat(mat) {
  if (!mat || painted.has(mat) || (!mat.isMeshStandardMaterial && !mat.isMeshBasicMaterial)) return
  painted.add(mat)
  const previous = mat.onBeforeCompile
  const cache = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => cache + '-pilotscreen'
  mat.onBeforeCompile = function (shader, ...args) {
    previous.call(this, shader, ...args)
    shader.uniforms.vesselMask = mask
    shader.uniforms.hullRange = hullRange
    shader.uniforms.vesselUV = mapping
    shader.fragmentShader =
      ink +
      '\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight=transitHatch(outgoingLight);\n#include <opaque_fragment>',
      )
  }
}
export function installScreen(art) {
  art.traverse((o) => {
    if (!o.isMesh) return
    if (Array.isArray(o.material)) o.material.forEach(coat)
    else coat(o.material)
  })
  return art
}

export function vesselScreen(renderer) {
  const layer = new T.Scene()
  const used = []
  let surface
  const mappingMask = { value: new T.Vector4() }
  const material = new T.ShaderMaterial({
    uniforms: { crop: mappingMask, hullRange },
    vertexShader: `
  #include <morphtarget_pars_vertex>
  uniform vec4 crop;
  varying vec3 side;
  varying vec3 eye;
  void main(){
    ${platingPosition}
    vec4 v=modelViewMatrix*vec4(transformed,1.);
    side=normalMatrix*normal;
    eye=-v.xyz;
    gl_Position=projectionMatrix*v;
    gl_Position.xy=(gl_Position.xy-crop.xy*gl_Position.w)*crop.zw;
  }
  `,
    fragmentShader: `
  varying vec3 side;
  varying vec3 eye;
  uniform vec2 hullRange;
  void main(){
    vec3 n=normalize(side);
    float l=max(0.,dot(n,normalize(vec3(-.42,1.,.65))));
    float f=1.-abs(dot(normalize(eye),n));
    gl_FragColor=vec4(.02+.9*l,f,.5+(eye.z-hullRange.x)/hullRange.y,1.);
  }
  `,
  })
  const tint = new T.Color(),
    at = new T.Vector3(),
    crossing = new T.Vector4(),
    localClip = new T.Matrix4(),
    projection = new T.Matrix4()
  const segment = new T.Line3()
  const nearest = new T.Vector3()
  const size = new T.Vector2()
  function obstructed(actors, cam, hull, length) {
    segment.set(cam.position, hull.position)
    for (const a of actors.values()) {
      if (!a.obj.visible || !['station', 'gate', 'landmark', 'habitat', 'rail', 'archive', 'depot', 'pylon', 'beacon'].includes(a.kind)) continue
      const r = a.obj.scale.x * 1.84 + length
      segment.closestPointToPoint(a.obj.position, true, nearest)
      if (nearest.distanceToSquared(a.obj.position) < r * r) return true
    }
    return false
  }
  function hide() {
    mapping.value.z = 0
  }
  // The true hull is already displayed in the hangar. Precompute its
  // bounds and compile the silhouette without moving it into flight.
  function prime(hull, cam, compile) {
    let proxy
    hull.traverse((mesh) => {
      if (!opaque(mesh)) return
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      proxy ??= new T.Mesh(mesh.geometry, material)
    })
    if (proxy) compile(proxy, layer, cam)
  }
  function opaque(mesh) {
    return mesh.isMesh && mesh.material?.isMeshStandardMaterial &&
      !mesh.material.transparent && mesh.geometry.attributes.normal
  }
  function draw(cam, hull, length, actors, enable, saver) {
    hide()
    if (!enable || !obstructed(actors, cam, hull, length)) return
    renderer.getDrawingBufferSize(size)
    at.copy(hull.position).applyMatrix4(cam.matrixWorldInverse)
    if (at.z >= -0.003) return
    if (length * Math.abs(cam.projectionMatrix.elements[5]) * size.y < -at.z * 8) return
    projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    let left = 1,
      right = -1,
      top = -1,
      bottom = 1
    function include(mesh) {
      // The projected bounds can be quite asymmetric in a portrait view.
      // Crop the pass to the measured opaque geometry, including antennas.
      localClip.multiplyMatrices(projection, mesh.matrixWorld)
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox
      for (let k = 0; k < 8; k++) {
        crossing
          .set(k & 1 ? min.x : max.x, k & 2 ? min.y : max.y, k & 4 ? min.z : max.z, 1)
          .applyMatrix4(localClip)
        if (crossing.w < cam.near) {
          left = bottom = -1
          right = top = 1
          return
        }
        const x = crossing.x / crossing.w,
          y = crossing.y / crossing.w
        left = Math.min(x, left)
        right = Math.max(x, right)
        bottom = Math.min(y, bottom)
        top = Math.max(y, top)
      }
    }
    const width = saver ? 256 : 512
    if (!surface) {
      surface = new T.WebGLRenderTarget(width, width, {
        depthBuffer: true,
        stencilBuffer: false,
        generateMipmaps: false,
      })
      mask.value = surface.texture
    } else if (surface.width !== width) surface.setSize(width, width)
    hull.updateWorldMatrix(true, true)
    let n = 0
    hull.traverseVisible((mesh) => {
      if (!opaque(mesh)) return
      include(mesh)
      if (!used[n]) {
        const proxy = new T.Mesh(mesh.geometry, material)
        proxy.matrixAutoUpdate = false
        proxy.frustumCulled = false
        layer.add(proxy)
        used.push(proxy)
      }
      const proxy = used[n++]
      syncPlating(proxy, mesh)
      proxy.matrix.copy(mesh.matrixWorld)
      proxy.matrixWorldNeedsUpdate = true
      proxy.visible = true
    })
    for (let i = n; i < used.length; i++) used[i].visible = false
    if (!n || left >= 1 || right <= -1 || bottom >= 1 || top <= -1) return
    left = Math.max(-1, left)
    right = Math.min(1, right)
    top = Math.min(1, top)
    bottom = Math.max(-1, bottom)
    const cx = (left + right) * 0.5,
      cy = (bottom + top) * 0.5,
      x = (cx + 1) * 0.5 * size.x,
      y = (cy + 1) * 0.5 * size.y
    const span = Math.ceil(Math.max((right - left) * size.x, (top - bottom) * size.y) * 0.5) + 10
    hullRange.value.set(-at.z, length * 2)
    mappingMask.value.set(cx, cy, size.x / span, size.y / span)
    const prior = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(tint)
    renderer.setRenderTarget(surface)
    renderer.setClearColor(0, 0)
    renderer.render(layer, cam)
    renderer.setRenderTarget(prior)
    renderer.setClearColor(tint, alpha)
    mapping.value.set(x, y, 1 / span, 1 / span)
  }
  return { draw, hide, prime }
}
