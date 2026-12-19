// Starwake's mineable bodies. Distances are local to the parent cluster.
// The fractured core rotates independently of the debris band.
import * as T from 'three'
import { oreFace } from './oreface.js'

function random(seed) {
  let x = seed | 0
  return () => {
    x = (x + 0x6d2b79f5) | 0
    let n = Math.imul(x ^ (x >>> 15), 1 | x)
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

// A small, seamless volume supplies both the displacement samples on the
// CPU and mineral/grain detail on the GPU, without seams at texture poles.
const side = 32,
  mask = side - 1
const noise = new Uint8Array(side ** 3 * 4)
const rand = random(85971)
for (let i = 0; i < noise.length; i++) noise[i] = rand() * 256
const stone = new T.Data3DTexture(noise, side, side, side)
stone.format = T.RGBAFormat
stone.wrapS = stone.wrapT = stone.wrapR = T.RepeatWrapping
stone.magFilter = T.LinearFilter
stone.minFilter = T.LinearMipmapLinearFilter
stone.generateMipmaps = true
stone.needsUpdate = true

function sample(x, y, z) {
  return noise[4 * ((x & mask) + side * ((y & mask) + side * (z & mask)))]
}
const ease = (n) => n * n * (3 - 2 * n)
const mix = (a, b, n) => a + (b - a) * n
function field(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  const a = ease(x - i),
    b = ease(y - j),
    c = ease(z - k)
  return (
    mix(
      mix(
        mix(sample(i, j, k), sample(i + 1, j, k), a),
        mix(sample(i, j + 1, k), sample(i + 1, j + 1, k), a),
        b,
      ),
      mix(
        mix(sample(i, j, k + 1), sample(i + 1, j, k + 1), a),
        mix(sample(i, j + 1, k + 1), sample(i + 1, j + 1, k + 1), a),
        b,
      ),
      c,
    ) /
      127.5 -
    1
  )
}

// Merge triangle corners before displacing so the normals can cross faces.
// Only the unit sphere and its connectivity are shared across different seeds.
const spheres = new Map()
function topology(resolution) {
  if (spheres.has(resolution)) return spheres.get(resolution)
  const g = new T.IcosahedronGeometry(1, resolution - 1)
  const p = g.attributes.position,
    indices = [],
    xyz = [],
    byKey = new Map()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const key = Math.round(x * 1e4) * 1e10 + Math.round(y * 1e4) * 1e5 + Math.round(z * 1e4)
    if (!byKey.has(key)) {
      byKey.set(key, xyz.length / 3)
      xyz.push(x, y, z)
    }
    indices.push(byKey.get(key))
  }
  const result = { xyz, indices }
  spheres.set(resolution, result)
  g.dispose()
  return result
}

function fragment(resolution, rng, tone) {
  const { xyz, indices } = topology(resolution)
  const geo = new T.BufferGeometry()
  const pos = new Float32Array(xyz.length),
    colors = new Float32Array(xyz.length)
  const ox = rng() * 25,
    oy = rng() * 25,
    oz = rng() * 25
  const sx = 1.04 + rng() * 0.15,
    sy = 0.74 + rng() * 0.19,
    sz = 0.78 + rng() * 0.18
  const base = new T.Color(tone.rock),
    exposed = new T.Color(tone.metal)
  const col = new T.Color()
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i],
      y = xyz[i + 1],
      z = xyz[i + 2]
    // Distort the coordinate frame before cutting folds and shelves into it.
    const u = x + 0.12 * field(ox + 2 * y, oy + 2 * z, oz + 2 * x)
    const v = y + 0.1 * field(oz + 2 * x, ox + 2 * y, oy + 2 * z)
    const w = z + 0.09 * field(oy + 2 * y, oz + 2 * z, ox + 2 * x)
    const n = (k) => field(ox + u * k, oy + v * k, oz + w * k)
    const mass = 0.27 * n(1.27) + 0.16 * n(2.6)
    const split = Math.abs(n(3.7) + 0.21 * n(7.4))
    const fault = Math.max(0, 1 - split * 6.7)
    const crag = 0.46 - Math.abs(n(5.1))
    const grain = 0.053 * n(9.4) + 0.028 * n(18) + 0.017 * n(34)
    const shape = 1 + mass + 0.16 * crag - 0.085 * fault + grain
    // Shear the long axis and interrupt the silhouette with planar faces.
    const r = Math.min(
      shape,
      1.03 / Math.max(0.1, Math.abs(x * 0.66 + y * 0.76)),
      0.99 / Math.max(0.1, Math.abs(x * 0.3 - y * 0.37 + z * 0.88)),
    )
    pos[i] = r * (sx * x + 0.13 * y)
    pos[i + 1] = r * (sy * y - 0.05 * z)
    pos[i + 2] = r * sz * z
    const warmth = T.MathUtils.clamp(0.17 + 0.28 * n(3.2) + grain * 6, 0, 1)
    const ao = Math.max(0.1, 0.76 + mass * 0.74 + grain * 6 + 0.32 * crag - 0.44 * fault)
    col.copy(base).lerp(exposed, warmth).multiplyScalar(ao)
    col.toArray(colors, i)
  }
  geo.setIndex(indices)
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

// Add relief before the PBR pass, preserving scene lights and color conversion.
// Up to two nearby miners can heat different portions of the same body.
// Emitters beyond these slots still have their own collision and ejecta.
function warmSpots() {
  return { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) }
}
const cold = warmSpots()
const noPulse={value:new T.Vector4(0,0,0,-1)}
function mineralSurface(uniforms) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.12 })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cuts:cold, sweep:noPulse, density:{value:1} },uniforms)
    shader.vertexShader =
      'varying vec3 vRock; varying float vCore;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vRock=position;
        #ifdef USE_INSTANCING
          vCore=0.;
        #else
          vCore=1.;
        #endif
      `,
      )
    shader.fragmentShader =
      `
      varying vec3 vRock;
      varying float vCore;
      uniform highp sampler3D stoneNoise;
      uniform float time;
      uniform float activity;
      uniform vec3 offsetRock;
      uniform vec4 cuts[4];
      uniform vec4 sweep;
      uniform float density;
      uniform vec3 glimmer;
      uniform vec3 mineralColor;
      uniform float iceBody;
      vec4 mineral(vec3 p) {return texture(stoneNoise,(p+.5)/32.)-.5;}
    ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec3 q = vRock;
      q.y *= 1.42;
      q.x -= .32*q.y;
      vec4 warp = mineral(q*2.0 + offsetRock);
      vec3 f = q+.094*warp.xyz;
      vec4 plate = mineral(f*4.3+offsetRock);
      vec4 chips = mineral(f*15.0+offsetRock);
      vec4 grit = mineral(f*44.0+offsetRock);
      vec4 flakes = mineral(f*116.0);
      float cleft = abs(plate.r + .19*chips.r+.075*grit.a);
      float fracture = 1.-smoothstep(.006,.057,cleft);
      float metal = smoothstep(.018,.29,plate.b+.47*warp.g+.28*chips.a);
      float stratum = .32*abs(chips.g) + .22*abs(grit.g) + .18*abs(flakes.g);
      float chip = .52*chips.b+.42*grit.b+.44*flakes.b + stratum;
      float vein = (1.-smoothstep(.002,.019,cleft))*metal;
      float gold = fracture*metal;
      float glint = smoothstep(.24,.39,grit.b+.52*flakes.b)*metal;
      diffuseColor.rgb *= max(.18, .86+chip*2.13-.44*fracture);
      diffuseColor.rgb += mineralColor*(gold+glint);
      diffuseColor.rgb += iceBody*(.14*max(0.,plate.b+.55)+fracture*.32)*vec3(.31,.69,.89);
      // Layered, scale-correct microrelief. The tangent gradient is derived
      // from the relief height, rather than from the screen-space brightness.
      float height = chip*.0115-.006*fracture;
      vec3 dx=dFdx(vRock);
      vec2 dH=vec2(dFdx(height),dFdy(height));
      vec3 vx=dFdx(-vViewPosition), vy=dFdy(-vViewPosition);
      vec3 rx=cross(vy,normal), ry=cross(normal,vx);
      float det = dot(vx,rx);
      float frameScale = length(vx)/max(.000001,length(dx));
      vec3 slope = sign(det)*(dH.x*rx+dH.y*ry)*frameScale;
      normal = normalize(max(1.e-12,abs(det))*normal - slope);
      float rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
      #if NUM_DIR_LIGHTS > 0
        float sunlight = max(0., .46+.54*dot(normalize(vNormal),directionalLights[0].direction));
        totalEmissiveRadiance+=directionalLights[0].color*.14*rim*rim*sunlight*sunlight*max(.12,.58+chip);
      #endif
      float spark = .57*vein+.053*gold+.19*glint;
      totalEmissiveRadiance += glimmer*spark*(.18+.82*vCore);
      if (vCore > .5 && sweep.w > 0.) {
        // Inverse-transform the transmitter into the current core frame.
        // This is the cross section of one sphere, never a screen-space wipe.
        float diff=sweep.w-length(vRock-sweep.xyz);
        float line=1.-smoothstep(.005,.049,abs(diff));
        float bank=exp(-max(0.,diff)*1.17)*smoothstep(-.043,.028,diff);
        float ridges=pow(max(0.,.5+.5*cos(diff*39.)),10.);
        float pockets=.24+.76*metal;
        vec3 printColor=mix(vec3(.064,.58,.72),glimmer,.57);
        totalEmissiveRadiance+=vec3(.29,.89,1.)*line*(.3+.42*rim+.15*fracture)
          +printColor*bank*(.056+.17*ridges+.57*rim*rim+(.18+1.3*density)*pockets*(vein+.26*gold));
      }
      if (vCore > .5 && activity > 0.) {
        float band=0., pit=0., glow=0.;
        for (int i=0;i<4;i++){
          vec3 v = vRock - cuts[i].xyz;
          float r = dot(v,v);
          float h = cuts[i].w;
          band += h * exp(-r*7.4);
          glow += h * exp(-r*81.);
          pit += h * exp(-r*3150.);
        }
        float flash=.87+.13*sin(4.5*time+plate.r*12.);
        float ore = 1.69*vein+.31*gold+.43*glint;
        vec3 molten = glimmer + vec3(.17,.032,.01);
        // The active seam keeps the mineral's spectrum. Only the small
        // plasma pool at the tool contact reaches white heat.
        totalEmissiveRadiance += molten * flash *
          (min(band,1.5)*ore+glow*max(.02,.147+.57*fracture+.48*chip));
        totalEmissiveRadiance += vec3(.51,.84,1.)*pit*1.75;
      }
      totalEmissiveRadiance += iceBody*vec3(.023,.24,.42)*(.24+.7*pow(rim,2.3))*(.4+chips.r);
      roughnessFactor = clamp(.92-.34*gold-.23*glint-.33*iceBody,.19,1.);
    `,
      )
  }
  return mat
}

function debris(geometry, rng, count, size, span, mat) {
  const mesh = new T.InstancedMesh(geometry, mat, count)
  const obj = new T.Object3D(),
    tint = new T.Color()
  for (let i = 0; i < count; i++) {
    const hand = i % 2 ? 1 : -1
    const radius = size * (0.32 + Math.pow(rng(), 2) * 0.81)
    const x = hand * (1.12 + radius + (size > 0.2 ? (Math.floor(i / 2) + rng()) / 6 : rng()) * 2.8)
    const depth = (rng() - 0.58) * 1.6
    const y = span * (rng() + rng() + rng() - 1.5) + 0.12 * Math.sin(4 * x)
    obj.position.set(x, y, depth)
    if (i % 6 === 0 && size < 0.2) {
      obj.position.set(rng() * 2.5 - 1.25, hand * (0.78 + rng() * 0.63), depth)
    }
    obj.rotation.set(rng() * 6.28, rng() * 6.28, rng() * 6.28)
    obj.scale.set(radius, radius * (0.48 + rng() * 0.83), radius * (0.53 + rng() * 0.75))
    obj.updateMatrix()
    mesh.setMatrixAt(i, obj.matrix)
    tint.set(rng() > 0.55 ? 0xf2f7ff : 0xfff0dc).multiplyScalar(0.54 + rng() * 0.96)
    mesh.setColorAt(i, tint)
  }
  return mesh
}

function grit(rng) {
  const count = 1060
  const xyz = new Float32Array(count * 3),
    color = new Float32Array(count * 3)
  const tint = new T.Color()
  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * 9.1
    xyz[i * 3] = x
    xyz[i * 3 + 1] = (rng() + rng() + rng() - 1.5) * (0.38 + 0.9 * rng()) + 0.09 * Math.sin(3 * x)
    xyz[i * 3 + 2] = -1.55 + rng() * 2
    const fade = 1 - Math.pow(Math.abs(x) / 4.55, 3)
    tint.set(rng() > 0.4 ? 0xffd99e : 0xb6cdde).multiplyScalar(fade * (0.04 + rng() ** 4 * 0.87))
    tint.toArray(color, i * 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
  geo.setAttribute('color', new T.BufferAttribute(color, 3))
  return new T.Points(
    geo,
    new T.PointsMaterial({
      size: 1.05,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
      blending: T.AdditiveBlending,
    }),
  )
}

// A thin backlit veil suggests a continuous stream of sub-pixel rubble.
function cloud(uniforms) {
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 plane;
      void main(){
        plane=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 plane;
      uniform highp sampler3D stoneNoise;
      uniform vec3 offsetRock;
      void main(){
        vec3 p=vec3(plane*vec2(14.,4.),1.)+offsetRock;
        vec4 base=texture(stoneNoise,p/32.);
        float grit=texture(stoneNoise,p*.21).r;
        float dist=dot(plane,plane);
        float w=max(0.,1.-dist);
        float density=exp(-6.*pow(abs(plane.y+.14*(base.b-.5)),2.));
        float opacity=w*w*density*max(0.,base.r+.39*grit-.22);
        vec3 color=mix(vec3(.25,.32,.52),vec3(.9,.62,.31),base.a);
        gl_FragColor=vec4(color,opacity*.18);
        #include <colorspace_fragment>
      }
    `,
  })
  const m = new T.Mesh(new T.PlaneGeometry(12.2, 3.6), material)
  m.position.z = -1.8
  return m
}

const ores = [
  { rock: 0x706965, metal: 0xddbc90, seam: 0xff8e3e, gem: 0xe5a454 },
  { rock: 0x494c59, metal: 0xaebfcc, seam: 0x93bcff, gem: 0x8c9bad },
  { rock: 0x467da0, metal: 0xc7fcff, seam: 0x70fdff, gem: 0x8de8ff },
  { rock: 0x4d4055, metal: 0xb691da, seam: 0xcd61ff, gem: 0xc897ff },
]

function crystals(core, ore, rng, tone) {
  // Anchor clusters to the displaced surface, retaining its local normals
  // when the vein rotates. A single batch holds all hexagonal prisms.
  const geometry = core.geometry
  const p = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal')
  const axis = new T.Vector3(),
    base = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const count = [19, 49, 141, 104][ore] * 4
  // Four rings with a translucent-looking fractured termination. Keep a
  // tapered darker root under the displaced rock to avoid floating facets.
  const sides = ore === 1 ? 5 : 6,
    verts = [],
    indices = [],
    colors = []
  const ring = [
    [0.73, -0.64],
    [1, -0.09],
    [0.76, 0.33],
    [0.27, 0.53],
  ]
  for (let j = 0; j < ring.length; j++) {
    const [r, h] = ring[j]
    for (let k = 0; k < sides; k++) {
      const a = (2 * Math.PI * k) / sides
      const x = Math.sin(a) * r * (0.85 + 0.15 * Math.cos(3 * a))
      verts.push(x, h + x * (j < 2 ? 0.05 : 0.25), r * Math.cos(a))
      const v = [0.08, 0.38, 0.91, 1.22][j]
      colors.push(v, v, v)
      const i = j * sides + k,
        k1 = j * sides + ((k + 1) % sides)
      if (j > 0) indices.push(i - sides, k1 - sides, i, k1 - sides, k1, i)
    }
  }
  for (let k = 1; k < sides - 1; k++) indices.push(3 * sides, 3 * sides + k, 3 * sides + k + 1)
  const prism = new T.BufferGeometry()
  prism.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  prism.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  prism.setIndex(indices)
  prism.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    metalness: ore === 1 ? 0.73 : 0.24,
    roughness: ore === 0 ? 0.58 : 0.4,
    emissive: tone.seam,
    emissiveIntensity: [0.016, 0.012, 0.053, 0.038][ore],
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grainVolume = { value: stone }
    shader.vertexShader =
      'varying vec3 vGem;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vGem=position+.65*instanceMatrix[3].xyz;
    `,
      )
    shader.fragmentShader =
      'varying vec3 vGem; uniform highp sampler3D grainVolume;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec3 f=texture(grainVolume,vGem*vec3(.11,.31,.157)).rgb;
      vec3 p=texture(grainVolume,vGem*vec3(1.37,.081,1.22)+f*.025).rgb;
      float ice=pow(abs(f.x-.25)*1.25,3.)+.06*smoothstep(.5,.84,p.x);
      float rim=1.-max(0.,dot(normal,normalize(vViewPosition)));
      float cracks=1.-smoothstep(.001,.026,abs(p.b+f.g*.182-.55));
      diffuseColor.rgb*=.33+f*.69+p*.42;
      roughnessFactor+=ice*.35+.17*cracks;
      totalEmissiveRadiance*=diffuseColor.rgb*3.+ice*1.13;
      totalEmissiveRadiance+=diffuseColor.rgb*(ice*.77+.32*cracks+.62*pow(rim,2.7));
      normal=normalize(normal+(p-.5)*.12);
    `,
      )
  }
  const mesh = new T.InstancedMesh(prism, material, count)
  const tint = new T.Color(),
    obj = new T.Object3D(),
    normalJitter = new T.Vector3()
  for (let i = 0; i < count; i += 4) {
    const k = Math.floor(p.count * rng())
    base.fromBufferAttribute(p, k)
    axis.fromBufferAttribute(normal, k).normalize()
    const size = (0.4 + rng() ** 1.6) * [0.037, 0.057, 0.093, 0.088][ore]
    for (let j = 0; j < 4; j++) {
      const diameter = size * (0.129 + 0.35 * rng()),
        height = size * (0.6 + 1.34 * rng())
      const dir = normalJitter.set(rng() - 0.5, rng() - 0.5, rng() - 0.5)
      obj.position
        .copy(base)
        .addScaledVector(dir, size * 0.73)
        .addScaledVector(axis, height * 0.034)
      dir.multiplyScalar(0.42).add(axis).normalize()
      obj.quaternion.setFromUnitVectors(up, dir)
      obj.rotateY(rng() * Math.PI)
      obj.scale.set(diameter, height, diameter * 0.8)
      obj.updateMatrix()
      mesh.setMatrixAt(i + j, obj.matrix)
      mesh.setColorAt(i + j, tint.set(tone.gem).multiplyScalar(0.31 + rng() * 0.92))
    }
  }
  core.add(mesh)
}
export function createBelt(seed = 42, ore = 0) {
  const tone = ores[ore] || ores[0]
  const rng = random(seed),
    group = new T.Group(),
    band = new T.Group()
  const uniforms = {
    stoneNoise: { value: stone },
    glimmer: { value: new T.Color(tone.seam) },
    mineralColor: { value: new T.Color(tone.gem).multiplyScalar(0.65) },
    iceBody: { value: ore === 2 ? 1 : 0 },
    time: { value: 0 },
    activity: { value: 0 },
    offsetRock: { value: new T.Vector3(rng() * 16, rng() * 16, rng() * 16) },
  }
  const sweep=(uniforms.sweep={value:new T.Vector4(0,0,0,-1)}).value
  const density=(uniforms.density={value:1})
  const center=new T.Vector3()
  const cuts = (uniforms.cuts = warmSpots()).value
  const core = new T.Mesh(fragment(32, rng, tone), mineralSurface(uniforms))
  crystals(core, ore, random(seed * 797), tone)
  group.add(band, core)
  band.rotation.z = 0.279
  band.add(debris(fragment(7, rng, tone), rng, 12, 0.265, 0.87, core.material))
  band.add(debris(fragment(3, rng, tone), rng, 66, 0.123, 0.92, core.material))
  band.add(
    debris(
      fragment(1, rng, tone),
      rng,
      275,
      0.049,
      0.97,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    ),
  )
  band.add(grit(rng))
  band.add(cloud(uniforms))
  let count = 0
  group.userData.survey=(pulse,stock)=>{
    center.set(pulse.x,pulse.z,-pulse.y)
    core.worldToLocal(center)
    const radius=pulse.radius/Math.max(.001,core.matrixWorld.getMaxScaleOnAxis())
    if(Math.abs(center.length()-radius)<5){
      density.value=stock
      sweep.set(center.x,center.y,center.z,radius)
    }
  }
  group.userData.phaseGlow=(glow,shade)=>{
    uniforms.glimmer.value.copy(glow)
    uniforms.mineralColor.value.copy(shade)
  }
  group.userData.face = oreFace(core)
  group.userData.ore = ore
  group.userData.ignite = (p, strength) => {
    if (count === cuts.length) return
    cuts[count++].set(p.x, p.y, p.z, strength)
    uniforms.activity.value = 1
  }
  group.userData.animate = (seconds) => {
    core.rotation.set(0.14 + seconds * 0.012, seconds * 0.019, 0.065 * Math.sin(seconds * 0.022))
    uniforms.time.value = seconds
    uniforms.activity.value = 0
    sweep.w=-1
    while (count) cuts[--count].w = 0
    band.rotation.x = 0.06 * Math.sin(seconds * 0.037)
  }
  group.userData.animate(0)
  return group
}

// The frost line and the ark each have a circumstellar debris stream.
// Camera translation changes their parallax, including in observation mode.
// Geometry and instance matrices are built once and shared between visits.
export function debrisField(ice) {
  const rng = random(ice ? 74431 : 25891)
  const group = new T.Group(),
    tmp = new T.Object3D(),
    tint = new T.Color()
  const colors = ice
    ? [0xbfeaff, 0x98bdda, 0x819ec4, 0x395b7a]
    : [0x796b5c, 0xb3b2ad, 0x595b64, 0x55525c]
  const material = ice
    ? mineralSurface({
        stoneNoise: { value: stone },
        glimmer: { value: new T.Color(0x48bddf) },
        mineralColor: { value: new T.Color(0x7ea8bd) },
        iceBody: { value: 0.37 },
        time: { value: 0 },
        activity: { value: 0 },
        offsetRock: { value: new T.Vector3(3.44, 0.681, 2.9) },
      })
    : new T.MeshStandardMaterial({ metalness: 0.46, roughness: 0.81, flatShading: true })
  const scrap = () => {
    const g = new T.OctahedronGeometry(1, 1)
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        y = a.getY(i),
        z = a.getZ(i)
      const jitter = Math.sin(14 * x + 6 * y - 23 * z)
      a.setXYZ(
        i,
        x + 0.34 * jitter,
        Math.sign(y) * Math.sqrt(Math.abs(y)) + 0.47 * x,
        z + 0.32 * jitter,
      )
    }
    g.computeVertexNormals()
    return g
  }
  for (let k = 0; k < 3; k++) {
    const count = (ice ? [108, 690, 4220] : [75, 230, 1840])[k]
    const geo = ice
      ? fragment([8, 3, 1][k], rng, ores[2])
      : k === 1
        ? new T.CylinderGeometry(0.71, 0.37, 1.4, 6)
        : scrap()
    const batch = new T.InstancedMesh(geo, material, count)
    for (let i = 0; i < count; i++) {
      if (ice) {
        const r = 26 + (rng() + rng() - 1) * 12 + (i % 3 === 2 ? 18 : 0),
          angle = rng() * Math.PI * 2
        const x = r * Math.cos(angle),
          z = r * Math.sin(angle)
        tmp.position.set(x, -3 + x * 0.24 - z * 0.144 + (rng() + rng() - 1) * 5, z)
      } else {
        const x = (rng() + rng() - 1) * 18
        tmp.position.set(
          -9 + x,
          -0.3 + x * 0.229 + (rng() + rng() - 1) * 8,
          -7 - 0.315 * x + (rng() + rng() - 1) * 4,
        )
      }
      tmp.rotation.set(rng() * 6.28, rng() * 6.28, rng() * 6.28)
      const r = (0.25 + rng() ** 2) * (ice ? [1.07, 0.347, 0.086] : [0.24, 0.131, 0.035])[k]
      tmp.scale.set(
        r * (ice ? 1 : 1.65),
        r * (ice ? 0.96 : 0.19 + rng() * 0.5),
        r * (0.45 + rng() * 0.71),
      )
      tmp.updateMatrix()
      batch.setMatrixAt(i, tmp.matrix)
      batch.setColorAt(i, tint.set(colors[i % 4]).multiplyScalar(0.34 + rng() * 0.91))
    }
    group.add(batch)
  }
  group.userData.animate = (t) => {
    group.rotation.y = ice ? 0.0012 * t : 0.058 * Math.sin(t * 0.021)
  }
  return group
}

// Decorative debris never enters the object dictionary or an ore count.
// Keep the four sets of GPU buffers bounded while fitting the plane at
// each visit. The active rocks themselves come from the server snapshot.
export function mineralWake(kind) {
  const tone = ores[kind]
  const node = new T.Group()
  const rng = random(72401 + 13 * kind)
  const stoneMat = mineralSurface({
    stoneNoise: { value: stone },
    glimmer: { value: new T.Color(tone.seam) },
    mineralColor: { value: new T.Color(tone.gem).multiplyScalar(0.45) },
    iceBody: { value: kind === 2 ? 0.38 : 0 },
    time: { value: 0 },
    activity: { value: 0 },
    offsetRock: { value: new T.Vector3(4, 1.4, 3.2) },
  })
  // The layer consists of non-interactive shards. Fade away in the near
  // field before the player can fly inside one, even during a camera dolly.
  const fine = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.27,
    roughness: 0.89,
    flatShading: true,
  })
  for (const mat of [stoneMat, fine]) {
    const parent = mat.onBeforeCompile
    mat.customProgramCacheKey = () => (mat === stoneMat ? 'veined-shard' : 'gravel-shard')
    mat.onBeforeCompile = (shader, ...args) => {
      parent.call(mat, shader, ...args)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
       vec3 pivot = (modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
       float visibility = smoothstep(2.5,5.8,length(pivot));
       transformed *= visibility;
       #include <project_vertex>
     `,
      )
    }
  }
  const batches = []
  for (const [resolution, count, mat] of [
    [6, 170, stoneMat],
    [3, 870, stoneMat],
    [1, 4610, fine],
  ]) {
    const batch = new T.InstancedMesh(fragment(resolution, rng, tone), mat, count)
    batches.push(batch)
    node.add(batch)
  }
  const grains = 7500
  const grainGeo = new T.BufferGeometry()
  grainGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(grains * 3), 3))
  grainGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(grains * 3), 3))
  const mote = new T.Points(
    grainGeo,
    new T.PointsMaterial({
      size: 1.3,
      sizeAttenuation: false,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.71,
    }),
  )
  node.add(mote)
  // Broad, very faint dust knots along the dense portions of the stream.
  // Perspective point size, real depth testing and camera translation
  // prevent them from following the camera as screen-space sprites.
  const cloudGeo = new T.BufferGeometry()
  cloudGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(520 * 3), 3))
  cloudGeo.setAttribute('size', new T.BufferAttribute(new Float32Array(520), 1))
  const veil = new T.Points(
    cloudGeo,
    new T.ShaderMaterial({
      uniforms: {
        ink: { value: new T.Color(tone.gem).lerp(new T.Color(tone.metal), 0.55) },
        pixels: { value: 960 },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
   attribute float size;
   uniform float pixels;
   varying float depth;
   void main(){
     vec4 v = modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*v;
     depth=smoothstep(5.,17.,-v.z);
     gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/max(.5,-v.z),2.,186.);
   }`,
      fragmentShader: `
   uniform vec3 ink;
   varying float depth;
   void main(){
     vec2 p=gl_PointCoord*2.-1.;
     float d=max(0.,1.-dot(p,p));
     gl_FragColor=vec4(ink, d*d*d*.029*depth);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
    }),
  )
  node.add(veil)
  const temp = new T.Object3D(),
    shade = new T.Color()
  node.userData.align = (star, way, entities) => {
    const w = star.ways[way]
    const az = Math.atan2(w[1], w[0])
    const phase = 0.39 * w[2] + 1.12 * w[3] + kind * 1.57
    const tilt = 0.22 + 0.047 * Math.sin(phase)
    const rnd = random(1247 + star.id * 913 + way * 37)
    const center = new T.Vector3()
    const fixtures = entities
      .filter((e) => ['landmark', 'ferry', 'asteroid'].includes(e.kind))
      .map((e) => new T.Vector3(e.x, e.z || 0, -e.y))
    function scatter(scale, limit = 0) {
      for (let attempt = 0; attempt < 9; attempt++) {
        const out = rnd() < 0.49
        const theta = (rnd() - 0.5) * (out ? Math.PI * 2 : 3.9)
        const bend = Math.sin(theta * 4 + phase) + 0.63 * Math.sin(theta * 9)
        const noise = rnd() + rnd() + rnd() - 1.5
        const broad = out ? 39.5 : 22.7
        const r = broad + noise * (out ? 13.7 : 7.4) + bend * 2.04
        const z =
          tilt * r * Math.sin(theta + phase) + (rnd() + rnd() - 1) * (1.2 + scale) + 0.37 * bend
        center.set(r * Math.cos(theta + az), z, -r * Math.sin(theta + az))
        if (!limit || fixtures.every((p) => p.distanceToSquared(center) > limit * limit)) break
      }
      return center
    }
    for (const [layer, batch] of batches.entries()) {
      for (let n = 0; n < batch.count; n++) {
        const s = [0.69, 0.238, 0.069][layer] * (0.32 + 0.96 * rnd() ** 2)
        temp.position.copy(scatter(1.85, [3, 1.7, 1.2][layer]))
        temp.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28)
        temp.scale.set(s, s * (0.49 + rnd() * 0.56), s * (0.55 + rnd() * 0.9))
        temp.updateMatrix()
        batch.setMatrixAt(n, temp.matrix)
        shade.set(rnd() > 0.58 ? 0xfff5db : 0xb9d6ff).multiplyScalar(0.51 + rnd() * 1.45)
        batch.setColorAt(n, shade)
      }
      batch.instanceMatrix.needsUpdate = true
      batch.instanceColor.needsUpdate = true
      batch.computeBoundingSphere()
    }
    for (let i = 0; i < grains; i++) {
      scatter(2.3).toArray(grainGeo.attributes.position.array, i * 3)
      shade
        .set(rnd() > 0.43 ? tone.metal : tone.gem)
        .multiplyScalar(0.08 + rnd() ** 3 * 0.71)
        .toArray(grainGeo.attributes.color.array, i * 3)
    }
    for (let i = 0; i < 520; i++) {
      scatter(0.47).toArray(cloudGeo.attributes.position.array, i * 3)
      cloudGeo.attributes.size.setX(i, 1.55 + 3.7 * rnd())
    }
    for (const geo of [grainGeo, cloudGeo]) {
      for (const attr of Object.values(geo.attributes)) attr.needsUpdate = true
      geo.computeBoundingSphere()
    }
  }
  node.userData.animate = (t, saver, h) => {
    mote.visible = veil.visible = batches[2].visible = !saver
    veil.material.uniforms.pixels.value = h * 0.5
  }
  return node
}
