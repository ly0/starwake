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
    const { aperture } = await import('/siege/singularity.js')
    const { V, altar, cutStart, portBreak } = await import('/siege/course.js')
    const { flightPath, rackRound } = await import('/missilestream.js')
    const { ships } = await flotilla(new T.Scene())
    arm(ships, {})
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
      const from = head.aim(ray)
      if (expected) near(from, expected)
      near(head.tip.getWorldPosition(V()), from)
      near(V(0, 0, 1).applyQuaternion(head.tip.getWorldQuaternion(new T.Quaternion())), ray)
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
    for (const round of salvo) {
      const actor = ships.get(round.q.ship)
      const { from, axis } = actor.rack.mouth(round.slot)
      near(from, round.from)
      near(axis, round.series.axis)
      const width = actor.rack.unit
      check(width * 0.86 > rackRound.calibre * rackRound.fin * 2, 'fin clearance')
      check(width * 2 > rackRound.calibre * (rackRound.nose - rackRound.tail), 'tube depth')
      actor.rack.open(round.at)
      const I = new T.Matrix4(),
        J = new T.Matrix4()
      actor.rack.caps.getMatrixAt(2 * round.slot, I)
      actor.rack.caps.getMatrixAt(2 * round.slot + 1, J)
      check(Math.abs(I.elements[10]) < 0.02 && Math.abs(J.elements[10]) < 0.02, 'closed tube')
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
    return { checks, found, count: salvo.length, paths: salvo.length * 5, samples }
  })
  assert.equal(r.count, 105)
  assert.deepEqual(r.found, [])
  assert(r.checks > 10000)
  console.log('PASS muzzle axes, launch doors and missile clearances', r.paths, 'paths', r.samples, 'steps')
}
