import * as T from 'three'
import { fitted, unpack, idOf } from './fitdata.js'
import { gunMap } from './gunstock.js'
import { stations } from './gunplan.js'
import { flightModels } from './gunmount.js'
import { fieldPivot, mouths, mountScale, ordnanceMetal, parkRise, seatPlates, turret } from './trunnion.js'
import { surfaceOf } from './hardpoints.js'

// A socket is measured on actual metal. The lower and upper trunnion turn
// independently; only the battery with a clear firing arc recoils. These
// objects live in the flight scene, never in shared or inspectable hull data.
const up = new T.Vector3(0, 1, 0),
  aft = new T.Vector3(0, 0, 1)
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
const material = ordnanceMetal()
function part(scene, k, casting) {
  const geometry = casting || turret(k % 8, k < 8)
  geometry.setAttribute(
    'vacant',
    new T.InstancedBufferAttribute(new Float32Array(16), 1).setUsage(T.DynamicDrawUsage),
  )
  const obj = new T.InstancedMesh(geometry, material, 16)
  obj.name = 'Fitted ordnance ' + k
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  obj.frustumCulled = false
  obj.count = 0
  scene.add(obj)
  return obj
}

// Sight from the selected aperture. A displaced barrel has to yaw and
// pitch a little differently to meet a nearby plate. Solve in the two
// bearing planes; recoil then acts along this same line.
const level = new T.Vector3(),
  offset = new T.Vector3(),
  pivot = new T.Vector3()
function lay(h, focus, axis, unit, port) {
  const { point, normal } = h.pad
  pivot.copy(point).addScaledVector(normal, unit * axis)
  offset.subVectors(focus, pivot)
  const rise = offset.dot(normal)
  level.copy(offset).addScaledVector(normal, -rise)
  const run = level.length()
  if (run < 1e-9) level.copy(h.aim).projectOnPlane(normal)
  if (level.lengthSq() < 1e-15) level.set(0, 0, 1).projectOnPlane(normal)
  level.normalize()
  const across = port.x * unit
  const ahead = Math.sqrt(Math.max(0, run * run - across * across))
  level.applyAxisAngle(normal, -Math.atan2(across, ahead))
  const radius = Math.hypot(rise, ahead)
  const ratio = (port.y * unit) / Math.max(1e-9, radius)
  const pitch = Math.atan2(rise, ahead) - Math.asin(T.MathUtils.clamp(ratio, -1, 1))
  // The yoke stops before the lower edge of the tube would enter the deck.
  const low = Math.atan2(0.22 - axis - port.y, port.z)
  const angle = T.MathUtils.clamp(pitch, low, Math.PI * 0.49999)
  h.bore.copy(level).multiplyScalar(Math.cos(angle)).addScaledVector(normal, Math.sin(angle))
  right.crossVectors(normal, level)
  top.crossVectors(h.bore, right)
  h.origin
    .copy(pivot)
    .addScaledVector(right, across)
    .addScaledVector(top, unit * port.y)
  return run >= Math.abs(across) && Math.abs(ratio) <= 1 && pitch === angle && radius > unit * port.z
}
// Cache only steel that can reach the swept volume of the tubes. Work
// in trunnion units around the pitch axis. The luminous round, recoil
// and departing plume are not part of the solid barrel.
function limits(skin, pad, ports, axis, unit) {
  const box = new T.Box3().setFromPoints(ports)
  box.min.z = 0
  box.expandByScalar(ports.length > 2 ? 0.135 : 0.17)
  const radius = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.y, box.max.y), box.max.z)
  const centre = pad.point.clone().addScaledVector(pad.normal, axis * unit)
  const near = skin.nearbyTriangles(centre, radius * unit)
  const candidates = []
  const triangle = new T.Triangle()
  const zero = new T.Vector3(),
    closest = new T.Vector3()
  for (let i = 0; i < near.length; i += 3) {
    const a = near[i].sub(centre).divideScalar(unit)
    const b = near[i + 1].sub(centre).divideScalar(unit)
    const c = near[i + 2].sub(centre).divideScalar(unit)
    const height = axis + Math.max(a.dot(pad.normal), b.dot(pad.normal), c.dot(pad.normal))
    if (
      height > 0.02 &&
      triangle.set(a, b, c).closestPointToPoint(zero, closest).lengthSq() <= radius * radius
    )
      candidates.push({ height, a, b, c })
  }
  candidates.sort((a, b) => b.height - a.height)
  const lateral = new T.Vector3(),
    vertical = new T.Vector3()
  const view = new T.Matrix3()
  function free(direction) {
    const rise = pad.normal.dot(direction)
    const floor =
      axis + box.min.y * Math.sqrt(Math.max(0, 1 - rise * rise)) + rise * (rise < 0 ? box.max.z : box.min.z)
    if (floor < 0.02) return false
    if (!candidates.length || candidates[0].height < floor) return true
    lateral.crossVectors(pad.normal, direction).normalize()
    vertical.crossVectors(direction, lateral)
    view.set(
      lateral.x,
      lateral.y,
      lateral.z,
      vertical.x,
      vertical.y,
      vertical.z,
      direction.x,
      direction.y,
      direction.z,
    )
    for (const hit of candidates) {
      if (hit.height < floor) break
      triangle.a.copy(hit.a).applyMatrix3(view)
      triangle.b.copy(hit.b).applyMatrix3(view)
      triangle.c.copy(hit.c).applyMatrix3(view)
      if (box.intersectsTriangle(triangle)) return false
    }
    return true
  }
  return { ports, unit, free }
}

const aperture = (sequence, slot, n) => (Math.abs(sequence | 0) + slot) % n

const ink = ['pulse', 'prism', 'tide', 'shard']
const white = new T.Color(1, 1, 1),
  enamel = new T.Color(),
  chosenGun = new T.Color(1.3, 2.7, 3.95)
export function batteries(scene) {
  const kits = new Map(),
    mounts = [],
    tips = new Map(),
    masked = new Set(),
    releases = new Map()
  const library = flightModels((key) => {
    const kit = kits.get(key)
    if (kit) {
      scene.remove(kit)
      kit.dispose()
      kits.delete(key)
    }
  })
  let skirts
  function releasePlates() {
    if (!skirts) return
    scene.remove(skirts)
    skirts.geometry.dispose()
    skirts = undefined
  }
  let prior,
    priorGuns,
    priorRack,
    priorStock,
    frame,
    last = 0,
    assemblyKey
  const place = (k, where, q, size, selected, casting, vacant = 0) => {
    let kit = kits.get(k)
    if (!kit) {
      kit = part(scene, k, casting)
      kits.set(k, kit)
    }
    const chamber = kit.geometry.attributes.vacant
    if (chamber.getX(kit.count) !== vacant) {
      chamber.setX(kit.count, vacant)
      chamber.needsUpdate = true
    }
    kit.setColorAt(kit.count, selected ? chosenGun : enamel)
    kit.setMatrixAt(kit.count++, pose.compose(where, q, scale.setScalar(size)))
  }
  function setup(s, solid, studio) {
    const code = studio ? studio.sockets : s?.brief?.career && s.catalog?.hardware && fitted(s)
    if (!code) {
      releasePlates()
      library.reset()
      mounts.length = 0
      prior = null
      return
    }
    const measured = surfaceOf(solid)
    const shipClass = s?.self?.class || 0
    const rack = studio ? studio.swivels : s.brief?.career?.equipment?.instruments?.[shipClass]
    const source = studio ? null : s.products
    if (
      assemblyKey === code &&
      prior === measured &&
      shipClass === frame &&
      priorRack === rack &&
      priorStock === source
    )
      return
    priorRack = rack
    priorStock = source
    const special = studio ? studio.swivels || '' : gunMap(s, shipClass)
    if (assemblyKey === code && prior === measured && shipClass === frame && special === priorGuns) return
    releasePlates()
    // Reuse the hull's existing sheets. The preview and flight already
    // share the same texture cache, including the low-detail fallback.
    if (!material.map || !material.normalMap)
      solid?.traverseVisible((m) => {
        const source = m.material
        if (!source?.isMeshStandardMaterial || !source.map) return
        if (!material.map || (source.normalMap && !material.normalMap)) {
          material.map = source.map
          material.normalMap = source.normalMap
          material.needsUpdate = true
        }
      })
    priorGuns = special
    const heavy = new Map()
    if (special)
      for (const cell of special.split(',')) {
        const [slot, item, shape] = cell.split(':').map(Number)
        heavy.set(slot, { shape, unit: Math.abs(item), online: item > 0 })
      }
    library.reset(Array.from(heavy.values(), (q) => q.unit))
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
      if (!battery && (id < 21 || id > 24)) continue
      const shape = battery?.shape || id - 20
      const gun = {
        slot: i,
        online: battery ? battery.online : raw === id,
        unit: battery?.unit,
        shape,
        effect: ink[shape - 1],
        halves: [],
      }
      for (const side of [1, -1]) {
        const pad = measured.mount(i, side, stations[solid.userData.artwork])
        if (!pad) continue
        const park = new T.Vector3(1, 0, 0)
          .projectOnPlane(pad.normal)
          .normalize()
          .addScaledVector(pad.normal, parkRise)
          .normalize()
        gun.halves.push({
          pad,
          side,
          park,
          aim: park.clone(),
          tips: [],
          bore: new T.Vector3(),
          origin: new T.Vector3(),
        })
      }
      if (gun.halves.length) mounts.push(gun)
    }
  }
  let detailed = false
  function draw(s, ship, lookup, t, simple, solid, studio, pixelsPerKm = Infinity, contact) {
    if (skirts) skirts.visible = false
    tips.clear()
    masked.clear()
    for (const [seq, row] of releases)
      if (!s?.scene?.signals?.some((e) => e.seq === seq && e.start === row.start && e.ship === s.id))
        releases.delete(seq)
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
      const gauge = length * mountScale(true, km)
      detailed = !!studio || gauge * pixelsPerKm >= (detailed ? 1.55 : 2.15)
      if (detailed && mounts.length) {
        if (!skirts) {
          skirts = new T.Mesh(seatPlates(prior, mounts, km), material)
          skirts.name = 'Deck fairings'
          scene.add(skirts)
        }
        skirts.visible = true
        skirts.position.copy(ship.position)
        skirts.quaternion.copy(ship.quaternion)
        skirts.scale.setScalar(length)
      }
      inverse.copy(ship.quaternion).invert()
      for (const gun of mounts) {
        const selected = studio ? !studio.close && studio.seat === gun.slot : undefined
        const run = gun.unit && m?.systems?.runs?.find((r) => r.slot === gun.slot)
        const active = gun.unit ? run?.target : m?.sensors?.runs?.[gun.slot]
        const casting = gun.unit && detailed ? library.get(gun.unit) : null
        const size = gun.unit ? gauge : length * mountScale(false, km)
        // Only the firing pilot receives the launcher slot. An incoming
        // missile or a late join must never play another departure.
        const tick = s?.scene?.frame
        const wave =
          run?.launch &&
          casting &&
          gun.shape === 3 &&
          s.scene?.signals?.find(
            (e) =>
              e.seq === run.launch &&
              e.ship === s.id &&
              e.unit === gun.unit &&
              tick >= e.start &&
              tick <= e.start + 1,
          )
        // A new round often first appears one simulation step after its
        // launch. Only play that step for a rack already visible at launch.
        const launch =
          wave && !releases.has(wave.seq) && (wave.start === tick || gun.lastTick <= wave.start) ? wave : null
        gun.lastTick = tick
        const hit =
          gun.shape !== 3 &&
          s?.impacts?.findLast(
            (b) =>
              b.source === s.id &&
              (b.bank ? b.bank & (1 << gun.slot) : b.effect === gun.effect) &&
              t >= b.start &&
              t - b.start < (b.effect === 'prism' ? 0.68 : 0.56),
          )
        const mark = wave?.mark || hit?.victim || active || m?.fire || m?.sensors?.fire
        const aim =
          m &&
          gun.online &&
          ((mark && lookup(mark)) ||
            (m.sensors?.tracks?.some((c) => c.id === s.selected && !c.left && !c.waiting) &&
              lookup(s.selected)))
        const axis = casting?.axis ?? fieldPivot
        const unit = size / length
        const exits = casting?.ports || mouths[gun.shape]
        const tube = aperture(wave?.seq ?? hit?.seq, gun.slot, exits.length)
        const port = exits[tube]
        // Use the chosen optical point for a shield or a station facet.
        // The receipt still owns the contact and damage. The turret only
        // follows it, including on a rolling ship or a rotating fixture.
        const tracking = !!aim
        if (tracking)
          local.subVectors(aim.position, ship.position).applyQuaternion(inverse).divideScalar(length)
        else local.set(1, 0, 0)
        let facing = -Infinity
        let chosen
        for (const h of gun.halves) {
          const score = (local.dot(h.pad.normal) * 0.46 + h.side * local.y) / Math.max(1e-8, local.length())
          if (score > facing) {
            facing = score
            chosen = h
          }
        }
        if (hit && tracking && contact) {
          lay(chosen, local, axis, unit, port)
          foot
            .copy(chosen.origin)
            .addScaledVector(chosen.bore, unit * port.z)
            .multiplyScalar(length)
            .applyQuaternion(ship.quaternion)
            .add(ship.position)
          const end = contact(hit, aim, foot)
          if (end) local.subVectors(end, ship.position).applyQuaternion(inverse).divideScalar(length)
        }
        if (tracking)
          for (const h of gun.halves) {
            h.reachable = lay(h, local, axis, unit, port)
            if (detailed && h.reachable) {
              if (h.travel?.ports !== exits || Math.abs(h.travel.unit - unit) > 1e-8)
                h.travel = limits(prior, h.pad, exits, axis, unit)
              h.reachable = h.travel.free(h.bore)
            }
          }
        let exposed = true
        if (tracking && (hit || launch)) {
          const clear = (h) => {
            if (!h.reachable) return false
            const stop = prior.intercept(h.origin, h.bore)
            return !stop || stop.point.distanceToSquared(h.origin) > local.distanceToSquared(h.origin)
          }
          const held = hit && gun.receipt === hit && gun.fired
          if (held) chosen = held
          if (!clear(chosen)) {
            const other = !held && gun.halves.find((h) => h !== chosen && clear(h))
            if (other) chosen = other
            else exposed = false
          }
          gun.receipt = hit
          gun.fired = held || (exposed ? chosen : null)
        }
        if (launch && tracking && exposed) {
          const origin = chosen.origin
            .clone()
            .addScaledVector(chosen.bore, unit * port.z)
            .multiplyScalar(length)
            .applyQuaternion(ship.quaternion)
            .add(ship.position)
          const bore = chosen.bore.clone().applyQuaternion(ship.quaternion)
          const calibre = size * (exits.length === 4 ? 0.88 : 0.62)
          const join = Math.min(0.46, (launch.end - tick) * 0.2)
          const row = {
            origin,
            bore,
            calibre,
            join,
            side: chosen.side,
            tube,
            start: launch.start,
            observed: tick,
          }
          releases.set(launch.seq, row)
          gun.discharge = row
        }
        const spent = gun.discharge
        const empty = spent && tick >= spent.observed && tick < spent.observed + 4
        if (empty) chosen = gun.halves.find((h) => h.side === spent.side) || chosen
        for (const h of gun.halves) {
          const recoil =
            h === chosen && hit && exposed && !simple
              ? 0.28 * Math.sin(Math.PI * Math.min(1, (t - hit.start) / 0.288))
              : 0
          const { point, normal } = h.pad
          foot.copy(point).multiplyScalar(length).applyQuaternion(ship.quaternion).add(ship.position)
          turn.copy(normal).applyQuaternion(ship.quaternion)
          enamel.copy(h.pad.paint || white)
          const peak = Math.max(0.1, enamel.r, enamel.g, enamel.b)
          enamel.multiplyScalar(0.91 / peak).lerp(white, 0.27)
          if (casting)
            place(4 * gun.unit, foot, rot.setFromUnitVectors(up, turn), size, selected, casting.pieces[0])
          // The opposite bank may be unable to follow a target over
          // the horizon. Return to its surveyed heading instead of
          // attempting to depress the other barrels into the deck.
          const following = tracking && h.reachable
          target.copy(following ? h.bore : h.park)
          if (simple || (following && (hit || wave)) || h.aim.dot(target) < -0.98) h.aim.copy(target)
          else if (h.aim.distanceToSquared(target) > 1e-12) {
            dir
              .copy(h.aim)
              .lerp(target, 1 - Math.exp(-dt * 19))
              .normalize()
            // Two valid endpoints do not guarantee a clear turn past a
            // mast. Lift over it, falling back to a known clear endpoint.
            const travel = detailed && h.travel?.ports === exits && h.travel
            if (travel && !travel.free(dir)) {
              dir.addScaledVector(normal, 0.38).normalize()
              if (!travel.free(dir)) dir.copy(target)
            }
            h.aim.copy(dir)
          }
          dir.copy(h.aim).applyQuaternion(ship.quaternion)
          right.crossVectors(turn, dir)
          if (right.lengthSq() < 0.00001) rot.setFromUnitVectors(aft, dir)
          else {
            right.normalize()
            top.crossVectors(dir, right)
            rot.setFromRotationMatrix(matrix.makeBasis(right, top, dir))
          }
          if (right.lengthSq() < 0.00001) spin.setFromUnitVectors(up, turn)
          else {
            hinge.crossVectors(right, turn).normalize()
            spin.setFromRotationMatrix(matrix.makeBasis(right, turn, hinge))
          }
          // The azimuth table stays on the deck. The upper slide and
          // all of its optical exits recoil together in the same frame.
          const lod = detailed ? 0 : 8
          if (casting) place(4 * gun.unit + 1, foot, spin, size, selected, casting.pieces[1])
          else place(lod, foot, spin, size, selected)
          foot.addScaledVector(turn, axis * size).addScaledVector(dir, -recoil * size)
          if (casting)
            place(
              4 * gun.unit + 2,
              foot,
              rot,
              size,
              selected,
              casting.pieces[2],
              empty && h === chosen ? spent.tube + 1 : 0,
            )
          else place(lod + gun.shape, foot, rot, size, selected)
          for (const [j, exit] of exits.entries()) {
            const tip = (h.tips[j] ??= new T.Vector3())
            tip.copy(exit).multiplyScalar(size).applyQuaternion(rot).add(foot)
          }
          h.tips.length = exits.length
        }
        if (gun.online) {
          tips.set(gun.slot, chosen.tips)
          if (!exposed) for (const tip of chosen.tips) masked.add(tip)
        }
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
  // A receipt still supplies a single event per firing slot. Rotate
  // between actual apertures, retaining the same one for its entire life.
  function muzzles(effect, mask = 0, sequence = 0) {
    return mounts
      .filter((m) => tips.has(m.slot) && (mask ? mask & (1 << m.slot) : m.effect === effect))
      .map((m) => {
        const row = tips.get(m.slot)
        return row[aperture(sequence, m.slot, row.length)]
      })
  }
  // Centre the studio camera on a real measured socket. The horizon is
  // the hull plate underneath it, including ventral/sloping surfaces.
  const sight = new T.Vector3(),
    normal = new T.Vector3(),
    tangent = new T.Vector3(),
    outboard = new T.Vector3()
  function frameGun(ship, studio, camera, azimuth, elevation, zoom, light) {
    const gun = mounts.find((g) => g.slot === studio.seat)
    const point = gun?.halves.find((h) => h.side === studio.side) || gun?.halves[0]
    if (!point) return false
    const length = ship.scale.x * 10
    const gauge = length * mountScale(!!gun.unit, studio.km || length)
    normal.copy(point.pad.normal).applyQuaternion(ship.quaternion)
    tangent.copy(point.aim).applyQuaternion(ship.quaternion).projectOnPlane(normal)
    if (tangent.lengthSq() < 0.000001)
      tangent.set(0, 0, 1).applyQuaternion(ship.quaternion).projectOnPlane(normal)
    tangent.normalize()
    outboard.crossVectors(normal, tangent).normalize()
    sight
      .copy(point.pad.point)
      .multiplyScalar(length)
      .applyQuaternion(ship.quaternion)
      .add(ship.position)
      .addScaledVector(normal, (gun.unit ? 1.05 : 0.67) * gauge)
      .addScaledVector(tangent, 0.36 * gauge)
    const distance = (gauge * zoom * (gun.unit ? 10.2 : 8.2)) / Math.min(1, camera.aspect)
    const requested = T.MathUtils.clamp(elevation + 0.36, 0.16, 1.49)
    camera.up.copy(normal)
    // A low turn around a curved deck can take the camera inside a
    // bridge. Lift the orbit until the gun is visible, keeping the scale,
    // focus point, and the pilot's requested azimuth. Cache a still view.
    const priorView = point.view
    const still =
      priorView &&
      priorView.azimuth === azimuth &&
      priorView.requested === requested &&
      priorView.distance === distance
    let pitch = still ? priorView.pitch : requested
    local
      .subVectors(sight, ship.position)
      .applyQuaternion(inverse.copy(ship.quaternion).invert())
      .divideScalar(length)
    for (;;) {
      camera.position
        .copy(sight)
        .addScaledVector(normal, distance * Math.sin(pitch))
        .addScaledVector(outboard, distance * Math.cos(pitch) * Math.cos(azimuth))
        .addScaledVector(tangent, distance * Math.cos(pitch) * Math.sin(azimuth))
      if (still || pitch >= 1.49) break
      const ray = target.subVectors(camera.position, sight).applyQuaternion(inverse).normalize()
      const obstruction = prior.intercept(local, ray)
      if (!obstruction || obstruction.point.distanceTo(local) * length >= distance) break
      pitch = Math.min(1.49, pitch + 0.095)
    }
    if (!still) point.view = { azimuth, requested, distance, pitch }
    camera.lookAt(sight)
    light?.(sight, gauge)
    return true
  }
  function inspect(ship, studio, t) {
    draw(null, ship, null, t, true, ship, studio || {})
  }
  function dispose() {
    releasePlates()
    library.reset()
    releases.clear()
    for (const item of kits.values()) {
      scene.remove(item)
      item.geometry.dispose()
      item.dispose()
    }
    kits.clear()
  }
  return {
    draw,
    muzzles,
    release: (seq) => releases.get(seq),
    clear: (tip) => !masked.has(tip),
    inspect,
    frameGun,
    dispose,
  }
}
