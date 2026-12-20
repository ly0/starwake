import { Crust } from './crust.js'
import { heightCache } from './heightfield.js'
import { forestCache, vergeCache } from './stand.js'

let source
self.onmessage = ({ data: m }) => {
  if (m.chart) {
    const c = new Crust(m.chart)
    source =
      m.trees === 2 ? vergeCache(c, m.origin) : m.trees ? forestCache(c, m.origin) : heightCache(c, m.origin)
  }
  const payload = source.update(m.x, m.z, m.complete)
  const transfers = payload.changes
    ? payload.changes.map((o) => o.vertices.buffer)
    : payload.cells
      ? payload.cells.map((q) => q.instances.buffer)
      : [payload.instances.buffer, payload.shade.buffer]
  if (payload.soundings) transfers.push(payload.soundings.points.buffer)
  self.postMessage({ payload, ref: m.ref }, transfers)
}
