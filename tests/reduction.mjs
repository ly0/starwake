// Validate actual packed vertices against the surveyed envelopes on both
// sides. The narrow upper access must survive an art iteration.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { pilotHead } from '../web/frontseat.js'
import { furnacePose } from '../web/reduction.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof/terminal')
const parts = chart.terminal.parts
const ovens = parts.filter((o) => o.kind === 'kiln')
const furnace = await readFile(new URL('../web/media/forge.bin', import.meta.url))
assert.equal(ovens.length, 2)
assert.equal(furnace.toString('ascii', 0, 4), 'FRY1')
const pos = new T.Vector3()
let offset = 32
for (const [j, count] of [52020, 17400, 6994].entries()) {
  const size = furnace.readUInt32LE(4 + j * 4),
    n = furnace.readUInt32LE(offset),
    m = furnace.readUInt32LE(offset + 4)
  assert.equal(8 + n * 20 + m * 2, size)
  assert.equal(m, 3 * count)
  const at = offset + 8
  for (let i = 0; i < m; i++) assert(furnace.readUInt16LE(at + 20 * n + i * 2) < n)
  for (const { center } of ovens) {
    const group = parts.filter(
      (o) => (o.kind === 'kiln' || o.kind === 'collector') && o.center[0] === center[0],
    )
    assert.equal(group.length, 4)
    const { matrix } = furnacePose(center)
    let lamps = 0,
      lit = 0,
      dark = 0,
      hot = 0
    for (let i = 0; i < n; i++) {
      const p = at + 20 * i
      pos
        .set(furnace.readInt16LE(p), furnace.readInt16LE(p + 2), furnace.readInt16LE(p + 4))
        .multiplyScalar(0.04)
      if (furnace[p + 19] === 255) {
        lamps++
        if (pos.z < 804 && Math.hypot(pos.x, pos.y) < 84) hot++
      }
      const ao = furnace[p + 19] ? furnace.readUInt16LE(p + 12) / 257 : furnace[p + 16]
      if (ao > 216) lit++
      if (ao < 117) dark++
      pos.applyMatrix4(matrix)
      const r = Math.hypot(pos.x - center[0], pos.z - center[2])
      assert(
        group.some((o) => Math.abs(pos.y - o.center[1]) <= o.size[1] / 2 && r <= o.size[0] / 2),
        'unprotected ' + [j, r, pos.y],
      )
    }
    assert(lit > 80 && dark > 80 && lamps > 38 && hot > 14, 'material channels ' + [lit, dark, lamps, hot])
  }
  offset += size
}
for (let j = 3; j < 6; j++) {
  const size = furnace.readUInt32LE(4 + j * 4)
  assert.equal(furnace.readUInt16BE(offset), 0xffd8)
  assert.equal(furnace.readUInt16BE(offset + size - 2), 0xffd9)
  offset += size
}
assert.equal(furnace.readUInt32LE(28) + offset, furnace.length)
assert(JSON.parse(furnace.toString('utf8', offset)).AIGC)

const head = pilotHead(),
  cam = new T.PerspectiveCamera(61, 1.6, 0.15, 1e5)
const flight = { yaw: 0, pitch: 0, bank: 0, circuit: 3 }
const glance = { point: new T.Vector3(920, 401, -123), weight: 1 }
function pose() {
  head.pose(cam, 1, flight, null, 1 / 60, glance)
  return cam.quaternion.clone()
}
for (let i = 0; i < 92; i++) pose()
const gaze = pose()
assert(cam.getWorldDirection(pos).x > 0.82)
const eye = cam.position.clone()
head.turn(0.001, 0)
assert(pose().angleTo(gaze) < 0.003)
glance.point.x = -37
for (let i = 0; i < 60; i++) pose()
assert(pose().angleTo(gaze) < 0.003)
assert(cam.position.distanceTo(eye) < 1e-8)
head.centre()
flight.circuit = 0
assert(pose().angleTo(gaze) > 1)
console.log('PASS control, seat registration, LOD and twin vessel clearances')

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1176, 724, 0)
    let fetches = 0
    p.on('request', (r) => {
      if (r.url().endsWith('/media/forge.bin')) fetches++
    })
    const report = await p.evaluate(measure, { chart, state: routes[0][0] })
    console.log('Furnace flight', report)
    assert.equal(report.gl, 0)
    assert.equal(report.cleanup, 4)
    assert.equal(report.fitted, 2)
    assert(report.levels.every((x) => x >= 1))
    assert(report.mapped && report.overlap === 0)
    assert(report.pixels > 2500 && report.liveRed > report.darkRed + 12)
    assert(report.turn > 0.8 && report.hand < 0.017 && report.nose > 0.8)
    assert.equal(fetches, 1)
    let retries = 0
    await p.route('**/media/forge.bin', (r) => {
      retries++
      return r.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from('FRY1') })
    })
    const fallback = await p.evaluate(
      async ({ plan }) => {
        const { reductionPlant } = await import('./reduction.js')
        const { assembleTerminal } = await import('./foundry.js')
        const terminal = assembleTerminal(plan, null)
        const fallback = reductionPlant(terminal, {})
        const loaded = await fallback.ready
        const res = [terminal.ovens.length, loaded, terminal.bays.replaced.size]
        fallback.dispose()
        terminal.dispose()
        return res
      },
      { plan: chart.terminal },
    )
    assert.deepEqual(fallback, [2, false, 0])
    assert.equal(retries, 3)
    await p.unroute('**/media/forge.bin')
    assert.deepEqual(errors, [])
    console.log(
      'PASS paired furnaces, real heat state, shoulder check, disposal and truncated asset recovery',
    )
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure({ chart, state }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./geodesy.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const box = document.createElement('div')
  const canvas = document.createElement('canvas')
  document.body.appendChild(box).append(canvas)
  const c = exerciseSky({ chart }, 'day').chart
  const v = await landscape(canvas, c, undefined, 'high')
  const gl = v.gl.getContext()
  const { datum, bearing } = c.terminal
  const cos = Math.cos(bearing),
    sin = Math.sin(bearing)
  function pose(x, y, z) {
    const at = offsetPoint(c.home, x * cos - z * sin, -x * sin - z * cos, c.radius)
    return { ...state, at, height: datum + y, phase: 'air', yaw: bearing, bank: 0, pitch: 0 }
  }
  const next = () => new Promise(requestAnimationFrame)
  const top = pose(1531, 1580, -2257)
  const opt = { cut: true, quality: 'high', preload: 'max', weather: { seconds: 68, preset: 'clear' } }
  const aim = { ...opt, camera: [0, 46, 0], target: [309 * cos + 283 * sin, -403, 309 * sin - 283 * cos] }
  const report = { cleanup: 0, levels: [0, 0, 0], overlap: 0 }
  try {
    v.resize(896, 560, 1)
    await new Promise((ok) => v.startAtlas(ok, 1024))
    await v.prepare(state, 'max')
    const port = v.scene.getObjectByName('A-01 / Tidal lift')
    const end = performance.now() + 12700
    let kit
    while (!(kit = port.getObjectByName('Terminal / Refractory'))) {
      if (performance.now() > end) throw Error('missing kiln model')
      await next()
    }
    const mat = kit.children[0].material
    mat.addEventListener('dispose', () => report.cleanup++)
    report.mapped =
      mat.map?.image.width === 2048 &&
      mat.normalMap?.image.height === 2048 &&
      mat.metalnessMap === mat.roughnessMap
    for (const obj of kit.children) obj.geometry.addEventListener('dispose', () => report.cleanup++)
    async function draw(row, options, t) {
      await next()
      v.render(row, t, options)
      const visible = kit.children.map((o) => (o.visible ? o.count : 0))
      report.fitted = visible.reduce((a, b) => a + b, 0)
      if (report.fitted > 2) report.overlap++
      for (const [j, n] of visible.entries()) report.levels[j] = Math.max(report.levels[j], n)
    }
    const pixels = () => {
      const a = new Uint8Array(320 * 208 * 4)
      gl.readPixels(
        (canvas.width - 320) >> 1,
        (canvas.height - 208) >> 1,
        320,
        208,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        a,
      )
      return a
    }
    for (let j = 0; j < 6; j++) await draw(top, aim, 80)
    const code = c.ports.mills[0]
    if (!(code & 4096)) throw Error('test needs hot ore')
    const hot = pixels()
    c.ports.mills[0] = 0
    await draw(top, aim, 80)
    const cold = pixels()
    report.liveRed = report.darkRed = report.pixels = 0
    for (let j = 0; j < cold.length; j += 4) {
      report.liveRed += (hot[j] * 4) / cold.length
      report.darkRed += (cold[j] * 4) / cold.length
      if (hot[j] - cold[j] > 36) report.pixels++
    }
    c.ports.mills[0] = code
    for (const z of [3800, 25700]) await draw(pose(1380, 1627, z), aim, 82 + z / 1000)
    // Thrust, hull and world coordinates stay untouched. The pilot
    // looks through the starboard canopy while passing the tower.
    const flank = pose(2910, 710, -2950)
    flank.yaw = bearing + Math.PI - 0.16
    v.frontSeat(true)
    await draw(flank, opt, 101)
    const front = v.cam.quaternion.clone()
    flank.circuit = 3
    for (let j = 1; j < 10; j++) await draw(flank, opt, 101 + j * 0.21)
    const looking = v.cam.quaternion.clone()
    report.turn = front.angleTo(looking)
    v.drag(0.001, 0)
    await draw(flank, opt, 104)
    report.hand = v.cam.quaternion.angleTo(looking)
    v.centreCamera()
    flank.circuit = 0
    await draw(flank, opt, 105)
    report.nose = v.cam.quaternion.angleTo(looking)
    report.gl = gl.getError()
  } finally {
    v.dispose()
    box.remove()
  }
  return report
}
