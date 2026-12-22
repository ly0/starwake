import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readThicket } from '../web/thicket.js'
import { waterWorn } from '../web/cobble.js'

const file = await readFile(new URL('../web/media/descent/thicket.bin', import.meta.url))
const { models } = readThicket(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
const which = [9, 12, 11, 8]

function section(p, t, y) {
  const cut = []
  for (let i = 0; i < t.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = p[t[i + j]],
        b = p[t[i + ((j + 1) % 3)]]
      if (a.y > y === b.y > y) continue
      cut.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)))
    }
  let width = Infinity
  for (let k = 0; k < 180; k++) {
    const u = new T.Vector3(Math.sin((k * Math.PI) / 180), 0, Math.cos((k * Math.PI) / 180))
    const d = cut.map((v) => u.dot(v))
    width = Math.min(width, Math.max(...d) - Math.min(...d))
  }
  return width
}
for (const [i, key] of which.entries()) {
  const scan = models[key],
    shell = waterWorn(scan, i)
  assert.strictEqual(waterWorn(scan, i), shell)
  const { index: t, position: p, normal: n } = shell
  const points = Array.from({ length: p.length / 3 }, (_, i) => new T.Vector3().fromArray(p, i * 3))
  assert.equal(t.length, 1280 * 3)
  assert.equal(points.length, 642)
  const links = new Set()
  let area = 0,
    volume = 0,
    worst = 1
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i], t[i + 1], t[i + 2]].map((k) => points[k])
    const normal = b.clone().sub(a).cross(c.clone().sub(a))
    area += normal.length() * 0.5
    volume += normal.dot(a) / 6
    assert(normal.length() > 1e-7)
    normal.normalize()
    for (let j = 0; j < 3; j++) {
      const k = t[i + j]
      const direction = new T.Vector3().fromArray(n, k * 3)
      assert(Math.abs(direction.length() - 1) < 0.000001)
      worst = Math.min(worst, normal.dot(direction))
      const edge = k + ':' + t[i + ((j + 1) % 3)]
      assert(!links.has(edge))
      links.add(edge)
    }
  }
  for (const link of links) assert(links.has(link.split(':').reverse().join(':')))
  assert.equal(points.length - links.size / 2 + t.length / 3, 2)
  const widths = [0, 0.5, 0.75, 0.9].map((y) => section(points, t, y))
  console.log({ key, volume, area, worst, widths })
  assert(volume > 1.6 && area > 7 && worst > 0.21)
  assert(widths[0] > 1.18 && widths[1] > 1.09 && widths[2] > 0.74 && widths[3] > 0.44)
}
