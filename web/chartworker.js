import { Crust } from './crust.js'
import { mapGlobe, mapLocal } from './planisphere.js'
let c, source
self.onmessage = ({ data: m }) => {
  if (m.chart) c = new Crust(m.chart)
  if (m.source) source = m.source
  if (!m.dim) return
  const pixels =
    m.dim.mode === 'local' ? mapLocal(c, m.dim) : source ? mapGlobe(c.chart, source, m.dim) : null
  self.postMessage({ dim: m.dim, pixels }, pixels ? [pixels.buffer] : [])
}
