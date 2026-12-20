import { northY } from './gridnorth.js'
import * as T from 'three'
import { vesselID } from './vessels.js'

// Shells travel with the rendered ships. The expanding fluid front stays
// at the shared 10 m contact cell, perpendicular to the recorded normal.
const sphere = new T.SphereGeometry(1, 56, 36)
const sheet = new T.PlaneGeometry(2, 2)
const axis = new T.Vector3()
const along = new T.Vector3(0, 0, 1)
const common = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
  forceSinglePass: true,
}
function compression() {
  const material = new T.ShaderMaterial({
    ...common,
    uniforms: {
      dir: { value: new T.Vector3(0, 0, 1) },
      clock: { value: 0 },
      force: { value: 1 },
    },
    vertexShader: `
      varying vec3 p;
      varying float edge;
      void main(){
        p=position;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        edge=1.-abs(dot(normalize(-eye.xyz),normalize(normalMatrix*normal)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec3 p;
      varying float edge;
      uniform vec3 dir;
      uniform float clock,force;
      float pattern(vec2 v){
        const vec2 cell=vec2(1.,1.73205);
        vec2 a=mod(v,cell)-.5*cell;
        vec2 b=mod(v+.5*cell,cell)-.5*cell;
        vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
        float s=max(dot(q,vec2(.5,.866025)),q.x);
        return smoothstep(.433,.49,s);
      }
      void main(){
        vec3 d=normalize(p);
        float t=clock;
        vec3 polar=abs(dir.y)>.95?vec3(1,0,0):vec3(0,1,0);
        vec3 tx=normalize(cross(polar,dir));
        vec2 xy=vec2(dot(tx,d),dot(cross(dir,tx),d));
        float r=length(d-dir);
        float x=r-1.91*pow(t,.68);
        float seam=pattern(xy*9.5);
        float line=exp(-abs(x)*57.);
        float shoulder=exp(-abs(x+.13)*15.);
        float trail=exp(-abs(x+.36)*7.);
        float core=exp(-r*4.-t*10.);
        float rim=pow(max(edge,0.),3.);
        float cell=seam*(.15+.85*smoothstep(.12,.58,1.-r*.55));
        vec3 color=vec3(.12,.55,.9)*(.072*trail+(.17+.34*cell)*shoulder+.28*rim*trail)
             + vec3(.72,1.,.96)*line*(.5+.26*rim)
             + vec3(1.,.74,.38)*(1.5*core+.36*exp(-abs(x+.055)*42.));
        float a=force*smoothstep(0.,.04,t)*(1.-smoothstep(.19,1.,t));
        gl_FragColor=vec4(color*a,1.);
      }`,
  })
  return new T.Mesh(sphere, material)
}

function halo() {
  return new T.Mesh(
    sheet,
    new T.ShaderMaterial({
      ...common,
      side: T.DoubleSide,
      uniforms: { clock: { value: 0 }, force: { value: 1 } },
      vertexShader: `varying vec2 v; void main(){
      v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 v;
    uniform float clock,force;
    void main(){
      float a=atan(v.y,v.x+.00001);
      float r=length(v)+.012*sin(a*7.+clock*5.)+.004*cos(36.*a);
      float k=.55+.32*sin(a*5.+1.)+.13*sin(a*22.);
      float wave=exp(-abs(r-.77)*98.)+.32*exp(-abs(r-.70)*43.);
      float fog=exp(-abs(r-.72)*8.);
      vec3 x=vec3(.21,.72,.97)*(.23*fog+.9*wave)+vec3(.97,.66,.27)*.37*exp(-abs(r-.83)*72.);
      gl_FragColor=vec4(x*force*k*(1.-smoothstep(.05,.8,clock)),1.);
    }`,
    }),
  )
}
export function keelGlow(scene, canvas) {
  const shells = [],
    ripples = []
  function show(pool, idx, build, t, level) {
    let node = pool[idx]
    if (!node) {
      node = pool[idx] = build()
      node.renderOrder = 10
      scene.add(node)
    }
    node.visible = true
    node.frustumCulled = true
    const u = node.material.uniforms
    u.clock.value = t
    u.force.value = level
    return node
  }
  return function draw(s, t, actors, ship, muted) {
    let fronts = 0,
      count = 0
    for (const x of shells) x.visible = false
    for (const x of ripples) x.visible = false
    // Submit one fully clipped draw per material with the first flight
    // frame. Some drivers defer pipeline creation until a real draw on
    // the multisampled flight target, even after a program has linked.
    if (!muted && s.keelRadii && !shells.length && !s.keelEffects?.length) {
      for (const node of [show(shells, 0, compression, 0, 0), show(ripples, 0, halo, 0, 0)]) {
        node.position.set(0, -65536, 0)
        node.frustumCulled = false
      }
    }
    if (!muted && s.keelEffects?.length && s.keelRadii) {
      // Reserve the first draw calls for the viewer's own contacts.
      for (const local of [true, false])
        for (const e of s.keelEffects) {
          if (local !== e.local || fronts >= 10) continue
          const age = (t - e.start - (e.delay ?? 0.09)) / 0.96
          if (age < 0 || age >= 1) continue
          const [x, y, z] = e.axis
          axis.set(x, z, -y).normalize()
          const strength = 0.37 + 0.074 * e.power
          let width = 0
          for (const id of [e.a, e.b]) {
            const obj = id === s.id ? ship : actors.get(id)?.obj
            if (!obj?.visible) continue
            const body = s.entities.find((row) => row.id === id)
            const radius = s.keelRadii[vesselID(body)] * 1e-6
            if (!radius) continue
            const node = show(shells, count++, compression, age, strength)
            node.position.copy(obj.position)
            node.scale.setScalar(radius)
            node.material.uniforms.dir.value.copy(axis).multiplyScalar(id === e.a ? -1 : 1)
            width += radius
          }
          if (!width) continue
          const ring = show(ripples, fronts++, halo, age, strength)
          ring.position.set(0.01 * e.point[0], 0.01 * e.point[2], -0.01 * e.point[1])
          ring.scale.setScalar((0.05 + 1.73 * Math.sqrt(age)) * width)
          ring.quaternion.setFromUnitVectors(along, axis)
        }
    }
    if (count) {
      if (canvas.dataset.keelShells !== String(count)) canvas.dataset.keelShells = String(count)
    } else if (canvas.dataset.keelShells) delete canvas.dataset.keelShells
  }
}

export function keelOnGrid(ctx, s, t, cx, cy, k) {
  if (!s.keelEffects?.length || s.saver) return
  ctx.save()
  for (const e of s.keelEffects) {
    const age = t - e.start - (e.delay ?? 0.09)
    if (age < 0 || age > 1) continue
    const x = cx + e.point[0] * 0.01 * k,
      y = northY(cy, e.point[1] * 0.01, k)
    const a = Math.atan2(-e.axis[1], e.axis[0])
    ctx.strokeStyle = '#8de3ff'
    ctx.lineWidth = 1.45
    ctx.globalAlpha = 0.9 * (1 - age)
    const r = 7 + Math.sqrt(age) * 24
    for (const u of [a, a + Math.PI]) {
      ctx.beginPath()
      ctx.arc(x, y, r, u - 0.63, u + 0.63)
      ctx.stroke()
    }
    ctx.fillStyle = '#ffdc88'
    ctx.fillRect(x - 2, y - 2, 4, 4)
  }
  ctx.restore()
}
