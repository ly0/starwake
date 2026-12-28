// Keep the camera on the selected zoom sphere. Only its elevation may
// change. This never modifies the aircraft, its aim, or the server's floor.
import {
  basis,
  flightSpan,
  headingDelta,
  mix,
  offsetPoint,
  rangeBearing,
  skidHeight,
  smooth,
  unitPoint,
} from './crust.js'
import { transportBearing } from './flightbearing.js'
import { surveyRadius } from './stand.js'
const { sin, cos, atan2, acos, min, max, abs, sqrt } = Math
const riseRate = 1.48,
  fallRate = 1.08 // radians per second

// Times along the arc in seconds. A fast climb can carry the ship past
// a rock needle between radio fixes. Concentrate the extra probes there.
const cruiseLeads = [0.04, 0.1, 0.18, 0.28, 0.4, 0.56, 0.73, 0.92]
const climbLeads = [0.04, 0.09, 0.14, 0.2, 0.26, 0.34, 0.45, 0.56, 0.73, 0.92]

// A ridge can be cleared by looking over it or by ending the horizontal
// run before it. The latter is important when the last few metres of the
// boom brush a very tall cliff. Both solutions keep the same length.
function over(top, near, far) {
  if (top >= 0) return min(atan2(top, near), acos(near))
  // A point beneath the ship and outside the sphere cannot touch even a
  // fully depressed camera. Avoid nudging a clear view of the belly.
  if (top * top + near * near >= 1) return -Math.PI / 2
  return atan2(top, min(far, sqrt(1 - top * top)))
}

// A few metres of uncertainty can look like a vertical wall right
// beside the hull. Limit only the extra angle from the forecast. The
// measured clearance and the true height of a cliff are unchanged.
function obstacleTop(top, near, allowance) {
  if (allowance <= 0 || top <= 0) return top
  return min(top, max(0, top - allowance) + 0.17 * near)
}

export function chaseCamera(c) {
  let field,
    center,
    reach,
    held,
    previous,
    reserve,
    velocity = 0
  const nearby = []
  function collect(at, distance, survey) {
    if (!survey || rangeBearing(survey.at, at, c.R).range + distance + 64 > surveyRadius) return
    if (survey === field && rangeBearing(center, at, c.R).range + distance <= reach) return nearby
    center = at.slice()
    field = survey
    reach = distance + 400
    const [x, y, z] = unitPoint(at, c.R),
      p = field.points
    nearby.length = 0
    for (let i = 0; i < p.length; i += 6) {
      const d2 = (p[i] - x) ** 2 + (p[i + 1] - y) ** 2 + (p[i + 2] - z) ** 2
      if (d2 <= (reach + p[i + 4] + 28) ** 2) nearby.push(i)
    }
    return nearby
  }
  function reset() {
    velocity = 0
    previous = held = reserve = undefined
  }
  function required(at, height, yaw, distance, slope, survey, step = 2, allowance = 0) {
    const { u, e, n } = basis(at)
    const a = sin(yaw),
      b = cos(yaw)
    const back = e.map((v, i) => -v * a - n[i] * b)
    const side = e.map((v, i) => v * b - n[i] * a)
    let angle = slope
    // Sample along a great circle, including pads and water. Keep a
    // half-step guard for a crest between two samples.
    const R = c.R
    for (let r = step; r <= distance + step; r += r < 120 ? step : step * 2) {
      const near = max(0.5, r - step)
      if (near >= distance) break
      // The corridor narrows towards the camera. Close to the hull the
      // wingtip rays are only useful outside the aircraft itself.
      const wing = max(0, min(0.72 * r, flightSpan * (1 - r / distance)))
      const k = R * cos(r / R),
        l = R * sin(r / R)
      const x = u[0] * k + back[0] * l,
        y = u[1] * k + back[1] * l,
        z = u[2] * k + back[2] * l
      const q = cos(wing / R),
        w = R * sin(wing / R)
      const level = max(
        c.levelXYZ(x, y, z),
        c.levelXYZ(q * x + side[0] * w, q * y + side[1] * w, q * z + side[2] * w),
        c.levelXYZ(q * x - side[0] * w, q * y - side[1] * w, q * z - side[2] * w),
      )
      const top = obstacleTop(level + 5.5 - height, near, allowance)
      if (top > 0 || angle < 0)
        angle = max(angle, over(top / distance, near / distance, (r + step) / distance))
    }

    // Use the same local survey as the low-flight instrument. Work in
    // metres in the aircraft's frame, even across the date line or poles.
    const obstacles = collect(at, distance, survey)
    if (obstacles) {
      const p = survey.points
      for (const i of obstacles) {
        const x = p[i],
          y = p[i + 1],
          z = p[i + 2]
        const d = back[0] * x + back[1] * y + back[2] * z
        const width = p[i + 4] + 2
        if (d < -width || d > distance + width) continue
        const span = max(0, min(d * 0.45, flightSpan * (1 - d / distance)))
        const across = abs(side[0] * x + side[1] * y + side[2] * z)
        const cross = max(0, across - span)
        const margin = max(4, min(24, 4 + d * 0.17))
        if (cross >= width + margin) continue
        const half = sqrt(max(0, width * width - cross * cross))
        if (d + half <= 0 || d - half >= distance) continue
        // The wing corridor widens at most 0.45 m per metre behind
        // the hull. A tower abeam cannot be any closer than this.
        const radial = (sqrt(d * d + across * across) - width) / sqrt(1 + 0.45 ** 2)
        const near = max(0.5, d - half, radial)
        if (near >= distance) continue
        const far = min(distance, d + half)
        const top = obstacleTop(p[i + 3] + 2 - height, near, allowance)
        const limit = over(top / distance, near / distance, far / distance)
        // Ease into the silhouette on a turn, before it covers the ship.
        angle = max(angle, slope + (limit - slope) * smooth((width + margin - cross) / margin))
      }
    }
    return min(1.547, angle)
  }
  // Turn the aircraft's path through an arc. Looking around with the
  // mouse rotates the boom, but must not steer the predicted flight.
  function preview(at, height, yaw, distance, slope, survey, dt, heading, floor, motion) {
    if (slope >= 1.48) return floor
    let { range, az } = rangeBearing(at, previous.at, c.R)
    const north = transportBearing(previous.at, at)
    const pan = headingDelta(yaw, previous.yaw + north) / dt
    const turn = headingDelta(heading, previous.heading + north) / dt
    let v = range / dt
    const climb = max(-120, min(280, (height - previous.height) / dt))
    if (v >= 960 || abs(pan) >= 5 || abs(turn) >= 5) return floor
    // Terrain protection can hold the horizontal position for several
    // ticks while the aircraft climbs. Trace a possible departure using
    // the remaining forward and lateral speeds. The bearing above points
    // backwards, so reverse it and allow half a radio tick of turn.
    if (
      v < 10 &&
      climb > 135 &&
      motion?.phase === 'air' &&
      motion.groundSpeed > 72 &&
      motion.groundSpeed < 960
    ) {
      v = min(motion.groundSpeed, Math.hypot(motion.speed || 0, motion.side || 0))
      az = heading + Math.atan2(motion.side || 0, motion.speed || 0) + Math.PI + turn * 0.1
    }
    if (v <= 1 && abs(pan) <= 0.015 && climb >= -1) return floor

    // A steep bank can reach the camera before the next radio fix.
    // Don't project the current, sometimes enormous, gap over a lake
    // onto that bank. At longer leads allow room for the climb assist.
    const clearance = min(max(skidHeight, height - c.level(at)), max(24, distance * 0.58))
    const climbing = smooth((climb - 70) / 115) * smooth((v - 140) / 130)
    const leads = v > 210 && climb > 95 ? climbLeads : cruiseLeads
    const discount = mix(0.57, 0.48, climbing)
    let target = floor
    for (const t of leads) {
      const half = (turn * t) / 2
      const chord = v * t * (abs(half) < 0.001 ? 1 : sin(half) / half)
      const pos = offsetPoint(at, -chord * sin(az + half), -chord * cos(az + half), c.R)
      // Near the climb limit, the ship may just skim a crest on the
      // next tick. Allow for a smaller gap and a few metres of vertical
      // error. Only the preview uses this margin.
      const bank = 24 + 62 * smooth((t - 0.06) / 0.34)
      const crest = 15 + 71 * smooth((t - 0.22) / 0.38)
      const gap = min(clearance, mix(bank, crest, climbing))
      const ground = c.level(pos)
      const predicted = height + climb * t
      const padded = predicted - climbing * 5
      const h = max(padded, ground + gap)
      const beta = yaw + pan * t + transportBearing(at, pos)
      // A low camera can graze a crest near the end of the boom.
      const close = climbing > 0 && padded - ground < 155 && t <= 0.45
      const step = close ? 2 : slope < 0.2 && t <= 0.1 ? 4 : 7
      const next = required(pos, h, beta, distance, slope, survey, step, max(0, predicted - h))
      // In a steep desert cut, flaring the wing above a ridge can
      // coincide with a reversal of helm between two radio fixes.
      // A side camera may sweep a different ridge altogether. Project
      // the straight departure as well as the unbroken turn.
      if (c.terrain === 5 && climbing > 0.42 && slope < 0.29 && t > 0.09 && t < 0.74 && distance < 146) {
        const run = v * t
        const side = offsetPoint(at, -run * sin(az), -run * cos(az), c.R)
        const level = c.level(side)
        const drift = yaw + (pan - turn) * t + transportBearing(at, side)
        const h2 = max(padded, level + gap)
        target = max(target, required(side, h2, drift, distance, slope, survey, 4, 5) - 0.66 * t)
      }
      // Small margin for a crest between probes. Taper it to zero so
      // a completely clear path leaves mouse movement untouched.
      const margin = 0.064 * smooth((next - slope) / 0.073)
      target = max(target, next - discount * t + margin)
    }
    return min(1.547, target)
  }
  function solve(at, height, yaw, distance, slope, survey, dt, cut = false, heading = yaw, motion) {
    if (!c.solid || height >= 4200) {
      reset()
      return slope
    }
    if (cut) reset()
    const floor = required(at, height, yaw, distance, slope, survey)
    const prior = held ?? slope
    let angle = floor
    if (previous && dt > 0) {
      // The server can arrest horizontal motion for a tick on a steep
      // climb. Let the forecast subside at the same rate as the boom.
      const target = max(
        preview(at, height, yaw, distance, slope, survey, dt, heading, floor, motion),
        (reserve ?? slope) - fallRate * dt,
      )
      reserve = target > slope ? min(target, prior + 0.52) : undefined
      if (held != null || target > slope) {
        // Ease both the onset and the release of automatic lift. The
        // current sightline always wins, even after a hitch.
        const error = target - prior
        const rate = error > 0 ? min(riseRate, error * min(20, 1 / dt)) : max(-fallRate, error * 5.2)
        const change = 22 * dt
        const speed = max(velocity - change, min(velocity + change, rate))
        angle = max(floor, min(1.547, prior + speed * dt))
        velocity = max(-fallRate, min(riseRate, (angle - prior) / dt))
      } else velocity = 0
    } else if (previous) {
      angle = max(floor, prior)
    }
    previous = { at: at.slice(), height, yaw, heading }
    held = angle > slope + 0.0001 ? angle : undefined
    return angle
  }
  // Keep automatic framing independent of boom clearance. A hard cut
  // starts at the new framing immediately, including a wildlife return.
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  let framingTurn = 0
  let extra = 0,
    offset = 0,
    overhead = 0,
    passage = 0,
    standoff = 0
  function frame(state, focus, look, tilt, scale, aspect, dt, first) {
    const { at: a, height: h } = focus
    const approach = h >= 13000 ? smooth((h - 13000) / 100000) : 0
    const through = smooth((h - 166) / 3500)
    const sitting = state.phase === 'ground'
    const park = sitting || state.phase === 'settle' ? 1 : 0
    const topAngle = Math.acos(Math.min(1, c.R / (c.R + Math.max(0, h))))
    const angle = mix(0.335 + 0.264 * through, Math.min(1.483, topAngle + 0.257), approach)
    const adjust = first ? 1 : 1 - Math.exp(-dt * 2.76)
    extra += (park * 0.726 - extra) * adjust
    offset += (park * -0.098 - offset) * adjust
    // A slow hover can be close to a plateau at any altitude. Switching
    // to sea level mid-climb moves the camera even on a stationary fix.
    const surfaceHeight = c.solid ? Math.max(0, h - c.level(a) - skidHeight) : h
    const nearGround = state.phase === 'settle' || state.phase === 'air' || state.phase === 'entry'
    // Crossfade the belly view into trail view over the take-off run.
    // A single threshold lets a gust at cruise toggle the entire camera.
    const overheadSpeed = 1 - smooth(((state.groundSpeed || 0) - 11) / 56)
    // Keep the far span above the bow as the pilot eases out of the
    // apron hover. The clearance solver remains authoritative on turns.
    const touring = !!state.circuit
    const launch = state.phase === 'air' && c.chart?.terminal && (c.chart.ports?.built & 1) &&
      state.target === 0 && !state.auto && surfaceHeight >= 46 && surfaceHeight < 245 &&
      rangeBearing(a, c.chart.sites[0].at, c.R).range < 116
    const over = !touring && !launch && nearGround
      ? overheadSpeed * (1 - smooth((surfaceHeight - 131) / 194)) * smooth((surfaceHeight - 9) / 67)
      : 0
    overhead += (over - overhead) * adjust
    standoff += (park * (1 - overhead) - standoff) * adjust
    // Offset the chase boom into the turn. The aircraft remains centred
    // while the works pass behind it. A free look takes precedence.
    const leg = Math.abs(state.circuit)
    const subject =
      !reduced?.matches &&
      state.vista &&
      leg >= 4 &&
      leg <= 6 &&
      c.chart?.monuments?.find((m) => m.index === state.vista)
    const az = subject ? headingDelta(rangeBearing(a, subject.at, c.R).az, state.yaw) : 0
    const offsetAngle = subject
      ? Math.max(-1.56, Math.min(1.56, az)) *
        (leg === 5 ? 0.9 : leg === 4 ? 0.49 : 0.24) *
        (1 - smooth(Math.abs(look) / 0.18))
      : 0
    framingTurn += (offsetAngle - framingTurn) * (first ? 1 : 1 - Math.exp(-dt * 0.86))
    const beta = state.yaw + look + extra * (1 - overhead) + framingTurn
    passage += ((touring || launch ? 1 : 0) - passage) * (first ? 1 : 1 - Math.exp(-dt * 1.84))
    const chase = mix(mix(angle + offset, 1.229, overhead), 0.103 - 0.6 * (state.pitch || 0), passage)
    const slope = Math.max(-1.31, Math.min(1.547, chase + tilt))
    const framing = Math.min(2.26, Math.max(1, 0.95 / aspect))
    const dist = mix(75 + through * 11 - standoff * 6 + overhead * 46, 150, passage) * scale * framing
    const aim = dist * (mix(mix(0.087, -0.103, overhead), 0.128, passage) - 0.069 * park - 0.058 * Math.min(1, framing - 1))
    return { beta, slope, dist, aim, approach }
  }
  return { frame, solve, reset }
}
