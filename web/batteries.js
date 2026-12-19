import * as T from 'three'
import { fitted, unpack, idOf } from './fitdata.js'
import { gunMap } from './gunstock.js'
import { flightModels } from './gunmount.js'
import { surfaceOf } from './hardpoints.js'

// A socket is measured on actual metal. The lower and upper trunnion turn
// independently; only the battery with a clear firing arc recoils. These
// objects live in the flight scene, never in shared or inspectable hull data.
const up = new T.Vector3(0, 1, 0),
  aft = new T.Vector3(0, 0, 1)
const grey = 0x657887,
  dark = 0x192c38,
  plate = 0xacb8c4,
  flange = 0x354857,
  rust = 0xcc6431
function assembly(build) {
  const p = [],
    n = [],
    rgb = []
  const axes = new T.Matrix4(),
    tone = new T.Color(),
    normal = new T.Vector3()
  function part(g, x, y, z, tint, standing = true) {
    if (!standing) g.rotateX(Math.PI / 2)
    axes.makeTranslation(x, y, z)
    g.applyMatrix4(axes)
    tone.setHex(tint)
    const a = g.attributes.position,
      b = g.attributes.normal
    for (let j = 0; j < (g.index?.count || a.count); j++) {
      const i = g.index ? g.index.getX(j) : j
      p.push(a.getX(i), a.getY(i), a.getZ(i))
      normal.fromBufferAttribute(b, i)
      n.push(normal.x, normal.y, normal.z)
      rgb.push(tone.r, tone.g, tone.b)
    }
    g.dispose()
  }
  const cylinder = (a, b, h, x, y, z, color, standing = false) =>
    part(new T.CylinderGeometry(a, b, h, 12), x, y, z, color, standing)
  const box = (a, b, c, x, y, z, color) => part(new T.BoxGeometry(a, b, c), x, y, z, color)
  build(box, cylinder)
  const g = new T.BufferGeometry()
  for (const [attr, data] of [
    ['position', p],
    ['normal', n],
    ['color', rgb],
  ])
    g.setAttribute(attr, new T.Float32BufferAttribute(data, 3))
  return g
}
function model(shape) {
  if (shape === 0)
    return assembly((box, ring) => {
      ring(0.97, 1.16, 0.43, 0, -0.33, 0, dark, true)
      ring(0.86, 0.97, 0.12, 0, -0.072, 0, plate, true)
      ring(0.78, 0.85, 0.13, 0, 0.046, 0, flange, true)
      ring(0.63, 0.72, 0.22, 0, 0.16, 0, grey, true)
    })
  return assembly((box, tube) => {
    if (shape === 3) {
      box(1.68, 0.94, 1.67, 0, 0, 0.12, dark)
      box(1.78, 0.16, 1.4, 0, 0.48, 0.01, grey)
      for (const x of [-0.42, 0.42]) {
        box(0.22, 0.18, 1.19, x, 0.51, 0.02, plate)
        box(0.23, 0.25, 0.19, x, 0.5, -0.45, rust)
        for (const y of [-0.219, 0.219]) {
          tube(0.193, 0.185, 0.106, x, y, 1, grey)
          tube(0.146, 0.146, 0.108, x, y, 1.012, dark)
        }
      }
      return
    }
    box(1.26, 0.7, 1.23, 0, 0, -0.04, flange)
    box(0.98, 0.22, 0.86, 0, 0.36, -0.19, grey)
    box(0.12, 0.24, 0.83, 0.28, 0.37, -0.19, rust)
    for (const sign of [-1, 1]) {
      box(0.21, 0.64, 1.55, sign * 0.634, 0.02, 0.025, grey)
      box(0.12, 0.22, 1.25, sign * 0.65, 0.34, 0.055, plate)
    }
    const length = shape === 2 ? 2.54 : shape === 4 ? 1.46 : 2.08
    const barrels = shape === 2 ? [0] : shape === 4 ? [-0.364, 0, 0.364] : [-0.265, 0.265]
    const r = shape === 2 ? 0.207 : shape === 4 ? 0.106 : 0.143
    for (const x of barrels) {
      tube(r * 1.33, r * 1.63, 0.54, x, 0, 0.728, grey)
      tube(0.92 * r, 1.03 * r, length - 0.65, x, 0, (length + 0.65) * 0.5, dark)
      for (const at of [1.04, length - 0.18]) tube(1.18 * r, 1.18 * r, 0.115, x, 0, at, plate)
      tube(0.99 * r, 1.03 * r, 0.1, x, 0, length, flange)
      if (shape === 2) for (let j = 0; j < 4; j++) tube(1.16 * r, 1.14 * r, 0.061, x, 0, 1.264 + j * 0.19, rust)
    }
  })
}
const pose = new T.Matrix4(),
  scale = new T.Vector3(),
  rot = new T.Quaternion(),
  inverse = new T.Quaternion(),
  local = new T.Vector3(),
  dir = new T.Vector3(),
  foot = new T.Vector3(),
  turn = new T.Vector3(),
  right = new T.Vector3(),
  top = new T.Vector3(),
  target = new T.Vector3(),
  matrix = new T.Matrix4(),
  spin = new T.Quaternion(),
  hinge = new T.Vector3()
const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.54, roughness: 0.39 })
const geometry = new Map()
function part(scene, k, casting) {
  if (!casting&&!geometry.has(k)) geometry.set(k, model(k))
  const obj = new T.InstancedMesh(casting||geometry.get(k), material, 16)
  obj.name = 'Fitted ordnance ' + k
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  obj.frustumCulled = false
  obj.count = 0
  scene.add(obj)
  return obj
}

const ink = ['pulse', 'prism', 'tide', 'shard']
const unlit = new T.Color(1, 1, 1),
  chosenGun = new T.Color(1.3, 2.7, 3.95)
export function batteries(scene) {
  const kits = new Map(),
    mounts = [],
    tips = new Map()
  const library = flightModels(key=>{
    const kit=kits.get(key)
    if(kit){
      scene.remove(kit)
      kit.dispose()
      kits.delete(key)
    }
  })
  let prior,
    priorGuns,
    priorRack,
    priorStock,
    frame,
    last = 0,
    assemblyKey
  const place = (k, where, q, size, selected, casting) => {
    let kit = kits.get(k)
    if (!kit) {
      kit = part(scene, k, casting)
      kits.set(k, kit)
    }
    if (selected !== undefined) kit.setColorAt(kit.count, selected ? chosenGun : unlit)
    kit.setMatrixAt(kit.count++, pose.compose(where, q, scale.setScalar(size)))
  }
  function setup(s, solid, studio) {
    const code = studio ? studio.sockets : s?.brief?.career && s.catalog?.hardware && fitted(s)
    if (!code) {
      library.reset()
      mounts.length = 0
      prior = null
      return
    }
    const measured = surfaceOf(solid)
    const shipClass = s?.self?.class || 0
    const rack = studio ? studio.swivels : s.brief?.career?.equipment?.instruments?.[shipClass]
    const source = studio ? null : s.products
    if (assemblyKey === code && prior === measured && shipClass === frame && priorRack===rack && priorStock===source) return
    priorRack=rack
    priorStock=source
    const special=studio ? (studio.swivels||'') : gunMap(s,shipClass)
    if (assemblyKey===code && prior===measured && shipClass===frame && special===priorGuns) return
    priorGuns=special
    const heavy=new Map()
    if(special)for(const cell of special.split(',')){
      const [slot,item,shape]=cell.split(':').map(Number)
      heavy.set(slot,{shape,unit:Math.abs(item),online:item>0})
    }
    library.reset(Array.from(heavy.values(),q=>q.unit))
    prior = measured
    frame = shipClass
    assemblyKey = code
    mounts.length = 0
    const plan = studio ? { slots: code.split(',').map(Number), hull: shipClass } : unpack(s, code)
    if (!measured || !plan || plan.hull !== shipClass) return
    for (let i = 0; i < 8; i++) {
      const raw = plan.slots[i],
        id = idOf(raw)
      const battery = heavy.get(i)
      if (!battery&&(id < 21 || id > 24)) continue
      const shape = battery?.shape || id - 20
      const gun = { slot:i, online:battery?battery.online:raw===id, unit:battery?.unit, shape, effect:ink[shape-1], halves:[] }
      for (const side of [1, -1]) {
        const pad = measured.mount(i, side)
        if (!pad) continue
        gun.halves.push({
          pad,
          side,
          aim: new T.Vector3(1, side * 0.12, 0).normalize(),
          muzzle: new T.Vector3(),
        })
      }
      if (gun.halves.length) mounts.push(gun)
    }
  }
  let detailed = false
  function draw(s, ship, lookup, t, simple, solid, studio, pixelsPerKm = Infinity) {
    tips.clear()
    for (const entry of kits.values()) entry.count = 0
    const m = s?.self
    const dt = Math.min(0.12, Math.max(0, t - last))
    last = t
    if (solid && ship.visible && (studio || (m && !m.docked && !m.cross && !s.saver))) {
      setup(s, solid, studio)
      const length = ship.scale.x * 10
      const km = studio?.km || length
      // Keep the director running at all zoom levels, but avoid sending
      // 50k triangles per barrel when the whole yoke is a few pixels wide.
      const gauge = length * Math.min(.016, .085 / km)
      detailed = !!studio || gauge * pixelsPerKm >= (detailed ? 1.55 : 2.15)
      inverse.copy(ship.quaternion).invert()
      for (const gun of mounts) {
        const selected = studio ? !studio.close && studio.seat === gun.slot : undefined
        const active = gun.unit ? m?.systems?.runs?.find(r=>r.slot===gun.slot)?.target : m?.sensors?.runs?.[gun.slot]
        const casting = gun.unit && detailed ? library.get(gun.unit) : null
        const size = gun.unit ? gauge : length * Math.min(.013, .048 / km)
        const hit = s?.impacts?.findLast(
          (b) =>
            b.source === s.id &&
            (b.bank ? b.bank & (1 << gun.slot) : b.effect === gun.effect) &&
            t >= b.start && t - b.start < 0.56,
        )
        const mark = hit?.victim || active || m?.fire || m?.sensors?.fire
        const aim =
          m &&
          gun.online &&
          ((mark && lookup(mark)) ||
            (m.sensors?.tracks?.some((c) => c.id === s.selected && !c.left && !c.waiting) &&
              lookup(s.selected)))
        if (aim) local.subVectors(aim.position, ship.position).normalize().applyQuaternion(inverse)
        else local.set(1, 0, 0)
        let facing = -Infinity
        let chosen
        for (const h of gun.halves) {
          const dot = local.dot(h.pad.normal) * 0.23 + h.side * local.y
          if (dot > facing) {
            facing = dot
            chosen = h
          }
        }
        for (const h of gun.halves) {
          const recoil =
            h === chosen && hit && !simple ? 0.28 * Math.sin(Math.PI * Math.min(1, (t - hit.start) / 0.288)) : 0
          const { point, normal } = h.pad
          foot.copy(point).multiplyScalar(length).applyQuaternion(ship.quaternion).add(ship.position)
          turn.copy(normal).applyQuaternion(ship.quaternion)
          rot.setFromUnitVectors(up, turn)
          if(casting)place(4*gun.unit,foot,rot,size,selected,casting.pieces[0])
          else place(0, foot, rot, size, selected)
          target.copy(local)
          const above = target.dot(normal)
          if (above < 0.04) target.addScaledVector(normal, 0.04 - above).normalize()
          if (!aim) target.addScaledVector(normal, 0.082).normalize()
          if (simple || h.aim.dot(target) < -0.98) h.aim.copy(target)
          else h.aim.lerp(target, 1 - Math.exp(-dt * (hit ? 65 : 19))).normalize()
          dir.copy(h.aim).applyQuaternion(ship.quaternion)
          right.crossVectors(turn, dir)
          if (right.lengthSq() < 0.00001) rot.setFromUnitVectors(aft, dir)
          else {
            right.normalize()
            top.crossVectors(dir, right)
            rot.setFromRotationMatrix(matrix.makeBasis(right, top, dir))
          }
          if(casting){
            // The bearing stays flush on the hull while the cradle
            // slews in azimuth. Only the upper slide recoils.
            if(right.lengthSq()<.00001)spin.setFromUnitVectors(up,turn)
            else{
              hinge.crossVectors(right,turn).normalize()
              spin.setFromRotationMatrix(matrix.makeBasis(right,turn,hinge))
            }
            place(4*gun.unit+1,foot,spin,size,selected,casting.pieces[1])
            foot.addScaledVector(turn,casting.axis*size).addScaledVector(dir,-recoil*size)
            place(4*gun.unit+2,foot,rot,size,selected,casting.pieces[2])
            h.muzzle.copy(foot).addScaledVector(dir,casting.length*size)
          }else{
            foot.addScaledVector(turn, 0.54 * size).addScaledVector(dir, -recoil * size)
            place(gun.shape, foot, rot, size, selected)
            h.muzzle.copy(foot).addScaledVector(dir, [0, 2.14, 2.61, 1.1, 1.53][gun.shape] * size)
          }
        }
        if (gun.online) tips.set(gun.slot, chosen.muzzle)
      }
    }
    for (const e of kits.values()) {
      e.visible = e.count > 0
      if (e.visible) {
        e.instanceMatrix.needsUpdate = true
        if (e.instanceColor) e.instanceColor.needsUpdate = true
      }
    }
  }
  function muzzles(effect, mask = 0) {
    return mounts
      .filter((m) => tips.has(m.slot) && (mask ? mask & (1 << m.slot) : m.effect === effect))
      .map((m) => tips.get(m.slot))
  }
  // Centre the studio camera on a real measured socket. The horizon is
  // the hull plate underneath it, including ventral/sloping surfaces.
  const sight = new T.Vector3(), normal = new T.Vector3(), tangent = new T.Vector3(),
    outboard = new T.Vector3()
  function frameGun(ship, studio, camera, azimuth, elevation, zoom) {
    const gun = mounts.find(g=>g.slot === studio.seat && g.unit)
    const point = gun?.halves.find(h=>h.side === studio.side) || gun?.halves[0]
    if (!point) return false
    const length = ship.scale.x * 10
    const gauge = length * Math.min(.016, .085 / (studio.km || length))
    normal.copy(point.pad.normal).applyQuaternion(ship.quaternion)
    tangent.copy(point.aim).applyQuaternion(ship.quaternion).projectOnPlane(normal)
    if (tangent.lengthSq() < .000001) tangent.set(0,0,1).applyQuaternion(ship.quaternion).projectOnPlane(normal)
    tangent.normalize()
    outboard.crossVectors(normal,tangent).normalize()
    sight.copy(point.pad.point).multiplyScalar(length).applyQuaternion(ship.quaternion).add(ship.position)
      .addScaledVector(normal,1.05*gauge).addScaledVector(tangent,.36*gauge)
    const distance = gauge*zoom*10.2/Math.min(1,camera.aspect)
    const pitch = T.MathUtils.clamp(elevation+.36,.16,1.49)
    camera.up.copy(normal)
    camera.position.copy(sight)
      .addScaledVector(normal,distance*Math.sin(pitch))
      .addScaledVector(outboard,distance*Math.cos(pitch)*Math.cos(azimuth))
      .addScaledVector(tangent,distance*Math.cos(pitch)*Math.sin(azimuth))
    camera.lookAt(sight)
    return true
  }
  function inspect(ship, studio, t) {
    draw(null, ship, null, t, true, ship, studio || {})
  }
  function dispose() {
    library.reset()
    for (const item of kits.values()) {
      scene.remove(item)
      item.dispose()
    }
    kits.clear()
  }
  return { draw, muzzles, inspect, frameGun, dispose }
}
