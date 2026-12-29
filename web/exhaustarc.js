import * as T from 'three'

// A single draw for the engine wash outside the six detailed assemblies.
// Use the nozzle positions of the installed model, the observed heading
// and the actual velocity. Do not extend an engine through a braking hull.
const vertex = `
  varying vec2 st;
  varying vec4 exhaust;
  varying float clock;
  void main() {
    float u=.5+.5*position.x;
    vec3 p=mix(origin.xyz,tip.xyz,u)+curve.xyz*(u*(1.-u));
    vec3 t=tip.xyz-origin.xyz+curve.xyz*(1.-2.*u);
    vec3 at=(viewMatrix*vec4(p,1.)).xyz;
    vec3 axis=mat3(viewMatrix)*t;
    vec3 lateral=cross(axis,at);
    float l=max(.0000001,length(lateral));
    float side=clamp(l/max(.0000001,length(axis)*length(at)),0.,1.);
    float px=clamp(-at.z*.0053/projectionMatrix[1][1],.00004,.09);
    float r=max(origin.w,px);
    at+=lateral/l*position.y*r*(1.+.63*u);
    float power=flux.w*min(1.,origin.w/r+.23)*(.32+.68*side);
    st=vec2(u,position.y);
    exhaust=vec4(flux.rgb,power);
    clock=tip.w;
    gl_Position=projectionMatrix*vec4(at,1.);
  }
`
const fragment = `
  varying vec2 st;
  varying vec4 exhaust;
  varying float clock;
  void main() {
    float x=clamp(st.x,0.,1.), y=min(1.,abs(st.y));
    float cells=cos(28.*sqrt(x+.01)-clock+sin(x*7.)*.72);
    float width=.27+.048*cells;
    float jet=exp2(-y*y*12.)*(1.-x);
    float plasma=exp2(-y*y/(width*width)-x*4.)*(1.+.18*cells);
    float core=exp2(-76.*y*y-5.*x);
    vec3 col=exhaust.rgb*(jet*.58+plasma*1.62)+vec3(.79,.91,1.)*core;
    gl_FragColor=vec4(col,exhaust.a*(1.-x)*(1.-smoothstep(.72,1.,y)));
  }
`

export function engineWash(batch) {
  const layer = batch('Fleet exhaust', 640, vertex, fragment, new T.PlaneGeometry(2, 2, 9, 1))
  const velocity = new T.Vector3(),
    axis = new T.Vector3(),
    bend = new T.Vector3()
  const p = new T.Vector3(),
    tail = new T.Vector3(),
    color = new T.Color()
  return (actors, t) => {
    if (actors)
      for (const actor of actors.values()) {
        const { obj, prior: e, exhaust } = actor
        if (!obj.visible || !exhaust || !e?.wake?.[3] || (e.action !== 'attack' && !e.fire)) continue
        if (!obj.userData.solid) continue
        const { userData: kit, children } = obj.userData.solid
        if (!kit.propulsion || kit.detailed()) continue
        const unit = obj.scale.x / children[0].userData.rigidLength
        if (!(unit > 0)) continue
        velocity.set(e.wake[0], e.wake[2], -e.wake[1]).multiplyScalar(0.0001)
        axis.set(-1, 0, 0).applyQuaternion(obj.quaternion)
        const speed = velocity.length(),
          push = Math.min(1, Math.hypot(...exhaust))
        const forward = Math.max(0, -axis.dot(velocity))
        const length = Math.min(obj.scale.x * 3.9, obj.scale.x * 0.29 + forward * 0.48)
        const gain = push * (0.15 + (0.54 * forward) / Math.max(0.084, speed) + 0.16 * Math.min(1, speed))
        if (gain < 0.062) continue
        color.setHex(kit.propulsion.color)
        bend
          .copy(velocity)
          .multiplyScalar(0.29)
          .addScaledVector(axis, forward * 0.29)
          .clampLength(0, length * 0.63)
        for (const [x, y, z, r] of kit.propulsion.drives) {
          p.set(x * unit, y * unit, z * unit)
            .applyQuaternion(obj.quaternion)
            .add(obj.position)
          tail
            .copy(p)
            .addScaledVector(axis, length * (0.82 + 0.53 * r))
            .sub(bend)
          layer.add(p, r * unit * 1.91, tail, (t * 9.2 + x + y) % 6.283185, color, gain, bend)
        }
      }
    layer.flush()
  }
}
