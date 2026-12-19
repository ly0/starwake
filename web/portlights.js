// Render the same station or gate used at arrival. Its surface is
// projected onto a tangent plane in inertial space with a perspective
// camera at the observer. The texture is filtered down to its true solid
// angle, then composited after planetary discs and before local geometry.
import * as T from 'three'
import { offset } from './parallax.js'
import { imagePlane } from './baseline.js'
import { atFacility } from './surveycraft.js'
import { clipForeground } from './relaylens.js'
import { onSky, targetPlate } from './angularsite.js'

const vertex = `
varying vec2 st;
void main(){
 st=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragment = `
uniform sampler2D plate;
uniform float linearOutput;
uniform float density;
varying vec2 st;
void main(){
 vec4 s=texture2D(plate,st);
 if(s.a<.001) discard;
 vec3 tint=s.rgb/s.a;
 if(linearOutput>.5)tint=sRGBTransferEOTF(vec4(tint,1.)).rgb;
 gl_FragColor=vec4(tint,s.a*density);
}`

// One capture per visible view, never a WebGL scene or a player stream
// from the far end. Cache in the local frame of the installation. A turn
// of the helm or a change of camera roll only rotates the tangent plane.
export function portLights(scene) {
  const pool = []
  const forward = new T.Vector3(),
    up = new T.Vector3(),
    right = new T.Vector3(),
    away = new T.Vector3()
  const basis = new T.Matrix4()
  const geo = new T.PlaneGeometry(2, 2)
  function make() {
    const plate = document.createElement('canvas')
    const ink = plate.getContext('2d')
    const texture = new T.CanvasTexture(plate)
    texture.premultiplyAlpha = true
    const uniforms = {
      plate: { value: texture },
      linearOutput: { value: 0 },
      density: { value: 1 },
    }
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      transparent: false,
      blending: T.CustomBlending,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrc: T.SrcAlphaFactor,
      blendEquation: T.AddEquation,
    })
    const mesh = new T.Mesh(geo, material)
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    const layer = { mesh, ink, plate, uniforms, texture }
    pool.push(layer)
    return layer
  }
  function capture(layer, site, pixels, catalog, t) {
    const { texture, plate, ink, pose } = layer
    const edge = pixels < 34 ? 96 : pixels < 128 ? 256 : pixels < 288 ? 512 : 1024
    // A change in distance is handled analytically by tangent scale.
    // Recompute parallax if any silhouette could drift by 1/4 pixel.
    if (
      pose &&
      pose.edge === edge &&
      pose.id === site.m.id &&
      pose.way === site.q.way &&
      !pose.mask &&
      !site.masks.length &&
      offset(site.n, pose.n) * pixels < 0.24 &&
      Math.abs(site.limit - pose.limit) * pixels < 0.24 &&
      (pixels < 24 || Math.abs(t - pose.clock) < 0.1)
    )
      return pose.real
    if (plate.width !== edge || plate.height !== edge) {
      plate.width = plate.height = edge
      texture.dispose()
    }
    ink.clearRect(0, 0, edge, edge)
    const view = targetPlate(site, edge)
    const image = imagePlane(site, view)
    if (!image) return false
    ink.save()
    if (site.masks.length) clipForeground(ink, site, view, 1)
    const shot = atFacility(ink, site.m.spot, image, catalog, t)
    ink.restore()
    layer.pose = {
      id: site.m.id,
      way: site.q.way,
      n: site.n,
      limit: site.limit,
      edge,
      mask: site.masks.length,
      clock: t,
      real: !!shot?.real,
    }
    if (shot?.real) texture.needsUpdate = true
    return !!shot?.real
  }
  function clear() {
    for (const layer of pool) layer.mesh.visible = false
  }
  function sync(camera, mode, chart, focal, fieldRadius, u) {
    clear()
    if (!mode?.catalog || !chart || mode.trip) return
    camera.getWorldDirection(forward).applyMatrix3(mode.inertial)
    const list = onSky(chart, mode.catalog, focal, forward.toArray(), fieldRadius)
    let count = 0
    for (const { site, pixels } of list) {
      const layer = pool[count] || make()
      if (!capture(layer, site, pixels, mode.catalog, u.clock.value)) continue
      const { mesh, uniforms } = layer
      const view = targetPlate(site, layer.pose.edge)
      // Local geometry is in kilometres. The sky is scale-free, so
      // remaining at a fixed small clip depth preserves subpixel detail.
      const depth = 8
      right.fromArray(view.r).applyMatrix3(mode.local)
      up.fromArray(view.u).applyMatrix3(mode.local)
      away.fromArray(view.f).applyMatrix3(mode.local).negate()
      mesh.position.copy(camera.position).addScaledVector(away, -depth)
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, away))
      mesh.scale.setScalar(depth * Math.tan(view.cone / 2))
      uniforms.linearOutput.value = u.linearOutput.value
      uniforms.density.value = T.MathUtils.smoothstep(pixels, 0.58, 1.5)
      mesh.renderOrder = -800 + count++
      mesh.visible = true
    }
  }
  return { sync, clear }
}
