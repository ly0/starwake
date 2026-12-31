import * as T from 'three'
import { X, Z, turn, tau, machine, workshop, finish as m } from './foundry.js'
import { rackRound } from '../missilestream.js'
import { surfaceOf } from '../hardpoints.js'
import { V, smooth } from './course.js'

// Every exit is specified in the same frame as the metal which surrounds
// it. +Z runs down a tube, +X is the keel of the ship.
const barrel = 1.54
const turrets = new Map()
function casting(key, draw) {
  if (!turrets.has(key)) {
    const w = workshop()
    w.section(key, V(), Infinity)
    draw(w.frame(V()))
    turrets.set(key, machine(w))
  }
  return turrets.get(key)
}
function projector(f) {
  f.tank(0, 0, 0.057, 1.552, 1.552, 0.657, m.iron)
  f.lip(0, 0, 0.253, 1.63, 1.63, 0.312, m.nickel)
  f.tank(0, 0, 0.613, 1.143, 1.143, 1.11, m.deck)
  f.hoop(0, 0, 0.592, 1.24, 1.24, 0.152, m.copper)
  f.hoop(0, 0, 0.829, 1.181, 1.181, 0.08, m.arc)
  f.hoop(0, 0, 1.034, 1.217, 1.217, 0.156, m.plate)
  f.lip(0, 0, 1.266, 1.041, 1.041, 0.39, m.carbon)
  f.hoop(0, 0, 1.395, 0.917, 0.917, 0.15, m.copper)
  f.lip(0, 0, 1.439, 0.812, 0.812, 0.202, m.nickel)
  f.tank(0, 0, 1.176, 0.616, 0.616, 0.083, m.well)
  f.hoop(0, 0, 1.398, 0.571, 0.571, 0.049, m.arc)
  f.hoop(0, 0, 1.259, 0.394, 0.394, 0.038, m.arc)
  f.round(0, 0, 1.237, 0.173, 0.173, 0.043, m.arc)
  for (let i = 0; i < 16; i++) {
    const u = f.sub(0, 0, 0, turn((tau * i) / 16))
    u.slab(0.598, 0, 0.667, 0.172, 0.178, 0.862, i % 4 ? m.iron : m.enamel)
    u.slab(0.667, 0, 0.891, 0.128, 0.147, 0.442, m.plate)
    u.line([0.641, 0, 0.96], [0.453, 0, 1.377], 0.091, m.pipe, true)
    u.box(0.694, 0, 0.564, 0.031, 0.028, 0.44, m.arc)
    for (let j = 0; j < 6; j++) u.box(0.726, 0, 0.744 + 0.058 * j, 0.116, 0.132, 0.019, m.deck)
    if (i % 4 === 0) {
      u.slab(0.773, 0, 0.582, 0.29, 0.27, 1.268, m.iron)
      u.slab(0.853, 0, 0.352, 0.188, 0.245, 0.806, m.copper)
      u.slab(0.699, 0, 1.184, 0.272, 0.228, 0.502, m.plate, false, turn(-0.297, V(0, 1)))
    }
  }
}
// Independently indexed hardware turns around the bore. The optical
// axis is the parent, so opening a collar never displaces a shot.
function collar(f, id) {
  const rail = id === 'lance',
    core = id === 'end',
    fan = id === 'cone'
  const count = rail ? 2 : core ? 4 : fan ? 10 : id === 'spool' ? 3 : 6
  f.hoop(0, 0, 0.922, 2.011, 2.011, 0.144, m.iron)
  f.hoop(0, 0, 0.991, 2.127, 2.127, 0.071, m.copper)
  f.hoop(0, 0, 1.033, 2.11, 2.11, 0.027, m.arc)
  f.hoop(0, 0, 1.147, 2.061, 2.061, 0.153, m.deck)
  for (let j = 0; j < count; j++) {
    const u = f.sub(0, 0, 0, turn((tau * j) / count + (rail ? 0.0 : Math.PI * 0.25)))
    if (rail) {
      // Twin accelerators with a narrow return path down either side.
      u.slab(1.027, 0, 0.637, 0.371, 0.763, 1.729, m.copper)
      u.slab(1.198, 0, 0.421, 0.327, 0.637, 1.986, m.iron)
      u.slab(1.156, 0, 1.264, 0.359, 0.706, 0.477, m.deck)
      for (const s of [-1, 1]) {
        u.line([1.171, 0.283 * s, -0.473], [1.171, 0.283 * s, 1.379], 0.084, m.pipe, true)
        u.box(1.112, 0.372 * s, 0.861, 0.075, 0.057, 1.121, m.arc)
      }
      for (let k = 0; k < 21; k++) u.box(1.341, 0, -0.468 + 0.091 * k, 0.144, 0.479, 0.036, m.nickel)
    } else if (core) {
      const q = turn(-0.244, V(0, 1))
      u.slab(1.128, 0, 0.813, 0.537, 0.636, 1.312, m.deck, false, q)
      u.slab(1.246, 0, 1.004, 0.227, 0.327, 0.977, m.copper, false, q)
      u.slab(1.013, 0, 1.459, 0.423, 0.616, 0.126, m.arc)
      for (let k = 0; k < 5; k++) {
        u.box(1.492 - k * 0.055, 0, 0.322 + 0.177 * k, 0.291, 0.809, 0.093, m.iron)
        u.box(1.492 - k * 0.055, 0, 0.322 + 0.177 * k, 0.233, 0.911, 0.043, m.nickel)
      }
    } else {
      const q = turn(fan ? 0.371 : -0.149, V(0, 1))
      const wide = fan ? 0.233 : 0.489
      u.slab(1.036, 0, 1.032, 0.268, wide, 0.842, m.iron, false, q)
      u.slab(1.14, 0, 1.06, 0.167, wide * 0.877, 0.827, fan ? m.copper : m.plate, false, q)
      u.box(1.063, 0, 1.428, 0.176, wide * 0.676, 0.043, m.arc, false, q)
      for (let i = 0; i < 6; i++) {
        const t = (i - 2.5) * 0.102
        u.box(1.199 + t * (fan ? 0.33 : -0.145), 0, 1.056 + t, 0.179, wide * 0.953, 0.041, m.deck, false, q)
      }
    }
  }
}
function repeater(f) {
  f.tank(0, 0, 0, 1.41, 1.41, 0.926, m.deck)
  f.round(0, 0, 0.674, 0.711, 0.711, 1.291, m.plate)
  f.hoop(0, 0, 1.347, 0.734, 0.734, 0.386, m.nickel)
  for (const s of [-1, 1]) f.slab(0.396 * s, 0, 0.531, 0.321, 0.521, 1.171, m.iron)
}
function footing(f) {
  f.tank(0, 0, -0.091, 1.51, 1.49, 1.083, m.iron)
  f.hoop(0, 0, -0.107, 1.636, 1.636, 0.184, m.copper)
  f.lip(0, 0, 0.193, 1.692, 1.692, 0.247, m.nickel)
  for (let i = 0; i < 10; i++) {
    const u = f.sub(0, 0, 0, turn((tau * i) / 10))
    u.slab(0.79, 0, -0.227, 0.394, 0.326, 0.96, m.deck, false, turn(0.258, V(0, 1)))
    u.slab(0.943, 0, -0.134, 0.187, 0.337, 0.61, i % 5 ? m.iron : m.copper)
    u.line([0.617, 0, -0.71], [0.921, 0, 0.017], 0.092, m.pipe, true)
    for (let j = 0; j < 7; j++) u.box(1.014, 0, -0.362 + 0.076 * j, 0.094, 0.26, 0.024, m.nickel)
  }
}
function tubes(f, rows) {
  const h = rows * 1.24
  f.slab(0, 0, -2.872, 6.547, h + 0.631, 1.33, m.iron)
  f.slab(0, 0, -2.287, 6.161, h + 0.214, 0.286, m.deck)
  for (let i = 0; i < 5 * rows; i++) {
    const u = f.sub(...cell(i, rows).toArray())
    u.round(0, 0, -2.109, 0.971, 0.971, 0.151, m.well)
    u.hoop(0, 0, -1.047, 1.112, 1.112, 2.091, m.iron)
    u.hoop(0, 0, -0.122, 1.127, 1.127, 0.199, m.nickel)
    u.hoop(0, 0, -0.344, 0.948, 0.948, 0.091, m.copper)
    u.box(0.419, 0.472, -0.516, 0.221, 0.187, 0.94, m.iron)
    u.box(0.421, 0.469, -0.037, 0.128, 0.047, 0.035, m.amber)
    for (const s of [-1, 1]) {
      u.box(0.561 * s, 0, -0.477, 0.097, 1.189, 1.236, m.deck)
      u.box(0.571 * s, 0, 0.126, 0.053, 0.451, 0.079, m.nickel)
    }
  }
  for (const s of [-1, 1]) {
    f.slab(3.156 * s, 0, -1.33, 0.56, h + 0.781, 2.797, m.plate)
    f.box(3.158 * s, 0, 0.07, 0.114, h - 0.26, 0.04, m.copper)
    for (let k = -1; k <= 1; k++) f.box(3.158 * s, 0.337 * h * k, 0.1, 0.091, 0.263, 0.034, m.amber)
    for (let k = 0; k < 5; k++)
      f.slab((k - 2) * 1.26, s * (h * 0.5 + 0.113), -1.567, 1.172, 0.491, 2.892, k % 2 ? m.plate : m.iron)
    for (let i = 0; i < rows * 4; i++)
      f.box(3.415 * s, -h * 0.5 + i * 0.31, -0.74, 0.28, 0.173, 1.671, m.iron)
  }
}
function cell(i, rows) {
  return V(((i % 5) - 2) * 1.21, (0.5 * (rows - 1) - Math.floor(i / 5)) * 1.24, 0)
}
function hardware(geometry, maps, hue = 0xff914a) {
  const heat = { value: 0 }
  const metal = new T.ShaderMaterial({
    uniforms: { ...maps, current: heat, tint: { value: new T.Color(hue) } },
    vertexShader: `
      attribute vec2 alloy;
      varying vec3 face,p,eye;
      varying vec2 part;
      void main(){
        part=alloy;
        p=position;
        face=normal;
        vec4 hardware=vec4(position,1.);
        #ifdef USE_INSTANCING
          hardware=instanceMatrix*hardware;
          face=mat3(instanceMatrix)*face;
        #endif
        vec4 v=modelViewMatrix*hardware;
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec3 face,p,eye;
      varying vec2 part;
      uniform sampler2D belly,shielding;
      uniform float current;
      uniform vec3 tint;
      uniform mat3 normalMatrix;
      void main(){
        int id=int(.5+part.x);
        vec3 n=normalize(normalMatrix*face);
        vec3 v=normalize(eye);
        vec3 a=abs(face);
        vec2 uv=a.x>max(a.z,a.y)?p.yz:a.y>a.z?p.xz:p.xy;
        vec3 d=texture(belly,uv*.86+part.y).rgb;
        vec3 enamel=texture(shielding,uv*1.374+part.y).rgb;
        vec3 paint=vec3(.066,.072,.082)*max(.21,4.41*d.g);
        if(id==17)paint=enamel*vec3(.391,.386,.371);
        if(id==5||id==16)paint*=2.44;
        if(id==15||id==3)paint*=vec3(2.71,1.02,.43);
        if(id==0||id==4)paint*=.316;
        if(id==12)paint*=.062;
        vec3 l=normalize(mat3(viewMatrix)*vec3(.771,.205,-.61));
        vec3 r=normalize(mat3(viewMatrix)*vec3(-.39,.29,.83));
        vec3 sun=vec3(1.16,.94,.761)*(max(.0,dot(n,l))+1.32*pow(max(.0,dot(n,normalize(v+l))),51.));
        vec3 blue=vec3(.314,.453,.696)*(.194+max(.0,dot(n,r))+1.613*pow(max(.0,dot(n,normalize(v+r))),73.));
        vec3 light=paint*(.169+sun+blue);
        light+=paint*pow(1.-abs(dot(n,v)),4.);
        if(id==14){
          float front=smoothstep(-.21,.061,current*1.79-p.z);
          light=tint*(.083+current*(1.47+front*5.461));
        }
        if(id==9)light=vec3(1.744,.763,.243);
        light+=current*tint*paint*1.41/(.37+dot(p.xy,p.xy)+pow(abs(1.381-p.z),2.));
        gl_FragColor=vec4(light,1.);
      }`,
  })
  return new T.Mesh(geometry, metal)
}
const forward = new T.Quaternion().setFromUnitVectors(Z, X)
function project(actor, p) {
  return p.clone().multiplyScalar(actor.size).applyQuaternion(actor.obj.quaternion).add(actor.obj.position)
}

function head(actor, maps, hue, length, seat, small = false) {
  const root = actor.obj
  const pad = actor.skin.bore(seat, X) || actor.skin.survey(0, 0, 0, X)
  if (!pad) throw Error('缺少炮座 ' + root.name)
  const width = small ? 0.043 : actor.model === 170 ? 0.038 : 0.049
  const pivot = pad.point.clone()
  pivot.x = Math.max(pivot.x + 0.007, length - width * barrel)
  const gun = hardware(small ? casting('repeater', repeater) : casting('projector', projector), maps, hue)
  gun.name = '耳轴'
  gun.scale.setScalar(width)
  gun.position.copy(pivot)
  gun.quaternion.copy(forward)
  root.add(gun)
  if (!small) {
    const base = hardware(casting('footing', footing), maps)
    base.name = '炮架'
    base.quaternion.copy(forward)
    const span = pivot.x - pad.point.x + 0.028
    base.position.copy(pad.point).addScaledVector(X, span * 0.624 - 0.024)
    base.scale.set(width, width, span)
    root.add(base)
  }
  const sleeve =
    !small &&
    hardware(
      casting('sleeve-' + root.name, (f) => collar(f, root.name)),
      maps,
      hue,
    )
  if (sleeve) {
    sleeve.name = '聚焦环'
    gun.add(sleeve)
  }
  const tip = new T.Object3D()
  tip.position.z = barrel
  gun.add(tip)
  const local = V()
  const inv = new T.Quaternion()
  function aim(direction, heat = 0) {
    local.copy(direction).applyQuaternion(inv.copy(root.quaternion).invert()).normalize()
    gun.quaternion.setFromUnitVectors(Z, local)
    gun.material.uniforms.current.value = heat
    if (sleeve) {
      const charge = smooth(heat, 0, 1)
      sleeve.rotation.z = (root.name === 'lance' ? 0.21 : 1.183) * charge
      sleeve.position.z = -0.34 * (1 - charge)
      sleeve.material.uniforms.current.value = heat * 0.71
    }
    return tip.getWorldPosition(V())
  }
  function park() {
    gun.quaternion.copy(forward)
    gun.material.uniforms.current.value = 0
    if (sleeve) {
      sleeve.rotation.z = 0
      sleeve.position.z = -0.34
      sleeve.material.uniforms.current.value = 0
    }
  }
  park()
  return {
    gun,
    tip,
    seat: pad.point,
    pivot,
    aim,
    park,
    reach: actor.size * barrel * width,
    point: () => project(actor, pivot),
  }
}
function silo(actor, maps, rows, offset) {
  const pad = actor.skin.bore(offset, X)
  if (!pad) throw Error('缺少鱼雷发射架 ' + actor.obj.name)
  const unit = rows === 4 ? 0.128 : 0.083
  const block = hardware(
    casting('tubes' + rows, (f) => tubes(f, rows)),
    maps,
  )
  block.name = '鱼雷发射阵列'
  block.quaternion.copy(forward)
  block.scale.setScalar(unit / actor.size)
  // The rear of every magazine overlaps its measured mounting face.
  block.position.copy(pad.point).addScaledVector(X, (2.714 * unit) / actor.size)
  block.position.x = Math.max(block.position.x, actor.skin.bow + 0.184 / actor.size)
  const length = ((block.position.x - pad.point.x) * actor.size) / unit
  const yoke = hardware(
    casting('adapter', (f) => {
      f.slab(0, 0, 0, 5.793, 2.294, 1.134, m.deck)
      f.slab(0, 0, -0.237, 4.342, 2.796, 0.984, m.iron)
      for (let s of [-1, 1]) {
        f.slab(2.21 * s, 0, 0.017, 0.78, 2.392, 1.152, m.copper)
        for (let k = -3; k <= 3; k++) {
          f.box(2.729 * s, k * 0.306, 0.161, 0.871, 0.183, 0.773, m.iron)
          f.box(2.736 * s, k * 0.306, 0.093, 0.986, 0.113, 0.456, m.nickel)
        }
      }
    }),
    maps,
  )
  const mount = Math.max(0.719, length - 2.813)
  yoke.scale.z = mount
  yoke.position.z = -2.749 - mount * 0.51
  block.add(yoke)
  actor.obj.add(block)
  // Each tube has a pair of hinged covers. The pivots are outside
  // the bore. The doors clear the folded fins before time of release.
  const door = hardware(
    casting('door', (f) => {
      f.slab(-0.234, 0, 0, 0.459, 0.893, 0.108, m.plate)
      f.slab(-0.247, 0, 0.047, 0.391, 0.672, 0.074, m.iron)
      f.slab(-0.203, 0, 0.083, 0.211, 0.484, 0.041, m.deck)
      f.box(-0.383, 0, 0.097, 0.031, 0.631, 0.031, m.copper)
      f.box(-0.332, 0.139, 0.119, 0.069, 0.144, 0.033, m.safety)
      for (const s of [-1, 1]) {
        f.box(-0.116, 0.291 * s, 0.094, 0.193, 0.079, 0.064, m.nickel)
        f.line([0, 0.173 * s, 0], [0, 0.371 * s, 0], 0.082, m.pipe, true)
      }
    }),
    maps,
  )
  const caps = new T.InstancedMesh(door.geometry, door.material, rows * 10)
  caps.boundingSphere = new T.Sphere(V(), 6)
  caps.name = '发射筒舱门'
  caps.instanceMatrix.setUsage(T.DynamicDrawUsage)
  block.add(caps)
  const times = Array.from({ length: rows * 5 }, () => [])
  const matrix = new T.Matrix4()
  const hinge = new T.Quaternion()
  const axis = V(0, 1)
  const scale = V(1, 1, 1)
  const last = new Float64Array(rows * 5).fill(-1)
  function open(t) {
    let changed = false
    for (const [i, events] of times.entries()) {
      let fraction = 0
      for (const time of events) {
        const age = t - time
        fraction = Math.max(fraction, smooth(age, -0.223, -0.013) * (1 - smooth(age, 0.148, 0.439)))
      }
      if (last[i] === fraction) continue
      last[i] = fraction
      changed = true
      for (const s of [-1, 1]) {
        const p = cell(i, rows).add(V(0.469 * s, 0, 0.094))
        hinge.setFromAxisAngle(axis, s * 1.578 * fraction)
        if (s < 0) hinge.multiply(turn(Math.PI))
        caps.setMatrixAt(i * 2 + (s < 0 ? 1 : 0), matrix.compose(p, hinge, scale))
      }
    }
    if (changed) caps.instanceMatrix.needsUpdate = true
  }
  function mouth(i) {
    const u = cell(i % (rows * 5), rows)
    const from = block.localToWorld(u)
    const axis = Z.clone().applyQuaternion(block.getWorldQuaternion(new T.Quaternion()))
    return { from, axis }
  }
  return { seat: pad.point, mouth, block, rows, times, open, caps, unit }
}

// Intersections are in the target's local frame at the time of arrival.
// A contact through a gap is never promoted to a hit on a bounding sphere.
export function hullPoint(actor, source, aim = V(), body = actor.obj) {
  const inv = body.quaternion.clone().invert()
  const near = source.clone().sub(body.position).applyQuaternion(inv).divideScalar(actor.size)
  const d = aim.clone().sub(near)
  let hit = actor.skin.intercept(near, d)
  if (!hit) {
    const alt = actor.skin.strike(d.clone().normalize().negate(), 0)
    hit = actor.skin.intercept(near, d.subVectors(alt.point, near)) || alt
  }
  return {
    point: hit.point.multiplyScalar(actor.size).applyQuaternion(body.quaternion).add(body.position),
    normal: hit.normal.applyQuaternion(body.quaternion),
  }
}

// If a fin would strike an earlier plate when approaching a split bow,
// choose another exposed face. The homing leg is straight by this point.
export function terminal(actor, source, aim) {
  const { calibre, nose, fin, sweep, roll } = rackRound
  const inv = actor.obj.quaternion.clone().invert()
  const start = source.clone().sub(actor.obj.position).applyQuaternion(inv).divideScalar(actor.size)
  function clear(point) {
    const line = point.clone().sub(source)
    const reach = line.length() / actor.size
    const turn = new T.Quaternion().setFromUnitVectors(Z, line.normalize()).premultiply(inv)
    const axis = line.applyQuaternion(inv)
    for (let i = 0; i < 4; i++) {
      const a = roll + i * Math.PI * 0.5
      const origin = V(Math.cos(a) * fin, Math.sin(a) * fin, sweep - nose)
        .applyQuaternion(turn)
        .multiplyScalar(calibre / actor.size)
        .add(start)
      const h = actor.skin.intercept(origin, axis)
      if (h && origin.distanceTo(h.point) < reach + 0.00013) return false
    }
    return true
  }
  let hit = hullPoint(actor, source, aim)
  if (clear(hit.point)) return hit
  for (const radius of [0.037, 0.094, 0.153]) {
    for (let k = 0; k < 8; k++) {
      const a = (tau * k) / 8
      const offset = V(0, radius * Math.sin(a), radius * Math.cos(a)).add(aim)
      const alternate = hullPoint(actor, source, offset)
      if (clear(alternate.point)) return alternate
    }
  }
  return hit
}
export function arm(ships, maps) {
  for (const [id, a] of ships) {
    a.skin = surfaceOf(a.obj.userData.solid)
    if (!a.skin) throw Error('无法校准舰体 ' + id)
    const center = V()
    if (id === 'beam') a.battery = head(a, maps, 0xff6936, 0.592, center)
    if (id === 'lance') a.battery = head(a, maps, 0x62ccff, 0.567, center)
    if (id === 'cone') a.battery = head(a, maps, 0xff883e, 0.567, center)
    if (id === 'end') a.battery = head(a, maps, 0xbb90ff, 0.588, center)
    if (id === 'spool' || id === 'pulse')
      a.battery = head(a, maps, id === 'pulse' ? 0x648aff : 0xff4836, 0.581, V(0, 0.0449, 0))
    if (id === 'salvo' || id.startsWith('tube') || id.startsWith('screen')) {
      const rows = id === 'salvo' ? 4 : id.startsWith('tube') ? 2 : 1
      a.rack = silo(a, maps, rows, V(0, rows === 4 ? 0 : 0.043, 0))
    }
    if (id.startsWith('flank') || id === 'column3' || id === 'screen0')
      a.battery = head(a, maps, 0xffb481, 0, center, true)
  }
}
