import { Crust } from './crust.js'
import { shoreV1 } from './escarpment.js'
import { heightCache, springGrid } from './heightfield.js'
import { groundReserve } from './landreserve.js'
import { forestCache, vergeCache } from './stand.js'
import { packStand } from './standbuffer.js'

let source, radius, precompute, shore
self.onmessage = ({ data: m }) => {
  let inset
  if (m.chart) {
    const c = new Crust(m.chart)
    if (m.insetFormat === 1 && !m.trees) inset = springGrid(c, m.origin)
    radius = c.R
    shore = c.terrain === 0
    precompute = m.standFormat === 1
    const close = m.shoreFormat === 1 && (m.slopeFormat === 1 ? true : shoreV1)
    source =
      m.trees === 2
        ? vergeCache(
            c,
            m.origin,
            m.meadowFormat === 2 ? undefined : m.meadowFormat === 1 ? 6 : 4,
            m.localRoots === 1,
            close,
          )
        : m.trees
          ? forestCache(c, m.origin, m.terrainFormat === 1, close, m.contactFormat === 1)
          : m.blockFormat === 1 || m.blockFormat === 2
            ? groundReserve(
                c,
                m.origin,
                m.blockFormat === 2,
                m.blockFormat === 2 && close,
                m.ridgeFormat === 1,
                m.hillFormat === 1,
                m.fullMargin === 1,
              )
            : heightCache(c, m.origin, m.terrainFormat === 1, 0, close)
  }
  let payload = source.update(m.x, m.z, m.complete, m.wide === true, m.rapid === true)
  if (precompute && payload.instances) {
    // Transfer one ready-to-draw buffer instead of retaining both the
    // survey rows and a second copy for the renderer.
    const { instances, ...rest } = payload
    payload = { ...rest, display: packStand(radius, m.origin, instances, m.x, m.z, payload.buffer, shore) }
  }
  const transfers = payload.changes
    ? payload.changes.flatMap((o) =>
        o.blocks
          ? o.blocks.map((a) => a.buffer)
          : o.faces
            ? [
                o.vertices.buffer,
                o.faces.buffer,
                o.rows.buffer,
                ...[o.posts, o.tips, o.waveEdges].filter(Boolean).map((a) => a.buffer),
              ]
            : [o.vertices.buffer],
      )
    : payload.cells
      ? payload.cells.flatMap((q) => [
          q.instances.buffer,
          q.understory.buffer,
          ...(q.bars ? [q.bars.buffer] : []),
          ...(q.inclines ? [q.inclines.buffer] : []),
          ...(q.splits ? [q.splits.buffer] : []),
          ...(q.loose ? [q.loose.buffer] : []),
        ])
      : [(payload.display || payload.instances).buffer, payload.shade.buffer]
  if (payload.soundings) transfers.push(payload.soundings.points.buffer)
  if (inset) transfers.push(inset.posts.buffer)
  self.postMessage({ payload, ref: m.ref, inset }, transfers)
}
