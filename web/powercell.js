// Integrate the capacitor's square root exactly over a constant rest interval.
// The firing simulation then debits whole, simultaneous module cycles.
export function chargeAt(current, peak, seconds) {
  if (seconds <= 0) return current
  const c = 100 * (1 - (1 - Math.sqrt(Math.max(0, current) / 100)) * Math.exp((-peak * seconds) / 50)) ** 2
  return c >= 99.5 ? 100 : c
}
export function rechargeTime(current, want, rate) {
  if (current >= want) return 0
  const sec =
    (-50 / rate) * Math.log((1 - Math.sqrt(Math.min(99.5, want) / 100)) / (1 - Math.sqrt(current / 100)))
  return Math.max(1, Math.ceil(sec * 5 - 1e-8)) / 5
}
