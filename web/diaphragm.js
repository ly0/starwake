import * as T from 'three'
import { clearRays } from './sunrays.js'

// Derive the transmission of the last layer (port, gate and vessel meshes)
// without a GPU readback or a second depth buffer. This target's alpha is
// unused in the final composite. Reserve a small patch after transparency,
// then write ONLY the pixels passing a far-plane depth test. The shader
// below reads alpha only in the patch and never feeds it to the HUD.
function aperturePlane(box, depthTest) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { box: { value: box }, value: { value: depthTest ? 1 : 0 } },
      vertexShader: `uniform vec4 box;
     void main(){gl_Position=vec4(box.xy+position.xy*box.zw,projectionMatrix[2][2]>0.?0.:1.,1.);}`,
      fragmentShader: `uniform float value; void main(){gl_FragColor=vec4(0.,0.,0.,value);}`,
      transparent: true,
      depthWrite: false,
      depthTest,
      depthFunc: T.LessEqualDepth,
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.ZeroFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.OneFactor,
      blendDstAlpha: T.ZeroFactor,
      toneMapped: false,
    }),
  )
  mesh.name = depthTest ? 'Light through aperture' : 'Clear aperture'
  mesh.renderOrder = depthTest ? 2 : 1
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  return mesh
}
export function diaphragm() {
  const block = new T.Group(),
    box = new T.Vector4(),
    eye = new T.Vector3()
  block.name = 'Solar aperture'
  block.renderOrder = 1e8
  block.add(aperturePlane(box, false), aperturePlane(box, true))
  const sun = new T.Vector4(),
    pigment = new T.Color(),
    center = new T.Vector2(),
    cone = new T.Matrix3()
  const directions = { value: clearRays(null, null) }
  const left = new T.Vector3(),
    up = new T.Vector3(),
    north = new T.Vector3(0, 1, 0)
  function prepare(scene, camera, source, buffer) {
    block.visible = false
    sun.z = 0
    if (!source || !buffer || !(source.gain > 0)) return
    const { light, normal, gain } = source
    if (light.spectral === 5 || !(light.half > 0)) return
    eye.copy(normal).transformDirection(camera.matrixWorldInverse)
    const z = -eye.z
    if (!(z > 0.08)) return
    const p = camera.projectionMatrix.elements,
      w = buffer.width,
      h = buffer.height
    const x = (p[0] * eye.x) / z - p[8],
      y = (p[5] * eye.y) / z - p[9]
    // Fade out at the detector boundary. The optical axis includes the
    // game's off-centre camera projection for the overview and side panel.
    const edge = Math.min((1 - Math.abs(x)) * w, (1 - Math.abs(y)) * h) * 0.5
    if (!(edge > 0)) return
    const slope = Math.tan(light.half)
    const focus = p[5] * h * 0.5
    const radius = (slope * focus) / z
    const energy =
      gain *
      T.MathUtils.smoothstep(edge, 0, Math.max(18, radius)) *
      (1 - T.MathUtils.smoothstep(radius, 42, 108)) *
      z *
      z
    if (!(energy > 1e-5)) return
    // Project samples on the true disc via a tangent plane. At the sensor
    // floor one subpixel emitter is integrated over a single photosite.
    const extent = Math.max(1.25, radius)
    const half = 2 + extent / (z - extent / focus)
    if (!(half > 0)) return
    box.set(x, y, (2 * half) / w, (2 * half) / h)
    const size = (extent * z) / focus
    const clear = clearRays(light, source.blockers)
    if (!clear) return
    directions.value = clear
    if (source.blockers?.length) {
      // Preserve the celestial position angle as the camera orbits a ship.
      const [a, b, c] = light.n
      if (Math.abs(b) > 0.97) left.set(0, c, -b)
      else left.set(-c, 0, a)
      left.normalize()
      up.set(a, b, c).cross(left)
      left.applyMatrix3(source.local).transformDirection(camera.matrixWorldInverse)
      up.applyMatrix3(source.local).transformDirection(camera.matrixWorldInverse)
    } else {
      left.crossVectors(eye, north).normalize()
      up.crossVectors(left, eye).normalize()
    }
    left.multiplyScalar(size)
    up.multiplyScalar(size)
    const uv = (v) =>
      v.set(0.5 * (v.x * p[0] - v.z * (1 - p[8])), 0.5 * (v.y * p[5] - v.z * (1 - p[9])), -v.z)
    uv(left)
    uv(up)
    uv(eye)
    cone.set(left.x, up.x, eye.x, left.y, up.y, eye.y, left.z, up.z, eye.z)
    center.set((1 - p[8]) * 0.5, (1 - p[9]) * 0.5)
    pigment.set(light.tint).lerp(white, 0.33)
    sun.set((x + 1) * 0.5, (y + 1) * 0.5, energy, Math.min(1, radius / 16))
    if (block.parent !== scene) scene.add(block)
    block.visible = true
  }
  const white = new T.Color(0xffffff)
  return {
    prepare,
    uniforms: {
      clearDirection: directions,
      stellarDisc: { value: cone },
      exposureStar: { value: sun },
      principalPoint: { value: center },
      dispersion: { value: pigment },
    },
  }
}

// Sample the disk once per vertex of the full-screen resolve. Repeating
// the integration in the fragment stage would multiply its cost by millions.
export const measureSource = `
uniform sampler2D field;
uniform mat3 stellarDisc;
uniform vec2 clearDirection[64];
uniform vec4 exposureStar;
varying float transmitted;
float maskLight(){
 if(exposureStar.z<=0.)return 0.;
 float hit=0.;
 for(int j=0;j<64;j++){
   vec3 uv=stellarDisc*vec3(clearDirection[j],1.);
   vec2 xy=uv.xy/uv.z;
   if(min(min(xy.x,xy.y),min(1.-xy.x,1.-xy.y))>=0.)
     hit+=textureLod(field,xy,0.).a;
 }
 return hit*.015625*exposureStar.z;
}
`

export const opticalScatter = `
uniform vec4 exposureStar;
uniform vec2 principalPoint;
uniform vec3 dispersion;
varying float transmitted;
float cell(vec2 q){
 q=abs(q);
 return max(q.x,max(.5*q.x+.8660254*q.y,abs(.5*q.x-.8660254*q.y)));
}
vec3 veil(vec2 uv){
 if(transmitted<=.00001)return vec3(0.);
 vec2 aspect=vec2(unit.y/unit.x,1.);
 vec2 p=(uv-exposureStar.xy)*aspect;
 vec2 offset=(principalPoint-exposureStar.xy)*aspect;
 float d=length(p);
 vec3 dye=dispersion;
 float mag=exposureStar.w;
 // White incidence, amber wings and blue-green ghosts in the lens stack.
 float haze=.060/(1.+186.*d*d)+.020/(1.+25.*d*d);
 float line=exp(-abs(p.x)*5.5-abs(p.y)*(860.-380.*mag));
 float thin=exp(-abs(p.x)*3.-abs(p.y)*265.);
 float needle=exp(-abs(p.y)*25.-abs(p.x)*710.);
 vec3 bloom=dye*(haze+line*.12+thin*.023+needle*.029);
 vec2 g=p-1.42*offset;
 float arc=cell(g+vec2(.013,-.005));
 float lens=smoothstep(.003,.13,length(offset));
 float a=smoothstep(.032,.090,arc)*(1.-smoothstep(.087,.103,arc));
 float b=1.-smoothstep(.010,.021,cell(p-1.22*offset));
 float c=1.-smoothstep(.003,.026,cell(p-.72*offset));
 bloom+=lens*.13*(a*vec3(.006,.020,.025)+b*vec3(.046,.032,.020)+c*vec3(.011,.021,.037));
 return bloom*transmitted;
}`
