import { Crust } from './crust.js'
import { cliffSurvey } from './palisade.js'
self.onmessage = ({ data: { chart, site } }) => {
  const pixels = cliffSurvey(new Crust(chart), site)
  self.postMessage(pixels, [pixels.buffer])
}
