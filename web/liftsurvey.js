// A-01 maintenance cameras. Coordinates are in the shaft's local frame
// in metres. The aircraft stays at its assigned stand. Only the camera
// and the point used for the sun's shadow map follow the inspection.
import * as T from 'three'
import { shuttleAngle } from './ringway.js'
import { guideFrame, liftTravel } from './risers.js'
import { towerStart } from './factorymark.js'

const sector = Math.PI / 12
const field = [51, 48, 51, 56, 49]

function polar(point, angle, height, radius) {
  return point.set(radius * Math.sin(angle), height, radius * Math.cos(angle))
}

function nearestTrain(clock, angle) {
  let lead = 0, best = -Infinity
  for (let i = 0; i < 3; i++) {
    const score = Math.cos(shuttleAngle(2, i, 2, clock) - angle)
    if (score > best) {
      best = score
      lead = i
    }
  }
  return lead
}

// A view can be held while work in the port continues. On release the
// line camera eases back to the nearest train. The other dollies resume
// from the same location, without adding the time spent looking around.
export function liftSurvey(plan) {
  const shaft = plan?.parts?.find((p) => p.kind === 'shaft')
  const crown = plan?.parts?.find((p) => p.kind === 'crown')
  if (!shaft || !crown) return
  const up = shaft.size[1] * .123
  const roof = crown.center[1] - shaft.center[1] - crown.size[1] * .5
  const origin = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(0, shaft.turn || 0, shaft.lean || 0, 'YZX'))
    .setPosition(...shaft.center)
  const fin = plan.parts.find((p) => p.kind === 'fin')
  const rack = fin && guideFrame(new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(0, fin.turn || 0, fin.lean || 0, 'YZX'))
    .setPosition(...fin.center), -1)
  const travel = new T.Vector2()
  const eye = new T.Vector3(), aim = new T.Vector3()
  let height = 0, startHeight = 0, catchUp = 0
  let since, elapsed = 0, held = false, train = 0
  let bearing = 0, offset = 0, release = 0
  function sample(view, clock) {
    if (view === 0) {
      // The line moves clockwise at deck three. Pull back from the
      // headlights until the full three-car train is in sight.
      // Rotate both ends about the shaft. A straight blend between
      // distant points on this circle can go through the station.
      const left = Math.max(0, 1 - (elapsed - release) / (1.6 + 10 * Math.abs(offset)))
      const a = shuttleAngle(2, train, 2, clock) + offset * left * left * (3 - 2 * left)
      bearing = a
      const pull = .5 - .5 * Math.cos(elapsed * Math.PI / 18)
      polar(eye, a - .081 + .169 * pull, up - 6.37 + pull * 9.13, 275.94 + 34.71 * pull)
      polar(aim, a + .019 + .049 * pull, up - 4.71 + pull * 5.17, 258)
    } else if (view === 1) {
      // Rise past the signs into the light of the control gallery.
      const turn = elapsed * Math.PI / 23
      const pass = Math.sin(turn)
      const lift = .5 - .5 * Math.cos(turn)
      const a = sector * (13.38 - 1.796 * pass)
      polar(eye, a, up + 3.81 + lift * 12.49, 337.81 - 62.73 * lift)
      polar(aim, a + .156 - .176 * lift, up + 6.711 + 4.24 * lift, 257)
    } else if (view === 2) {
      // Camera under C15. The outer lip and the blade tips are all
      // above the camera. Never go through the straight-up singularity.
      const travel = .5 - .5 * Math.cos(elapsed * Math.PI / 25)
      const a = sector * 14
      polar(eye, a + .059 - .108 * travel, roof - 34.37 - 23.49 * travel, 351.6 + 123 * travel)
      polar(aim, a, roof + 5.12, 318.8 + 107.2 * travel)
    } else if (view === 4 && rack) {
      // Pull back along the landing to reveal the entire shaft. Stay
      // outside the guide rails even if the carriage has stopped.
      const pull = .5 - .5 * Math.cos(elapsed * Math.PI / 22)
      const level = liftTravel(0, clock, travel).x
      const follow = catchUp ? T.MathUtils.smoothstep(elapsed - release, 0, catchUp) : 1
      height = T.MathUtils.lerp(startHeight, level, follow)
      eye.set(13.7 + 73.63 * pull, height + 4.1 - 8.26 * pull, 32.45 - 5.18 * pull)
      aim.set(-4.4 - 9.2 * pull, height - .54 + 18.4 * pull, 4.8 + 16.14 * pull)
    } else {
      // Look across the two rear buttresses. Remain in the opening
      // between them while dropping toward the upper edge of the drum.
      const turn = elapsed * Math.PI / 39
      const a = sector * (12.233 + 1.627 * Math.sin(turn))
      polar(eye, a, -57.2 + 116.4 * Math.cos(turn), 756.71 + 119.24 * Math.sin(turn))
      polar(aim, a + .072 * Math.cos(turn), 39.483, 201)
    }
  }
  return (mode, port, frame, from, target, time, clock, freeze, entry) => {
    const view = mode - towerStart
    const start = entry || since == null || time < since
    if (start) {
      elapsed = 0
      train = nearestTrain(clock, 13.3 * sector)
      offset = release = catchUp = 0
    } else if (!freeze && !held) {
      elapsed += Math.min(.24, time - since)
    } else if (!freeze && view === 0) {
      train = nearestTrain(clock, bearing)
      const turn = bearing - shuttleAngle(2, train, 2, clock)
      offset = Math.atan2(Math.sin(turn), Math.cos(turn))
      release = elapsed
    } else if (!freeze && view === 4) {
      // A frozen lens may be 400 m from the same car. Interpolate
      // within its full travel so a reversal never overshoots the roof.
      startHeight = height
      catchUp = 1.6 + Math.abs(liftTravel(0, clock, travel).x - height) / 14
      release = elapsed
    }
    if (start || !freeze) sample(view, clock)
    since = time
    held = freeze
    frame.multiplyMatrices(port, view === 4 && rack ? rack : origin)
    from.copy(eye)
    target.copy(aim)
    return field[view]
  }
}
