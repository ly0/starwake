import * as T from 'three'

// Rest pose in metres, matching tools/ship/watchsuit.py. A row in the
// pose texture belongs to a person, shared by their body and head. Each
// rigid part consumes a quaternion and a translation, not a draw call.
const V = T.Vector3
const Q = T.Quaternion
const { cos, sin, min, max, sqrt, PI } = Math
const parts = 19
const origin = new V()
const identity = new Q()
const forward = new V(0, 0, -1)
const pitchAxis = new V(1, 0, 0)
const padRest = new Q().setFromAxisAngle(pitchAxis, -0.9).invert()
const grip = new Q().setFromEuler(new T.Euler(PI / 2, 0, PI / 2))
const finger = new V(0, 0, -0.084)
const fingertip = new V(-0.0085, -0.014, -0.162)
const gripPoint = new V(-0.24, -0.13, 0)
const tip = new V(0, 0, -0.133)
const wave = (x) => 0.5 - 0.5 * cos(PI * min(1, max(0, x)))
const pulse = (x, up, hold, down) => wave(x / up) * (1 - wave((x - hold) / down))

function link(a, b, c) {
  const first = new V().subVectors(b, a)
  const last = new V().subVectors(c, b)
  const upper = first.length()
  const lower = last.length()
  return { a, b, c, upper, lower, first: first.normalize(), last: last.normalize() }
}

function bind(officer) {
  const y = officer ? 1.02 : 0.551
  const sides = [-1, 1].map((s) => ({
    s,
    bone: s < 0 ? 5 : 12,
    arm: link(
      new V(s * 0.208, y + 0.458, -0.047),
      new V(s * 0.267, y + 0.198, -0.114),
      new V(s * 0.227, y + 0.28, -0.367),
    ),
    leg: link(
      new V(s * 0.095, y - 0.02, 0),
      officer ? new V(s * 0.124, 0.533, -0.05) : new V(s * 0.135, 0.444, -0.356),
      officer ? new V(s * 0.157, 0.102, s * 0.073) : new V(s * 0.14, 0.102, -0.46),
    ),
  }))
  return {
    sides,
    y,
    waist: new V(0, y + 0.071, -0.009),
    pelvis: new V(0, y, 0),
    neck: new V(0, y + 0.542, -0.055),
    slate: new V(0, y + 0.34, -0.52),
  }
}

const standing = bind(true)
const seated = bind(false)

const upright = new V(0, 1, 0)

// Plan footfalls in the empty span between the two upper workstations.
// Only the swinging shoe can move. Turn in two steps and stop to confer.
function patrol(yaw) {
  const keys = []
  const turn = new Q().setFromAxisAngle(upright, -yaw)
  let at = 0
  const left = -0.82,
    right = 1.46
  function waypoint(x, angle, i, duration) {
    const s = i === 0 ? -1 : 1
    const p = new V(s * 0.142, 0.102, s * 0.023).applyAxisAngle(upright, angle)
    p.x += x
    p.applyQuaternion(turn)
    at += duration
    const feet = keys.length ? keys.at(-1).feet.slice() : []
    feet[i] = { p, heading: angle - yaw }
    keys.push({ at, feet })
  }
  waypoint(left, 0, 0, 0)
  waypoint(left, 0, 1, 0)
  keys.shift()
  for (const dir of [1, -1]) {
    const start = dir === 1 ? left : right
    const stop = dir === 1 ? right : left
    const first = dir === 1 ? 1 : 0
    const angle = -dir * PI * 0.5
    at += dir === 1 ? 2.14 : 3.35
    keys.push({ feet: keys.at(-1).feet, at })
    waypoint(start, angle, first, 0.434)
    waypoint(start, angle, 1 - first, 0.421)
    for (let i = 0; i < 6; i++) {
      waypoint(start + ((stop - start) * (i + 1)) / 6, angle, i % 2 === 0 ? first : 1 - first, 0.43)
    }
    waypoint(stop, angle, first, 0.462)
    waypoint(stop, 0, 1 - first, 0.419)
    waypoint(stop, 0, first, 0.442)
  }
  return { keys, duration: at }
}

function animator(pixels) {
  const axis = new V(),
    pole = new V(),
    mid = new V(),
    dir = new V(),
    offset = new V()
  const joint = new Q()
  let base

  function bone(id, q, rest, target) {
    offset.copy(rest).applyQuaternion(q).negate().add(target)
    const i = base + id * 8
    q.toArray(pixels, i)
    offset.toArray(pixels, i + 4)
  }

  // Two-link solution with a pole vector. Clamp the reach before
  // placing the hand so a long gesture never pulls the forearm apart.
  function solve(id, rest, a, c, px, py, pz) {
    axis.subVectors(c, a)
    const { upper, lower } = rest
    const d = min(upper + lower - 0.0001, max(Math.abs(upper - lower) + 0.001, axis.length()))
    axis.normalize()
    c.copy(a).addScaledVector(axis, d)
    const u = (upper * upper - lower * lower + d * d) / (2 * d)
    pole.set(px, py, pz)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    mid
      .copy(a)
      .addScaledVector(axis, u)
      .addScaledVector(pole, sqrt(max(0, upper * upper - u * u)))
    joint.setFromUnitVectors(rest.first, dir.subVectors(mid, a).normalize())
    bone(id, joint, rest.a, a)
    joint.setFromUnitVectors(rest.last, dir.subVectors(c, mid).normalize())
    bone(id + 1, joint, rest.b, mid)
  }

  const waist = new V(),
    pelvis = new V(),
    neck = new V(),
    slate = new V()
  const start = new V(),
    end = new V(),
    target = new V(),
    knuckle = new V()
  const face = new V(),
    tapAt = new V()
  const feet = [new V(), new V()]
  const torso = new Q(),
    hips = new Q(),
    head = new Q(),
    board = new Q()
  const palm = new Q(),
    goal = new Q(),
    bend = new Q()
  const angles = new T.Euler(0, 0, 0, 'YXZ')

  const root = new V(),
    walk = new Q(),
    inverse = new Q()
  const boots = [new Q(), new Q()]
  function crossing(route, t) {
    const elapsed = (t + 1.98) % route.duration
    const { keys } = route
    let k = 1
    while (k + 1 < keys.length && elapsed > keys[k].at) k++
    const a = keys[k - 1],
      b = keys[k]
    const u = wave((elapsed - a.at) / (b.at - a.at))
    let heading = 0
    for (let i = 0; i < 2; i++) {
      const from = a.feet[i],
        to = b.feet[i]
      const angle = from.heading + (to.heading - from.heading) * u
      const lift = from === to ? 0 : sin(PI * u)
      feet[i].lerpVectors(from.p, to.p, u)
      feet[i].y += 0.089 * lift
      boots[i].setFromAxisAngle(upright, angle)
      heading += angle * 0.5
    }
    walk.setFromAxisAngle(upright, heading)
    inverse.copy(walk).invert()
    root.lerpVectors(feet[0], feet[1], 0.5)
    root.y = 0
    for (let i = 0; i < 2; i++) {
      feet[i].sub(root).applyQuaternion(inverse)
      boots[i].premultiply(inverse)
    }
  }
  function placeOnGallery() {
    offset.fromArray(pixels, base).applyQuaternion(walk).add(root).toArray(pixels, base)
    for (let i = base + 8; i < base + 8 * parts; i += 8) {
      joint.fromArray(pixels, i).premultiply(walk).toArray(pixels, i)
      offset
        .fromArray(pixels, i + 4)
        .applyQuaternion(walk)
        .add(root)
        .toArray(pixels, i + 4)
    }
  }

  // The two clear passages alongside the pilot's ramp permit
  // pacing. Each shoe plants first, with the pelvis following between
  // the two supports. The steps run along the ship, not the desk yaw.
  function footing(person, rest, t, breath, brace) {
    pelvis.copy(rest.pelvis)
    hips.identity()
    if (!person.officer) {
      for (let i = 0; i < 2; i++) feet[i].copy(rest.sides[i].leg.c)
      return
    }
    const p = person.phase
    const elapsed = (t * (0.89 + person.seed * 0.18) + p * 3.71) % 17
    let travel = 0
    let limit = rest.y
    for (let i = 0; i < 2; i++) {
      const { leg } = rest.sides[i]
      const foot = feet[i].copy(leg.c)
      if (person.aisle) {
        const out = wave((elapsed - 1.3 - i * 0.52) / 0.51)
        const back = wave((elapsed - 9.5 - (1 - i) * 0.54) / 0.53)
        const d = (out - back - 0.5) * 0.56
        foot.x -= person.sine * d
        foot.z += person.cosine * d
        foot.y += 0.073 * (sin(PI * out) + sin(PI * back))
        travel += d * 0.5
      }
    }
    if (person.route) crossing(person.route, t)
    pelvis.x += 0.038 * sin(0.85 * t + p) - person.sine * travel
    pelvis.z += 0.018 * cos(0.69 * t + p) + person.cosine * travel
    for (let i = 0; i < 2; i++) {
      const { leg } = rest.sides[i]
      const x = feet[i].x - pelvis.x - leg.a.x
      const z = feet[i].z - pelvis.z
      const reach = leg.upper + leg.lower - 0.008
      limit = min(limit, feet[i].y + 0.02 + sqrt(max(0, reach * reach - x * x - z * z)))
    }
    pelvis.y = limit - 0.007 - 0.005 * breath - 0.031 * brace
    hips.setFromEuler(angles.set(0, 0.066 * sin(t * 0.61 + p), -0.022 * breath))
  }

  function turnTo(q, x, y, z) {
    q.setFromUnitVectors(forward, dir.set(x, y, z).normalize())
  }

  return function animate(person, t, orderAt, shotAt, hitAt, alarm, emergency) {
    const { row, phase, seed, officer } = person
    base = 8 * parts * row
    const rest = officer ? standing : seated
    const clock = t * (0.87 + 0.24 * seed) + phase * 3.14
    const breath = sin(clock * 1.79)
    const delay = person.delay
    const call = pulse(t - orderAt - delay, 0.56, 1.65 + seed * 0.48, 0.73)
    const fire = pulse(t - shotAt - delay * 0.52, 0.22, 0.67, 0.78)
    const guard = (0.12 * alarm + 0.43 * emergency) * (0.93 + 0.14 * breath)
    const brace = max(guard, fire * 0.38, pulse(t - hitAt - delay * 0.26, 0.142, 0.22, 0.78))
    const inspect = pulse(clock % 8.1, 0.69, 2.62, 0.73)
    const aside = pulse((clock + 2.17) % 6.8, 0.45, 1.68, 0.8)
    const radio = max(
      pulse((clock + 4.4) % 17.9, 0.59, 1.76, 0.62),
      (officer ? seed < 0.41 : seed > 0.86) ? call : 0,
      officer && seed < 0.52 ? alarm * pulse(clock % 6.91, 0.64, 2.34, 0.83) : 0,
    )
    const point = officer
      ? max(pulse((clock + 8.75) % 15.3, 0.69, 1.67, 0.69), seed >= 0.54 && seed < 0.79 ? call : 0) *
        (1 - radio)
      : 0
    // A nearby operator acknowledges the watch officer, then returns to
    // the instrument. Distant crews keep their own timing and task.
    const acknowledge = person.partner * pulse(t - orderAt - delay - 0.13, 0.48, 0.96, 0.47)
    const glance = ((seed < 0.5 ? -1 : 1) * aside * (1 - call) + acknowledge) * (1 - radio)
    const gaze = max(point, call, fire)
    const reading = (1 - gaze) * (1 - radio) * (1 - aside * 0.87)
    footing(person, rest, t, breath, brace)
    bone(1, hips, rest.pelvis, pelvis)
    waist.copy(rest.waist).sub(rest.pelvis).applyQuaternion(hips).add(pelvis)
    waist.y += 0.007 * breath
    const lean = (officer ? 0.038 : 0.102) + 0.098 * inspect * reading + 0.162 * brace
    const yaw = glance * (officer ? 0.33 : 0.17) + 0.062 * sin(0.73 * clock) - point * 0.182
    torso.setFromEuler(angles.set(-lean, yaw, -0.057 * glance + 0.023 * breath + 0.079 * radio))
    bone(2, torso, rest.waist, waist)
    neck.copy(rest.neck).sub(rest.waist).applyQuaternion(torso).add(waist)
    const pitch = (officer ? -0.53 : -0.114) * reading - inspect * 0.19 * reading
    head.setFromEuler(
      angles.set(
        pitch + 0.077 * gaze - 0.206 * brace + 0.022 * sin(clock * 2.79),
        yaw + 0.58 * glance + 0.101 * sin(clock * 0.89) - 0.18 * radio,
        -0.162 * radio + 0.038 * sin(clock * 0.73),
      ),
    )
    bone(3, head, origin, neck)
    if (officer) {
      slate.set(-0.052 - 0.076 * point, 0.306 + 0.111 * reading - 0.073 * point, -0.457 + 0.052 * reading)
      slate.applyQuaternion(torso).add(pelvis)
      board.setFromEuler(angles.set(-1.076 + 0.34 * reading, yaw - 0.119, -0.062 + 0.052 * breath))
      bone(4, joint.copy(board).multiply(padRest), rest.slate, slate)
      slate.toArray(pixels, base)
      face.set(0, 0, 1).applyQuaternion(board)
    } else {
      pixels[base] = 0
      pixels[base + 1] = 1.047
      pixels[base + 2] = -0.728
    }
    pixels[base + 3] = max(fire, call, brace)
    for (let i = 0; i < 2; i++) {
      const { s, arm, leg, bone: first } = rest.sides[i]
      start.copy(leg.a).sub(rest.pelvis).applyQuaternion(hips).add(pelvis)
      end.copy(feet[i])
      solve(first + 4, leg, start, end, 0.17 * s, 0.41, -1)
      bone(first + 6, person.route ? boots[i] : identity, leg.c, end)
      start.copy(arm.a).sub(rest.waist).applyQuaternion(torso).add(waist)
      let curl = 0
      if (officer && s < 0) {
        palm.copy(board).multiply(grip)
        end.copy(gripPoint).applyQuaternion(board).add(slate)
        curl = 0.38
      } else if (officer) {
        // Track the screen in its moving local frame. Slide, lift,
        // then return along a different arc before the next touch.
        const slide = (clock * 0.66) % 1
        const lift = pulse(slide, 0.16, 0.275, 0.24)
        const drag = wave((slide - 0.62) / 0.35) - wave((slide - 0.12) / 0.32)
        end.set(0.017 - 0.097 * drag, 0.05 * sin(2.43 * clock), 0.026 + 0.088 * lift)
        end.applyQuaternion(board).add(slate)
        turnTo(palm, -0.49, -0.18 - 0.14 * lift, -0.86)
        end.sub(offset.copy(fingertip).applyQuaternion(palm))
        if (point) {
          target.set(0.182 + 0.103 * cos(1.3 * clock), 0.072 + 0.047 * breath, -0.511).add(start)
          end.lerp(target, point)
          turnTo(goal, 0.13, 0.059, -1)
          palm.slerp(goal, point)
        }
      } else {
        const touch = (s < 0 ? 1 - seed : seed) > 0.5 ? inspect : 0
        const press = sin(clock * (s > 0 ? 16.7 : 14.9) + s * 2.3)
        const tap = reading * (1 - touch) * max(0, press)
        const track = 0.5 + 0.5 * sin(clock * 2.76 + s)
        const reach = 0.137 + 0.084 * track + touch * (0.236 - 0.066 * track)
        end.set(s * reach, 0.859 + 0.038 * touch - tap * 0.009, -0.309 - 0.02 * track - 0.039 * touch)
        turnTo(palm, s * (0.29 * touch - 0.093), -0.012 - 0.087 * touch, -1)
        curl = -0.096 * tap
      }
      if (s > 0 && radio) {
        // Contact the actual moving ear cup, including head turns.
        target
          .set(officer ? 0.14 : 0.154, 0.135, -0.004)
          .applyQuaternion(head)
          .add(neck)
        turnTo(goal, -0.218, 0.81, 0.55)
        target.sub(offset.copy(tip).applyQuaternion(goal))
        end.lerp(target, radio)
        end.x += radio * (1 - radio) * 0.47
        palm.slerp(goal, radio)
        curl *= 1 - radio
      }
      if (officer && s > 0) {
        // The wrist arcs toward the earpiece and the bow. Keep the
        // fingertips on the lit side of the glass during that transition.
        tapAt.copy(fingertip).applyQuaternion(palm).add(end).sub(slate)
        const clearance = max(0, 0.026 - tapAt.dot(face))
        end.addScaledVector(face, clearance * (1 - wave((tapAt.length() - 0.258) / 0.074)))
      }
      solve(first, arm, start, end, s * (0.39 + radio * 0.41), -1, 0.25)
      bone(first + 2, palm, arm.c, end)
      knuckle.copy(finger).applyQuaternion(palm).add(end)
      bend.setFromAxisAngle(pitchAxis, curl).premultiply(palm)
      bone(first + 3, bend, offset.copy(arm.c).add(finger), knuckle)
    }
    if (person.route) placeOnGallery()
  }
}

function colleague(stations, { x, y, z, yaw }) {
  let reach = 2.39,
    direction = 0
  for (const p of stations) {
    if (p.kind !== 'officer' || Math.abs(p.y - y) > 0.18) continue
    const dx = p.x - x,
      dz = p.z - z
    const d = Math.hypot(dx, dz)
    if (d >= reach) continue
    reach = d
    const angle = Math.atan2(-dx, -dz) - yaw
    direction = Math.min(1, Math.max(-1, Math.atan2(sin(angle), cos(angle))))
  }
  return direction
}

export function watchCrew(stations) {
  const people = []
  for (const post of stations) {
    if (post.kind !== 'operator' && post.kind !== 'officer') continue
    const { x, y, z, yaw, variation } = post
    const r = sin(variation * 2.702 + x * 11.417 + z * 4.741) * 347.35
    const seed = r - Math.floor(r)
    const officer = post.kind === 'officer'
    people.push({
      row: people.length,
      officer,
      seed,
      phase: 2 * PI * seed,
      delay: 0.07 + (Math.abs(z) > 14 ? 1.29 : 0.71) * seed,
      partner: officer ? 0 : colleague(stations, post),
      sine: sin(yaw),
      cosine: cos(yaw),
      aisle: post.route === 'aisle',
      route: post.route === 'gallery' ? patrol(yaw) : null,
      near: Math.hypot(x, y, z) < 14 || post.route === 'gallery',
      next: -Infinity,
    })
  }
  const count = max(1, people.length)
  const data = new Float32Array(8 * parts * count)
  const poses = new T.DataTexture(data, parts * 2, count, T.RGBAFormat, T.FloatType)
  poses.name = 'Bridge joint transforms'
  const animate = animator(data)
  let last = -Infinity,
    orderAt = -Infinity,
    shotAt = -Infinity,
    hitAt = -Infinity
  let frame, ship, ordered, wave, order, shield, fired, frozen
  function update(state, t, quiet = false, shock) {
    const scene = state.scene
    const battle = scene?.siege
    const reset = ship !== state.id || last > t || (frame != null && scene?.frame < frame) || frozen !== quiet
    if (reset) {
      orderAt = shotAt = hitAt = -Infinity
      fired = -Infinity
    }
    if (scene?.frame !== frame || reset || frame == null) {
      // Observe simulation events once. Loading a bridge in the middle
      // of a flight must not replay old orders or incoming missiles.
      if (!reset && !quiet) {
        if (
          battle &&
          ordered != null &&
          (ordered !== battle.ordered || wave !== battle.wave || order !== battle.order)
        )
          orderAt = t
        if (!shock && state.self?.shield < shield && t - hitAt > 1.61) hitAt = t
      }
      for (const signal of scene?.signals || []) {
        if (signal.ship !== state.id || !signal.unit || signal.start <= fired || signal.start > scene.frame)
          continue
        if (!reset && !quiet && scene.frame - signal.start <= 1 && t - shotAt > 1.06) shotAt = t
        fired = signal.start
      }
      ordered = battle?.ordered
      wave = battle?.wave
      order = battle?.order
      shield = state.self?.shield
      frame = scene?.frame
      ship = state.id
    }
    // Once shields are gone a drop in shield HP can no longer trigger
    // a brace. Use the actual contact, even between two radio updates.
    if (!quiet && shock && shock.at > hitAt + (shock.strike ? 0.79 : 1.61) && t - shock.at < 0.33)
      hitAt = shock.at
    if (quiet && frozen) return 0
    frozen = quiet
    last = t
    let changed = false
    for (const person of people) {
      if (!reset && person.next > t) continue
      animate(person, quiet ? 0 : t, orderAt, shotAt, hitAt, shock?.alarm || 0, shock?.breach || 0)
      person.next = t + (state.saver ? 1 / 12 : person.near ? 0 : 1 / 22)
      changed = true
    }
    if (changed) poses.needsUpdate = true
    return max(
      pulse(t - orderAt, 0.19, 1.08, 1.29) * 0.55,
      pulse(t - shotAt, 0.17, 0.29, 0.82) * 0.74,
      pulse(t - hitAt, 0.126, 0.25, 1.03),
    )
  }
  update({}, 0)
  return { poses, people, update, dispose: () => poses.dispose() }
}
