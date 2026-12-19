// The workshop and the exterior camera read the very same Mirror Finch.
// Hide subpixel detail beyond 6 km. All craft share the four indexed parts.
import * as T from 'three'
import { template, unpackCasting } from './partsweep.js'
let rig
function sculpture() {
  if (!rig)
    rig = fetch('media/resonance/4.bin')
      .then((r) => {
        if (!r.ok) throw Error(r.statusText)
        return r.arrayBuffer()
      })
      .then((b) =>
        unpackCasting(b, 104).parts.map((p) => ({
          shape: template(p),
          side: Math.sign(p.pivot[1]),
          pivot: p.pivot[1],
        })),
      )
      .catch(() => {
        rig = undefined
        return null
      })
  return rig
}
const shell = new T.ShaderMaterial({
  vertexShader: `attribute vec3 paint; attribute vec4 finish;
 varying vec3 n,eye,tint; varying vec4 coat;
 void main(){
   n=normalMatrix*normal; coat=finish; tint=paint;
   vec4 p=modelViewMatrix*vec4(position,1.);
   eye=-p.xyz;gl_Position=projectionMatrix*p;
 }`,
  fragmentShader: `varying vec3 n,eye,tint;varying vec4 coat;
 void main(){
   vec3 v=normalize(eye), q=normalize(n);
   vec3 key=normalize(vec3(.7,.74,.45)), rim=normalize(vec3(-1.,.14,-.9));
   float edge=pow(1.-max(0.,dot(q,v)),3.);
   float k=max(0.,dot(q,key)), r=max(0.,dot(q,rim));
   vec3 sun=vec3(1.28,1.08,.89), sky=vec3(.37,.73,1.18);
   float spot=pow(max(0.,dot(q,normalize(v+key))),mix(115.,28.,coat.y));
   vec3 metal=tint*(.113+sun*k+sky*(r+.15))+sun*spot*(1.38+coat.x*1.8)+sky*edge*(.36+r);
   gl_FragColor=vec4(metal+tint*coat.z,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`,
})
const flightBody = new T.BufferGeometry()
const shape = [0.98, 0, 0, -0.63, 0.17, 0, -0.82, -0.12, 0, -0.89, 0, 1.37, -0.89, 0, -1.37]
flightBody.setAttribute('position', new T.Float32BufferAttribute(shape, 3))
flightBody.setIndex([0, 1, 3, 0, 4, 1, 0, 3, 2, 0, 2, 4, 2, 3, 1, 2, 1, 4])
const enamel = new T.MeshBasicMaterial({ color: 0x6dc3b5, side: T.DoubleSide })
const quad = new T.PlaneGeometry(1, 1)
const glint = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  toneMapped: false,
  vertexShader: `varying vec2 u;
 void main(){
  u=uv*2.-1.;
  vec4 pos=modelViewMatrix*vec4(0.,0.,0.,1.);
  float w=clamp(-pos.z*.021,.026,.265);
  pos.xy+=u*vec2(1.,.63)*w;
  gl_Position=projectionMatrix*pos;
 }`,
  fragmentShader: `varying vec2 u;
 void main(){
  float d=length(u);
  float dotlight=exp(-d*10.)+exp(-d*3.)*.32;
  float beam=exp(-abs(u.y)*45.)*(1.-smoothstep(0.,.85,abs(u.x)));
  gl_FragColor=vec4(vec3(.15,1.,.66)*dotlight*1.42+vec3(.35,.88,1.)*beam*.46,1.-smoothstep(.77,1.,d));
 }`,
})
export function finch() {
  const group = new T.Group(),
    lod = new T.LOD(),
    body = new T.Group()
  body.scale.setScalar(1 / 2.72)
  body.rotation.x = -Math.PI / 2
  const coarse = new T.Mesh(flightBody, enamel)
  coarse.scale.setScalar(1 / 2.72)
  lod.addLevel(coarse, 0)
  const lamp = new T.Mesh(quad, glint)
  lamp.position.set(-0.353, 0, 0)
  lamp.frustumCulled = false
  lamp.renderOrder = 6
  group.add(lod, lamp)
  let out = false
  const wings = []
  sculpture().then((parts) => {
    if (!parts || out) return
    for (const { shape, side, pivot } of parts) {
      const mesh = new T.Mesh(shape, shell)
      if (side) {
        const joint = new T.Group()
        joint.position.y = pivot
        mesh.position.y = -pivot
        joint.add(mesh)
        body.add(joint)
        wings.push({ joint, side })
      } else body.add(mesh)
    }
    lod.removeLevel(0)
    lod.addLevel(body, 0)
    lod.addLevel(coarse, 6, 0.13)
  })
  group.userData.animate = (t, drive) => {
    for (const { joint, side } of wings)
      joint.rotation.x = side * (0.12 + 0.065 * Math.sin(3 * t) + drive * 0.13)
  }
  group.userData.release = () => {
    out = true
  }
  return group
}
