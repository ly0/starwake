// Initial Singularity's final volley. Each motor clears a measured
// launcher before ignition. Camera, sound and fire use the same times.
import { rackRound, flightPath } from '../missilestream.js'
import { V, towerBreak, altar, cruiseFlight, cruiseInterval } from './course.js'
import { siege, siegeAttitude, optics, classLength } from './ships.js'
import { cruiseCells } from './focusing.js'

const length = classLength.get(213)
const forward = V(1).applyQuaternion(siegeAttitude)
export const aperture = siege.clone().addScaledVector(forward, length * optics.end.x)

export const finalVolley = cruiseCells.map((cell, i) => {
  const at = towerBreak - cruiseFlight - (2 - i) * cruiseInterval
  const from = cell.clone().multiplyScalar(length).applyQuaternion(siegeAttitude).add(aperture)
  const q = { seq: 9131 + i, ship: 'end', mark: 'tower', start: i, end: i + cruiseFlight * 5 }
  const travel = (rackRound.nose - rackRound.tail) * rackRound.calibre + 0.031
  const series = {
    axis: forward, bank: i * 2.094395 + 0.54, open: 0, capital: true,
    release: { travel, at: 2 * travel / (0.55 * from.distanceTo(altar)), load: 0.36 / cruiseFlight, feed: 0.054 },
  }
  const path = flightPath(from, altar, q, series)
  return { at, from, q, series, position: (t) => path(V(), (t - at) / cruiseFlight) }
})

// Ride beside the final missile through the turn. The escorting rounds
// remain independent of the camera, including during a backwards seek.
export function followVolley(t) {
  const lead = finalVolley[2]
  const p = lead.position(t)
  const heading = lead.position(t + 0.01).sub(p).normalize()
  const side = V().crossVectors(heading, V(0, 1)).normalize()
  const up = V().crossVectors(side, heading)
  const pull = (t - 103.16) / 4.94
  const eye = p.clone().addScaledVector(heading, -0.52 - 8 * pull).addScaledVector(side, 0.21 + 3.2 * pull).addScaledVector(up, 0.12 + 2.2 * pull)
  const aim = p.addScaledVector(heading, 0.22 + 1.7 * pull)
  return { eye, aim }
}
