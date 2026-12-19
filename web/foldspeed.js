// Optical path between the two authoritative ticks at departure and
// arrival. Distances are AU, speeds AU/s, times seconds. Each end has a
// local clearance interval, then an exponential ramp. If the ship could
// exceed its rating we shorten the ramps and insert a constant-speed leg.
// Integrate first and solve for the peak, so short routes never overshoot.
export const KM_AU = 149597870.7
const kilometre = 1 / KM_AU

// Unfitted cruise values used for anonymous previews. tests/courseclock.mjs
// checks every entry against the published catalogue, plus the capsule.
export const referenceCruise = Object.freeze([
  1800, 3150, 1270, 2460, 1720, 1430, 1650, 1090, 355, 365, 315, 320, 405, 430, 340, 325,
  350, 360, 330, 340, 455, 480, 420, 430, 275, 375, 306, 290, 405, 415, 410, 370,
  282, 381, 330, 306, 300, 310, 275, 280, 255, 270, 275, 250, 250, 240, 180, 180,
  330, 345, 325, 335, 310, 320, 316, 315, 205, 210, 195, 230, 200, 290, 250, 190,
  209, 253, 245, 205, 210, 295, 175, 220, 198, 230, 207, 192, 200, 185, 230, 170,
  215, 220, 205, 200, 170, 180, 160, 145, 200, 250, 235, 195, 158, 165, 150, 140,
  175, 185, 165, 180, 113, 127, 109, 113, 100, 130, 122, 94, 89, 120, 115, 89,
  105, 138, 110, 103, 100, 110, 105, 100, 117, 182, 117, 106, 101, 130, 70, 148,
  110, 130, 130, 127, 90, 120, 110, 80, 70, 81, 65, 60, 84, 96, 78, 72,
  150, 125, 100, 160, 130, 110, 60, 100, 60, 60, 60, 60, 75, 80, 75, 70,
  75, 80, 75, 70, 80, 75, 80, 75, 75, 80, 75, 70, 80, 85, 80, 75,
  80, 85, 80, 70, 80, 85, 80, 75, 85, 80, 80, 85, 80, 75, 80, 85,
  60, 80, 70, 60, 65, 95, 75, 65, 300, 310, 305, 295, 500, 500, 500, 500,
  170, 220, 165, 160, 65, 60, 150,
])

// The live clock is sent by the simulation; this solver powers previews and
// reconstructs public formation readings without private trajectory data.
export function crossingCurve(au, rate, cruise) {
  const metres = au * (KM_AU * 1000)
  if (au < 150000 / (KM_AU * 1000)) return
  return flightEnvelope(metres,rate,cruise)
}
export function flightEnvelope(metres, rate, cruise) {
  if (!(metres > 0 && rate > 0 && cruise > 0 && Number.isFinite(metres+rate+cruise))) return
  const entry = .75 * cruise, exit = Math.min(100, cruise / 2)
  const k = rate, j = Math.min(2, rate / 3)
  const peak = Math.min(k * KM_AU * 1000, (metres + entry / k + exit / j) / (1/k + 1/j))
  if (!(peak > Math.max(entry, exit))) return
  const rise = Math.log(peak / entry) / k
  const fall = Math.log(peak / exit) / j
  const coast = Math.max(0, (metres - (peak - entry) / k - (peak - exit) / j) / peak)
  const ticks = Math.ceil((rise + fall + coast) * 1000 / 200)
  return {rate,ticks,entry,exit,peak,rise,coast,fall}
}
export function driveCurve(au, seconds, rate) {
  if (!(au > 0 && seconds > 0 && rate > 0)) return null
  const half = seconds / 2,
    slack = seconds - au / rate
  if (slack <= 0) return null
  // The fractional floor preserves precision when unprojecting a point
  // very close to 1 on a 100+ AU distance ruler. The physical floor slows
  // small inter-moon transfers to kilometre-scale speed at each berth.
  const ratio = Math.min(0.04, Math.max(seconds * 1.35e-9, (0.16 * kilometre * seconds) / au))
  const gain = -Math.log(ratio)
  const mean = (1 - ratio) / gain
  const apron = Math.min(0.34, slack / 4)
  const kick = Math.min(seconds * 0.001, apron * 0.5)
  // With speed expressed as a fraction of its peak, the area of a
  // ramp is ratio*(apron-kick/2) + mean*(ramp-apron).
  const bias = ratio * (apron - kick / 2) - mean * apron
  const ramp = Math.min(half, (0.5 * slack + bias) / (1 - mean))
  const peak = au / (seconds - 2 * ((1 - mean) * ramp - bias))
  const entry = peak * ratio
  const tau = (ramp - apron) / gain
  const lip = entry * (apron - kick / 2)
  const local = lip + (peak - entry) * tau
  return { kick, apron, ramp, tau, peak, entry, lip, local }
}
// The server supplies the same physical curve used for citadel arrivals.
// Hold the small end of a long chord directly. The last metres should
// survive even when a long leg is shown in a high magnification lens.
function inboundSample(au, f, phase) {
  const metres = 1000 * KM_AU
  const { rate: k, entry, rise, coast, peak, fall, exit } = f
  const span = rise + coast + fall
  const t = phase * span
  const j = Math.min(2, k / 3)
  if (t >= rise + coast) {
    const u = (1 - phase) * span * j
    const left = (exit * Math.expm1(u)) / (j * metres)
    return { left, at: au - left, speed: (exit * Math.exp(u)) / metres, fraction: 1 - left / au }
  }
  const at = (t < rise ? (entry * Math.expm1(k * t)) / k : (peak - entry) / k + peak * (t - rise)) / metres
  const speed = (t < rise ? entry * Math.exp(k * t) : peak) / metres
  return { at, speed, fraction: at / au, left: au - at }
}
export function profile(au, seconds, rate, phase, inbound) {
  const u = Math.min(1, Math.max(0, phase))
  if (inbound && au > 0) return inboundSample(au, inbound, u)
  const c = driveCurve(au, seconds, rate)
  if (!c) return { at: au * u, speed: seconds > 0 ? au / seconds : 0, fraction: u, left: au * (1 - u) }
  const { kick, apron, ramp, tau, peak, entry, lip, local } = c
  const returning = u > 0.5,
    t = seconds * (returning ? 1 - u : u)
  let near, speed
  if (t < kick) {
    speed = (entry * t) / kick
    near = (t * speed) / 2
  } else if (t < apron) {
    speed = entry
    near = entry * (t - kick / 2)
  } else if (t < ramp) {
    const f = Math.expm1((t - apron) / tau)
    speed = entry * (f + 1)
    near = lip + entry * tau * f
  } else {
    speed = peak
    near = local + (t - ramp) * peak
  }
  if (u === 0.5) near = au * 0.5
  return {
    at: returning ? au - near : near,
    speed,
    fraction: returning ? 1 - near / au : near / au,
    left: returning ? near : au - near,
  }
}
// Invert in distance space for the time slider and the three windows of
// the flight recorder. log1p/expm1 protect the first metres after release.
export function timeAt(au, seconds, rate, fraction, inbound) {
  const u = Math.min(1, Math.max(0, fraction))
  if (inbound && au > 0) {
    const { rate: k, entry, rise, coast, peak, fall, exit } = inbound
    const span = rise + coast + fall,
      j = Math.min(2, k / 3)
    const d = au * KM_AU * 1000,
      x = d * u,
      accel = (peak - entry) / k
    const t =
      x < accel
        ? Math.log1p((k * x) / entry) / k
        : x < accel + peak * coast
          ? rise + (x - accel) / peak
          : span - Math.log1p((j * d * (1 - u)) / exit) / j
    return (seconds * t) / span
  }
  if (u === 0 || u === 0.5 || u === 1) return seconds * u
  const c = driveCurve(au, seconds, rate)
  if (!c) return seconds * u
  const { kick, apron, ramp, tau, peak, entry, lip, local } = c
  const x = au * Math.min(u, 1 - u)
  const t =
    x < (entry * kick) / 2
      ? Math.sqrt((2 * x * kick) / entry)
      : x < lip
        ? x / entry + kick / 2
        : x < local
          ? apron + tau * Math.log1p((x - lip) / (tau * entry))
          : ramp + (x - local) / peak
  return u <= 0.5 ? t : seconds - t
}

// One simulation tick of optical interpolation. Correct the wall clock
// gradually as packets arrive. A late or duplicated sample cannot move
// the camera backwards, nor can a suspended tab complete a voyage.
export function foldClock() {
  let last = -1,
    zero = 0,
    at = 0,
    span = 0
  return (phase, duration, t) => {
    if (phase == null || !(duration > 0)) {
      last = -1
      return 0
    }
    const sample = phase * duration
    if (last < 0 || duration !== span) {
      last = sample
      span = duration
      at = sample
      zero = t - sample
    } else if (sample > last) {
      const error = t - sample - zero
      zero += Math.max(-0.016, Math.min(0.016, 0.24 * error))
      last = sample
    }
    at = Math.max(at, last, Math.min(last + 0.2, t - zero))
    return Math.min(0.9999998, at / duration)
  }
}
