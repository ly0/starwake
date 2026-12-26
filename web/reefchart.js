// Ask for an island-centred moving square, closest tiles first. Retain a
// guard band for turns; no tile needed by the 460 m view is ever evicted.
import { reefSpan, patchSurvey } from './reefscape.js'
export const reefRadius = 460
const ring = 8
const order = []
for (let dz = -ring; dz <= ring; dz++)
  for (let dx = -ring; dx <= ring; dx++) {
    if (dx * dx + dz * dz <= (ring + 0.5) ** 2) order.push([dx, dz])
  }
order.sort(([x, z], [u, v]) => x * x + z * z - u * u - v * v)

export function reefChart(
  c,
  port,
  spawn = () => new Worker(new URL('./reefworker.js', import.meta.url), { type: 'module' }),
) {
  const plan = patchSurvey(c, port),
    tiles = new Map()
  let x0,
    z0,
    serial = 0,
    opened = false,
    closed = false,
    worker,
    queue = [],
    fallback,
    timeout,
    inFlight = false
  function stop() {
    clearTimeout(timeout)
    worker?.terminate()
    worker = undefined
  }
  function fail() {
    if (closed || fallback) return
    stop()
    fallback = true
  }
  function accept(entry, rows, grass, fish) {
    entry.fish = fish
    entry.grass = grass
    entry.rows = rows
    entry.age = 0
  }
  function pump() {
    if (closed || !queue.length) return
    if (!opened) {
      opened = true
      try {
        worker = spawn()
        worker.onerror = (event) => {
          event.preventDefault()
          fail()
        }
        worker.onmessageerror = fail
        worker.onmessage = ({ data }) => {
          if (closed || fallback) return
          const entry = tiles.get(data.key)
          if (entry && entry.serial === data.serial) accept(entry, data.rows, data.grass, data.fish)
          if (data.tail) {
            clearTimeout(timeout)
            inFlight = false
            queue = queue.filter((e) => !e.rows)
            pump()
          }
        }
        worker.postMessage({ chart: c.chart, port })
      } catch {
        fail()
      }
    }
    if (fallback || inFlight) return
    const batch = queue.filter((t) => !t.rows).slice(0, 16)
    if (batch.length) {
      inFlight = true
      try {
        clearTimeout(timeout)
        timeout = setTimeout(fail, 7500)
        worker.postMessage({ batch: batch.map(({ i, k, key, serial }) => ({ i, k, key, serial })) })
      } catch {
        fail()
      }
    }
  }
  function update(at) {
    if (closed) return
    const [x, , z] = plan.where(at)
    const i = Math.floor(x / reefSpan),
      k = Math.floor(z / reefSpan)
    if (i !== x0 || k !== z0) {
      x0 = i
      z0 = k
      queue = []
      for (const [key, item] of tiles)
        if ((item.i - i) ** 2 + (item.k - k) ** 2 > (ring + 1.65) ** 2) tiles.delete(key)
      for (const [dx, dz] of order) {
        const a = i + dx,
          b = k + dz,
          key = a * 4096 + b
        let item = tiles.get(key)
        if (!item) {
          item = { i: a, k: b, key, serial: serial++ }
          tiles.set(key, item)
        }
        if (!item.rows) queue.push(item)
      }
      pump()
    }
    if (fallback && queue.length) {
      const entry = queue.shift()
      if (!entry.rows) {
        const rows = plan.tile(entry.i, entry.k)
        const grass = plan.shoots(entry.i, entry.k, rows)
        accept(entry, rows, grass, plan.shoals(entry.i, entry.k, rows, grass))
      }
    }
    return { x, z, tiles }
  }
  return {
    update,
    dispose() {
      closed = true
      stop()
      tiles.clear()
      queue.length = 0
    },
  }
}
