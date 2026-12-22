import { Crust } from './crust.js'
import { streamImage } from './rockflow.js'
self.onmessage = ({ data: { chart, shells } }) => {
  const image = streamImage(new Crust(chart), shells)
  self.postMessage(image, [image.pixels.buffer, ...image.lips.map((a) => a.buffer)])
}
