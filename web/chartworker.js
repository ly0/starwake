import { Crust } from './crust.js'
import { mapLocal } from './planisphere.js'

let c
self.onmessage = ({ data: { chart, dim } }) => {
  if (chart) c = new Crust(chart)
  if (!dim) return
  const pixels = mapLocal(c, dim)
  self.postMessage({ dim, pixels }, [pixels.buffer])
}
