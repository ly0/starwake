import * as T from 'three'
import { V, dice, port, ringAngle, tower, wallAngle, cutStart, portBreak, towerBreak } from './course.js'
import { X, Y, Z, tau, tracer, pose } from './foundry.js'

// Sample a point on a moving compartment at release. A loose plate
// inherits translation AND the tangential velocity about its local axle.
export function detach(part, point, axis, t) {
  pose(part, t)
  const radial = point.clone().sub(part.center).applyQuaternion(part.rotation)
  const velocity = V()
    .crossVectors(part.spin, radial)
    .multiplyScalar(T.MathUtils.clamp((t - part.at) / part.delay, 0, 1))
    .add(part.instant)
  return {
    p: point.clone().applyQuaternion(part.rotation).add(part.offset),
    axis: axis.clone().applyQuaternion(part.rotation),
    velocity,
  }
}

// The anchors themselves are on the first exterior skin of the nominated
// tank or deck. The return value is an inertial frame, not a scene node.
export function vents(grid, angle, center, length) {
  const intersect = tracer(grid)
  const sites = []
  for (const mark of grid.marks) {
    const part = grid.sections[mark.part]
    const test = mark.p.clone().addScaledVector(mark.axis, length)
    const hit = intersect(test, mark.axis.clone().negate(), 2 * length, mark.part)
    if (!hit) continue
    const normal = hit.normal.clone().lerp(mark.axis, 0.38).normalize()
    function emit(at) {
      const { p, axis, velocity } = detach(part, hit.point, normal, at)
      return {
        p: p.applyQuaternion(angle).add(center),
        axis: axis.applyQuaternion(angle),
        velocity: velocity.applyQuaternion(angle),
      }
    }
    sites.push({ ...mark, ...emit(mark.at), emit, point: hit.point })
  }
  return sites
}
function cone(axis, seed, rim, angle) {
  const x = V()
    .crossVectors(Math.abs(axis.z) < 0.81 ? Z : X, axis)
    .normalize()
  const y = V().crossVectors(axis, x)
  const phi = dice(seed) * tau
  const theta = angle * (rim + 0.37 * (dice(seed + 17) - 0.5))
  return axis
    .clone()
    .multiplyScalar(Math.cos(theta))
    .addScaledVector(x, Math.cos(phi) * Math.sin(theta))
    .addScaledVector(y, Math.sin(phi) * Math.sin(theta))
}
function population() {
  const hot = [],
    cold = []
  function eject(site, key, radius, mode) {
    const { p, axis, at, velocity } = site
    const cut = mode === 0
    const wall = mode === 2
    const reflected = site.incident?.clone().reflect(axis)
    const count = cut ? 17 : wall ? 237 : 158
    if (!cut) {
      // Fine incandescent spray and much larger, irregular cold spall.
      // The fast material comes out in several narrow families. They
      // occupy the wall of a cone, not a spherical pressure front.
      const central = wall ? radius > 21 : radius > 3.1
      const salvoes = central ? 31 : 7
      for (let i = 0; i < salvoes; i++) {
        const salt = 603 * key + 127 * i
        const axis = cone(site.axis, salt, 0.931, 1.277)
        const duration = (wall ? 4.31 : 1.96) * (0.379 + 1.146 * dice(salt + 1))
        const speed = (wall ? 28.77 : 8.11) * (0.49 + 1.61 * dice(salt + 9))
        const start = at + (wall ? 1 : 0.439) * dice(salt + 11) ** 2
        const probe = site.emit(start)
        for (let j = 0; j < (central ? 72 : 19); j++) {
          const seed = salt + 763 * j
          const aim = cone(axis, seed, 0.764, 0.031 + 0.188 * dice(salt + 13))
          const dt = 0.178 * dice(seed + 691)
          const rate = 0.338 + 0.697 * dice(seed + 2)
          const size = (wall ? 0.054 : 0.011) * (0.176 + 0.731 * dice(seed + 6) ** 1.77)
          const vel = aim.multiplyScalar(speed * rate).add(probe.velocity)
          const p = probe.p.clone().addScaledVector(probe.velocity, dt)
          hot.push(
            ...p.toArray(),
            start + dt,
            ...vel.toArray(),
            duration * (0.67 + 0.728 * dice(seed)),
            size,
            0.577 + 0.411 * dice(seed + 4),
            1.131,
            1.741,
          )
        }
      }
    }
    for (let index = 0; index < count; index++) {
      const k = key * 1601 + index * 79
      const plate = !cut ? index % 4 === 0 : index === 0
      const delay = cut ? 0 : (plate ? 0.27 : 0.691) * (wall ? 1.84 : 1) * dice(k + 343) ** 1.8
      const release = delay ? site.emit(at + delay) : site
      const specular = cut && index % 3 === 0
      const rim = dice(k + 21) > 0.41 ? 0.713 : dice(k + 14) * 0.837
      let vector = cone(specular ? reflected : release.axis, k, rim, specular ? 0.533 : 1.24)
      // The visible micrometeoroids leave the exposed half space.
      if (vector.dot(release.axis) < 0) vector.reflect(release.axis)
      const mass = dice(k + 5) ** 2.78
      const speed =
        (0.39 + 1.47 * (1 - mass) * dice(k + 90) ** 1.131) *
        (cut ? 3.89 : wall ? 13.667 : 3.71) *
        (plate ? 0.494 : 1)
      vector.multiplyScalar(speed).add(release.velocity || velocity)
      const size = plate ? 0.033 + 0.289 * mass : 0.001 + 0.005 * mass
      const scale = radius * (cut ? (plate ? 0.063 : 0.537) : wall ? 0.64 : 0.792)
      const life = (0.469 + 1.857 * dice(k + 12)) * (cut ? 0.629 : wall ? 2.93 : 1.32)
      const tint = 0.332 + 0.665 * dice(k + 175)
      const spin = (plate ? 1.847 : 1.17) * (0.473 + 1.639 * dice(k + 883))
      ;(plate ? cold : hot).push(
        ...release.p.toArray(),
        at + delay,
        ...vector.toArray(),
        plate ? (wall ? 24 : 10) : life,
        scale * size,
        tint,
        spin,
        tau * dice(k + 844),
      )
    }
  }
  return { hot, cold, eject }
}
const io = `
  uniform float now;
  attribute vec4 anchor;
  attribute vec4 flight;
  attribute vec4 materialState;
  varying vec3 colour;
  varying float exposure;
`
const melt = `
  vec3 temperature(float f) {
    return mix(vec3(.168,.007,.0001),vec3(3.6,.276,.017),smoothstep(.06,.63,f))+
           vec3(4.43,3.16,1.072)*smoothstep(.594,1.15,f);
  }
`
const streak =
  io +
  melt +
  `
  varying vec2 track;
  void main(){
    float age=now-anchor.w;
    float life=age/flight.w;
    if(life<0.||life>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 velocity=mat3(viewMatrix)*flight.xyz;
    float heat=(1.-life)*(.523+.719*materialState.y);
    float shutter=min(age,.007+.016*materialState.y)*(.567+.688*heat);
    vec3 here=(viewMatrix*vec4(anchor.xyz,1.)).xyz+velocity*(age-shutter*(.5-.5*position.x));
    vec3 lateral=cross(velocity,-here);
    lateral*=inversesqrt(max(.0000001,dot(lateral,lateral)));
    float unit=max(.0001,-here.z/projectionMatrix[1][1]);
    float span=max(unit*.00281,materialState.x);
    track=position.xy;
    here+=lateral*span*position.y;
    colour=temperature(heat);
    exposure=(1.-life*life)*min(1.,.148+2.17*materialState.x/span);
    gl_Position=projectionMatrix*vec4(here,1.);
  }`
const trace = `
  varying vec2 track;
  varying float exposure;
  varying vec3 colour;
  void main(){
    float w=exp2(-5.34*track.y*track.y);
    float tail=smoothstep(-1.,.13,track.x)*(1.-smoothstep(.776,1.,track.x));
    gl_FragColor=vec4(colour,exposure*w*tail);
  }`
const flight =
  io +
  melt +
  `
  varying vec3 edge;
  vec3 whirl(vec3 v,vec3 a,float angle){
    return cos(angle)*v+sin(angle)*cross(a,v)+(1.-cos(angle))*dot(v,a)*a;
  }
  void main(){
    float age=now-anchor.w;
    if(age<0.||age>=flight.w){gl_Position=vec4(2.,2.,2.,1.);return;}
    float m=materialState.y;
    float phi=materialState.w;
    vec3 axle=normalize(vec3(sin(phi),cos(phi),sin(phi*4.183)));
    float angle=phi+age*materialState.z;
    vec3 size=materialState.x*vec3(.761+.493*m,.087+.147*m,.128+.368*sin(phi)*sin(phi));
    vec3 offset=whirl(position*size,axle,angle);
    vec3 N=whirl(normalize(normal/size),axle,angle);
    vec3 p=anchor.xyz+age*flight.xyz+offset;
    float hot=exp(-age*(.472+1.743*m));
    vec3 L=normalize(vec3(.771,.205,-.61));
    vec3 H=normalize(L+normalize(cameraPosition-p));
    float sun=max(0.,dot(L,N));
    vec3 metal=vec3(.051,.067,.096)*(.33+.471*N.y)+vec3(.231,.169,.101)*sun;
    metal+=pow(max(0.,dot(N,H)),69.)*sun*vec3(2.14,1.57,.971);
    colour=metal;
    exposure=m*hot;
    edge=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const shard =
  melt +
  `
  varying vec3 colour,edge;
  varying float exposure;
  void main(){
    float lip=smoothstep(.211,.477,max(abs(edge.z),abs(edge.x)));
    float crack=.411+.384*sin(16.*edge.x+7.*edge.y)*sin(38.*edge.z);
    vec3 c=colour+temperature(exposure*(lip*.764+crack))*(.226+.346*lip)*exposure;
    gl_FragColor=vec4(c,1.);
  }`

function fragmentLayer(scene, base, name, data, plasma) {
  const g = new T.InstancedBufferGeometry()
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('normal', base.attributes.normal)
  const batch = new T.InstancedInterleavedBuffer(new Float32Array(data), 12)
  for (const [i, attr] of ['anchor', 'flight', 'materialState'].entries())
    g.setAttribute(attr, new T.InterleavedBufferAttribute(batch, 4, 4 * i))
  g.instanceCount = batch.count
  const now = { value: 0 }
  const material = new T.ShaderMaterial({
    vertexShader: plasma ? streak : flight,
    fragmentShader: plasma ? trace : shard,
    uniforms: { now },
    transparent: plasma,
    depthWrite: !plasma,
    blending: plasma ? T.AdditiveBlending : T.NormalBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const mesh = new T.Mesh(g, material)
  mesh.frustumCulled = false
  mesh.name = name
  mesh.renderOrder = plasma ? 8 : 0
  scene.add(mesh)
  return (t, visible) => {
    mesh.visible = visible
    now.value = t
  }
}
export function spall(scene, ring, wall, cut) {
  const sites = [...vents(ring, ringAngle, port, 32), ...vents(wall, wallAngle, tower, 330)]
  const { hot, cold, eject } = population()
  let seed = 37
  for (const contact of cut.contacts) {
    const { point, normal, incident, at } = contact
    eject(
      {
        p: point.clone().applyQuaternion(ringAngle).add(port),
        axis: normal.clone().applyQuaternion(ringAngle),
        incident: incident.clone().applyQuaternion(ringAngle),
        velocity: V(),
        at,
      },
      seed++,
      0.852,
      0,
    )
  }
  for (const site of sites) eject(site, seed++, site.radius, site.at >= towerBreak ? 2 : 1)
  const fragments = new T.BoxGeometry()
  const vertex = fragments.attributes.position
  for (let i = 0; i < vertex.count; i++) {
    const x = vertex.getX(i),
      y = vertex.getY(i),
      z = vertex.getZ(i)
    vertex.setXYZ(i, x + z * 0.37 - 0.21 * x * z, y + 0.346 * x + 0.716 * x * z, z + x * 0.493 - y * 0.148)
  }
  fragments.computeVertexNormals()
  const flakes = fragmentLayer(scene, fragments, '断裂蒙皮', cold, false)
  const drops = fragmentLayer(scene, new T.PlaneGeometry(2, 2), '高温溅射', hot, true)
  function update(t) {
    flakes(t, t >= cutStart && (t < portBreak + 14 || t >= towerBreak))
    drops(t, t >= cutStart && (t < portBreak + 9 || t >= towerBreak))
  }
  return { sites, update }
}
