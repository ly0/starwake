import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chartworld } from './chartworld.mjs'
import { Crust, offsetPoint, unitPoint, scatter } from '../web/crust.js'
import { projection, mapLocal } from '../web/planisphere.js'
import { drawAirfields, roofSurvey, roofAt } from '../web/aerodrome.js'
import { crownSide, crownPrints, density, roofSide, rockSide, rockPrints } from '../web/roofprints.js'
import { mapObjects, crownPlan, blockPlan, measuredCover } from '../web/mapobjects.js'
import { packStand } from '../web/standbuffer.js'
import { groveCode, treeSeed } from '../web/greenwood.js'
import { treeStride, remnantSeed } from '../web/stand.js'
import { riverCode } from '../web/riffle.js'

execFileSync(process.execPath, ['--preserve-symlinks', 'tools/ship/roofprints.mjs'], {
  cwd: new URL('../', import.meta.url),
  stdio: 'inherit',
})
for (const [arr, size, total] of [
  [crownPrints, crownSide, 20],
  [rockPrints, rockSide, 30],
]) {
  assert.equal(arr.length, total)
  assert.equal(new Set(arr).size, total)
  for (const v of arr) {
    const cells = Buffer.from(v, 'base64')
    assert.equal(cells.length, size * size)
    const cover = cells.filter((x) => x > 0).length
    assert(cover > cells.length * 0.07 && cover < cells.length * 0.92, cover + ' covered samples')
  }
}
const types = new Set(),
  names = new Set(),
  canopies = new Set(),
  minerals = new Set()
let hits = 0,
  picks = 0,
  trees = 0,
  stones = 0,
  ports = 0,
  pixels = 0
// Reconstruct one instance at its own chart origin and compare the
// branch and rock selection, heading and anisotropy in all three levels.
function match(c, f) {
  const tree = f.kind === 1
  const plan = tree ? crownPlan(c, f) : blockPlan(c, f)
  if (!plan) return
  const seed = tree
    ? c.terrain === 7
      ? groveCode(c.seed, f, unitPoint(f.at, c.R))
      : treeSeed(c.terrain, f)
    : Number.isFinite(f.stage)
      ? riverCode(f) * (f.ledge ? -1 : 1)
      : f.kind === 3 && c.terrain === 5
        ? remnantSeed(f)
        : f.salt / 4294967296
  const data = new Float32Array(treeStride)
  data.set([0, f.h, 0, f.kind, f.rise, f.width, seed])
  data.fill(f.h, 7, 13)
  const { layers } = packStand(c.R, f.at, data, 0, 0, 0, c.terrain === 0)
  assert(layers.length)
  const base = tree
    ? c.terrain === 0
      ? 10
      : 0
    : f.kind === 2
      ? 18
      : f.kind === 3
        ? c.terrain === 2
          ? 22
          : 26
        : c.terrain === 4
          ? 14
          : c.terrain === 0
            ? 10
            : 0
  for (const { key, matrix: m } of layers) {
    assert.equal(plan.index, base + (key % 10))
    assert(Math.abs(m[0] / f.width - Math.cos(plan.yaw)) < 0.00002)
    assert(Math.abs(m[2] / f.width + Math.sin(plan.yaw)) < 0.00002)
    assert(Math.abs(Math.hypot(m[8], m[10]) / f.width - (tree ? plan.depth : 1)) < 0.00002)
  }
  if (tree) {
    trees++
    canopies.add(plan.index)
  } else {
    stones++
    minerals.add(plan.index)
  }
}
for (const [chart] of await chartworld('terrainProof')) {
  const c = new Crust(chart)
  if (!c.solid || types.has(c.terrain)) continue
  types.add(c.terrain)
  const roof = roofSurvey(c.terrain)
  assert.equal(roof.length, roofSide ** 2)
  names.add(Buffer.from(roof).toString('base64'))
  for (const site of chart.sites) {
    ports++
    const point = site.at,
      width = 321,
      height = 255
    const far = new Uint8ClampedArray(width * height * 4)
    const dim = { width, height, point, step: 0.72 }
    assert.equal(roofAt(c, point), 0)
    const wilderness = Object.assign(Object.create(c), {chart:{...chart,ports:{built:0,open:0}}})
    drawAirfields(wilderness, dim, .72, far)
    assert(far.every(v=>v===0), 'an undeveloped coast has no roof tile')
    assert.equal(roofAt(wilderness,offsetPoint(point,-76,38,c.R)),0)
    const factory = Object.assign(Object.create(c), {chart:{...chart,ports:{built:7,open:7,mills:[1,1,1]}}})
    const chimney = offsetPoint(point,-42.5,77,c.R)
    assert(roofAt(factory,chimney) >= 14)
    assert.equal(roofAt(c,chimney),0)
    drawAirfields(c, dim, 9, far)
    mapObjects(c, dim, 9, far)
    assert(far.every((v) => v === 0))
    let n = 0
    for (let k = 0; k < roof.length; k += 37) {
      const u = ((k % roofSide) + 0.5 - roofSide / 2) / density,
        v = (Math.floor(k / roofSide) + 0.5 - roofSide / 2) / density
      if (Math.hypot(u, v) < 33.24) continue
      const at = offsetPoint(point, u, -v, c.R)
      const h = roofAt(c, at)
      assert.equal(h, (roof[k] & 127) * 0.5)
      if (h > 3) n++
      picks++
    }
    assert(n > 40)
    const view = projection('local', 977, 638, point, c.R, 48)
    const test = offsetPoint(point, 30, 76, c.R)
    const [x, y] = view.place(test)
    assert(Math.abs(x - 977 / 2 - 30 / view.metres) < 0.004)
    assert(Math.abs(y - 638 / 2 + 76 / view.metres) < 0.004)
    const plate = mapLocal(c, dim)
    assert.deepEqual(plate, mapLocal(c, dim))
    for (let i = 3; i < plate.length; i += 4) assert.equal(plate[i], 255)
    pixels += plate.length / 4
    measuredCover(c, {...dim, width:836, height:580}, dim.step, () => {
      hits++
    })
    let count = 0
    scatter(c, point, 680, (f) => {
      if (f.kind >= 4 || count++ >= 350) return
      match(c, f)
    })
  }
}
assert.equal(types.size, 6)
assert.equal(names.size, 6)
console.log('Near landing charts', {
  ports,
  pixels,
  picks,
  hits,
  trees,
  stones,
  canopies: canopies.size,
  rocks: minerals.size,
})
assert(ports === 18 && hits > 100 && trees > 100 && stones > 100)
