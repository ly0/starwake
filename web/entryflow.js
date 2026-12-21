// Atmospheric flight uses metres, seconds and radians. This is an optical
// response only. The server controls flight, engine temperature and cargo.
import { rangeBearing, smooth } from './crust.js'

// A compressed flight can cover tens of kilometres in one second. Use
// density and the cube of relative speed to vary emission, then roll off
// the highlights. No hard altitude cut on either side of the bright band.
export function entryLight(air, height, speed) {
  if (!(air > 0 && speed > 1800)) return 0
  const column = Math.sqrt(air) * Math.exp(-Math.max(0, height) / 22100)
  const flux = column * (speed / 14800) ** 3
  return (1 - Math.exp(-2.7 * flux)) * smooth((speed - 1800) / 4300)
}

// A second pilot's transponder sends positions and attitude, but no
// velocity. Measure the last displayed leg on the sphere in that case.
// Never extrapolate across a reacquisition or a change of phase.
export function entryFlow({ air, radius } = {}) {
  let previous,
    before,
    vertical = 0,
    course = 0,
    along = 0
  function reset() {
    previous = undefined
    vertical = course = along = 0
  }
  function step(state, t) {
    if (!(air > 0) || state?.phase !== 'entry') {
      reset()
      return
    }
    const dt = t - before
    before = t
    const direct = Number.isFinite(state.vs) && Number.isFinite(state.groundSpeed)
    if (direct) {
      vertical = state.vs
      along = state.groundSpeed * (1 + state.height / radius)
      course = state.yaw
    } else if (previous && dt > 0 && dt <= 0.25) {
      const { range, az } = rangeBearing(state.at, previous.at, radius)
      const rate = 1 - Math.exp(-dt * 22)
      vertical += ((state.height - previous.height) / dt - vertical) * rate
      along += ((range * (1 + state.height / radius)) / dt - along) * rate
      if (range > 0.1) course = az + Math.PI
    } else if (dt !== 0 || !previous) reset()
    previous = direct ? undefined : { at: state.at, height: state.height }
    const speed = Math.hypot(along, vertical)
    const strength = entryLight(air, state.height, speed)
    if (!(strength > 0.001)) return
    // Axis points from the oncoming gas to the tail, in the local
    // east/up/south frame. Vertical descents never need a heading.
    const v = along / speed
    return {
      x: -v * Math.sin(course),
      y: -vertical / speed,
      z: v * Math.cos(course),
      strength,
    }
  }
  return step
}
