// Oracle based exclusively on the moon and planet numbers in the survey.
// It must not read the renderer or the optional station-pair address.
import assert from 'node:assert/strict'
export function referenceHost(star, w) {
  if (!w[2]) return 4
  const host = star.ways.findIndex(
    (q, k) => k >= 5 && k < star.gates[0] && q[2] === w[2] && q[3] === w[3],
  )
  assert(host >= 5)
  return host
}
