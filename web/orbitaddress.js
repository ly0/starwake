// A body has a single index in the celestial survey. Several occupied
// grids can share that body. Companion ports are appended after the last
// gate, so neither "past all the planets" nor "has a moon number" is a
// sufficient test for a gate or a body's array index.
import { observation, observationWay } from './reach.js'
export function hostWay(star, i) {
  if (observation(i)) return observationWay(i)
  const w = star.ways[i]
  if (!w?.[2]) return 4
  if (!w[3]) return w[2] + 4
  const pair = star.companion
  return pair?.[1] === i ? pair[0] : i
}
export const bodyIndex = (star, i) => hostWay(star, i) - 5
export const isGateway = (star, i) => i >= star.gates[0] && i < star.gates[0] + star.gates.length

// Four long-established pairs predate the appended addresses. Discover
// them by physical parent as well, including on an earlier server.
export function companionWay(star, i) {
  if (!star.ways[i]?.[5]) return null
  const host = hostWay(star, i)
  for (let j = 0; j < star.ways.length; j++) {
    if (j !== i && star.ways[j][5] && hostWay(star, j) === host) return j
  }
  return null
}
