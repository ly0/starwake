import * as T from 'three'

// Only the operator gets a private hull while hidden. Reuse its physical
// geometry and all LOD transforms. No shared paint, lights or ship data
// are mutated when the shell is exchanged.
const vert = `
 varying vec3 shadeAxis;
 varying vec3 shadeNormal;
 varying vec3 shadeEye;
 void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);
   shadeAxis=position.xyz;
   shadeNormal=normalize(normalMatrix*normal);
   shadeEye=-p.xyz;
   gl_Position=projectionMatrix*p;
 }`
const frag = `
 varying vec3 shadeNormal;
 varying vec3 shadeEye;
 varying vec3 shadeAxis;
 uniform float phase;
 uniform float depth;
 void main(){
   vec3 n=normalize(shadeNormal);
   vec3 e=normalize(shadeEye);
   float angle=1.-abs(dot(e,n));
   float rim=pow(clamp(angle,0.,1.),2.5);
   float uv=dot(shadeAxis,vec3(4.9,.39,.91));
   float w=sin(uv*.93+phase)*.5+.5;
   float line=pow(.5+.5*sin(uv*2.3+phase*.28),14.);
   float sweep=pow(w,28.);
   float side=pow(.5+.5*sin(uv*.83+phase*.78+n.y),3.);
   vec3 tint=mix(vec3(.075,.29,.52),vec3(.32,.94,.97),.54*side+.46*rim);
   tint+=vec3(.25,.47,.54)*line+vec3(.2,.15,.32)*sweep;
   float a=clamp(.039+rim*.49+line*.15+sweep*.2,0.,.83);
   gl_FragColor=vec4(mix(tint,vec3(.62,.95,1.),depth),mix(a,.78,depth));
   #include <colorspace_fragment>
 }`
function glass() {
  const uniforms = { phase: { value: 0 }, depth: { value: 0 } }
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  })
}
function exchange(group, active) {
  const x = group.userData.shimmer
  if (!x) return
  for (const part of x.pieces) {
    if (part.obj.material === x.paint) part.obj.material = part.paint
    if (part.mute) part.obj.visible = part.show
  }
  x.pieces = []
  if (!active) return
  const layer = group.children[0]
  x.layer = layer
  group.traverse((obj) => {
    if (!obj.isMesh && !obj.isPoints && !obj.isSprite && !obj.isLine) return
    const mute =
      !obj.isMesh ||
      !obj.geometry?.attributes.normal ||
      obj.material?.isShaderMaterial ||
      obj.material?.isMeshBasicMaterial
    x.pieces.push({ obj, paint: obj.material, show: obj.visible, mute })
    if (mute) obj.visible = false
    else obj.material = x.paint
  })
}
export function clearSkin(group) {
  const x = group?.userData?.shimmer
  if (!x) return
  exchange(group, false)
  x.paint.dispose()
  delete group.userData.shimmer
}
export function coverSkin(group, active, t, still) {
  let x = group.userData.shimmer
  if (!active) {
    if (x) clearSkin(group)
    return
  }
  if (!x) x = group.userData.shimmer = { start: t, paint: glass(), pieces: [] }
  if (x.layer !== group.children[0] || x.pieces.some((p) => !p.mute && p.obj.material !== x.paint))
    exchange(group, true)
  x.paint.uniforms.phase.value = still ? 0 : t * 1.84
  x.paint.uniforms.depth.value = still ? 0 : Math.exp(-Math.max(0, t - x.start) * 3.4) * 0.88
}
