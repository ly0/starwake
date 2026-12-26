import assert from 'node:assert/strict'
import * as T from 'three'
import { gridBasis, fromPlane } from '../web/heightfield.js'
import { floorSampler, vergeCache } from '../web/stand.js'
import { chartMatrix } from '../web/underfoot.js'
import { meadowPlants } from '../web/sward.js'

const R = 5663500,
  draw = new T.Matrix4(),
  point = new T.Vector3()
let steep = 0,
  level = 0,
  roots = 0,
  tops = 0,
  edge = 0
// Build a shelf straddling all four cell corners, with a diagonal
// fracture through the steepest row. The shelf spans less than the
// footprint of a clump. The sprouts either side must be independent.
for (const origin of [
  [0, 0],
  [0.68, Math.PI - 1e-7, 0.36],
  [Math.PI / 2, 0, -1.6],
  [-Math.PI / 2, 1.28, 0.95],
  [-1.393, -Math.PI + 0.000003, -1.14],
]) {
  const frame = gridBasis(origin)
  const c = {
    R,
    terrain: 7,
    seed: 1637001493,
    chart: { sites: [] },
    height(x, y, z) {
      const u = x * frame.e[0] + y * frame.e[1] + z * frame.e[2]
      const v = -(x * frame.n[0] + y * frame.n[1] + z * frame.n[2])
      const saw = u + v * 0.53
      const t = saw - 16 * Math.floor(saw / 16)
      return 104 + 3 * Math.min(t, 16 - t, 5.5)
    },
  }
  const core = floorSampler(c, frame, false)
  function survey(u, v) {
    const x = Math.floor(u / 2) * 2,
      z = Math.floor(v / 2) * 2
    const r = u - x,
      s = v - z,
      t = r < s
    const ax = core.at(x, z, 2),
      bx = core.at(x + 2, z + 2, 2),
      cx = t ? core.at(x, z + 2, 2) : core.at(x + 2, z, 2)
    const east = (t ? bx - cx : cx - ax) * 0.5
    const south = (t ? cx - ax : bx - cx) * 0.5
    const h = core.at(u, v, 2)
    const up = (R + h) / (R * R + u * u + v * v)
    return Math.hypot(east + u * up, south + v * up)
  }
  for (let i = -144; i < 144; i++)
    for (let j of [-32, -0.1, 0.07, 32]) {
      const u = i * 0.25,
        v = j + i * 0.03125
      const blade = core.blade(u, v)
      if (survey(u, v) >= 1) {
        assert.equal(blade, null)
        steep++
      } else {
        assert.equal(blade, core.at(u, v, 2))
        level++
      }
    }
  const garden = meadowPlants(c, { value: 0 }, { value: new T.Vector4() })
  const land = vergeCache(c, origin, 1)
  const cells = new Map()
  for (const tile of land.update(0, 0).cells) {
    cells.set([tile.x, tile.z].join('/'), tile)
    const p = tile.instances
    for (let i = 0; i < p.length; i += 6) {
      const f = R / (R + p[i + 1]),
        u = (p[i] + tile.x) * f,
        v = (p[i + 2] + tile.z) * f
      assert(survey(u, v) < 1)
      roots++
    }
  }
  const shot = (u, v) => {
    const h = core.at(u, v, 2) + 7
    chartMatrix(draw, c, fromPlane(frame, R, u, v), origin, h)
    garden.update(origin, u, v, h, cells)
    garden.trim(draw)
    const visible = new Set()
    for (const layer of garden.root.children)
      for (let i = 0; i < layer.count; i++) {
        point.fromArray(layer.instanceMatrix.array, 16 * i + 12).add(layer.position)
        const f = R / (R + point.y),
          x = point.x * f,
          z = point.z * f
        assert(survey(x, z) < 1)
        if (Math.min(Math.abs(Math.abs(x) - 32), Math.abs(Math.abs(z) - 32)) < 0.65) edge++
        const depth = core.at(x, z, 2) - point.y
        assert(depth > 0.0018 && depth < 0.0102)
        visible.add([layer.name, point.x, point.y, point.z].join(':'))
        tops++
      }
    return visible
  }
  const home = shot(-32, 32)
  assert(home.size > 150)
  for (const [x, z] of [
    [32, -32],
    [32, 32],
    [-32, -32],
    [0.23, -2.1],
  ])
    assert(shot(x, z).size > 100)
  assert.deepEqual(home, shot(-32, 32))
  garden.dispose()
}
console.log({ steep, level, roots, tops, edge })
assert(steep > 1000 && level > 300 && roots > 10000 && tops > 3500 && edge > 250)
