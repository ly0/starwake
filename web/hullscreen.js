import * as T from 'three'

// The camera frequently flies a few hundred metres behind a hull that
// can manoeuvre through the edge of a kilometre-scale mineral cluster.
// Preserve the centre, extent, hit test and server distance of each rock.
// Only fragments inside the hull / camera sight line can be cut away.
const guarded = new WeakSet()
const envelope = { value: new T.Vector4(0, 0, 0, 0) }
const cone = { value: 1 }
const sight = `
  uniform vec4 pilotSight;
  uniform float pilotCone;
  void clearGlass(vec3 point){
    if(pilotSight.w<=0.)return;
    vec3 focus=pilotSight.xyz;
    float t=clamp(dot(point,focus)/max(dot(focus,focus),1.e-6),0.,1.);
    float r=pilotSight.w*mix(1.54,1.,smoothstep(.08,.85,t));
    vec3 q=point-t*focus;
    // Stop the cylindrical mask from covering the entire frame when
    // the eye grazes a second boulder. The difference in projected
    // positions cancels asymmetric camera offsets.
    vec2 offset=point.xy/max(.00001,-point.z)-focus.xy/max(.00001,-focus.z);
    float d=max(dot(q,q)/(r*r),dot(offset,offset)*pilotCone);
    if(d>=1.55)return;
    // Feather the transition with a fixed screen-space noise pattern.
    // No moving stipple, no alpha sorting of overlapping mineral faces.
    float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    if(d<1. || smoothstep(1.,1.55,d)<threshold) discard;
  }`

export function protectSight(object) {
  object.traverse((mesh) => {
    if (!mesh.isMesh) return
    const mat = mesh.material
    if (!mat?.isMeshStandardMaterial || guarded.has(mat)) return
    guarded.add(mat)
    const key = mat.customProgramCacheKey()
    const parent = mat.onBeforeCompile
    mat.customProgramCacheKey = () => key + '-local-sight'
    mat.onBeforeCompile = function (shader, ...args) {
      parent.call(this, shader, ...args)
      shader.uniforms.pilotSight = envelope
      shader.uniforms.pilotCone = cone
      shader.fragmentShader =
        sight +
        '\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nclearGlass(-vViewPosition);',
        )
    }
  })
  return object
}
const aim = new T.Vector3()
export function cameraCover(camera, hull, length, enabled) {
  if (!enabled) {
    envelope.value.w = 0
    return
  }
  aim.copy(hull).applyMatrix4(camera.matrixWorldInverse)
  const range = aim.length()
  // At high zoom leave a little space for the bow/stern. At a long
  // focal distance leave only a narrow central corridor for the pilot.
  const radius = Math.max(0.098, length * 0.64) + Math.min(range * 0.15, 0.38)
  const scale = camera.projectionMatrix.elements
  // Solid protection to 30% of the shorter dimension, feathering
  // terminates before 38%. Zoom and portrait must obey the same limit.
  cone.value = (Math.max(Math.abs(scale[0]), Math.abs(scale[5])) / 0.6) ** 2
  envelope.value.set(aim.x, aim.y, aim.z, aim.z < 0 ? radius : 0)
}
