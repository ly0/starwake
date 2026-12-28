// Both pieces of the tether use the same clock. The upper shader uses
// distance from the orbital drum, while the lower rails use height above
// the roof datum. Reducing by an integral number of cars keeps the
// coordinate small even on a server that has run for months.
export const haulPitch = 6221
export const haulSpeed = 106
const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
export function haulClock(seconds) {
  return quiet?.matches ? 0 : (seconds || 0) % haulPitch
}

export function firstCar(tip, length, sign, clock, floor) {
  const phase = tip + length + haulPitch * 0.5 + sign * haulSpeed * clock
  // Start one half train below the floor to include the last carriage
  // after the leading car has left the lift.
  return floor + ((((phase - floor) % haulPitch) + haulPitch) % haulPitch)
}
