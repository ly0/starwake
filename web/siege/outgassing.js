import * as T from 'three'
import { V, dice, ringAngle, port, towerBreak, smooth } from './course.js'
import { gasField } from '../astralfog.js'
import { X, Z, tau } from './foundry.js'

// A stack of camera-depth sections through an expanding *world space*
// ellipsoid. Each section does its own opaque depth test. Thus a deck
// can occult just the far part of the gas, including on a free orbit.
// Composite the translucent cells from far to near in linear light.
const vertex = `
  attribute vec4 centre;
  attribute vec4 stream;
  attribute vec4 state;
  attribute vec4 layer;
  varying vec3 xyz,stepRay;
  varying vec3 axis;
  varying vec4 phase;
  varying vec2 stride;
  void main(){
    vec3 dir=mat3(viewMatrix)*stream.xyz;
    float k=stream.w*stream.w-1.;
    float z=1.+k*dir.z*dir.z;
    float edge=sqrt(z);
    vec2 mid=k*dir.xy*dir.z*layer.x/edge;
    vec2 radius=sqrt((1.+k*dir.xy*dir.xy/z)*max(.0001,1.-layer.x*layer.x));
    vec3 local=vec3(mid+position.xy*radius,edge*layer.x);
    vec3 pos=centre.xyz+local*centre.w;
    vec3 p=local*mat3(viewMatrix);
    vec3 delta=pos*mat3(viewMatrix)*(layer.y*edge/min(-.0001,pos.z));
    vec3 radial=stream.xyz;
    float squash=1./stream.w-1.;
    xyz=p+squash*dot(radial,p)*radial;
    stepRay=delta+squash*dot(radial,delta)*radial;
    phase=state;
    axis=radial;
    stride=layer.zw;
    gl_Position=projectionMatrix*vec4(pos,1.);
  }`
const fragment = `
  uniform highp sampler3D cloud;
  varying vec3 xyz,stepRay;
  varying vec3 axis;
  varying vec4 phase;
  varying vec2 stride;
  float noise(vec3 p){return texture(cloud,p).r;}
  void main(){
    float s=phase.x;
    float hot=phase.y;
    bool cold=hot<0.;
    hot=max(0.,hot);
    float life=phase.z;
    float detail=phase.w;
    vec3 total=vec3(0.);
    float trans=1.;
    vec3 advance=stepRay*.25;
    float path=length(advance);
    vec3 p=xyz-1.5*advance;
    vec3 offset=vec3(s,s*.831,s*.603);
    vec3 sky=normalize(vec3(.771,.205,-.61));
    // Advect the material coordinates with the gas. The higher frequency
    // contribution erodes the edges of a denser shell of pressure vapour.
    for(int i=0;i<4;i++){
      float r=dot(p,p);
      if(r<1.){
        float along=dot(p,axis);
        vec3 field=p*(.064+.009*life)+offset;
        float x=noise(field+axis*(.013*life));
        float y=noise(field*2.63+vec3(.014,-.018,.017)*x);
        float g=.644*x+.356*y;
        if(detail>.5){
          g=.819*g+.181*noise(field*6.46-y*.037);
          g=.924*g+.076*noise(field*17.+g*.061);
        }
        float inside=1.-r;
        float shell=inside*inside;
        float cloudiness=smoothstep(.481,.704,g+.139*shell-.056*along);
        float density=cloudiness*inside*stride.x;
        float light=hot*(.136+.517*shell+.989*cloudiness*cloudiness);
        float absorbed=1.-exp2(-density*path);
        float thin=clamp(.43+.69*dot(p,sky)-.156*along,0.,1.);
        vec3 scattering=mix(vec3(.011,.024,.053),vec3(.317,.393,.49),thin)*(.46+.676*g);
        if(cold)scattering=mix(vec3(.058,.091,.146),vec3(1.21,1.34,1.57),thin)*(.47+.62*g);
        vec3 ember=vec3(1.593,.106,.012)*light*light;
        vec3 glow=ember+vec3(3.951,1.871,.408)*pow(max(.0,light-.39),2.);
        glow+=vec3(1.941,2.362,2.119)*smoothstep(1.,1.73,light);
        total+=trans*absorbed*(scattering+glow);
        trans*=1.-absorbed;
      }
      p+=advance;
    }
    gl_FragColor=vec4(total,(1.-trans)*stride.y);
  }`

function volume(scene) {
  const unit = new T.PlaneGeometry(2, 2)
  const max = 3136
  const cells = new T.InstancedInterleavedBuffer(new Float32Array(max * 16), 16)
  const g = new T.InstancedBufferGeometry()
  g.index = unit.index
  g.setAttribute('position', unit.attributes.position)
  for (const [i, key] of ['centre', 'stream', 'state', 'layer'].entries())
    g.setAttribute(key, new T.InterleavedBufferAttribute(cells, 4, i * 4))
  cells.setUsage(T.DynamicDrawUsage)
  const material = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { cloud: { value: gasField() } },
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: T.NormalBlending,
  })
  const group = new T.Mesh(g, material)
  group.name = '失压羽流'
  group.frustumCulled = false
  group.visible = false
  group.renderOrder = 5
  scene.add(group)
  const rows = [],
    pool = []
  const eye = V(),
    direction = V()
  function push(cam, p, axis, r, stretch, seed, heat, time, thickness, opacity, simple) {
    if (r < 0.001 || thickness < 0.026) return
    eye.copy(p).applyMatrix4(cam.matrixWorldInverse)
    direction.copy(axis).transformDirection(cam.matrixWorldInverse)
    const size = r * stretch
    const extent = r * Math.sqrt(1 + (stretch * stretch - 1) * direction.z * direction.z)
    const depth = -eye.z
    if (depth + extent < cam.near || depth - extent > cam.far) return
    const m = cam.projectionMatrix.elements
    if (
      Math.abs(eye.x * m[0]) > depth + size * (1 + m[0]) ||
      Math.abs(eye.y * m[5]) > depth + size * (1 + m[5])
    )
      return
    const span = (r * m[5]) / Math.max(0.1, depth)
    if (span < 0.0021) return
    const layers = simple ? 4 : span > 0.17 ? 10 : span > 0.037 ? 7 : 4
    for (let j = 0; j < layers; j++) {
      const z = 1 - (2 * j + 1) / layers
      const d = depth - z * extent
      if (d < cam.near) continue
      const item = (pool[rows.length] ??= { depth: 0, row: new Float32Array(16) })
      item.depth = d
      const a = item.row
      eye.toArray(a, 0)
      a[3] = r
      axis.toArray(a, 4)
      a[7] = stretch
      a[8] = seed
      a[9] = heat
      a[10] = time
      a[11] = !simple && span > 0.021 ? 1 : 0
      a[12] = z
      a[13] = 2 / layers
      a[14] = thickness
      a[15] = opacity
      rows.push(item)
    }
  }
  function draw() {
    rows.sort((a, b) => b.depth - a.depth)
    g.instanceCount = Math.min(rows.length, max)
    group.visible = g.instanceCount > 0
    for (let i = 0; i < g.instanceCount; i++) cells.array.set(rows[i].row, i * 16)
    if (group.visible) {
      cells.clearUpdateRanges()
      cells.addUpdateRange(0, g.instanceCount * 16)
      cells.needsUpdate = true
    }
    rows.length = 0
  }
  return { push, draw }
}

function fan(n, s, spread = 1) {
  const v = V()
    .crossVectors(n, Math.abs(n.z) < 0.83 ? Z : X)
    .normalize()
  const w = V().crossVectors(n, v)
  const angle = dice(s) * tau
  const f = (0.41 + 1.534 * dice(s + 394)) * spread
  return n
    .clone()
    .addScaledVector(v, f * Math.sin(angle))
    .addScaledVector(w, f * Math.cos(angle))
    .normalize()
}

export function depressurize(scene, sites, cut) {
  const cells = volume(scene)
  const parcels = [],
    lights = []
  for (const [i, site] of sites.entries()) {
    const wall = site.wall ?? (site.at >= towerBreak)
    const size = site.radius
    const primary = !site.cold && site.exact && size > (wall ? 6 : 1)
    const rupture = primary || size > (wall ? 3 : 0.64)
    const life = wall ? 2.57 + size * 0.314 : 1.67 + size * 0.884
    const radius = size * (site.cold ? 2.08 : primary ? 1.44 : 1.31)
    const key = i + 12
    if (!site.cold) lights.push({ at: site.at, site, radius, life, primary, rupture })
    // A short flash at the lips of the opening is followed by a
    // diminishing choked jet. Cooling vapour goes from self-emission
    // to grazing blue-grey sunlight, with no ambient air to hold it up.
    const count = site.cold ? 11 : primary ? 28 : rupture ? 15 : 8
    for (let j = 0; j < count; j++) {
      const seed = 173 * key + j * 1738
      const first = j === 0
      const thin = j > 2 && j % 3 !== 0
      const emission = first ? 0 : (j / count) ** 1.54
      const at = site.at + emission * life * 0.835
      const { p, velocity, axis } = site.emit(at)
      const dir = first ? axis : fan(axis, seed, site.cold ? 0.197 : thin ? 0.32 : 0.48)
      const speed =
        (site.cold ? (wall ? 3.16 : 1.36) : wall ? 4.21 : 2.074) *
        (first ? 0.86 : thin ? 1.24 + dice(seed + 23) * 0.793 : 0.63 + dice(seed + 151) * 0.49)
      const stretch = first ? 1.31 : thin ? 3.67 + 2.51 * dice(seed + 71) : 1.37 + 0.693 * dice(seed + 141)
      const r = radius * (first ? 1 : thin ? 0.241 : 0.567) * (0.785 + 0.359 * dice(seed + 21))
      parcels.push({
        p,
        velocity: velocity.addScaledVector(dir, speed),
        axis: dir,
        r,
        stretch,
        seed: dice(seed + 8),
        at,
        life: life * (first ? 1 : thin ? 0.76 : 0.92),
        intensity: site.cold ? -1 : (first ? 1.621 : thin ? 1.374 : 1.12) * Math.exp(-emission * 2.71),
        flash: rupture ? 1.21 : first ? 0.953 : 0.716,
        thin,
        rupture,
      })
    }
  }
  // Vaporised plating originates where the beam actually landed.
  for (let i = 0; cut && i < cut.contacts.length; i += 5) {
    const c = cut.contacts[i]
    const axis = c.normal.clone().applyQuaternion(ringAngle)
    const p = c.point.clone().applyQuaternion(ringAngle).add(port)
    const dir = fan(axis, 347 + i)
    parcels.push({
      p,
      velocity: dir.clone().multiplyScalar(1.109 + 1.31 * dice(33 + i)),
      axis: dir,
      r: 0.686,
      stretch: 2.37,
      seed: dice(i + 13),
      at: c.at,
      life: 0.705,
      intensity: 0.713,
      thin: false,
      metal: true,
      flash: 0.361,
    })
  }
  const here = V()
  return (t, camera, coil, simple) => {
    for (const {
      p,
      at,
      life,
      axis,
      r,
      stretch,
      seed,
      velocity,
      intensity,
      flash,
      thin,
      metal,
      rupture,
    } of parcels) {
      const age = t - at
      const u = age / life
      if (u <= 0 || u >= 1) continue
      // Finite reservoirs. After rapid decompression a parcel expands
      // ballistically and column density falls with inverse area.
      const size = metal ? 0.049 + 1.21 * u : 0.115 + 1.67 * u
      here.copy(p).addScaledVector(velocity, age)
      const heat =
        intensity *
        Math.exp(-u * (metal ? 4.49 : rupture ? 4.17 : 4.73)) *
        (1 + 0.47 * Math.exp(-u * 17)) *
        flash
      const density =
        ((1 - smooth(u, 0.31, 0.903)) * (intensity < 0 ? 1.126 : thin ? 0.578 : metal ? 0.216 : 0.716)) /
        (0.431 + size * size * 1.34)
      cells.push(camera, here, axis, r * size, stretch, seed, heat, u, density, metal ? 0.762 : 0.97, simple)
    }
    for (const { at, site, radius, life, rupture, primary } of lights) {
      const age = t - at
      if (age <= 0 || age >= life * 0.62) continue
      const u = age / life
      const body = site.emit(t)
      const flicker = 1 + 0.136 * Math.sin(age * 28 + at)
      const power = (0.571 * Math.exp(-u * 7) + 1.081 * Math.exp(-u * 29)) * flicker
      here.copy(body.p).addScaledVector(body.axis, radius * (0.117 + u * 0.73))
      if (rupture) coil.flood(here, radius * (2.11 + 0.57 * u), 0xff9650, power * (primary ? 18 : 10))
      else coil.flood(here, radius * 1.82, 0xff883d, power * 3.11)
      if (primary || u < 0.154)
        coil.light(here, radius * (0.319 + 0.257 * u), 0xff8b38, power * (primary ? 0.974 : 0.456))
    }
    cells.draw()
  }
}
