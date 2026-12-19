// Nine lenses along the leading edge of each outrigger. Locations are
// in the ten-unit hull frame shared with tools/ship/flotilla.py. Both
// running lights and the inboard travelling signal share one draw call.
import * as T from 'three'
let array
const size = new T.Vector2()
function lensGeometry() {
  if (array) return array
  const points = [],
    offsets = []
  for (const side of [-1, 1]) {
    const elbow = new T.Vector3(-0.05, -0.2, side * 2.61)
    const tip = new T.Vector3(-1.91, 1.37, side * 4.07)
    const normal = new T.Vector3(1, 0, 0)
      .cross(tip.clone().sub(elbow))
      .normalize()
      .multiplyScalar(-side)
    for (let i = 0; i < 9; i++) {
      const t = 0.085 + i * 0.108
      const center = elbow
        .clone()
        .lerp(tip, t)
        .addScaledVector(normal, 0.077 - 0.03 * t)
      center.x += 0.51 * (1.63 * (1 - t) + 0.75 * t)
      for (const face of [-1, 1]) {
        points.push(
          ...center
            .clone()
            .addScaledVector(normal, 0.14 * face)
            .toArray(),
        )
        offsets.push((8 - i) / 9)
      }
      points.push(center.x + 0.144, center.y, center.z)
      offsets.push((8 - i) / 9)
    }
  }
  array = new T.BufferGeometry()
  array.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  array.setAttribute('delay', new T.Float32BufferAttribute(offsets, 1))
  return array
}
export function pilotLights() {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
  const uniforms = { head: { value: 0.25 }, span: { value: 780 } }
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    attribute float delay;
    uniform float head;
    uniform float span;
    varying float intensity;
    void main() {
       vec4 p = modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*p;
       float d = head-delay;
       float pulse = exp(-d*d*38.);
       float diameter = span*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(.01,-p.z);
       gl_PointSize=clamp(diameter*(.16+.31*pulse),1.,52.);
       intensity=(.25+.72*pulse)*smoothstep(.46,4.,diameter);
    }
  `,
    fragmentShader: `
    varying float intensity;
    void main(){
     vec2 p=2.*gl_PointCoord-1.;
     float r=dot(p,p);
     float core=exp(-r*25.);
     float aura=max(0.,exp(-r*4.7)-.01);
     gl_FragColor=vec4(mix(vec3(1.,.41,.095),vec3(1.,.92,.59),core),intensity*(.39*aura+.81*core));
    }
  `,
  })
  const lights = new T.Points(lensGeometry(), m)
  lights.onBeforeRender = (renderer) => {
    uniforms.span.value = renderer.getDrawingBufferSize(size).y
  }
  lights.userData.tick = (t) => {
    uniforms.head.value = still?.matches ? 0.44 : ((t / 2.4) % 1) * 2 - 0.37
  }
  lights.renderOrder = 4
  return lights
}
