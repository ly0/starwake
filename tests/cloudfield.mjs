// Render known world planes independently of the route lines. Two
// points are measured once face-on, then in tilt and in reverse depth.
import assert from 'node:assert/strict'
import { readPlume } from './plumeprobe.mjs'
import { game } from './harness.mjs'
import { stars, lyPerUnit } from '../web/galaxy.js'
import { emissivity, lattice, grains, irradiation } from '../web/dustbake.js'
import { scenery } from '../web/regions.js'
import { sigma, volumeView } from '../web/stardust.js'
const [nx, ny, nz] = lattice.size
const [left, bottom, back] = lattice.origin
const cell = lattice.cell
const test = stars[16]
const shape = emissivity([test], scenery)
let sums = [0, 0, 0],
  mass = 0,
  plateau = 0
for (let i = 3; i < shape.length; i += 4) {
  if (!shape[i]) continue
  const x = ((Math.floor(i / 4) % nx) + 0.5) * cell + left
  const y = ((Math.floor(i / (4 * nx)) % ny) + 0.5) * cell + bottom
  const z = (Math.floor(i / (4 * nx * ny)) + 0.5) * cell + back
  const d = Math.hypot(x - test.x, y - test.y, z - test.z)
  assert(d < cell * 7)
  mass += shape[i]
  plateau = Math.max(plateau, shape[i])
  for (const [j, v] of [x, y, z].entries()) sums[j] += shape[i] * v
}
assert(mass > 0 && plateau > 10)
assert(Math.hypot(...sums.map((s, j) => s / mass - test[['x', 'y', 'z'][j]])) < 0.13)
assert.deepEqual(grains(), grains())

// Keep heating independent of political colours. Put each source at a
// cell centre, so ice-blue, red and dark primaries can be measured exactly.
const hot = { x: left + 79.5 * cell, y: bottom + 77.5 * cell, z: back + 24.5 * cell, star: 1 }
const cool = { ...hot, x: hot.x + 24 * cell, star: 2 }
const dark = { ...hot, x: hot.x + 48 * cell, star: 5 }
const spectral = irradiation([hot, cool, dark])
assert.equal(spectral.length, 4 * nx * ny * nz)
const channel = (x, band = 3) => spectral[4 * ((24 * ny + 77) * nx + x) + band]
assert(channel(79, 2) > channel(79, 1) && channel(79, 1) > channel(79, 0))
assert(channel(103, 0) > channel(103, 1) && channel(103, 1) > channel(103, 2))
assert.equal(channel(79), channel(103))
assert(channel(79) > channel(80) && channel(80) > channel(81) && channel(81) > 0)
for (let band = 0; band < 4; band++) {
  assert.equal(channel(78, band), channel(80, band))
  assert.equal(channel(85, band), 0)
  assert.equal(channel(127, band), 0)
}

const values = emissivity(stars, scenery)
let error = 0,
  minimum = 255
const dot = (a, b) => a.reduce((s, t, i) => s + t * b[i], 0)
for (const s of stars) {
  const [x, y, z] = ['x', 'y', 'z'].map((k, i) => Math.floor((s[k] - lattice.origin[i]) / cell))
  assert([x, y, z].every((n, i) => n >= 7 && n < lattice.size[i] - 7))
  minimum = Math.min(minimum, values[((z * ny + y) * nx + x) * 4 + 3])
  for (const [a, b] of [
    [0.21, 0.75],
    [0.12, Math.PI / 2],
    [2.61, -1.11],
  ]) {
    const { right, down, near } = volumeView(a, b)
    const p = [s.x, s.y, s.z]
    const rows = [right, down, near]
    for (let i = 0; i < 3; i++) {
      const result = rows.reduce((sum, dir) => sum + dot(p, dir) * dir[i], 0)
      error = Math.max(error, Math.abs(result - p[i]) * lyPerUnit)
    }
  }
}
assert(minimum > 0 && error < 1e-12)
console.log('PASS emission field centred on catalogue, complete, invertible, no external points', {
  error,
  minimum,
  sigma,
  bytes: values.byteLength,
})
const flat = process.argv.includes('--flat')
const saver = process.argv.includes('--saver')
await game(
  async (pilot) => {
    const { p, open, click, wait, snapshot } = await pilot(1632, 942)
    if (saver) await p.evaluate(() => (localStorage.swSaver = 'true'))
    await open('map')
    const sky = p.locator('.route-sky canvas').first()
    const target = flat || saver ? 'plane' : 'space'
    await wait((x) => document.querySelector('.route-sky canvas')?.dataset.density === x, target)
    const sample = async (name) => {
      await p.mouse.move(3, 4)
      await p.waitForTimeout(750)
      await snapshot('vapor-' + (saver ? 'saver-' : flat ? 'flat-' : '') + name)
    }
    await sample('full')
    if (!flat && !saver) await readPlume(p)
    const theme = p.locator('.route-controls select')
    await theme.selectOption('geography')
    await sample('region')
    await theme.selectOption('depth')
    await sample('depth')
    await click('.sky-tools [data-nav=orient]')
    await sample('tilt')
    const coord = await sky.boundingBox()
    const origin = [coord.x + coord.width * 0.48, coord.y + coord.height * 0.48]
    const before = await p.evaluate(() => performance.now())
    await p.mouse.move(...origin)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(origin[0] + 152, origin[1] + 65, { steps: 22 })
    await p.mouse.up({ button: 'right' })
    const elapsed = (await p.evaluate(() => performance.now())) - before
    await sample('rim')
    console.log('22 pointer movements incl paint and automation', elapsed)
    await click('.sky-tools [data-nav=orient]')
    await click('[data-nav=scope][data-id=region]')
    await sample('section')
    await click('[data-nav=scope][data-id=group]')
    await sample('group')
    assert.equal(await sky.getAttribute('data-density'), 'plane')
    await click('[data-nav=scope][data-id=diagram]')
    await wait(() => document.querySelector('.route-sky canvas')?.dataset.density === 'diagram')
    assert.match(await p.locator('.galactic-scale').innerText(), /无投影纵深/)
    await click('[data-nav=scope][data-id=galaxy]')
    await wait((x) => document.querySelector('.route-sky canvas')?.dataset.density === x, target)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    console.log('PASS depth colouring, rendering fallback, correct tilt and no flight', target)
  },
  { gpu: !flat },
)
