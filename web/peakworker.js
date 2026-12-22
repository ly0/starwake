import { mountainDetail } from './catchment.js'

self.onmessage = ({ data }) => {
  const pixels = mountainDetail(data)
  self.postMessage(pixels, [pixels.buffer])
}
