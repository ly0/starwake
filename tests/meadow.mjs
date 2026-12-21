// Compare the narrow longitude scan with a wider independent enumeration.
// Probe the poles, a rotated patch and the date line with every root on land.
import assert from 'node:assert/strict'
import { jitter, tau } from '../web/crust.js'
import { gridBasis, fromPlane, planePoint } from '../web/heightfield.js'
import {
  vergeSize,
  vergeIndex,
  vergeCache,
  vergeEdge,
  vergeReach,
  vergeTop,
  vergeFade,
  vergeCeiling,
  floorSampler,
} from '../web/stand.js'

export function checkMeadows(c) {
  const radius = c.R
  const flat = { R: radius, seed: c.seed, chart: { sites: [] }, height: () => 137 }
  const rows = Math.ceil((Math.PI * radius) / 1.16),
    step = Math.PI / rows
  assert.ok(vergeCeiling > vergeTop + vergeFade)
  assert.equal(vergeReach, 204)
  assert.equal(vergeEdge - vergeReach, 340)
  let tested = 0,
    cells = 0
  for (const origin of [
    [0, Math.PI - 1e-7],
    [Math.PI * 0.5, 0],
    [-Math.PI * 0.5 + 0.000003, -1.42],
    [0.56, 0.655, 1.26],
  ]) {
    const frame = gridBasis(origin)
    const floor = floorSampler(flat, frame)
    const cache = vergeCache(flat, origin, 0)
    const legacy = vergeCache(flat, origin, 0, false)
    for (const [cx, cz] of [
      [0, 0],
      [vergeSize, -vergeSize],
      [55360, 12672],
    ]) {
      const at = fromPlane(frame, radius, cx, cz)
      const ref = Math.floor((at[0] + Math.PI * 0.5) / step)
      const expected = new Set()
      for (let i = Math.max(0, ref - 64); i <= Math.min(rows - 1, ref + 64); i++) {
        const n = Math.max(1, Math.round((tau * radius * Math.sin((i + 0.5) * step)) / 1.16))
        const angle = tau / n,
          first = Math.floor((at[1] + Math.PI) / angle)
        for (let j = 0; j < Math.min(769, n); j++) {
          const k = (((first + j - 384) % n) + n) % n
          const id = flat.seed + Math.imul(i, 0x5d9b9cf3) + Math.imul(k, 0x63d83595)
          if (jitter(id) < -0.23) continue
          const p = [
            (i + 0.5 + jitter(id + 1) * 0.49) * step - Math.PI * 0.5,
            (k + 0.5 + jitter(id + 2) * 0.49) * angle - Math.PI,
          ]
          const [x, z] = planePoint(frame, radius, p)
          if (vergeIndex(x) !== cx || vergeIndex(z) !== cz) continue
          const h = floor.at(x, z, 2)
          const s = 1 + h / radius
          expected.add([x * s, h, z * s, jitter(id + 9), x * s - cx, z * s - cz].map(Math.fround).join())
        }
      }
      const [{ instances: q, relative }] = cache.update(cx, cz).cells
      const [{ instances: p }] = legacy.update(cx, cz).cells
      assert.equal(relative, true)
      assert.equal(q.length, p.length)
      assert.ok(expected.size > 1000)
      assert.equal(q.length, expected.size * 6)
      for (let i = 0; i < q.length; i += 6) {
        assert.ok(expected.delete([p[i], q[i + 1], p[i + 2], q[i + 5], q[i], q[i + 2]].join()))
        for (const j of [1, 3, 4, 5]) assert.equal(q[i + j], p[i + j])
        tested++
      }
      assert.equal(expected.size, 0)
      cells++
    }
  }
  return { meadows: cells, checkedRoots: tested }
}
