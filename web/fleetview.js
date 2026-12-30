import { PerspectiveCamera, Vector3 } from 'three'
import { fragmentMotion } from './rupture.js'

// Positions are in kilometres, north-positive Y and up-positive Z about
// the published exercise centre. Each shot has its own travelling camera
// and sight line. Only the training grid supplies a clock for this track.
// prettier-ignore
const shots = [
  [4.05, [-2,-41,4.4,0,10,.5,39,.104], [-5,-31,2.8,2.3,8,.84,42,.063]],
  [7.95, [-8,-16,-2.6,-15.5,-3,-3.16,39,.056], [-11.5,-12.4,-1.4,-16,-4,-3,46,.16]],
  [14.5, [-4.87,-4.9,1.74,-3,-1,1.04,51,.119], [-6.94,-8.3,2.7,-2.46,1.84,.8,40,.042]],
  [20.8, [3,-12,1.3,11,6,.9,42,.122], [3.7,-5.2,2,13,9,.7,43,.018], 'below'],
  [25.8, [-.8,-1.7,.34,.53,.45,.12,45,-.104], [-.43,-.71,.21,.25,.38,.1,57,.043], 'escort'],
  [32, [2,46,3.5,1,8,.5,41,-.141], [-4,32.4,.5,0,14,.3,49,.103]],
  [40.4, [39,2,8.7,16,14,.6,43,.078], [26,4,1,21,19,2,51,.047], 'flank'],
  [47.5, [-38,11,-3.9,-11,16,.1,40,-.11], [-30,10,.7,-11,16,0,42,-.084]],
  [54.7, [-11.6,-14,-1.8,1,11,1,46,.106], [-11.4,-10.4,1.3,0,9,2,44,.042]],
  [61.6, [-5,-40,8,.5,10,0,37,.046], [3,-29,3,.2,10,.1,42,.094]],
  [69.4, [-20,2,0,-20,14,-1,48,.038], [-15,-1,1,-18,15,-1,42,-.051]],
  [76.6, [-6,49,4,4,8,0,38,.081], [3,58,-1,-2,11,1,35,-.056]],
  [83.5, [6,-9,2.4,12,6,1,37,.072], [4,-4,1,14,8,.7,42,.115], 'below'],
  [91.9, [37,26,6,9,12,1,40,.132], [33,29,3,7,12,0,37,.059]],
  [99, [-18,-22,5,3,11,.6,38,.116], [-9,-20,2,5,10,0,39,.064]],
  [106.1, [5,46,-2,0,10,.2,46,-.088], [-1,57,2,0,10,0,40,.046]],
  [112.2, [-17,-4,1,-13,12,-1,42,-.078], [-19,1,-.6,-15,14,-.8,45,.052]],
  [121, [0,-39,5,0,9,0,39,.06], [-2,-31,1,0,10,0,42,.12]],
]
const wide = [-2, -39, 3, 0, 10, 0.5, 41, 0.044]
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))

function travel(shot, phase, pose) {
  const [, a, b] = shot
  const t = phase * (0.61 + 0.39 * phase * (3 - 2 * phase))
  for (let k = 0; k < a.length; k++) pose[k] = a[k] + (b[k] - a[k]) * t
}

// Compose full-width photography on a phone without stretching the
// projection. Widen the lens first, then move the eye back if necessary.
function frame(pose, origin, aim, aspect, ox, oy) {
  const [x, y, z, tx, ty, tz, fov, roll] = pose
  const dx = tx - x,
    dy = ty - y,
    dz = tz - z
  const lens = Math.max(1, 1.55 / aspect)
  const zoom = Math.min(lens, 1.58)
  aim.set(origin[0] + tx, origin[2] + tz, -origin[1] - ty)
  return {
    yaw: Math.atan2(dx, dy),
    pitch: Math.atan2(-dz, Math.hypot(dx, dy)),
    range: (Math.hypot(dx, dy, dz) * lens) / zoom,
    fov: (Math.atan(Math.tan((fov * Math.PI) / 360) * zoom) * 360) / Math.PI,
    ox,
    oy,
    lock: true,
    roll,
  }
}

// Keep both the battery and its objective in the pilot's open viewport.
// The helm, an instrument, manual zoom or a drag takes priority.
function bridge(ship, mark, aim, w, h, cx, cy) {
  const { position: p } = ship
  const bearing = mark ? Math.atan2(mark.x - p.x, p.z - mark.z) : 1.06
  const spread = clamp(((2 * cx) / h) * 0.51, 0.24, 0.68)
  const yaw = bearing - spread * 0.56
  const stern = yaw - spread * 0.44
  const range = ship.scale.x * 19 * Math.max(1, (0.84 * h) / w)
  const pitch = 0.159
  const dx = Math.sin(yaw) * Math.cos(pitch) - Math.sin(stern)
  const dz = Math.cos(stern) - Math.cos(yaw) * Math.cos(pitch)
  aim.set(p.x + dx * range, p.y + range * (0.192 - Math.sin(pitch)), p.z + dz * range)
  return { yaw, pitch, range, fov: w < h ? 56 : 45, ox: cx, oy: cy, lock: true }
}

function originOf(shot, pose, q, actors, w, h) {
  let origin = q.centre
  // On a narrow display, climbing before the stern pass keeps the
  // eye above the outboard carrier as the lens retreats.
  if (shot[3] === 'flank') pose[2] += 27 * clamp(1 - w / h, 0, 0.3)
  // Duck beneath the fighter runs across the middle of the frame.
  if (shot[3] === 'below') pose[2] -= 6 * clamp(1.1 - w / h, 0, 0.24)
  if (shot[3] === 'escort') {
    const hull = actors.get(q.escort)?.obj
    if (!hull?.visible) return null
    origin = [hull.position.x, -hull.position.z, hull.position.y]
  }
  return origin
}

// The travelling camera is attached to the rendered cruiser. She can
// bank and turn between two position updates. Keep the horizon steady
// and leave room ahead of her bow, even on a portrait display.
function runAlongside(pose, size, attitude, clock, aspect) {
  const bow = attitude.y
  const theta = bow + 0.76 + 0.41 * Math.sin(clock * 0.34)
  const distance = size * (1.34 + 0.1 * Math.cos(clock * 0.39))
  const rise = size * (0.3 + 0.14 * Math.sin(clock * 0.49))
  const lead = size * Math.min(0.19, aspect * 0.19)
  pose[0] = -distance * Math.cos(theta)
  pose[1] = -distance * Math.sin(theta)
  pose[2] = rise - distance * Math.sin(attitude.z) * 0.51
  pose[3] = lead * Math.cos(bow)
  pose[4] = lead * Math.sin(bow)
  pose[5] = size * 0.103 + lead * Math.sin(attitude.z)
  pose[6] = 53 + 3 * Math.sin(0.26 * clock)
  pose[7] = 0.086 * Math.sin(0.33 * clock)
}

// Pass to one side of the actual first heavy salvo. The camera runs
// astern, then brakes outside the target's formation. A missed launch,
// late entry, missing solution or reduced motion keeps the wide shot.
function crossfire(clock, pass, pose, centre, eye, nose, wing, normal) {
  const dt = clock - 14.5
  const brake = Math.max(0, dt - 2.09)
  const forward = Math.min(dt, 2.09) + 1.095 * (1 - Math.exp(-brake / 1.095))
  const slow = Math.min(1, brake / 2.19)
  const run = 14.5 + forward
  const part = Math.min(1, Math.max(0, (dt - 0.42) / 2.38))
  const slip = part * part * (3 - 2 * part)
  pass(eye, run - 1 / 60 - slip * 0.151)
  pass(nose, run + 0.088 + slip * 0.21 + slow * 0.731)
  pose[0] = eye.x - centre[0] - 0.183 - slip * 2.26
  pose[1] = -eye.z - centre[1] - 0.195 - slip * (0.96 + 0.93 * Math.cos(dt * 0.82))
  pose[2] = eye.y - centre[2] - 0.09 + slip * (0.895 + 0.709 * Math.sin(dt * 1.14))
  pose[3] = nose.x - centre[0] + 0.09 + 1.58 * slip
  pose[4] = -nose.z - centre[1] + 0.016
  pose[5] = nose.y - centre[2] + 0.492 + slip * 0.36
  pose[6] = 51 - 9 * slow
  pose[7] = 0.094 * Math.sin(dt - 1.27)
  // Hold just outside the swept fins, then ease onto the longer chase.
  // Work in the launch's moving frame so changing the salvo's azimuth
  // doesn't flip the silhouette or change the camera's clearance.
  const track = clamp((dt - 0.68) / 1.18, 0, 1)
  if (track >= 1) return
  pass(eye, run)
  pass(nose, run + 0.016)
  nose.sub(eye)
  if (nose.lengthSq() < 1e-8) return
  nose.normalize()
  wing.set(-nose.z, 0, nose.x).normalize()
  if (wing.lengthSq() < 0.5) return
  normal.crossVectors(wing, nose)
  const ease = track * track * (3 - 2 * track)
  const offset = 0.169 - 0.024 * dt
  const astern = 0.145 + 0.118 * dt
  const rise = 0.014 - 0.089 * dt
  wing.multiplyScalar(offset)
  const fit = (k, x) => {
    pose[k] = x + (pose[k] - x) * ease
  }
  fit(0, eye.x - centre[0] - astern * nose.x + wing.x + normal.x * rise)
  fit(1, -eye.z - centre[1] + astern * nose.z - wing.z - normal.z * rise)
  fit(2, eye.y - centre[2] - astern * nose.y + normal.y * rise)
  fit(3, eye.x - centre[0] + nose.x * 0.104 + normal.x * 0.058)
  fit(4, -eye.z - centre[1] - nose.z * 0.104 - normal.z * 0.058)
  fit(5, eye.y - centre[2] + nose.y * 0.104 + normal.y * 0.058)
  fit(6, 48.5 + dt * 1.7)
  fit(7, -0.061 + 0.1 * dt)
}

export function fleetCamera(canvas, reduced, prime, cameraPass) {
  const eye = new Vector3(),
    nose = new Vector3(),
    wing = new Vector3(),
    normal = new Vector3()
  let pass
  let nextPrime = 0,
    future
  const target = new Vector3()
  const heading = new Vector3()
  const attitude = new Vector3()
  let clock = 0,
    last = 0,
    final,
    tag = ''
  const pose = new Array(8)
  const mark = (next) => {
    if (tag === next) return
    tag = next
    if (next) canvas.dataset.armada = next
    else delete canvas.dataset.armada
  }
  return (s, actors, ship, aim, w, h, t, available, adjusted, cx, cy) => {
    const q = s.scene?.armada
    if (!q?.result) final = null
    if (
      !q ||
      !available ||
      adjusted ||
      s.self?.docked ||
      s.self?.action === 'slip' ||
      s.self?.action === 'cross'
    ) {
      if (s.followEscort) s.followEscort = false
      mark('')
      last = 0
      return
    }
    const cinema = document.body.classList.contains('cinema')
    const steady = reduced.matches || s.saver
    if (!cinema || steady || q.result) s.followEscort = false
    if (!cinema) {
      mark('bridge')
      last = 0
      return bridge(ship, actors.get(q.flags[1])?.obj.position, aim, w, h, cx, cy)
    }
    if (steady) {
      mark('wide')
      return frame(wide, q.centre, aim, w / h, w / 2, h / 2)
    }
    if (q.result) {
      const victim = q.flags[q.result === 'held' ? 1 : 0]
      final ??= s.ruptures?.find((b) => b.victim === victim)
      if (final && t < final.ignite + final.duration + 0.6) {
        // Only a received loss can cue a close-up. Start before ignition,
        // so the first front and both magazine vents stay in the shot.
        const u = clamp((t - final.ignite) / final.duration, 0, 1.1)
        const side = q.result === 'held' ? 1 : -1
        const size = final.size
        const [x, z, south] = final.center
        const view = [
          side * (0.29 - u * 0.78) * size,
          (-1.19 - 0.67 * u) * size,
          (0.41 - 0.51 * u) * size,
          -0.11 * side * size,
          0,
          0.02 * size,
          44 - u * 2,
          side * (0.08 - 0.13 * u),
        ]
        mark('loss')
        return frame(view, [x, -south, z], aim, w / h, w / 2, h / 2)
      }
      mark('aftermath')
      return frame(wide, q.centre, aim, w / h, w / 2, h / 2)
    }
    // Predict at render rate between the server's 200 ms steps. Keep
    // network jitter from repeatedly crossing a cut in either direction.
    const tick = (q.tick - 1) * 0.2 + clamp(t - s.received, 0, 0.2)
    const dt = t - last
    const next = clock + dt
    clock =
      !last || dt > 0.49 || Math.abs(tick - next) > 0.56
        ? tick
        : next + clamp(tick - next, -0.16 * dt, 0.16 * dt)
    last = t
    if (s.followEscort) {
      const hull = actors.get(q.escort)?.obj
      if (hull?.visible) {
        // Hull attitude is damped towards a new heading every 200 ms.
        // Smooth that angular step twice or the whole sky pulses at 5 Hz.
        const weight = tag === 'pursuit' && dt < 0.3 ? 1 - Math.exp(-dt * 10) : 1
        heading.lerp(hull.rotation, weight)
        attitude.lerp(heading, weight)
        runAlongside(pose, hull.scale.x, attitude, clock, w / h)
        mark('pursuit')
        return frame(pose, [hull.position.x, -hull.position.z, hull.position.y], aim, w / h, w / 2, h / 2)
      }
      // Hold the actual break-up for the last shot, then rejoin the
      // director at the current battle time. Never manufacture a loss.
      const loss = s.ruptures?.find((b) => b.victim === q.escort)
      if (loss && (tag === 'pursuit' || tag === 'pursuit-loss') && t < loss.ignite + loss.duration) {
        const u = Math.max(0, (t - loss.ignite) / loss.duration)
        const [x, z, south] = loss.center
        // Track the drifting hull panels. Only the blast itself and
        // the recoverable contact stay at the point of destruction.
        const drift = fragmentMotion(target, loss).multiplyScalar(loss.size * u * 0.88)
        const end = pose.slice()
        for (let j = 0; j < 3; j++) {
          end[j] *= 1 + u * 0.8
          end[j + 3] *= 1 - u
        }
        mark('pursuit-loss')
        const origin = [x + drift.x, -south - drift.z, z + drift.y]
        return frame(end, origin, aim, w / h, w / 2, h / 2)
      }
      s.followEscort = false
    }

    let i = 0
    while (i + 1 < shots.length && clock >= shots[i][0]) i++
    const shot = shots[i],
      from = i ? shots[i - 1][0] : 0
    travel(shot, clamp((clock - from) / (shot[0] - from), 0, 1), pose)
    if (i === 3 && w > h && cameraPass) {
      if (tag !== 'shot-4') pass = cameraPass(q.centre, clock, t)
      if (pass) crossfire(clock, pass, pose, q.centre, eye, nose, wing, normal)
    } else pass = null
    const origin = originOf(shot, pose, q, actors, w, h)
    if (!origin) {
      mark('wide')
      return frame(wide, q.centre, aim, w / h, w / 2, h / 2)
    }
    // Stagger at most six close assets ahead of a cut. No timeouts
    // survive leaving the film or returning to manual flight.
    const until = shot[0] - clock
    if (prime && shots[i + 1] && until < 2.7 && until > 0.12 && t >= nextPrime) {
      nextPrime = t + 0.34
      const next = shots[i + 1],
        start = next[1].slice()
      const centre = originOf(next, start, q, actors, w, h)
      if (centre) {
        future ??= new PerspectiveCamera(45, w / h, 0.003, 420)
        const { yaw, pitch, range, fov, roll } = frame(start, centre, target, w / h, w / 2, h / 2)
        future.aspect = w / h
        future.fov = fov
        future.position
          .set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
          .multiplyScalar(-range)
          .add(target)
        future.lookAt(target)
        future.rotateZ(roll)
        future.updateProjectionMatrix()
        future.updateMatrixWorld()
        prime(future, h)
      }
    }
    mark(shot[3] === 'escort' ? 'escort' : 'shot-' + (i + 1))
    return frame(pose, origin, aim, w / h, w / 2, h / 2)
  }
}
