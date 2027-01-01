import assert from 'node:assert/strict'

// Use the real detailed Chrome hulls behind the training entrance. Walk
// each scheduled round in the moving frame of every nearby vessel, including
// the launcher's own armour. Sample the tip and four extreme fin rays.
export async function trial(page) {
  const r = await page.evaluate(async () => {
    const T = await import('three')
    const { flotilla, origin, column, intercept, emitter, focus } = await import('/siege/ships.js')
    const { arm } = await import('/siege/artillery.js')
    const { choreography } = await import('/siege/volley.js')
    const { incision } = await import('/siege/incision.js')
    const { ringPort } = await import('/siege/ringport.js')
    const { aperture, finalVolley } = await import('/siege/singularity.js')
    const { V, altar, cutStart, portBreak } = await import('/siege/course.js')
    const { flightPath, rackRound, motorPower } = await import('/missilestream.js')
    const { ships } = await flotilla(new T.Scene())
    const skinOf = (id) => ships.get(id).obj.userData.solid.children[0].children[0].geometry
    const intact = skinOf('mark')
    const plate = skinOf('salvo')
    arm(ships)
    if (skinOf('mark') !== intact || skinOf('salvo') === plate || skinOf('screen1') !== skinOf('tube2'))
      throw Error('reload bores must be local to launch hulls')
    const { salvo, rack } = choreography({}, null, ships)
    const check = (ok, what) => {
      if (!ok) throw Error(what)
    }
    const near = (a, b) =>
      check(a.distanceTo(b) < 0.00001, 'axis mismatch ' + a.toArray() + ' ' + b.toArray())
    function aim(id, point, expected) {
      const actor = ships.get(id)
      const head = actor.battery
      const ray = point.clone().sub(head.point()).normalize()
      const from = head.aim(ray, 1)
      if (expected) near(from, expected)
      near(head.tip.getWorldPosition(V()), from)
      near(V(0, 0, 1).applyQuaternion(head.tip.getWorldQuaternion(new T.Quaternion())), ray)
      actor.obj.updateMatrixWorld(true)
      const cast = new T.Raycaster(from.clone(), ray.clone(), 1e-6, actor.size)
      const attached = actor.obj.children.filter((c) => c !== actor.obj.userData.solid)
      const [block] = cast.intersectObjects(attached)
      check(!block, id + ' emitter blocked by ' + block?.object.name)
      if (id === 'end') {
        // The three tubes have a recessed steel breech and an open bore.
        // Probe the rim, then sweep the round's fin radius out of the cell.
        const unit = actor.size / 1000
        const span = (rackRound.nose - rackRound.tail) * rackRound.calibre
        const aft = ray.clone().negate()
        check(finalVolley.length === 3, 'missing cruise cell')
        for (const { from: cell, series } of finalVolley) {
          near(series.axis, ray)
          const radial = cell.clone().sub(from).normalize()
          cast.set(cell, aft)
          const [floor] = cast.intersectObject(head.gun)
          check(floor && floor.distance > span && floor.distance < head.reach, 'no breech behind missile')
          for (let j = 0; j < 16; j++) {
            const side = radial.clone().applyAxisAngle(ray, j * Math.PI / 8)
            const lip = cell.clone().addScaledVector(side, unit * 3.6)
            cast.set(lip.clone().addScaledVector(ray, unit), aft)
            const [ring] = cast.intersectObject(head.gun)
            check(ring && Math.abs(ring.distance - unit) < 1e-4, 'missing launch collar')
            const fin = cell.clone().addScaledVector(side, rackRound.calibre * rackRound.fin)
            cast.set(fin.addScaledVector(aft, span), ray)
            const [hit] = cast.intersectObjects(attached)
            check(!hit, 'cruise fin crosses ' + hit?.object.name)
          }
        }
      } else {
        cast.set(from, ray.clone().negate())
        const [glass] = cast.intersectObject(head.gun)
        check(
          glass && glass.distance < head.reach && glass.object.material.isShaderMaterial,
          id + ' no exposed optical surface',
        )
      }
      const inv = actor.obj.quaternion.clone().invert()
      const start = from.clone().sub(actor.obj.position).applyQuaternion(inv).divideScalar(actor.size)
      check(!actor.skin.intercept(start, ray.applyQuaternion(inv)), id + ' self occlusion')
    }
    aim('lance', column[0], origin)
    aim('cone', focus, emitter)
    aim('end', altar, aperture)
    aim('pulse', intercept, intercept)
    aim('spool', rack.point)
    const cut = incision(ringPort(), ships.get('beam').battery.point())
    for (let i = 0; i <= 64; i++) aim('beam', cut.ray(cutStart + ((portBreak - cutStart) * i) / 64).point)
    const samples = 156
    const a = V(),
      b = V(),
      dir = V(),
      local = V(),
      next = V()
    const found = []
    const inv = new T.Quaternion()
    const bodies = Array.from(ships)
    const pose = new T.Object3D()
    function localAt(actor, p, t, out) {
      pose.rotation.order = actor.obj.rotation.order
      pose.quaternion.copy(actor.obj.quaternion)
      pose.position.copy(actor.start)
      actor.run?.(pose, t)
      return out
        .copy(p)
        .sub(pose.position)
        .applyQuaternion(inv.copy(pose.quaternion).invert())
        .divideScalar(actor.size)
    }
    let checks = 0
    const qrot = new T.Quaternion(),
      z = V(0, 0, 1),
      vel = V(),
      temp = V()
    // A swept cylinder larger than the four vanes. Include the moving
    // meshes and their lamps, which are deliberately absent from skin.
    const used = new Set()
    const width = (rackRound.fin + 0.001) * rackRound.calibre
    const length = (rackRound.nose - rackRound.tail) * rackRound.calibre
    const clearance = new T.Raycaster()
    let lanes = 0
    function chamber(round) {
      const { q, slot, at, life, series, from, to } = round
      const actor = ships.get(q.ship)
      const { obj, rack, size } = actor
      const { axis, release } = series
      const { index, up, right, lip, rail, length: scale } = rack.slots[slot]
      const key = q.ship + ' / ' + slot
      const flight = flightPath(from, to, q, series)
      check(round.ready <= at - release.load * life, 'late loader ' + key)
      for (const other of rack.slots[slot].shots) {
        if (other.at < at) check(round.ready > other.at, 'double load ' + key)
      }
      for (const neighbour of rack.slots) {
        if (neighbour.index !== index || neighbour.rail === rail) continue
        check(
          neighbour.rail.position.distanceTo(rail.position) * size > width * 2,
          'overlapping rails ' + key,
        )
      }
      const rear = flight(V(), -release.load).addScaledVector(axis, -length)
      near(rear, from.clone().addScaledVector(axis, -release.feed - length))
      const lipWorld = obj.localToWorld(lip.clone())
      const ignition = flight(V(), release.at).addScaledVector(axis, -length)
      near(ignition, from.clone().addScaledVector(axis, release.travel - length))
      check(ignition.clone().sub(lipWorld).dot(axis) > scale * size * 0.544, 'ignition over deck ' + key)
      check(
        !motorPower(series, -release.load) &&
          !motorPower(series, release.at) &&
          motorPower(series, release.at + 0.013) === 1,
        'burn timing ' + key,
      )
      const gates = ['Flight doors', 'Flight door lights'].map((name) => obj.getObjectByName(name))
      const ready = () => gates.every((g) => g.morphTargetInfluences[index] > 0.9999)
      for (const age of [-release.load * life, -0.23, 0, 0.04]) {
        rack.open(at + age)
        check(ready(), 'closed during transfer ' + key)
      }
      const coil = rack.slots[slot].induction
      check(coil.amp.value > 0, 'inactive track ' + key)
      const armature = flight(V(), 0.04 / life).addScaledVector(axis, -0.5 * length)
      check(
        Math.abs(armature.sub(lipWorld).dot(axis) / (scale * size) - coil.at.value) < 1e-5,
        'induction slip ' + key,
      )
      if (used.has(rail)) return
      used.add(rail)
      obj.updateMatrixWorld(true)
      const hardware = [...gates, ...obj.children.filter((child) => /^(装填井|弹射导轨)/.test(child.name))]
      check(hardware.includes(rail), 'missing cradle ' + key)
      const faces = new Map()
      for (const group of hardware)
        group.traverse((m) => {
          if (m.isMesh && !faces.has(m.material)) {
            faces.set(m.material, m.material.side)
            m.material.side = T.DoubleSide
          }
        })
      const d = rear.distanceTo(ignition)
      clearance.far = d
      const fore = up.clone().applyQuaternion(obj.quaternion)
      const lateral = right.clone().applyQuaternion(obj.quaternion)
      rack.open(-99)
      clearance.set(rear.clone().addScaledVector(lateral, 0.57 * width), axis)
      check(clearance.intersectObject(gates[0]).length, 'gate misses closed path ' + key)
      rack.open(at)
      for (let j = -1; j < 32; j++) {
        const angle = (j * Math.PI) / 16
        const r = j < 0 ? 0 : width
        const start = rear
          .clone()
          .addScaledVector(fore, r * Math.cos(angle))
          .addScaledVector(lateral, r * Math.sin(angle))
        clearance.set(start, axis)
        const [hit] = clearance.intersectObjects(hardware)
        check(!hit, 'fouled ' + key + ' ray ' + j + ' ' + hit?.object.name + ' at ' + hit?.distance)
        const p = obj.worldToLocal(start.clone())
        const h = actor.skin.intercept(p, rack.slots[slot].axis)
        check(!h || h.point.distanceTo(p) * size > d, 'plating in tube ' + key + ' ray ' + j)
        lanes++
      }
      for (const [mat, side] of faces) mat.side = side
    }
    for (const round of salvo) {
      const { from, axis } = ships.get(round.q.ship).rack.mouth(round.slot)
      near(from, round.from)
      near(axis, round.series.axis)
      chamber(round)
    }
    // A later wave takes a shorter route. Check the space between
    // simultaneous rounds, even the ones already under way on entry.
    // Enclose the whole body and fins in a capsule following the same
    // finite-difference heading used by the instanced rocket renderer.
    const flights = salvo.map(({ from, to, q, series, at, life, ready }) => ({
      seq: q.seq,
      at,
      ready,
      life,
      axis: series.axis,
      path: flightPath(from, to, q, series),
      nose: V(),
      tail: V(),
      aft: V(),
    }))
    const line = new T.Line3(),
      ray = new T.Ray(),
      pa = V(),
      pb = V()
    const startTime = Math.min(...flights.map((f) => f.ready))
    const endTime = Math.max(...flights.map((f) => f.at + f.life))
    const active = []
    let pairs = 0,
      closest = Infinity
    for (let tick = Math.floor(startTime * 240); tick <= Math.ceil(endTime * 240); tick++) {
      const t = tick / 240
      active.length = 0
      for (const a of flights) {
        if (t < a.ready || t >= a.at + a.life) continue
        const phase = (t - a.at) / a.life
        a.path(a.nose, phase)
        a.aft.subVectors(a.path(a.tail, phase - 0.004), a.nose)
        if (a.aft.lengthSq() < 1e-12) a.aft.copy(a.axis).negate()
        else a.aft.normalize()
        a.tail.copy(a.nose).addScaledVector(a.aft, length)
        ray.set(a.nose, a.aft)
        for (const b of active) {
          pairs++
          if (a.nose.distanceToSquared(b.nose) > (2 * (width + length)) ** 2) continue
          ray.distanceSqToSegment(b.nose, b.tail, pa, pb)
          if (pa.distanceToSquared(a.nose) > length ** 2) {
            pa.copy(a.tail)
            line.set(b.nose, b.tail).closestPointToPoint(pa, true, pb)
          }
          const d = pa.distanceTo(pb)
          closest = Math.min(closest, d)
          check(d > 2 * width, 'crossed flights ' + a.seq + ' and ' + b.seq + ' at ' + t)
        }
        active.push(a)
      }
    }
    for (let side = 0; side < 5; side++)
      for (const round of salvo) {
        const { from, to, q, series, life, at } = round
        const path = flightPath(from, to, q, series)
        const poseAt = (out, u) => {
          path(out, u)
          if (side === 0) return
          vel.copy(out).sub(path(temp, Math.max(0, u - 0.004)))
          if (vel.length() < 1e-8) vel.copy(series.axis)
          const az = (side - 1) * Math.PI * 0.5 + rackRound.roll
          const arm = V(
            rackRound.fin * Math.cos(az),
            rackRound.fin * Math.sin(az),
            rackRound.sweep - rackRound.nose,
          ).multiplyScalar(rackRound.calibre)
          qrot.setFromUnitVectors(z, vel.normalize())
          out.add(arm.applyQuaternion(qrot))
        }
        poseAt(a, 0)
        if (!side) {
          near(a, from)
          near(path(V(), 1), to)
          near(path(V(), 0.001).sub(from).normalize(), series.axis)
        }
        const touched = new Set()
        for (let j = 1; j <= samples; j++) {
          const f = j / samples
          poseAt(b, f)
          const t = at + f * life
          for (const [id, r] of bodies) {
            if (r.death < t || touched.has(id) || r.start.x > 32) continue
            localAt(r, a, t - life / samples, local)
            if (local.length() > 0.85 + a.distanceTo(b) / r.size) continue
            localAt(r, b, t, next)
            const d = dir.subVectors(next, local).length()
            if (d < 1e-10) continue
            const hit = r.skin.intercept(local, dir)
            checks++
            if (hit && hit.point.distanceTo(local) < d - 0.00001) {
              const row = {
                side,
                seq: q.seq,
                src: q.ship,
                tgt: q.mark,
                block: id,
                t: +t.toFixed(3),
                f: +f.toFixed(4),
              }
              found.push(row)
              touched.add(id)
            }
          }
          a.copy(b)
        }
      }
    return { lanes, checks, pairs, closest, found, count: salvo.length, paths: salvo.length * 5, samples }
  })
  assert.equal(r.count, 105)
  assert.equal(r.lanes, 41 * 33)
  assert.deepEqual(r.found, [])
  assert(r.checks > 10000)
  assert(r.pairs > 3000000 && Number.isFinite(r.closest))
  console.log(
    'PASS staggered salvos at 240 Hz',
    r.pairs,
    'pairs, closest axes',
    (r.closest * 1000).toFixed(3),
    'm',
  )
  console.log(
    'PASS muzzle axes, launch doors and missile clearances including three XL cruise tubes',
    r.lanes,
    'sweeps',
    r.paths,
    'paths',
    r.samples,
    'steps',
  )
}
