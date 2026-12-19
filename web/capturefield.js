import * as T from 'three'

// Ten pairs of plasma filaments on the gate's real aperture. The destination
// of the curves is the rendered ship in the aperture's reference frame.
// They advance only while the server reports an approach to this gate.
// Stopping a jump never makes the craft cross via a client animation.
const vertex = `
uniform float age,power,clearance;
uniform vec3 ship;
varying vec3 at;
varying float groupId;
const float tau=6.28318530718;
void main(){
  float s=position.x,edge=position.y,group=position.z;
  float base=floor(group*.5),branch=mod(group,2.);
  float code=base*.857;
  float v=age*(.76+.31*fract(code));
  float shift=sin(code*51.6+v*.8+4.*s);
  float stem=base*tau*.1+.071+.011*shift;
  float turn=mix(.43,1.69,power)*sin(s*1.83);
  float twist=stem+turn+.27*s*shift+branch*.056*cos(8.*s-v);
  vec2 tangent=vec2(cos(twist),sin(twist));
  float wave=(sin(s*16.+code*183.+v)+.43*sin(s*35.-v*2.+code*61.));
  float braid=(.8+.21*sin(code*83.+v))*branch;
  float throat=mix(607.,clearance/.86,1.-pow(1.-s,1.67));
  throat+=sin(3.14159265*s)*(.061*wave+.046*braid*sin(s*25.+code))*throat;
  vec2 ring=tangent*throat;
  vec3 q=ship*s+vec3(ring,0.);
  vec4 mv=modelViewMatrix*vec4(q,1.);
  // Thin, camera-facing strips with a subpixel inner strand.
  vec3 next=ship+vec3(-tangent*(607.-clearance)*1.67*pow(1.-s,.67),0.);
  vec3 direction=mat3(modelViewMatrix)*next;
  vec2 facing=normalize(vec2(-direction.y,direction.x)*mv.z+vec2(mv.y,-mv.x)*direction.z+vec2(1e-8));
  float w=mix(.051,.021,branch)*mix(1.,.42,s)*(.75+.25*power);
  mv.xy+=edge*w*facing;
  gl_Position=projectionMatrix*mv;
  at=vec3(s,edge,branch);
  groupId=code;
}`
const fragment = `
uniform float age,power;
uniform vec3 tone;
varying vec3 at;
varying float groupId;
void main(){
  float progress=at.x,edge=abs(at.y);
  float span=mix(.07,1.16,power)+.054*sin(groupId*83.1);
  float vanish=(1.-smoothstep(span-.13,span,progress))*(1.-smoothstep(.89,1.,progress));
  float seed=groupId*145.;
  float velocity=age*(.41+.22*fract(groupId));
  float packet=pow(max(.0,cos(6.28318*(progress*1.84-velocity*2.1+seed))),20.);
  float tail=pow(max(.0,cos(6.28318*(progress*5.17-velocity*5.1+seed))),10.);
  float strand=exp(-edge*16.);
  float fringe=exp(-edge*3.);
  float sparks=.28+.53*packet+.163*tail+.086*sin(seed*17.+age*5.4);
  float light=(.194*fringe+1.37*strand)*sparks*vanish*power;
  vec3 matter=mix(tone,vec3(.05,.56,1.),.57)+vec3(.32,.27,.18)*strand;
  gl_FragColor=vec4(matter,light*mix(1.4,.61,at.z));
}`

function strands() {
  const steps = 64
  const p = [],
    idx = []
  for (let k = 0; k < 20; k++) {
    for (let j = 0; j <= steps; j++) {
      const n = p.length / 3
      p.push(j / steps, -1, k, j / steps, 1, k)
      if (j !== steps) idx.push(n, n + 1, n + 2, n + 1, n + 2, n + 3)
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geom.setIndex(idx)
  const uniforms = {
    age: { value: 0 },
    power: { value: 0 },
    ship: { value: new T.Vector3() },
    tone: { value: new T.Color() },
    clearance: { value: 113 },
  }
  const mat = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
    forceSinglePass: true,
  })
  const ribbon = new T.Mesh(geom, mat)
  ribbon.renderOrder = 1
  ribbon.frustumCulled = false
  ribbon.raycast = () => {}
  return ribbon
}
export function coupling(drawable) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let ribbon
  function clear() {
    if (!ribbon?.parent) return
    ribbon.removeFromParent()
    delete drawable.dataset.coupling
  }
  function draw(t, model, distance, ship, length) {
    const disk = model?.userData.aperture
    if (!disk || distance >= 6.65 || reduced.matches) return clear()
    ribbon ??= strands()
    const u = ribbon.material.uniforms
    if (ribbon.parent !== disk) {
      disk.add(ribbon)
      drawable.dataset.coupling = 'true'
      u.tone.value.copy(disk.material.uniforms.tone.value)
    }
    const v = disk.worldToLocal(u.ship.value.copy(ship))
    // A grazing approach does not support a stable axial field.
    const depth = Math.abs(v.z) / Math.max(1, v.length())
    u.age.value = t
    u.power.value =
      (1 - T.MathUtils.smoothstep(distance, 2.41, 6.65)) * T.MathUtils.smoothstep(depth, 0.13, 0.5)
    u.clearance.value = Math.min(450, Math.max(88, 850 * length))
  }
  return { draw, clear }
}
