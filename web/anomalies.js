import * as T from 'three'
import { fracture } from './fracture.js'
import { createVessel } from './traffic.js'

const tau = 2 * Math.PI
const rigging = new T.BoxGeometry(1, 1, 1)
const hullPaint = new T.MeshStandardMaterial({ metalness: 0.55, roughness: 0.44 })
const lights = new T.MeshBasicMaterial({ toneMapped: false })
const bright = new T.Color()
const assets = new Map()
function pack(meshes) {
  const sets = [[], []]
  for (const component of meshes) sets[+!!component.lit].push(component)
  const o = new T.Group()
  const dummy = new T.Object3D()
  for (const [j, parts] of sets.entries()) {
    if (!parts.length) continue
    const f = new T.InstancedMesh(rigging, j ? lights : hullPaint, parts.length)
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      dummy.position.fromArray(part.p)
      dummy.scale.fromArray(part.s)
      dummy.rotation.fromArray(part.r || [0, 0, 0])
      dummy.updateMatrix()
      f.setMatrixAt(i, dummy.matrix)
      f.setColorAt(i, bright.setHex(part.color))
    }
    f.computeBoundingSphere()
    o.add(f)
  }
  return o
}

function make(kind) {
  const parts = []
  const block = (color, p, s, r, lit = false) => parts.push({ color, p, s, r, lit })
  const band = (radius, n, w, h, z, tint, gap = 0.9) => {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n
      const p = [Math.cos(a) * radius, Math.sin(a) * radius, z]
      block(i % 7 === 0 ? 0xb77543 : tint, p, [w, (tau * radius * gap) / n, h], [0, 0, a])
      block(
        i % 3 ? 0x8dfaff : 0xffb462,
        [p[0], p[1], z + h * 0.51],
        [w * 0.24, (tau * radius * 0.17) / n, 0.014],
        [0, 0, a],
        true,
      )
    }
  }
  const o = new T.Group()
  if (kind === 'echo' || kind === 'relay') {
    const tower = kind === 'relay'
    const color = tower ? 0xfaad48 : 0x24f2ec
    band(tower ? 0.73 : 0.469, 56, 0.081, 0.067, 0, 0xc2cdd3)
    band(tower ? 0.652 : 0.554, 40, 0.034, 0.069, 0, 0x66788a, 0.77)
    for (const side of [-1, 1]) {
      block(0x69788b, [0, 0.34 * side, 0], [0.15, 0.89, 0.15])
      block(0x222f44, [0, 0.35 * side, 0], [0.32, 0.45, 0.33])
      block(0xdf993a, [0, 0.588 * side, 0], [0.24, 0.124, 0.24])
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8
        block(
          i % 3 === 0 ? 0xc6984a : 0x657183,
          [0.19 * Math.cos(a), 0.32 * side, 0.19 * Math.sin(a)],
          [0.044, 0.298, 0.088],
          [0, -a, 0],
        )
        block(
          color,
          [0.16 * Math.cos(a), 0.29 * side, 0.16 * Math.sin(a)],
          [0.108, 0.013, 0.116],
          [0, -a, 0],
          true,
        )
      }
      for (let i = 0; i < 12; i++) {
        block(0x46536a, [0.54 * side, 0.055 * (i - 5.5), 0], [0.46, 0.044, 0.035], [0, 0.33 * side, 0])
        block(color, [0.765 * side, 0.055 * (i - 5.5), -0.071], [0.009, 0.02, 0.012], null, true)
      }
      block(0x828488, [0.42 * side, 0, 0], [0.751, 0.032, 0.044])
      block(color, [0, 0.898 * side, 0], [0.036, 0.226, 0.04], null, true)
      if (tower) block(0xb6afa5, [0.32 * side, 0, 0], [0.072, 1.25, 0.071])
    }
    block(color, [0, 0, 0], [0.175, 0.37, 0.175], null, true)
  } else {
    // Torn-apart ribs and two ruptured propellant chambers.
    for (let j = 0; j < 74; j++) {
      const a = j * 47.33,
        b = j * 7.059,
        r = (j % 16) * 0.027
      block(
        j % 6 ? 0x5b5757 : 0xabbac1,
        [0.57 * Math.sin(a) + r, 0.8 * r * Math.cos(a), r * Math.cos(b)],
        [0.133 + 0.073 * Math.cos(b), 0.073, 0.135 + 0.05 * Math.sin(b)],
        [b, a, a * 0.3],
      )
      if (j % 8 === 0)
        block(
          0xff7734,
          [Math.sin(a) * 0.61, r * 0.86 * Math.cos(a), r * Math.cos(b)],
          [0.044, 0.033, 0.048],
          null,
          true,
        )
    }
    const fragment = createVessel('pirate')
    fragment.rotation.z = 0.62
    fragment.scale.setScalar(0.85)
    o.add(fragment)
  }
  o.add(pack(parts))
  return o
}
export function anomaly(kind) {
  if (kind === 'breach') return fracture()
  if (!assets.has(kind)) assets.set(kind, make(kind))
  const g = assets.get(kind).clone()
  g.userData.animate = (t) => {
    if (kind === 'wreck') {
      g.rotation.z = t * 0.21
      g.rotation.x = t * 0.112
    } else g.rotation.y = t * 0.32
  }
  g.userData.release = () => {
    g.traverse((p) => {
      if (p.isInstancedMesh) p.dispose()
    })
  }
  return g
}

// Damage uses the full sphere. Mark the intersection with the pilot's
// current altitude separately. The countdown never shrinks either radius.
export function warning(prepare) {
  const root = new T.Group()
  const uniforms = { life: { value: 1 }, clock: { value: 0 }, level: { value: 0 } }
  const field = (geom, code) => {
    const mesh = new T.Mesh(
      geom,
      new T.ShaderMaterial({
        uniforms,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        forceSinglePass: true,
        blending: T.AdditiveBlending,
        vertexShader: `
      varying vec3 p;
      varying vec3 eye;
      void main() {
        p=position;
        vec3 world=(modelMatrix*vec4(position,1.)).xyz;
        eye=cameraPosition-world;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
        fragmentShader:
          `
      uniform float life,clock,level;
      varying vec3 p;
      varying vec3 eye;
      float band(float x, float width){
        return 1.-smoothstep(width,width+max(.0001,fwidth(x)),abs(x));
      }
      float line(float x, float count, float w) {
        float y=x*count;
        float aa=fwidth(y);
        return (1.-smoothstep(w,w+max(.0001,aa),abs(fract(y+.5)-.5)))*(1.-smoothstep(.18,.46,aa));
      }
      ` + code,
      }),
    )
    root.add(mesh)
    return mesh
  }
  field(
    new T.SphereGeometry(1, 96, 48),
    `
    void main(){
      vec3 d=normalize(p);
      float lon=atan(d.x,d.z)*.159154943+.5;
      float y=asin(clamp(d.y,-1.,1.))*.318309886;
      float glaze=pow(clamp(1.-abs(dot(d,normalize(eye))),0.,1.),4.);
      float gold=band(d.y-level,.0024);
      float split=1.-smoothstep(.43,.495,abs(y));
      float wires=line(lon,24.,.010)*.31 + line(y,14.,.011)*.58;
      float nodes=line(lon,24.,.041)*line(y,14.,.031);
      float arcs=band(abs(y)-.17,.004)*(.15+line(lon-clock*.008,96.,.16));
      float flow=pow(max(0.,.5+.5*cos(18.*y+clock*2.2)),10.);
      float surface=split*(.28*wires+.55*nodes+.39*arcs+.025*flow);
      float f=gold*.73+glaze*.30+surface+.012;
      float front=gl_FrontFacing?1.:.76;
      vec3 rgb=mix(vec3(1.,.10,.018),vec3(1.,.42,.08),gold+.22*glaze);
      gl_FragColor=vec4(rgb,min(.91,f*front*(1.18-.23*life)));
    }`,
  )
  const section = field(
    new T.PlaneGeometry(2, 2),
    `
    void main() {
      float r=length(p.xy);
      if(r>1.)discard;
      float a=atan(p.x,p.y)*.159154943+.5;
      float rem=step(a,life);
      float ticks=line(a,120.,.095)*smoothstep(.937,.944,r);
      float major=line(a,24.,.03)*smoothstep(.875,.88,r);
      float rim=band(r-.989,.005)+exp(-42.*(1.-r))*.28;
      float dial=band(r-.917,.010)*(.1+.45*rem);
      float f=rim*.7+ticks*.39+major*.68+dial+smoothstep(.45,1.,r)*.045;
      gl_FragColor=vec4(1.,.20+.18*rem,.047,min(.91,f));
    }`,
  )
  section.rotation.x = -Math.PI * 0.5
  root.visible = false
  // Some drivers build the antialiased pipeline only on the first draw.
  // Clip the two materials on separate scan frames, outside the camera.
  let prepared = 0
  let pending = false
  root.userData.update = (r, me, t, quiet, scan = false) => {
    root.visible = !!r?.pulse && !!me && r.radius > 0
    if (!root.visible) {
      if (scan && prepare) {
        const compiling = prepare(root)
        prepare = null
        if (compiling) {
          pending = true
          const ready = () => {
            pending = false
          }
          compiling.then(ready, ready)
        }
      }
      // Only the offscreen warmup may wait. A live warning always wins.
      if (scan && !pending && prepared < root.children.length) {
        root.position.set(0, -65536, 0)
        root.visible = true
        for (const [i, mesh] of root.children.entries()) {
          mesh.visible = i === prepared
          mesh.frustumCulled = false
        }
        prepared++
      }
      return
    }
    if (prepared <= root.children.length) {
      prepared = root.children.length + 1
      for (const mesh of root.children) mesh.visible = mesh.frustumCulled = true
    }
    root.position.set(r.x, r.z || 0, -r.y)
    root.scale.setScalar(r.radius)
    const level = ((me.z || 0) - (r.z || 0)) / r.radius
    uniforms.level.value = level
    uniforms.life.value = r.pulse / 21
    uniforms.clock.value = quiet ? 0 : t
    section.visible = Math.abs(level) < 1
    if (section.visible) {
      section.position.y = level
      section.scale.setScalar(Math.sqrt(1 - level * level))
    }
  }
  return root
}
