// Compare the complete bed profile against the owner and protect the LODs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Crust, scatter, jitter, rangeBearing } from '../web/crust.js'

import { readThicket } from '../web/thicket.js'
import { outcrop } from '../web/outcrop.js'
import { packStand } from '../web/standbuffer.js'
import { riverCode, riverBlocks } from '../web/riffle.js'

async function plots() {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-boulders-'))
  try {
    const file = join(dir, 'plots.json')
    const binary = process.env.SW_TEST_PROJECTOR
    const match = '^TestRiverRocks$'
    execFileSync(
      binary || 'go',
      binary ? ['-test.run=' + match] : ['test', '-run', match, './internal/sim', '-count=1'],
      {
        env: { ...process.env, SW_TEST_RIVER_BLOCKS: file },
        stdio: 'inherit',
      },
    )
    return JSON.parse(await readFile(file, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
const samples = await plots()
assert.equal(samples.length, 3)
let count = 0,
  overlaps = 0,
  gap = 0,
  discrepancy = 0,
  depthError = 0
for (const { chart, reaches } of samples) {
  const c = new Crust(chart)
  for (const [site, expected] of reaches.entries()) {
    const bed = c.channels[site]
    const list = riverBlocks(c, bed, jitter)
    assert.equal(list.length, expected.length)
    assert.strictEqual(riverBlocks(c, bed, jitter), list)
    for (const [n, q] of list.entries()) {
      const reference = expected[n]
      assert.equal(q.salt, reference.salt)
      assert.equal(q.kind, 0)
      gap = Math.max(gap, rangeBearing(q.at, reference.at, c.R).range)
      discrepancy = Math.max(discrepancy, ...['h', 'width', 'rise'].map((k) => Math.abs(reference[k] - q[k])))
      count++
      // Pack the actual variation word through the instance path, including
      // island charts. The rock can change distance without changing its
      // waterline, diameter, pose or surface.
      const code = riverCode(q)
      assert.equal(code, Math.fround(code))
      assert(code >= 2 && code < 4)
      const h = q.h
      const layers = [0, 1000, 1500].map((distance, rank) => {
        const { layers: one } = packStand(
          c.R,
          q.at,
          new Float32Array([0, h, 0, 0, q.rise, q.width, code, h, h, h, h, h, h]),
          distance,
          0,
          0,
          c.terrain === 0,
        )
        assert.equal(one.length, 1)
        assert.equal(one[0].lod, rank)
        return one[0]
      })
      for (const { key, matrix, color } of layers) {
        assert.equal(key % 10, 4 + (q.salt >>> 30))
        assert.deepEqual(matrix, layers[0].matrix)
        assert(Math.abs(Math.hypot(...matrix.slice(0, 3)) - q.width) < 1e-5)
        assert(Math.abs(Math.hypot(...matrix.slice(4, 7)) - q.rise) < 1e-5)
        assert(color[1] < 0)
        depthError = Math.max(depthError, Math.abs(color[1] + 24 - (q.stage - q.h)))
      }
    }
    for (const fraction of [0.24, 0.57, 0.85]) {
      const at = list[Math.floor(list.length * fraction)].at
      const nearby = new Set(list.filter((q) => rangeBearing(at, q.at, c.R).range < 318))
      scatter(c, at, 318, (q) => {
        if (!Number.isFinite(q.stage)) return
        assert(nearby.delete(q))
        overlaps++
      })
      assert.equal(nearby.size, 0)
    }
  }
}
assert(count > 1600 && overlaps > 1300)
assert(gap < 0.0001 && discrepancy < 0.0001 && depthError < 0.00501)

const { models } = readThicket(
  new Uint8Array(await readFile(new URL('../web/media/descent/thicket.bin', import.meta.url))).buffer,
)
const access = new Set()
const stones = new Proxy(models, {
  get(target, key) {
    if (typeof key === 'string' && /^[0-9]+$/.test(key)) {
      assert(+key >= 8 && +key < 14, 'non-rock model ' + key)
      access.add(key)
    }
    return Reflect.get(target, key)
  },
})
for (let variety = 4; variety < 8; variety++) {
  let expected
  for (const lod of [2, 1, 0]) {
    const g = outcrop(new Crust(samples[0].chart), 0, lod, variety, stones)
    const p = g.attributes.position,
      n = g.attributes.normal
    const shell = Array.from(p.array.slice(0, 1280 * 9))
    if (expected) assert.deepEqual(shell, expected)
    expected = shell
    let max = -Infinity,
      min = Infinity
    for (let i = 0; i < 1280 * 3; i++) {
      max = Math.max(max, p.getY(i))
      min = Math.min(min, p.getY(i))
      assert(Math.hypot(p.getX(i), p.getZ(i)) < 1.00001)
      assert(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.00001)
    }
    assert(max === 1 && min < -1.4)
    g.dispose()
  }
}
assert.equal(access.size, 4)
console.log({ count, overlaps, gap, discrepancy, depthError, rockScans: [...access] })
