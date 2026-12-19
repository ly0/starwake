import * as T from 'three'
import { jumpRange } from './fastest.js'

// The receiver is an open ring. From a grazing view its aperture projects
// to almost nothing. Two shallow, co-axial curtains of ionised gas reveal
// that axis through the gap between the field coils. These are kilometres
// in the same basis as the installed ring, never camera-facing billboards.
export function fieldShape() {
  const azimuths = 96,
    slices = 40
  const vertices = [],
    triangles = []
  for (const side of [-1, 1]) {
    for (let sheet = 0; sheet < 2; sheet++) {
      const start = vertices.length / 3
      for (let k = 0; k <= slices; k++) {
        for (let j = 0; j <= azimuths; j++) {
          vertices.push(j / azimuths, k / slices, side * (1 + sheet))
          if (j === 0 || k === 0) continue
          const p = start + k * (azimuths + 1) + j
          triangles.push(p - azimuths - 2, p - 1, p, p - azimuths - 2, p, p - azimuths - 1)
        }
      }
    }
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  shape.setIndex(triangles)
  return shape
}

const vertex = `
uniform float age, extent;
uniform vec3 eye;
varying vec4 coord;
varying float sideLight;
const float tau=6.28318530718;
void main(){
  float a=position.x*tau,u=position.y;
  float side=sign(position.z);
  float sheet=abs(position.z)-1.;
  float breathe=sin(age*.67+u*5.+side*.33);
  float t=a+side*(.85+.23*sheet)*u*u+.04*breathe;
  float flare=sin(a*7.+side*u*5.-age*.28)*.019+sin(a*4.-u*2.4+age*.57)*.013;
  float edge=pow(1.-u,1.34);
  float radius=603.*(.062+.938*edge+sin(3.14159*u)*(.024*breathe+flare*1.35))*(1.-sheet*.22);
  vec2 unit=vec2(cos(t),sin(t));
  vec3 point=vec3(radius*unit,side*extent*u);
  vec3 direction=normalize(eye-point);
  vec3 normal=normalize(vec3(unit,side*860.*pow(1.-u,.46)/extent));
  sideLight=abs(dot(normal,direction));
  coord=vec4(a,u,sheet,side);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}`

const fragment = `
uniform float age, strength, energy;
uniform vec3 tone, wave;
varying vec4 coord;
varying float sideLight;
const float tau=6.28318530718;
float narrow(float period,float width){
 float d=abs(fract(period+.5)-.5);
 float pix=min(.48,.65*fwidth(period));
 return (1.-smoothstep(width*.15,width+pix,d))*width/(width+pix*.55);
}
void main(){
 float a=coord.x,u=coord.y,layer=coord.z,side=coord.w;
 float drift=age*.30+layer*1.9;
 float w=sin(a*7.-u*11.+drift)+.5*sin(a*23.+u*8.-3.*drift)+.35*sin(a*51.-6.*u+drift*7.);
 float twist=a/tau+(.236*side+.087*layer)*u+.0071*w;
 float cords=narrow(10.*twist,.040);
 float fibres=narrow(twist*47.+w*.165,.041);
 float theta=8.*a+side*u*8.1-.77*drift;
 float ribbons=pow(.5+.5*sin(theta+.75*w),4.);
 float ion=pow(.5+.5*sin(5.*theta-a+u*63.-drift*2.+1.7*w),3.);
 float grain=.52+.48*sin(a*29.+u*117.+w*1.7+6.*drift);
 float cell=pow(.5+.5*sin(a*3.-u*7.+w*.35+drift),2.);
 float flow=pow(.5+.5*cos(u*33.-age*1.8+side+layer+.64*w),5.);
 float pulses=narrow(3.*u-age*.144+.016*w+.11*layer,.042);
 float skimming=1.-smoothstep(.01,.38,sideLight);
 float curtain=.003+.013*ribbons+.0015*w+.012*skimming+.008*cell;
 float filaments=(.16*cords+.062*fibres+.028*ion)*(.15+.83*ribbons+.24*flow+.45*cell)*(.67+grain*.78);
 float surge=.021*flow*ribbons+.059*pulses*(ribbons+cords+.2);
 float fade=(1.-smoothstep(.33,.96,u))*smoothstep(.015,.165,u);
 float light=(curtain+filaments+surge)*fade*(.76+.23*skimming)*(1.-.37*layer);
 float skirt=narrow(2.73*u+.005*w-.53,.012)*(.015+.125*ribbons+.08*cell)*fade;
 light+=skirt*(1.-layer);
 // A pulse passes from the interior end to the paired star for
 // departures, and runs the other way on arrivals. Both are possible.
 float along=.5+.5*u*side;
 vec2 phase=vec2(along,1.-along)-mix(vec2(-.105),vec2(1.105),wave.xy);
 vec2 front=exp(-phase*phase*145.);
 float crest=front.x+front.y;
 light+=crest*(.15+.22*filaments+.12*flow+.21*ribbons)*fade;
 vec3 tint=mix(tone*tone,vec3(.81,.94,1.),min(.84,light*2.+.085*flow));
 tint=mix(tint,vec3(1.,.64,.2),front.x*.84);
 tint=mix(tint,vec3(.42,.87,1.),front.y*.88);
 gl_FragColor=vec4(tint,clamp(light*strength*(1.+energy*.18),0.,.96));
}`

function plasma() {
  const material = new T.ShaderMaterial({
    uniforms: {
      age: { value: 0 },
      energy: { value: 0 },
      eye: { value: new T.Vector3() },
      strength: { value: 0 },
      extent: { value: 1 },
      tone: { value: new T.Color() },
      wave: { value: new T.Vector3(-1, -1, 0) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const mesh = new T.Mesh(fieldShape(), material)
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.renderOrder = 1
  mesh.name = 'receiver / axis'
  return mesh
}

export function axisLight(canvas) {
  const scale = new T.Vector3()
  let mesh
  function clear() {
    if (!mesh?.parent) return
    mesh.removeFromParent()
    delete canvas.dataset.axisLight
  }
  function draw(t, disk, camera, rim = 0) {
    if (!disk) return clear()
    disk.getWorldScale(scale)
    if (!(scale.x > 0)) return clear()
    const eye = disk.worldToLocal(view.copy(camera.position))
    const d = eye.length()
    const km = d * scale.x
    const angle = Math.abs(eye.z) / Math.max(1, d)
    const gain =
      (1 - T.MathUtils.smoothstep(angle, 0.16, 0.8)) *
      T.MathUtils.smoothstep(km, 2.5, 4.4) *
      (1 - T.MathUtils.smoothstep(km, 26, 48))
    if (gain < 0.005) return clear()
    mesh ??= plasma()
    const p = mesh.material.uniforms
    if (mesh.parent !== disk) {
      disk.add(mesh)
      p.tone.value.copy(disk.material.uniforms.tone.value)
      p.wave.value = disk.material.uniforms.wave.value
      canvas.dataset.axisLight = 'true'
    }
    p.extent.value = (jumpRange + rim - 0.09) / scale.x
    p.energy.value = Math.min(2, disk.material.uniforms.flux.value)
    p.strength.value = gain
    p.eye.value.copy(eye)
    p.age.value = t
  }
  const view = new T.Vector3()
  return { draw, clear }
}
