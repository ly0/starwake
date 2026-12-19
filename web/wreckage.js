import * as T from 'three'
import { hull } from './hulls.js'
import { shipModel } from './shipkeys.js'
import { generator, fractures, ribs, section, sheared, splitShell, freeShell } from './wreckparts.js'

export const playerWreck = (e) => e?.kind === 'wreck' && !!(e.livery & 64)
const { clamp } = T.MathUtils
const V = (x, y, z) => new T.Vector3(x, y, z)
const billboard = new T.PlaneGeometry(2, 2)
function glow() {
  const m = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    // Add light without stamping a rectangular alpha mask into
    // transparent report canvases.
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    uniforms: { flux: { value: 1 } },
    vertexShader: `varying vec2 xy;
    void main(){
      xy=position.xy;
      vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);
      float r=length(modelViewMatrix[0].xyz);
      v.xy+=xy*r;
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader: `varying vec2 xy;uniform float flux;
    void main(){
      float r=length(xy);
      float tail=1.-smoothstep(.11,1.,r);
      float energy=.23*tail*tail+.54*exp(-r*7.);
      float line=.14*exp(-abs(xy.y)*81.)*tail;
      gl_FragColor=vec4(vec3(1.,.15,.013)*(energy+line)*flux,.58*(1.-smoothstep(.72,1.,r)));
      #include <colorspace_fragment>
    }`,
  })
  const g = new T.Mesh(billboard, m)
  g.renderOrder = 2
  return g
}

// A short-lived high-velocity plasma front. It is centred on each of the
// two cut planes, not on the player's id (which now identifies the pod).
function front(random) {
  const mesh = new T.Mesh(
    new T.IcosahedronGeometry(1, 3),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { phase: { value: 0 }, seed: { value: random() * 64 } },
      vertexShader: `
      uniform float phase,seed;
      varying vec3 p;varying float rim;
      void main(){
        p=position;
        float pulse=dot(sin((position*4.+seed)*3.),vec3(.21,.24,.11));
        vec4 v=modelViewMatrix*vec4(position*(1.+pulse*.18),1.);
        rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-v.xyz)));
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `
      uniform float phase,seed;
      varying vec3 p;varying float rim;
      float hash(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yxz+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float grain(vec3 p){
        vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        vec3 s=vec3(1.,0.,0.);
        return mix(mix(mix(hash(i),hash(i+s.xyy),f.x),mix(hash(i+s.yxy),hash(i+s.xxy),f.x),f.y),
                   mix(mix(hash(i+s.yyx),hash(i+s.xyx),f.x),mix(hash(i+s.yxx),hash(i+s.xxx),f.x),f.y),f.z);
      }
      void main(){
        vec3 q=p*4.5+vec3(phase*.62,-phase,seed);
        float g=grain(q)*.58+grain(q*2.57)*.27+grain(q*6.14)*.15;
        float lace=smoothstep(.2,.9,g-.32*phase);
        float energy=pow(lace+.08,2.)+pow(max(rim,0.),3.)*.17;
        vec3 color=mix(vec3(1.,.119,.014),vec3(1.8,1.24,.46),smoothstep(.17,.85,g-phase));
        gl_FragColor=vec4(color*energy*3.1,(1.-phase)*(1.-phase));
        #include <colorspace_fragment>
      }`,
    }),
  )
  mesh.material.forceSinglePass = true
  return mesh
}

// Detached armour flakes. Their long axes start aligned with the vessel
// and turn independently as they separate in three dimensions.
function peel(random, capital, planes) {
  const n = capital ? 254 : 114
  const shape = new T.BufferGeometry()
  shape.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, -0.11, -0.52, -0.42, 0.06, 0.6, 0.71, -0.08, 0.23, 1, 0.17, -0.38, 0, 0.13, -0.02],
      3,
    ),
  )
  shape.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4])
  shape.computeVertexNormals()
  const metal = new T.MeshStandardMaterial({ roughness: 0.52, metalness: 0.38, side: T.DoubleSide })
  const mesh = new T.InstancedMesh(shape, metal, n),
    row = new T.Object3D(),
    data = []
  const spin = () => random() - 0.5
  for (let i = 0; i < n; i++) {
    const q = random(),
      r = 0.024 + 0.119 * q ** 4
    const point = V(planes[i % 2][0] + spin() * 0.8, spin() * 0.52, spin() * 0.82)
    const axis = V(spin(), spin(), spin()).normalize()
    const velocity = V(spin() * 0.7, spin(), spin())
      .normalize()
      .multiplyScalar(0.72 + random() ** 1.38 * 2.27)
    data.push({ axis, point, velocity, size: V(r, r, r * (0.19 + random() * 0.66)), speed: spin() * 3 })
    mesh.setColorAt(i, new T.Color(i % 5 === 0 ? 0xff8723 : i % 3 === 1 ? 0x999080 : 0x6b8799))
  }
  mesh.boundingSphere = new T.Sphere(V(), 6.6)
  let last = -1
  function advance(age, low) {
    const tick = low ? 161 : Math.min(160, Math.floor(age * 16))
    if (last === tick) return
    last = tick
    const t = low ? 10 : Math.min(10, age)
    for (const [i, g] of data.entries()) {
      row.position.copy(g.point).addScaledVector(g.velocity, 0.13 + 1.08 * (1 - Math.exp(-0.42 * t)))
      row.scale.copy(g.size)
      row.quaternion.setFromAxisAngle(g.axis, i * 0.71 + g.speed * (t / (1 + t * 0.21)))
      row.updateMatrix()
      mesh.setMatrixAt(i, row.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, advance }
}

export function wreckage(e, metres) {
  const key = shipModel(e.class || 0),
    source = hull(key, true),
    s = source.userData
  const root = new T.Group(),
    random = generator(e.id + '-' + key),
    u = root.userData
  const planes = fractures(random)
  const heat = { value: 1 },
    time = { value: 0 }
  const pieces = [new T.Group(), new T.Group(), new T.Group()]
  const facing = random() < 0.5 ? -1 : 1
  const spin = random() * 0.44 + 0.68
  const sectionMeshes = [],
    torn = [],
    frontages = [],
    coronas = []
  const flakes = peel(random, metres >= 2000, planes)
  const blasts = [front(random), front(random)]
  for (const [i, blast] of blasts.entries()) blast.position.x = planes[i][0]
  root.add(...pieces, flakes.mesh, ...blasts)
  u.cuts = planes
  let dead = false,
    loaded = null,
    lastFine = false,
    low = false,
    start,
    firstAge = Math.max(0, 7200 - (e.ttl || 1))
  const life = metres >= 2000 ? 1.82 : metres >= 500 ? 1.27 : 1.04
  const loose = (obj) => {
    obj.removeFromParent()
    obj.material.dispose()
  }
  function dropShells() {
    for (const m of torn) {
      loose(m)
      freeShell(m.geometry)
    }
    torn.length = 0
  }
  function change() {
    if (dead) return false
    const model = source.children[0]
    if (!model || loaded === model) return !!loaded
    const shells = model.children.filter(
      ({ geometry: g, material: m }) => g?.attributes.normal && !m?.isShaderMaterial,
    )
    if (!shells.length) return false
    dropShells()
    for (const mesh of shells) {
      const groups = splitShell(mesh, planes)
      for (let i = 0; i < 3; i++) {
        if (!groups[i]) continue
        const m = sheared(mesh.material, i - 1, mesh.scale.x, heat, time, planes)
        const o = new T.Mesh(groups[i], m)
        o.scale.copy(mesh.scale)
        pieces[i].add(o)
        torn.push(o)
      }
    }
    if (!loaded) {
      // The lower detail surface is sufficient for measuring the ribs.
      // It also keeps the same skeleton across a detail transition.
      for (const [i, plane] of planes.entries()) {
        const cross = section(shells, plane)
        blasts[i].position.copy(cross.center)
        for (let side = 0; side < 2; side++) {
          const pair = ribs(cross, side ? -1 : 1, random),
            halo = glow()
          halo.position.copy(cross.center)
          halo.scale.setScalar(clamp(cross.width * 1.43, 0.49, 1.92))
          pieces[i + side].add(...pair, halo)
          coronas.push(halo)
          sectionMeshes.push(...pair)
          frontages.push(pair[1])
        }
      }
    }
    loaded = model
    u.mesh = key
    u.fine = !!s.detailed?.()
    u.vertices = shells.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
    return true
  }
  u.detail = s.detail.then((ok) => !!ok && change())
  u.inspect = async () => {
    if (dead) return false
    await u.detail
    const ok = await s.inspect()
    return !!ok && change()
  }
  u.read = (item, quiet, follow) => {
    low = quiet
    const detail = follow || (!quiet && item.distance != null && item.distance < 0.002 * metres)
    if (detail !== lastFine) {
      lastFine = detail
      if (detail) u.inspect()
      else {
        s.standOff()
        change()
      }
    }
    const age = Math.max(0, 7200 - (item.ttl || 1))
    if (start == null || age > firstAge + 2) firstAge = age
  }
  u.animate = (t) => {
    if (dead) return
    if (start == null) start = t - firstAge
    const age = Math.max(firstAge, t - start, 0)
    const elapsed = low ? 18 : age / life
    const spread = low ? 1 : 0.025 + 0.975 * (1 - Math.exp(-0.87 * elapsed))
    const drift = low ? 0 : 0.023 * Math.sin(t * 0.058 + spin)
    time.value = low ? 0 : t % 800
    heat.value = (0.36 + 0.75 * Math.exp(-age / 203)) * (low ? 0.8 : 1)
    pieces[0].position.set(-0.48 * spread, -0.39 * spread, facing * 0.29 * spread)
    pieces[1].position.set(-0.03, 0.11 * spread, -0.23 * facing * spread)
    pieces[2].position.set(0.54 * spread, 0.23 * spread, -0.22 * facing * spread)
    pieces[0].rotation.set(spread * spin * 0.34 + drift, -0.096 * spread * facing, 0.075 * spread)
    pieces[1].rotation.set(-0.21 * spread + drift, 0.041 * facing * spread, -0.057 * spread)
    pieces[2].rotation.set(-spread * spin * 0.26, facing * 0.139 * spread + drift, 0.091 * spread)
    root.rotation.x = 0.17 + drift * 1.7
    flakes.advance(elapsed, low)
    for (const [i, blast] of blasts.entries()) {
      const phase = (elapsed - i * 0.152) / 1.73
      blast.visible = phase >= 0 && phase < 1 && !low
      if (blast.visible) {
        blast.material.uniforms.phase.value = phase
        blast.scale.setScalar(0.13 + 2.43 * Math.pow(phase, 0.66))
      }
    }
    for (let i = 0; i < frontages.length; i++) {
      const flicker = low ? 0.7 : 0.84 + 0.123 * Math.cos(9.25 * t + i) + 0.092 * Math.sin(3.37 * t + i * 2)
      frontages[i].material.color.setScalar((1.76 + 1.9 * flicker) * heat.value)
      coronas[i].material.uniforms.flux.value = heat.value * flicker * 0.48
    }
  }
  u.release = () => {
    if (dead) return
    dead = true
    dropShells()
    for (const m of coronas) loose(m)
    for (const m of [...sectionMeshes, flakes.mesh, ...blasts]) {
      loose(m)
      m.geometry.dispose()
    }
    flakes.mesh.dispose()
    s.release()
    root.clear()
  }
  root.scale.setScalar(0.1)
  return root
}
