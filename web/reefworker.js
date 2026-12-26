// A bounded request lets the main thread reprioritise work after a turn.
// Tag results so delayed rows from a previous visit cannot refill a tile.
import { Crust } from './crust.js'
import { patchSurvey } from './reefscape.js'
let survey
self.onmessage = ({ data: { chart, port, batch } }) => {
  if (chart) {
    survey = patchSurvey(new Crust(chart), port)
    return
  }
  for (const job of batch) {
    const { i, k, key, serial } = job
    self.postMessage({ key, serial, rows: survey.tile(i, k), tail: job === batch[batch.length - 1] })
  }
}
