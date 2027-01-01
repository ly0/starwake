import { hullPoint, terminal } from './artillery.js'
import * as T from 'three'
import { flightPath, rackRound } from '../missilestream.js'
import { V, dice, smooth, altar, towerBreak, cruiseFlight } from './course.js'
import { finalVolley } from './singularity.js'
import {
  frontLine,
  column,
  patrols,
  flankingRacks,
  emitter,
  intercept,
  focus,
  fanReach,
  fanSpeed,
} from './ships.js'

// This is an exhibition score for the flight renderer. Positions are in
// world kilometres. Nothing in this module joins or sends orders to a grid.
const X = V(1, 0, 0),
  Y = V(0, 1, 0)
const e = V(),
  f = V(),
  n = V(),
  tip = V()
const arsenal = [0x75cdff, 0xff9946, 0x9f92ff, 0xff7352]

export function choreography(guns, breakup, ships, installations) {
  const { coil } = guns
  for (const ship of ships.values()) for (const slot of ship.rack?.slots || []) slot.shots.length = 0
  const bursts = [],
    salvo = []
  let serial = 116
  const hardware = (id) => ships.get(id)?.battery
  const laser = hardware('beam'),
    phase = hardware('spool'),
    lance = hardware('lance'),
    end = hardware('end')
  function align(head, target, heat = 0) {
    return head.aim(n.subVectors(target, head.point()), heat)
  }
  const rack = phase && hullPoint(ships.get('mark'), phase.point(), V(0, 0.047, 0))
  const gate = lance && column.map((_, i) => hullPoint(ships.get('column' + i), lance.point()))
  if (lance) {
    const muzzle = align(lance, column[0])
    for (const [i, p] of gate.entries())
      ships.get('column' + i).death = 55.5 + muzzle.distanceTo(p.point) / 42
  }
  const targets = []
  if (installations) {
    let p = installations.anode
    for (let i = 0; i < frontLine.length; i++) {
      const close = hullPoint(ships.get('arc' + i), p)
      targets.push(close.point)
      p = close.point
    }
  }
  const contacts = new Map()
  if (rack) contacts.set('mark', rack.point)
  for (const [i, h] of gate?.entries() || []) contacts.set('column' + i, h.point)
  for (const [i, p] of targets.entries()) contacts.set('arc' + i, p)
  const spread = hardware('cone') && patrols.map((_, i) => hullPoint(ships.get('guard' + i), emitter))
  for (const [i, h] of spread?.entries() || []) {
    const id = 'guard' + i
    ships.get(id).death = 94 + (emitter.x - h.point.x) / fanSpeed
    contacts.set(id, h.point)
  }
  for (const [id, a] of ships) {
    if (!Number.isFinite(a.death)) continue
    const size = a.size
    bursts.push({
      victim: id,
      model: a.model,
      seq: serial++,
      type: 'ship',
      size,
      center: a.start.toArray(),
      start: a.death,
      ignite: a.death,
      duration: 2.34 + 0.82 * Math.sqrt(size),
      motion: [0, 0, 0],
      focus: 2,
    })
  }
  // Use the numbered galleries, including their measured outward rake.
  // Keep separate inertial start points even for a late camera entry.
  function launch(id, bank, target, at, life, band, key, count, ally = true) {
    const silo = ships.get(id).rack
    for (let i = 0; i < count; i++) {
      const slot = i
      const { from, axis } = silo.mouth(slot)
      const foe = ships.get(target)
      const aim = V(0, 0.013 + (i - 2) * 0.016, Math.sin(7.129 * key) * 0.063)
      const contact = terminal(foe, from, aim)
      // High and low banks fan out away from the fleet's centre
      // before turning in. Keep the initial roll tied to the rack.
      const roll = Math.atan2(-axis.x * (from.z - 8), from.y)
      // Roll each wing away from the nearest crossing escort. The
      // forward gallery also spreads its three parallel launch rails.
      const descent = bank === 2 ? 0.581 : 0.174 * smooth(-foe.start.y, 0.5, 2.1)
      const rail = silo.slots[slot]
      // The ramp projects another 0.544 lock lengths beyond the lip.
      // Ignition is measured from the tail bell, not the warhead.
      const travel =
        (rail.lip.clone().sub(rail.start).dot(rail.axis) + 0.55 * rail.length) * ships.get(id).size +
        (rackRound.nose - rackRound.tail) * rackRound.calibre +
        0.049
      const series = {
        open: 0,
        seq: 100 + key * 7,
        axis,
        release: {
          travel,
          load: 0.575 / life,
          feed:
            (rackRound.nose - rackRound.tail) * rackRound.calibre + 0.208 * rail.length * ships.get(id).size,
          at: Math.min(0.086, (2 * travel) / (0.548 * from.distanceTo(contact.point))),
        },
        bank: roll + 0.26 * Math.sin(3.239 * key) - descent - 0.107 * rail.track + 0.097 * axis.z,
      }
      const q = { seq: series.seq + i, ship: id, mark: target, start: i, end: i + life * 5 }
      const round = {
        from,
        slot,
        to: contact.point,
        normal: contact.normal,
        at: at + i * 0.21,
        ready: at - 1.12,
        life,
        band,
        ally,
        q,
        series,
      }
      rail.shots.push(round)
      salvo.push(round)
    }
  }
  if (ships.has('salvo')) {
    for (let i = 0; i < 4; i++) launch('salvo', i, 'screen' + i, 11.12 + i * 1.46, 5.13, i + 1, i, 5)
    for (let j = 0; j < flankingRacks.length; j++) {
      for (let side = 0; side < 2; side++) {
        const i = (j + side) % 4
        // Match the flagship's cadence. A faster return flight must
        // not overtake a preceding torpedo while still beside the rail.
        const at = 11.14 + 0.18 * j + 1.46 * side
        launch(
          'tube' + j,
          side,
          'screen' + i,
          at,
          16.25 + i * 1.46 - at + 0.18 * side,
          0,
          20 + j * 2 + side,
          5,
        )
      }
    }
    for (let j = 0; j < 4; j++) {
      launch('screen' + j, 0, 'tube' + j, -2.24 + j * 1.49, 4.7, 4 - j, j + 5, 4, false)
      launch('salvo', j, 'screen' + j, -1.56 + j * 1.83, 4.46, j + 1, j + 10, 5)
    }
    launch('tube1', 0, 'column1', -2.74, 5.24, 2, 15, 5)
    launch('screen2', 0, 'spool', -2.28, 4.68, 4, 16, 4, false)
  }
  // Prime the whole bank behind closed doors, but never put a
  // second round on a rail still holding a previous wave.
  for (const ship of ships.values()) {
    for (const { shots } of ship.rack?.slots || []) {
      shots.sort((a, b) => a.at - b.at)
      for (let i = 1; i < shots.length; i++) shots[i].ready = Math.max(shots[i].ready, shots[i - 1].at + 0.04)
    }
  }
  const opening = [
    ['lance', 'column2', 'pulse', 0x8cdeff],
    ['column3', 'spool', 'shard', 0xff8347],
    ['screen0', 'lance', 'shard', 0xff4d3e],
    ['spool', 'mark', 'pulse', 0x87beff],
  ]
  for (const round of salvo) if (round.at > 10) contacts.set(round.q.mark, round.to)
  for (const b of bursts) {
    const p = contacts.get(b.victim)
    if (!p) continue
    b.puncture = p.toArray()
    b.from = p.clone().sub(ships.get(b.victim).start).toArray()
  }
  const active = { ruptures: [] }
  const lead = salvo[0]
  const project = lead && flightPath(lead.from, lead.to, lead.q, lead.series)
  function followMissile(t) {
    const phase = Math.max(0, (t - lead.at) / lead.life)
    const approach = 1 - smooth(t, 10, lead.at)
    const aim = project(V(), phase)
    const forward = project(V(), phase + 0.002)
      .sub(aim)
      .normalize()
    aim.addScaledVector(forward, -rackRound.nose * rackRound.calibre)
    const side = V(-forward.z, 0, forward.x).normalize()
    const up = V().crossVectors(side, forward)
    const part = smooth(t, 12.1, 15.83)
    const release = 1 - smooth(t, 11.15, 11.87)
    const eye = aim
      .clone()
      .addScaledVector(forward, -0.142 - 2.18 * part + 0.761 * release + 0.762 * approach)
      .addScaledVector(side, 0.164 + 0.73 * part + 0.148 * release - 0.427 * approach)
      .addScaledVector(up, 0.093 - 0.141 * (t - 11.59) + part * 0.67 + 0.023 * release - 0.244 * approach)
    aim
      .addScaledVector(forward, 0.043 + part * 1.65 - 0.051 * release)
      .addScaledVector(up, 0.009 + part * 0.18 - 0.128 * release + 0.077 * approach)
      .addScaledVector(side, -0.051 * release + 0.061 * approach)
    return { eye, aim }
  }
  let lightweight = false
  function losses(t, camera, h, quiet, sun) {
    // A paused quality switch can occur inside a break. Release the previous
    // shell leases and resample the active ship attitudes in the new mode.
    if (lightweight !== quiet) {
      lightweight = quiet
      breakup.clear()
      for (const b of bursts) if (b.model >= 0) b.rotation = null
    }
    const field = active.ruptures
    field.length = 0
    for (const b of bursts) {
      if (t < b.ignite || t >= b.ignite + b.duration) {
        if (b.model >= 0) b.rotation = null
        continue
      }
      field.push(b)
    }
    // The full interceptor wave can overlap. Capture every shell at impact,
    // including the ones that enter the frame later. Cloud budgets stay fixed.
    breakup.snapshot(active, ships, null, null, quiet, patrols.length)
    breakup.draw(active, camera, t, h, false, sun, quiet ? 2 : 6)
    if (!quiet && field.length) breakup.prepareNext(t)
  }
  // Moving escorts fire from their pose at release. A projectile does
  // not continue to move sideways with the firing ship after that frame.
  const startPose = new T.Object3D(),
    endPose = new T.Object3D()
  function poseAt(actor, t, out) {
    out.rotation.order = actor.obj.rotation.order
    out.position.copy(actor.start)
    out.quaternion.copy(actor.obj.quaternion)
    actor.run?.(out, t)
    return out
  }
  const checkPose = new T.Object3D()
  const segment = new T.Line3()
  const foot = V(),
    along = V(),
    counter = new T.Quaternion()
  function obscured(from, to, start, flight, a, b) {
    if (installations?.cut.blocks(from, to)) return true
    segment.set(from, to)
    for (const c of ships.values()) {
      if (c === a || c === b || c.death <= start) continue
      const fraction = segment.closestPointToPointParameter(c.obj.position, true)
      const time = start + flight * fraction
      if (c.death <= time) continue
      const { position, quaternion } = poseAt(c, time, checkPose)
      segment.closestPointToPoint(position, true, foot)
      if (foot.distanceToSquared(position) > c.size * c.size * 0.59) continue
      counter.copy(quaternion).invert()
      foot.copy(from).sub(position).applyQuaternion(counter).divideScalar(c.size)
      along.subVectors(to, from).applyQuaternion(counter).divideScalar(c.size)
      const hit = c.skin.intercept(foot, along)
      if (hit && hit.point.distanceToSquared(foot) < along.lengthSq()) return true
    }
    return false
  }
  function shot(a, b, event, hue, t, age, flight) {
    const light = event.effect === 'prism'
    const source = poseAt(a, light ? t : t - age, startPose)
    const target = poseAt(b, light ? t : t - age + flight, endPose)
    const head = a.battery
    const pivot = head.pivot
      .clone()
      .multiplyScalar(a.size)
      .applyQuaternion(source.quaternion)
      .add(source.position)
    const hit = hullPoint(b, pivot, V(), target)
    const dir = hit.point.clone().sub(pivot).normalize()
    const bearing = dir.clone().applyQuaternion(source.quaternion.clone().invert())
    if (bearing.x < 0.51) return
    const outside = head.pivot.clone().addScaledVector(bearing, head.reach / a.size)
    if (a.skin.intercept(outside, bearing)) return
    const from = pivot.addScaledVector(dir, head.reach)
    if (obscured(from, hit.point, light ? t : t - age, light ? 0 : flight, a, b)) return
    head.aim(dir, Math.exp(-age * 14))
    guns.fire(event, from, hit.point, a.size, hue, age, flight)
    if (age >= flight) guns.hit(event, hit.point, hit.normal, b.size, hue, age - flight, true)
  }
  function crossfire(t) {
    if (t > 63 || !ships.has('flank0')) return
    if (t < 10)
      for (const [i, [from, to, effect, hue]] of opening.entries()) {
        const round = t * 1.073 + 0.271 * i + 0.118
        const age = (round % 1) / 1.073
        if (age > 0.851) continue
        const event = {
          effect,
          seq: 4433 + i * 83 + Math.floor(round),
          amount: 77,
          optics: effect === 'shard' ? { artillery: true } : { rail: true },
        }
        shot(ships.get(from), ships.get(to), event, hue, t, age, 0.536)
      }
    for (let i = 0; i < 48; i++) {
      const a = ships.get('flank' + i)
      const b = ships.get('flank' + ((13 * i + 11) % 48))
      const period = 1.91 + dice(i + 921) * 3.2
      const round = t / period + 0.89 * dice(i + 17)
      const age = (round % 1) * period
      if (age > 0.634) continue
      const mode = (i + Math.floor(round)) % 7
      const effect = mode === 0 ? 'prism' : mode < 4 ? 'pulse' : 'shard'
      const hue = arsenal[(a.side < 0 ? 1 : 0) + (mode % 2) * 2]
      const event = { effect, seq: 7511 + i + Math.floor(round) * 71, amount: 15 }
      shot(a, b, event, hue, t, age, effect === 'prism' ? 0.001 : 0.336)
    }
  }
  function torpedoes(t) {
    for (const { from, to, ready, at, life, band, ally, q, normal, series } of salvo) {
      const age = t - at
      if (t < ready || age > life + 1.6) continue
      guns.torpedo(q, from, to, age / life, ally, tip, null, series)
      if (age >= life) {
        n.copy(normal)
        const elapsed = age - life
        if (!band) {
          coil.light(to, 0.37, 0xff9668, 0.91 * Math.exp(-18 * elapsed))
          continue
        }
        coil.impact(to, n, q.start === 0 ? 1.55 : 0.87, band, elapsed, q.seq)
        guns.hit({ seq: q.seq, effect: 'tide', amount: 55, band }, to, n, 2.3, 0xf6b664, elapsed, band === 1)
      }
    }
  }
  function phaseFire(t) {
    if (!phase || t < 25 || t >= 33.18) return
    const aim = rack.point
    const hue = 0xff5731
    for (let i = 0; i < 4; i++) {
      const level = (i + 1) / 4
      const age = t - 26.66 - i * 1.95
      if (age < -1.2 || age > 1.18) continue
      const gain = (1 - smooth(age, 0.36, 1.18)) * (0.51 + level)
      const from = align(phase, aim, gain * smooth(age, -1.2, 0))
      if (age < 0) coil.light(from, 0.117, hue, 0.261 * (1 + age / 1.2))
      else {
        coil.laser(from, aim, 0.012 + 0.022 * level, hue, gain, age)
        f.copy(aim).addScaledVector(rack.normal, 0.047)
        coil.light(f, 0.311 + 0.27 * level, 0xffb169, gain)
        if (age < 0.43)
          guns.hit({ effect: 'prism', seq: 530 + i, amount: 171 }, aim, rack.normal, 2.32, hue, age, false)
        break
      }
    }
  }
  function returnStroke(t) {
    if (t < 38 || t > 47 || !installations) return
    const socket = installations.anode
    if (t < 43.2)
      coil.light(socket, 0.267 + 0.447 * smooth(t, 38, 43.2), 0x62d6ff, 1.614 * smooth(t, 38, 43.2))
    for (const [i, p] of targets.entries()) {
      coil.arc(i ? targets[i - 1] : socket, p, 0.177, 0x60a6ff, t - 43.2 - i * 0.336, 1.38, i * 13)
    }
  }
  function beam(t) {
    if (t < 50 || t > 61 || !lance) return
    const age = t - 55.5
    const gain = 1 - smooth(age, 1.86, 3.14)
    const power = gain * smooth(age, -5.5, 0)
    const from = align(lance, column[0], power)
    if (age < 0) coil.light(from, 0.091 + 0.15 * power, 0x64cfff, power * 0.287)
    if (age < 0) return
    tip.copy(from).addScaledVector(X, Math.min(81, age * 42))
    coil.laser(from, tip, 0.089, 0x49c9ff, 1.77 * gain, age, false)
    if (age < 81 / 42) coil.light(tip, 0.46, 0x7de7ff, gain)
    for (const [i, h] of gate.entries()) {
      const dt = t - ships.get('column' + i).death
      if (dt > 0) coil.light(h.point, 1.213, 0x77cfff, Math.exp(-dt * 5) * 1.723)
    }
  }
  function disrupt(t) {
    if (t < 78 || t > 90) return
    const source = align(hardware('pulse'), intercept, smooth(t, 78, 83) * (1 - smooth(t, 83, 84)))
    if (t < 83) coil.light(source, 0.079, 0x5d8cff, 0.39 * smooth(t, 80.43, 83))
    else {
      const r = 10.18 * (t - 83)
      const power = 1 - smooth(t, 84.3, 89)
      coil.globe(source, Y, r, 0x4f8cff, 1.62 * power, t, 1)
      coil.sheet(source, Y, r, 0x78cdff, power, t, 5)
      for (const [i, p] of patrols.entries()) {
        const dt = t - 83 - p.distanceTo(source) / 10.18
        if (dt > 0) coil.impact(p, Y, 1.19, 1, dt, i)
      }
    }
  }
  function fan(t) {
    if (t < 89 || t > 100) return
    const p = focus
    const source = hardware('cone')
      ? align(hardware('cone'), p, smooth(t, 89, 94) * (1 - smooth(t, 98, 100)))
      : emitter
    if (t < 94) coil.light(source, 0.219, 0xff9231, smooth(t, 89, 94) * 0.47)
    else {
      const age = t - 94
      const power = (1 - smooth(age, 3.81, 5.79)) * (0.27 + 0.73 * smooth(age, 0.03, 0.42))
      const fraction = Math.min(1, (age * fanSpeed) / fanReach)
      tip.lerpVectors(source, p, fraction)
      const radius = 24 * fraction
      for (let j = 0; j < 65; j++) {
        const s = dice(j + 781)
        coil.filament(
          source,
          tip,
          0.113 + 0.39 * s,
          0xff8d32,
          (0.062 + 0.62 * s ** 3) * power,
          t,
          4,
          radius * Math.sqrt(dice(j + 11)),
          j,
        )
      }
      // Searing fragments ride the pressure front. Each target meets
      // that front at its own axial depth, inside the growing cone.
      for (const [i, center] of patrols.entries()) {
        const end = spread?.[i].point || center
        const f = (source.x - end.x) / fanSpeed
        if (age > f + 0.74) continue
        const strength = 1 - smooth(age, f, f + 0.74)
        const until = Math.min(age / f, 1)
        e.lerpVectors(source, end, until)
        n.lerpVectors(source, end, Math.max(0, until - 0.21))
        // Individual streams overlap at the iris. As the wave opens,
        // their separated impact leaders resolve into distinct strokes.
        const exposure = smooth(age, 0.031, 0.48)
        coil.filament(
          n,
          e,
          0.035 + 0.056 * exposure,
          0xffa24b,
          strength * (0.11 + 1.72 * exposure),
          t,
          1,
          0.19 * exposure,
          i,
        )
        if (age >= f) coil.impact(end, X, 1.29, 4, age - f, i)
      }
      coil.light(source, 0.37 + 3.23 * smooth(age, 0.27, 0.75), 0xffb530, power * 1.26)
    }
  }
  function final(t) {
    if (t < 101 || !end || t > towerBreak + 1.4) return
    let heat = 0
    for (const { at, q, from, series } of finalVolley) {
      const age = t - at
      if (age < -0.36) continue
      heat = Math.max(heat, smooth(age, -0.28, 0) * (1 - smooth(age, 0.09, 0.42)))
      guns.torpedo(q, from, altar, age / cruiseFlight, true, tip, null, series)
      if (age >= cruiseFlight) {
        const normal = n.subVectors(from, altar).normalize()
        coil.impact(altar, normal, 4.8, 3, age - cruiseFlight, q.seq)
        guns.hit({ seq: q.seq, effect: 'tide', amount: 22859 }, altar, normal, 15, 0xffbb69, age - cruiseFlight, false)
      }
    }
    const muzzle = align(end, altar, heat)
    if (heat) coil.light(muzzle, 0.47, 0x9ac2ff, 0.81 * heat)
  }
  function reset(t) {
    // A seek must not leave the gun tracking a previous frame.
    for (const a of ships.values()) {
      a.rack?.open(t)
      a.battery?.park()
    }
  }
  function play(t, camera, h, quiet, sun) {
    reset(t)
    losses(t, camera, h, quiet, sun)
    crossfire(t)
    torpedoes(t)
    phaseFire(t)
    returnStroke(t)
    beam(t)
    installations?.cut.update(t, laser, coil)
    disrupt(t)
    fan(t)
    final(t)
    installations?.vent(t, camera, coil, quiet)
    guns.finish(t, active.ruptures, ships, 14)
  }
  return { play, followMissile, salvo, rack }
}
