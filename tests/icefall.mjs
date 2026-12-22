// Fly recorded heading changes past the ledges, at a finer sample rate
// than the flight computer. Two valid radio fixes alone cannot rule out
// a ridge under the hull between them.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chartworld } from './chartworld.mjs'
import { positions } from './flightpair.mjs'
import { Crust, offsetPoint, rangeBearing, skidHeight } from '../web/crust.js'
import { flightTickMs } from '../web/flightbuffer.js'
import { iceField } from '../web/icefall.js'

const raw = await readFile(new URL('../internal/sim/icefall.bin', import.meta.url))
const grid = iceField()
assert.equal(grid.length, 768 * 768)
assert.equal(raw.byteLength, 2 * grid.length)
assert.equal(
  createHash('sha256').update(raw).digest('hex'),
  '992e32651ef83d63dc4a7997ee064aa591ac777d8981054f268d7bcaee3a283e',
)
for (let i = 0; i < grid.length; i++) assert.equal(grid[i], raw.readInt16LE(i * 2))

const probes = [
  [-4.5184, 7.5328],
  [4.5184, 7.5328],
  [-5.808, -6.7392],
  [5.808, -6.7392],
  [17.08, 0],
  [-17.08, 0],
  [0, 14.5],
  [0, -14.5],
]
let worstSpeed = 0,
  paths = 0,
  frames = 0,
  samples = 0
for (const name of 'cameraProof redsalt lava ice ocean rock valley coast blueice iceShelf cinder mare coral'.split(
  ' ',
)) {
  const { chart, routes } = await chartworld(name === 'cameraProof' ? name : 'cameraProof/' + name)
  const c = new Crust(chart)
  let hull = Infinity,
    obstacle = Infinity
  for (const route of routes) {
    assert.equal(route.length, 65)
    paths++
    for (let i = 1; i < route.length; i++) {
      const u = route[i - 1],
        v = route[i]
      const velocity = (rangeBearing(u.at, v.at, c.R).range * 1000) / flightTickMs
      worstSpeed = Math.max(worstSpeed, Math.abs(velocity - v.groundSpeed))
      // Sustained thrust on these routes should not stall the craft.
      if (i > 5) assert.ok(velocity > 0.5, name + ' stopped at ' + i)
      obstacle = Math.min(obstacle, v.height - skidHeight - v.surface.ceiling)
    }
    for (const p of positions(route, 120)) {
      frames++
      const gap = p.height - skidHeight - c.level(p.at)
      hull = Math.min(hull, gap)
      // The server's contact ceiling includes obstacles. These extra
      // probes sample the streamed floor through the turn at skid height.
      if (gap > 180) continue
      const cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw)
      for (const [x, z] of probes) {
        const at = offsetPoint(p.at, x * cs + z * sn, z * cs - x * sn, c.R)
        hull = Math.min(hull, p.height - skidHeight - c.level(at))
        samples++
      }
    }
  }
  console.log(name, { hull, obstacle })
  assert.ok(hull > 0 && obstacle > 0, name)
}
console.log({ paths, frames, samples, worstSpeed })
assert.equal(paths, 912)
assert.equal(frames, 1537 * paths)
assert.ok(worstSpeed < 1e-5)
