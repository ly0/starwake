// Independent enumeration in the order used by the streaming verifier.
// Give existing services priority in the ID space, including inter-region
// lines. Stations that arrived after this release share a parent's body.
import assert from 'node:assert/strict'
import { stars, portAt } from '../web/galaxy.js'
import { referenceHost } from './referencehost.mjs'
export function inspectLines(inspect) {
  let fixed = 0,
    added = 16206
  for (const star of stars) {
    const a = star.id
    for (const b of star.links) if (a < b) inspect(a, b, ++fixed)
    for (const [way, w] of star.ways.entries()) {
      if (!way || !w[5]) continue
      const b = portAt(a, way)
      if (way < star.gates[0]) inspect(a, b, ++fixed)
      else {
        inspect(a, b, ++added)
        if (w[3]) {
          const host = referenceHost(star, w)
          assert(star.ways[host][5])
          inspect(portAt(a, host), b, ++added)
        }
      }
    }
  }
  assert.equal(fixed, 16206)
  assert.equal(added, 16934)
}
