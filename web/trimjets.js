import * as T from 'three'
import { sockets } from './sockets.js'

// The model points along local +X. Server (x,y,z) is rendered as
// (x,z,-y). Propellant exits on the side opposite the requested *force*.
// A drifting hull can be moving very fast with all the jets off.
export function bodyDemand(out, worldRotation, order, level, inv = new T.Quaternion()) {
  if (!order || level <= 0) return out.set(level, 0, 0)
  out.set(order[0], order[2], -order[1])
  if (!out.lengthSq()) return out.set(0, 0, 0)
  return out.setLength(level).applyQuaternion(inv.copy(worldRotation).invert())
}

const colors = [0x26323d, 0x879199, 0x39454d, 0xbd9160, 0x283846, 0x0a1420].map((c) => new T.Color(c))
function arrayGeometry(attrs, index) {
  const g = new T.BufferGeometry()
  for (const [name, [dim, values]] of Object.entries(attrs))
    g.setAttribute(name, new T.Float32BufferAttribute(values, dim))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}
const profiles = new Map()
function mountings(id) {
  if (profiles.has(id)) return profiles.get(id)
  const p = [],
    rgb = [],
    faces = [],
    anchors = [],
    directions = [],
    uv = [],
    parts = [],
    indices = []
  const basis = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)]
  const segments = 20
  function ring(origin, axis, u, v, r, w, a) {
    const point = origin.clone().addScaledVector(axis, w)
    return point.addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a))
  }
  // Revolve a bevelled brass and ceramic throat on each surveyed
  // surface. End the skirt below the plating to close any small relief.
  const bands = [
    [1, -0.48],
    [1, 0.18],
    [0.86, 0.33],
    [0.76, 0.33],
    [0.69, 0.27],
    [0.62, 0.12],
    [0.001, 0.12],
  ]
  for (const [i, [x, y, z, face, r]] of sockets[id].entries()) {
    const origin = new T.Vector3(x, y, z)
    const k = Math.abs(face) - 1,
      axis = basis[k].clone().multiplyScalar(Math.sign(face))
    const u = basis[(k + 1) % 3],
      v = new T.Vector3().crossVectors(axis, u)
    for (let j = 0; j < bands.length - 1; j++) {
      const [r0, h0] = bands[j],
        [r1, h1] = bands[j + 1]
      for (let a = 0; a < segments; a++) {
        const off = p.length / 3
        for (const [s, width, along] of [
          [a, r0, h0],
          [a + 1, r0, h0],
          [a + 1, r1, h1],
          [a, r1, h1],
        ]) {
          const t = (s * 2 * Math.PI) / segments
          p.push(...ring(origin, axis, u, v, r * width, r * along, t).toArray())
          rgb.push(...colors[j === 2 && a % 5 === 0 ? 3 : j].toArray())
        }
        faces.push(off, off + 1, off + 2, off, off + 2, off + 3)
      }
    }
    // Both the glow and exhaust start at the same physical outlet. One
    // draw holds all ten jets including the two forward braking ports.
    for (const halo of [0, 1]) {
      const off = anchors.length / 3
      for (const [s, t] of [
        [0, -1],
        [1, -1],
        [1, 1],
        [0, 1],
      ]) {
        anchors.push(x, y, z)
        directions.push(axis.x, axis.y, axis.z)
        uv.push(halo ? 2 * s - 1 : s, t)
        parts.push(r, halo, i * 0.813)
      }
      indices.push(off, off + 1, off + 2, off, off + 2, off + 3)
    }
  }
  const metal = arrayGeometry({ position: [3, p], color: [3, rgb] }, faces)
  metal.computeVertexNormals()
  const jets = arrayGeometry(
    { position: [3, anchors], exhaust: [3, directions], uv: [2, uv], portInfo: [3, parts] },
    indices,
  )
  profiles.set(id, { metal, jets })
  return profiles.get(id)
}

function plasma(force, time, boost) {
  return new T.ShaderMaterial({
    uniforms: { force, beat: time, boost },
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
     uniform vec3 force;
     uniform float beat, boost;
     attribute vec3 exhaust, portInfo;
     varying vec2 q;
     varying vec4 signal;
     varying float variation;
     void main(){
      float demand=max(0.,-dot(force,exhaust));
      float power=pow(demand,.64)*smoothstep(.016,.070,demand);
      if(power<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec4 source=modelViewMatrix*vec4(position,1.);
      vec3 axis=mat3(modelViewMatrix)*exhaust;
      float r=portInfo.x*length(axis);
      axis=normalize(axis);
      vec3 eye=normalize(-source.xyz);
      float facing=dot(axis,eye);
      float core=portInfo.y;
      variation=portInfo.z+beat;
      float flame=.98+.045*sin(variation*1.71)+.017*cos(variation*3.5);
      float extent=power*(12.6+boost*6.)*flame;
      source.xyz+=axis*r*.27;
      if(core>.5){
        source.xyz+=r*(vec3(uv,0.)*2.65+eye*.13);
      }else{
        vec3 edge=cross(axis,eye);
        edge/=max(.001,length(edge));
        source.xyz+=r*(axis*(uv.x*(1.2+extent))+edge*(uv.y*(.92+.74*uv.x)));
      }
      q=uv;
      signal=vec4(power,core,facing,flame);
      gl_Position=projectionMatrix*source;
     }
   `,
    fragmentShader: `
     uniform float boost;
     varying vec2 q;
     varying vec4 signal;
     varying float variation;
     void main(){
       float v=signal.x;
       vec3 gas=mix(vec3(.088,.42,.94),vec3(.22,.91,1.),boost*.8);
       float center,mist;
       if(signal.y>.5){
         float rr=dot(q,q);
         float lens=smoothstep(-.15,.53,signal.z);
         center=exp(-rr*61.)*(.85+2.2*lens);
         mist=exp(-rr*5.)*(.27+.6*lens)+.34*exp(-abs(q.y)*37.-rr*1.9);
       }else{
         float t=q.x;
         float shock=.82+.18*cos(34.*t-variation*.52);
         float width=.62-.35*t+.042*cos(t*46.-variation);
         float r=q.y/width;
         float softer=1.-smoothstep(.88,.995,abs(signal.z));
         float end=(1.-smoothstep(.36,1.,t))*softer;
         center=exp(-r*r*6.-5.8*t)*shock*end*2.3;
         mist=exp(-r*r*1.7-2.4*t)*end*(.84+.35*shock);
       }
       vec3 c=(gas*mist+vec3(.66,.94,1.)*center)*signal.w*v;
       gl_FragColor=vec4(c,1.);
     }
   `,
  })
}

export function trimJets(parent, attitude = parent, scale = 1, prepare) {
  const force = { value: new T.Vector3() },
    beat = { value: 0 },
    boost = { value: 0 }
  const next = new T.Vector3(),
    inv = new T.Quaternion()
  const brass = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.57, roughness: 0.38 })
  const flare = plasma(force, beat, boost)
  flare.forceSinglePass = true
  const base = new T.Mesh(new T.BufferGeometry(), brass)
  const plume = new T.Mesh(new T.BufferGeometry(), flare)
  base.name = 'Attitude jets'
  plume.frustumCulled = false
  base.visible = plume.visible = false
  base.scale.setScalar(scale)
  plume.scale.setScalar(scale)
  parent.add(base, plume)
  let last = -1
  function mount(id) {
    if (id !== last) {
      const g = mountings(id)
      base.geometry = g.metal
      plume.geometry = g.jets
      last = id
      force.value.set(0, 0, 0)
    }
  }
  function prime(id) {
    if (!prepare || id < 0) return
    mount(id)
    prepare(plume)
    prepare = null
    return base
  }
  function step(id, command, load, time, dt, pulse, active = true, reduced = false) {
    mount(id)
    base.visible = active
    bodyDemand(next, attitude.quaternion, command, load, inv)
    if (!active) force.value.set(0, 0, 0)
    else force.value.lerp(next, 1 - Math.exp(-dt * (command ? 17 : 23)))
    beat.value = reduced ? 0 : time * 13
    boost.value = pulse ? 1 : 0
    const { x, y, z } = force.value
    plume.visible = active && Math.max(-x, Math.abs(y), Math.abs(z)) > 0.016
    // A straight burn often precedes the first hard turn. The jet mesh
    // already belongs to this hull and can compile without showing a flame.
    if (prepare && active && load > 0) {
      if (!plume.visible) prepare(plume)
      prepare = null
    }
    return command ? Math.max(0, x) : load
  }
  function dispose() {
    parent.remove(base, plume)
    brass.dispose()
    flare.dispose()
    // Vertex geometry belongs to the shared class profile.
  }
  return { step, prime, dispose }
}
