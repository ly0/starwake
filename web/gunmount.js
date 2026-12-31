// A flight mount uses the same indexed casting as the market inspection.
// The frame in the furnace is X forward, Z up. The director uses Z
// forward, Y up. Put the azimuth ring and trunnions on separate pivots.
import * as T from 'three'
import { unpackCasting } from './partsweep.js'

// The terminal rings are disjoint solids. Split only across a gap
// spanned by no triangle (a drilled centre is not another barrel).
// Work from the installed casting, including staggered barrel lengths.
function outlets(part, pivot, glass) {
  const { position: p, faces } = part
  function bands(triangles, axis) {
    const range = new Map()
    for (const j of triangles) {
      const a = p[faces[j] * 3 + axis],
        b = p[faces[j + 1] * 3 + axis],
        c = p[faces[j + 2] * 3 + axis]
      const lo = Math.min(a, b, c),
        hi = Math.max(a, b, c)
      range.set(lo, Math.max(range.get(lo) ?? lo, hi))
    }
    const group = new Map(),
      rows = []
    let last = -Infinity
    for (const x of [...range.keys()].sort((a, b) => a - b)) {
      if (x > last + 0.00025) rows.push([])
      group.set(x, rows.at(-1))
      last = Math.max(last, range.get(x))
    }
    if (rows.length === 1) return [triangles]
    for (const j of triangles) {
      const lo = Math.min(p[faces[j] * 3 + axis], p[faces[j + 1] * 3 + axis], p[faces[j + 2] * 3 + axis])
      group.get(lo).push(j)
    }
    return rows
  }
  const all = Array.from({ length: faces.length / 3 }, (_, j) => 3 * j)
  return bands(all, 2)
    .flatMap((row) => bands(row, 1))
    .map((cell, chamber) => {
      const bounds = new T.Box3()
      const point = new T.Vector3()
      for (const j of cell)
        for (let k = j; k < j + 3; k++) bounds.expandByPoint(point.fromArray(p, faces[k] * 3))
      const { min, max } = bounds
      const centre = new T.Vector3((min.y + max.y) / 2, (min.z + max.z) / 2 - pivot, max.x + 0.39)
      if (part.role === '脉冲调制器') {
        // Map each optic in its own plane. The surrounding retaining
        // ring is a different metal, even on the same terminal packet.
        const radius = (max.y - min.y) * 0.3
        for (const j of cell)
          for (let k = j; k < j + 3; k++) {
            const v = faces[k]
            if (!(part.metal[4 * v + 2] > 0)) continue
            glass[2 * v] = Math.round(128 + (104 * (p[3 * v + 1] - centre.x)) / radius)
            glass[2 * v + 1] = Math.round(128 + (104 * (p[3 * v + 2] - pivot - centre.y)) / radius)
          }
      }
      if (part.role === '弹头与热封环') {
        // A separate, one-based tag for each preloaded round. Unseat just
        // that round when the launch record arrives; the sleeve stays put.
        for (const j of cell)
          for (let k = j; k < j + 3; k++) {
            glass[2 * faces[k]] = chamber + 1
            glass[2 * faces[k] + 1] = 255
          }
      }
      return centre
    })
}

export function swivel(packet) {
  const pivot = packet.parts.some((p) => p.role === '导弹冷发射舱') ? 0.651 : 0.577
  const axis = 1.317 + pivot - 0.577
  const groups = [[], [], []]
  for (const p of packet.parts) groups[p.role === '轴承基座' ? 0 : p.role === '伺服转台' ? 1 : 2].push(p)
  if (groups.some((g) => !g.length)) throw Error('炮台缺少转轴')
  const terminal = packet.parts.find((p) => ['制退器', '脉冲调制器', '弹头与热封环'].includes(p.role))
  if (!terminal) throw Error('炮台缺少发射口')
  const optics = new Uint8Array((terminal.position.length / 3) * 2)
  const ports = outlets(terminal, pivot, optics)
  let length = 0
  const pieces = groups.map((group, piece) => {
    const size = group.reduce((n, p) => n + p.position.length, 0)
    const count = group.reduce((n, p) => n + p.faces.length, 0)
    const pos = new Float32Array(size),
      normal = new Int8Array(size),
      rgb = new Float32Array(size)
    const stock = new Float32Array((size / 3) * 4)
    const uv = new Uint8Array((size / 3) * 2)
    const faces = size / 3 > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    let start = 0,
      tail = 0
    for (const p of group) {
      if (p === terminal) uv.set(optics, 2 * (start / 3))
      for (let j = 0; j < p.position.length; j += 3) {
        const k = j + start,
          v = j / 3
        pos[k] = p.position[j + 1]
        pos[k + 1] = p.position[j + 2] + (piece === 2 ? -pivot : 0.74)
        pos[k + 2] = p.position[j] + 0.39
        if (piece === 2) length = Math.max(length, pos[k + 2])
        normal[k] = p.normal[j + 1]
        normal[k + 1] = p.normal[j + 2]
        normal[k + 2] = p.normal[j]
        const gain = p.metal[4 * v + 3]
        // Market miniatures have bright enamel and luminous cores at rest.
        // Preserve the foundry livery as a tint on brushed armour. Keep
        // the optical glass dark enough for the discharge to light it up.
        const glass = p.metal[4 * v + 2] > 0
        const peak = Math.max(p.paint[j], p.paint[j + 1], p.paint[j + 2])
        const low = Math.min(p.paint[j], p.paint[j + 1], p.paint[j + 2])
        const grey = 0.24 * p.paint[j] + 0.65 * p.paint[j + 1] + 0.11 * p.paint[j + 2]
        const paint = glass ? 0.93 : 0.78 - (0.48 * (peak - low)) / Math.max(0.08, peak)
        const scale = gain * (glass ? 0.24 : 0.93 - 0.42 * (peak - low))
        for (let c = 0; c < 3; c++) rgb[k + c] = scale * T.MathUtils.lerp(grey, p.paint[j + c], paint)
        const n = 4 * (k / 3)
        stock[n] = p.metal[4 * v]
        stock[n + 1] = p.metal[4 * v + 1]
        stock[n + 2] = p.metal[4 * v + 2]
        stock[n + 3] = glass ? 0.04 : piece === 2 ? 0.78 : 0.95
      }
      for (const id of p.faces) faces[tail++] = start / 3 + id
      start += p.position.length
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geo.setAttribute('stock', new T.BufferAttribute(stock, 4))
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
    geo.setIndex(new T.BufferAttribute(faces, 1))
    geo.computeBoundingSphere()
    return geo
  })
  return { pieces, length, axis, ports }
}

// A stale response can never install itself on the next ship. Instances
// are shared within one renderer and only retained for the current fit.
export function flightModels(drop) {
  const cache = new Map()
  function release(id, slot) {
    slot.stop.abort()
    if (slot.mount)
      for (const [piece, geo] of slot.mount.pieces.entries()) {
        drop(4 * id + piece)
        geo.dispose()
      }
    cache.delete(id)
  }
  function reset(needed = []) {
    for (const [key, lease] of cache) if (!needed.includes(key)) release(key, lease)
  }
  async function receive(id, slot) {
    try {
      const reply = await fetch('/art/mill/' + id + '.bin', { signal: slot.stop.signal })
      if (!reply.ok) throw Error('武器图样读取失败')
      const data = await reply.arrayBuffer()
      if (cache.get(id) !== slot) return
      slot.mount = swivel(unpackCasting(data, 10000 + id))
    } catch (e) {
      if (!slot.stop.signal.aborted) slot.retry = performance.now() + 30000
    }
  }
  function get(id) {
    const current = cache.get(id)
    if (current && (!current.retry || current.retry > performance.now())) return current.mount
    const slot = { stop: new AbortController() }
    cache.set(id, slot)
    void receive(id, slot)
  }
  return { get, reset }
}
