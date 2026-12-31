import { aperture as lens } from './singularity.js'
import * as T from 'three'
import { leadFlight } from '../missilestream.js'
import {
  V,
  dice,
  smooth,
  polar,
  fortress,
  port,
  altar,
  ringFailure,
  portBreak,
  towerBreak,
  coreFlight,
} from './course.js'
import {
  frontLine,
  column,
  patrols,
  anchor,
  flankingRacks,
  volleyTargets,
  thunder,
  origin,
  contactTime,
  blade,
  dread,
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
  tip = V(),
  light = V()
const rack = dread.clone().addScaledVector(X, 1.71)
const turret = blade.clone().addScaledVector(X, 7.12)
const arsenal = [0x75cdff, 0xff9946, 0x9f92ff, 0xff7352]

// Smaller fuel lines part in sequence around the wheel and propagate
// outwards from the causeway. Their trajectories are absolute functions
// of time, even when the viewer scrubs backwards through the rupture.
function pressureLeaks(coil) {
  const sites = []
  function leak(point, normal, at, size, key) {
    const direction = normal.normalize()
    const jets = []
    for (let i = 0; i < 10; i++) {
      const seed = key * 613 + i * 97
      const vector = V(dice(seed) - 0.5, dice(seed + 5) - 0.5, dice(seed + 2) - 0.5).addScaledVector(
        direction,
        0.49 + 0.51 * dice(seed + 41),
      )
      jets.push({
        vector,
        delay: dice(seed + 8) * 0.24,
        speed: 0.46 + dice(seed + 7) * 1.49,
        heat: dice(seed + 9),
        width: 0.0013 + 0.0061 * dice(seed + 11),
      })
    }
    sites.push({ point, direction, at, size, jets, key })
  }
  for (let i = 0; i < 24; i++) {
    const angle = (2 * Math.PI * i) / 24
    const p = polar(angle, 10.63, 1.15)
    leak(p, p.clone().sub(port), portBreak + ringFailure(i) - 0.24, 3.16 + dice(i + 16) * 2.2, i)
  }
  for (let i = 0; i < 32; i++) {
    const sign = i % 2 ? 1 : -1
    const x = sign * (47 + 39 * dice(i + 113)),
      y = -64 + 145 * dice(i + 213)
    const p = fortress(x, y, 37 + 14 * dice(i + 719))
    const delay = (sign > 0 ? 1.08 : 0) + 0.022 * Math.abs(y) + 0.013 * Math.abs(x) + i * 0.196
    leak(
      p,
      p
        .clone()
        .sub(altar)
        .add(V(-32, 0, 17)),
      towerBreak + delay,
      31 + 41 * dice(i + 61),
      57 + i,
    )
  }
  return (t) => {
    for (const { point, direction, at, size, jets, key } of sites) {
      const fraction = (t - at) / (size < 8 ? 3.32 : 7.96)
      if (fraction <= 0 || fraction >= 1) continue
      const fade = 1 - smooth(fraction, 0.1, 0.92)
      const blast = fade * (1 - Math.exp(-fraction * 68))
      const r = size * (0.044 + 0.123 * (1 - Math.exp(-fraction * 19)))
      e.copy(point).addScaledVector(direction, size * fraction * 0.46)
      coil.light(e, r * 1.23, 0xff7c34, blast * (1.18 + 0.55 * Math.sin(key + fraction * 36)))
      for (const { vector, delay, speed, heat, width } of jets) {
        const k = (fraction - delay) / (1 - delay)
        if (k < 0 || k >= 1) continue
        const distance = size * speed * (1 - Math.exp(-1.29 * k))
        const tail = distance * (0.76 + 0.12 * heat + 0.093 * k)
        const power = blast * (0.42 + 2.23 * heat) * Math.exp(-3.57 * k)
        f.copy(point).addScaledVector(vector, tail)
        tip.copy(point).addScaledVector(vector, distance)
        coil.filament(f, tip, width * size, heat < 0.5 ? 0xff5d22 : 0xffb54b, power, t)
      }
    }
  }
}

export function choreography(guns, breakup, ships, core) {
  const { coil } = guns
  const leaks = pressureLeaks(coil)
  const bursts = []
  const salvo = []
  let serial = 116
  function vent(p, at, size, duration, seed = serial++) {
    bursts.push({
      victim: 'vent' + seed,
      model: -1,
      seq: seed,
      type: 'ship',
      size,
      center: p.toArray(),
      start: at,
      ignite: at,
      duration,
      motion: [0, 0, 0],
      focus: 1,
      rotation: new T.Quaternion().setFromEuler(new T.Euler(seed * 0.13, seed * 1.14, seed * 0.71)),
    })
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
      motion: [a.side * 0.091, 0, 0],
      focus: 2,
    })
  }
  // Keep at most six overlapping volumetric cores. Smaller simultaneous
  // breaks have independent incandescent spall, even under load.
  for (let i = 0; i < 24; i += 8) {
    vent(polar((i * Math.PI) / 12, 10.1, 1.2), portBreak + ringFailure(i) - 0.21, 5.81, 4.2)
  }
  vent(port, portBreak, 11.7, 5.37)
  vent(polar(0, 0, 5.3), portBreak + 0.51, 6.1, 4.6)
  vent(polar(0, 0, -6), portBreak + 1.1, 8.8, 4.93)
  vent(altar, towerBreak, 86, 9.7)
  vent(fortress(0, -29, 4), towerBreak + 1.01, 37, 6.3)
  for (const side of [-1, 1]) {
    const lag = side === 1 ? 1.47 : 0
    vent(fortress(side * 62, -18, 42), towerBreak + 1.68 + lag, 49, 6.1)
    vent(fortress(side * 73, 61, 45), towerBreak + 4.8 + lag, 57, 7.8)
    vent(fortress(side * 63, 19, 44), towerBreak + 7.82 + lag, 86, 9.71)
    vent(fortress(side * 84, -48, 39), towerBreak + 10.7 + lag, 78, 9.7)
  }
  bursts.sort((a, b) => a.ignite - b.ignite)

  function launch(from, to, at, life, band, id, count, ally = true) {
    const axis = to.clone().sub(from).normalize()
    const series = { open: 0, seq: 100 + id * 7 }
    for (let i = 0; i < count; i++) {
      const index = i + id * 7
      const q = { seq: 100 + index, ship: 'b' + id, mark: 'target' + id, start: i, end: i + life * 5 }
      salvo.push({ from, to, at: at + i * 0.21, life, band, ally, q, axis, series })
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = volleyTargets[i].clone()
    p.x -= 0.81
    launch(V(-24, 1.2 + i * 0.32, 8 - i * 0.56), p, 11.12 + i * 1.46, 5.13, i + 1, i, 5)
  }
  for (const [j, cell] of flankingRacks.entries()) {
    for (let side = 0; side < 2; side++) {
      const i = (j + side) % 4
      const at = 11.14 + 0.18 * j + 0.72 * side
      const start = cell.clone().add(V(1.28, side ? 0.23 : -0.23))
      const end = volleyTargets[i].clone().add(V(-1.27, side ? 0.26 : -0.27, 0.37 * Math.cos(j * 1.28)))
      launch(start, end, at, 16.25 + i * 1.46 - at + 0.18 * side, 0, 20 + j * 2 + side, 5)
    }
  }
  for (let j = 0; j < 4; j++) {
    launch(column[j], V(-34, 1, -15 + j * 0.17), -2.24 + j * 1.49, 4.7, 4 - j, j + 5, 4, false)
    launch(turret, volleyTargets[j], -1.56 + j * 1.83, 4.46, j + 1, j + 10, 5)
  }
  launch(rack, column[1], -2.74, 5.24, 2, 15, 5)
  launch(anchor, dread, -2.28, 4.68, 4, 16, 4, false)
  const opening = [
    [thunder, column[2], 4.7, 'pulse', 0x8cdeff],
    [column[3], dread, 1.4, 'shard', 0xff8347],
    [volleyTargets[0], origin, 2.1, 'shard', 0xff4d3e],
    [origin, anchor, 2.9, 'pulse', 0x87beff],
  ]

  const active = { ruptures: [] }
  const lead = salvo[0]
  const project = leadFlight(lead.from, lead.to, lead.q.seq)
  function followMissile(t) {
    const phase = (t - lead.at) / lead.life
    const aim = project(V(), phase)
    const forward = project(V(), phase + 0.002)
      .sub(aim)
      .normalize()
    const side = V(-forward.z, 0, forward.x).normalize()
    const up = V().crossVectors(side, forward)
    const part = smooth(t, 12.1, 15.83)
    const eye = aim
      .clone()
      .addScaledVector(forward, -0.142 - 2.18 * part)
      .addScaledVector(side, 0.164 + 0.73 * part)
      .addScaledVector(up, 0.093 - 0.141 * (t - 11.59) + part * 0.67)
    aim.addScaledVector(forward, 0.096 + part * 1.65).addScaledVector(up, 0.052 + part * 0.18)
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
  }
  function crossfire(t) {
    if (t > 78) return
    if (t < 10)
      for (const [i, [from, to, len, effect, hue]] of opening.entries()) {
        const round = t * 1.073 + 0.271 * i + 0.118
        const age = round % 1
        if (age > 0.851) continue
        const event = {
          effect,
          seq: 4433 + i * 83 + Math.floor(round),
          amount: 77,
          optics: effect === 'shard' ? { artillery: true } : { rail: true },
        }
        guns.fire(event, from, to, len, hue, age, 0.536)
        if (age > 0.536) {
          n.subVectors(from, to).normalize()
          guns.hit(event, to, n, len, hue, age - 0.536, true)
        }
      }
    for (let i = 0; i < 48; i++) {
      const a = ships.get('flank' + i)
      const b = ships.get('flank' + ((13 * i + 11) % 48))
      const period = 1.91 + dice(i + 921) * 3.2
      const round = t / period + 0.89 * dice(i + 17)
      const age = (round % 1) * period
      if (age > 0.6) continue
      const mode = (i + Math.floor(round)) % 7
      const effect = mode === 0 ? 'prism' : mode < 4 ? 'pulse' : 'shard'
      const delay = effect === 'prism' ? 0.059 : 0.336
      const tint = arsenal[(a.side < 0 ? 1 : 0) + (mode % 2) * 2]
      n.subVectors(a.obj.position, b.obj.position).normalize()
      e.copy(a.obj.position).addScaledVector(n, -a.size * 0.42)
      f.copy(b.obj.position).addScaledVector(n, b.size * 0.35)
      const event = { effect, seq: 7511 + i + Math.floor(round) * 71, amount: 15 }
      guns.fire(event, e, f, a.size, tint, age, delay)
      if (effect === 'prism' && age < 0.446) {
        tip.lerpVectors(e, f, Math.min(1, age / delay))
        coil.filament(e, tip, 0.051, tint, 1.81 * (1 - age / 0.446), age)
      }
      if (age >= delay) guns.hit(event, f, n, b.size, tint, age - delay, true)
    }
  }
  function torpedoes(t) {
    for (const { from, to, at, life, band, ally, q, axis, series } of salvo) {
      const age = t - at
      if (age < 0 || age > life + 1.6) continue
      guns.torpedo(q, from, to, age / life, ally, tip, null, series)
      if (age >= life) {
        n.copy(axis).negate()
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
    if (t < 25 || t > 34) return
    f.copy(anchor).addScaledVector(X, -2.16)
    for (let i = 0; i < 4; i++) {
      const level = (i + 1) / 4
      const age = t - 26.66 - i * 1.95
      if (age < -1.2 || age > 1.18) continue
      const hue = 0xff466e
      if (age < 0) coil.charge(rack, f, 0.46 + level * 0.44, 1 + age / 1.2, hue, t, i)
      else {
        const gain = (1 - smooth(age, 0.36, 1.18)) * (0.39 + level)
        coil.lance(rack, f, 0.088 + 0.35 * level, hue, gain, age, 1)
        coil.globe(f, X, 0.67 + level * 0.89, hue, gain * 1.78, t, 2, i)
        n.copy(X).negate()
        guns.hit({ effect: 'prism', seq: 530 + i, amount: 171 }, f, n, 8, hue, age, false)
      }
    }
  }
  function returnStroke(t) {
    if (t < 38 || t > 47) return
    const socket = polar(Math.PI, 3.51, 2.4)
    if (t < 43.2) coil.charge(socket, frontLine[0], 2.64, smooth(t, 38, 43.2), 0x53dfff, t)
    for (const [i, p] of frontLine.entries()) {
      coil.arc(i ? frontLine[i - 1] : socket, p, 0.232, 0x60a6ff, t - 43.2 - i * 0.336, 1.38, i * 13)
    }
  }
  function beam(t) {
    if (t < 50 || t > 61) return
    if (t < 55.5) {
      coil.charge(origin, column[0], 2.28, smooth(t, 50, 55.5), 0x4acfff, t)
      return
    }
    const age = t - 55.5
    const power = 1 - smooth(age, 1.86, 3.14)
    tip.copy(origin).addScaledVector(X, Math.min(81, age * 42))
    coil.lance(origin, tip, 0.641, 0x45ceff, power, age)
    for (const [i, p] of column.entries()) {
      const dt = t - contactTime(p)
      if (dt > 0) coil.impact(p, X, 1.67, 3, dt, 67 + i)
    }
  }
  function cutter(t) {
    if (t < 62 || t > 72) return
    const slide = smooth(t, 66.43, 68.41) - smooth(t, 68.41, 70.45)
    const angle = t < 68.41 ? -2.39 + 2.42 * slide : 0.03 + 2.83 * (1 - slide)
    f.copy(polar(angle, 10 * (1 - slide ** 5), 1.24))
    const age = t - 66.43
    if (age < 0) coil.charge(turret, port, 2.01, smooth(t, 62, 66.43), 0xff4b19, t)
    else {
      const power = 1 - smooth(age, 3.69, 4.67)
      coil.lance(turret, f, 0.58, 0xff5423, power, age)
      for (let j = 1; j < 31; j++) {
        e.copy(polar(angle - j * 0.011, 10 * (1 - slide ** 5), 1.28))
        coil.filament(turret, e, 0.093, 0xff2b16, power * (1 - j / 31) * 0.108, age)
      }
      coil.globe(f, Y, 1.39, 0xff6717, 1.22 * power, t, 2)
      n.subVectors(turret, f).normalize()
      coil.impact(f, n, 2.27, 4, 0.15 + 0.1 * Math.sin(t * 7), 39)
    }
  }
  function disrupt(t) {
    if (t < 78 || t > 90) return
    const source = intercept
    if (t < 83) coil.charge(source, patrols[2], 3.51, smooth(t, 78, 83), 0x5d8cff, t)
    else {
      const r = 0.61 + 10.18 * (t - 83)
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
    const source = emitter
    if (t < 94) coil.charge(source, p, 2.22, smooth(t, 89, 94), 0xff9231, t)
    else {
      const age = t - 94
      const power = 1 - smooth(age, 3.81, 5.79)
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
      for (const [i, end] of patrols.entries()) {
        const f = (source.x - end.x) / fanSpeed
        if (age > f + 0.74) continue
        const strength = 1 - smooth(age, f, f + 0.74)
        const until = Math.min(age / f, 1)
        e.lerpVectors(source, end, until)
        n.lerpVectors(source, end, Math.max(0, until - 0.21))
        coil.filament(n, e, 0.091, 0xffb464, strength * 1.83, t, 1, 0.19, i)
        if (age >= f) coil.impact(end, X, 1.29, 4, age - f, i)
      }
      coil.light(source, 5, 0xffb530, power * 2.1)
    }
  }
  function final(t) {
    if (t < 102) return
    const age = t - towerBreak
    if (age < 0) {
      const charge = smooth(t, 102, towerBreak - coreFlight)
      coil.charge(lens, altar, 2.074, charge * (1 - 0.71 * smooth(t, 106.3, 110)), 0xb272ff, t)
      if (age > -coreFlight) {
        tip.copy(core.centre)
        coil.lance(lens, tip, 1.31, 0x9961ff, 1.05, t, 1)
      }
    } else if (age < 5) {
      const power = 1 - smooth(age, 1.32, 4.88)
      coil.lance(lens, altar, 1.71, 0xab72ff, power, t, 1)
      coil.globe(altar, X, 8 + 18 * smooth(age, 0, 1.8), 0x8762ff, power * 0.86, t, 1)
      for (let i = 0; i < 6; i++) {
        light.copy(altar).add(V(-4, 51 * Math.sin(2.4 * i), 56 * Math.cos(2.4 * i)))
        coil.arc(altar, light, 1.23, 0xc195ff, age - i * 0.239, 0.98, i)
      }
    }
  }
  function shock(t) {
    const time = t - towerBreak
    if (time > 0 && time < 15) {
      const strength = 1 - smooth(time, 1.16, 13)
      const s = 1 - Math.exp(-time * 0.23)
      n.set(0.143, 0.975, 0.129).normalize()
      coil.sheet(altar, n, 342 * s, 0xff9964, 1.61 * strength, time * 0.31, 19)
      if (time < 9) coil.sheet(altar, n, 217 * s, 0x62c6ff, 0.85 * strength, time * 0.53, 37)
      coil.light(altar, 78, 0xff8a3e, strength)
    }
    const since = t - portBreak
    if (since > 0 && since < 6.5) {
      n.set(-0.24, 0.85, 0.45).normalize()
      coil.sheet(
        port,
        n,
        32 * (1 - Math.exp(-since * 0.52)),
        0xfcb069,
        1.58 * (1 - smooth(since, 0.34, 6.11)),
        since * 0.43,
        11,
      )
    }
  }
  function play(t, camera, h, quiet, sun) {
    losses(t, camera, h, quiet, sun)
    crossfire(t)
    torpedoes(t)
    phaseFire(t)
    returnStroke(t)
    beam(t)
    cutter(t)
    disrupt(t)
    fan(t)
    final(t)
    shock(t)
    leaks(t)
    guns.finish(t, active.ruptures, ships, 14)
  }
  return { play, followMissile }
}
