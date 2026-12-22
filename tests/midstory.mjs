// Compare complete server plots with six browser windows and an offset
// camera in each. Include the meridian wrap and both polar singularities.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Crust, scatter, offsetPoint, rangeBearing } from '../web/crust.js'

async function plots() {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-stems-'))
  try {
    const file = join(dir, 'plots.json')
    const binary = process.env.SW_TEST_PROJECTOR
    const match = '^TestTerrainMidstory$'
    execFileSync(
      binary || 'go',
      binary ? ['-test.run=' + match] : ['test', '-run', match, './internal/sim', '-count=1'],
      {
        env: { ...process.env, SW_TEST_MIDSTORY: file },
        stdio: 'inherit',
      },
    )
    return JSON.parse(await readFile(file, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
const samples = await plots()
assert.equal(samples.length, 6)
let worst = 0
let stems = 0,
  overlap = 0
const rank = (a, b) => a.salt - b.salt || a.at[0] - b.at[0] || a.at[1] - b.at[1]
for (const { at, radius, chart, trees } of samples) {
  const crust = new Crust(chart)
  function check(origin, distance, expected) {
    const actual = []
    scatter(crust, origin, distance, (obj) => {
      if (obj.kind === 1) actual.push(obj)
    })
    actual.sort(rank)
    expected.sort(rank)
    assert.equal(actual.length, expected.length)
    for (const [i, o] of actual.entries()) {
      const b = expected[i]
      assert.equal(o.salt, b.salt)
      worst = Math.max(
        worst,
        rangeBearing(o.at, b.at, crust.R).range,
        ...['h', 'width', 'rise'].map((k) => Math.abs(o[k] - b[k])),
      )
    }
    assert.ok(worst < 0.0001)
    return actual.length
  }
  assert.ok(trees.length >= 500)
  stems += check(at, radius, trees)
  const eye = offsetPoint(at, 331, 242, crust.R)
  const near = trees.filter((o) => rangeBearing(eye, o.at, crust.R).range <= 552)
  overlap += check(eye, 552, near)
}
assert.ok(stems > 18000 && overlap > 4000)
console.log({ plots: samples.length, stems, overlap, worst })
