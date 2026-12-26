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
    const rows = survey.tile(i, k)
    const grass = survey.shoots(i, k, rows)
    const fish = survey.shoals(i, k, rows, grass)
    self.postMessage({ key, serial, rows, grass, fish, tail: job === batch[batch.length - 1] }, [
      grass.buffer,
    ])
  }
}
