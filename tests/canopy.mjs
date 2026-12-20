import assert from 'node:assert/strict'
import { conifer } from '../web/evergreen.js'
import { fadeSunShadow } from '../web/shadowfade.js'
import { horizon, apron, reach, standIndex } from '../web/stand.js'

assert.equal(horizon, 4000)
assert.equal(horizon - reach, apron)
for (let s = -1200; s < 1200; s += 3) {
  // Sample a snapped cell during a turn, including lag in the opposite
  // direction from the former prediction.
  const drift = Math.abs(standIndex(s + 90) - (s - 139))
  assert.ok(drift < apron)
}

let boughs = 0
for (const terrain of [0, 7]) {
  for (let v = 0; v < 4; v++) {
    const whole = new Set()
    const total = terrain === 0 ? 92 : 139
    for (const lod of [0, 1, 2]) {
      const geo = conifer({ terrain }, lod, v)
      const { position, bough, normal, uv, color } = geo.attributes
      for (const a of [position, bough, normal, uv, color]) {
        assert.equal(a.count, position.count)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.equal(geo.index.count, (position.count / 4) * 6)
      assert.ok(geo.index.array.every((i) => i < position.count))
      let trunks = 0,
        arms = 0
      for (let i = 0; i < position.count;) {
        if (bough.getX(i) === -2) {
          if (lod === 2) assert.ok(uv.getX(i) > 0.5)
          else {
            assert.equal(lod, 1)
            trunks++
          }
          i += 4
          continue
        }
        assert.ok(lod < 2)
        // The two halves of a bough shrink at the same distance. There
        // should be only one copy across all levels of the tree.
        const key = position.getX(i) + ',' + position.getY(i) + ',' + position.getZ(i)
        assert.ok(!whole.has(key))
        whole.add(key)
        for (let j = 1; j < 8; j++) assert.equal(bough.getX(i + j), bough.getX(i))
        i += 8
        arms++
      }
      assert.equal(trunks, lod === 1 ? 6 : 0)
      if (lod === 2) assert.equal(position.count, 12)
      else assert.ok(arms >= 46)
      geo.dispose()
    }
    assert.equal(whole.size, total)
    boughs += whole.size
  }
}
// Fail on an incompatible shader upgrade rather than silently losing
// the shadow boundary fade.
const shader = { fragmentShader: '#include <lights_fragment_begin>' }
fadeSunShadow(shader)
assert.match(shader.fragmentShader, /sunEdge\(vDirectionalShadowCoord/)
console.log({ horizon, apron, boughs })
