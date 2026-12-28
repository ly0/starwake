// Fly the server's through run in the real planetary renderer, then
// separate the light thrown by the plant from its visible footprint.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { boomGuard } from '../web/liftport.js'
import { readFile } from 'node:fs/promises'
import { surveyBoat, tenderWays } from '../web/yardtenders.js'
import { readCastings } from '../web/trunnions.js'
import * as T from 'three'

// Decode the exact files served by the browser. Check extents in metres
// as a wrong unit or a second axis conversion can put a ram in the lane.
const castings = new Uint8Array(await readFile(new URL('../web/media/castings.bin', import.meta.url)))
const expected = {
  clevis: [185, 175, 41],
  trestle: [148, 120, 164],
  riser: [108, 310, 36],
  shoe: [113, 220, 41],
  tender: [35, 9, 32],
}
const stock = readCastings(castings.buffer)
assert.throws(() => readCastings(castings.slice(0, -4).buffer))
assert.throws(() => readCastings(new Uint8Array(16).buffer), /Invalid port casting/)
assert.equal(stock.size, 5)
let triangles = 0
for (const [name, { pos, nrm, col, index, code }] of stock) {
  const dims = [0, 1, 2].map((d) => {
    const a = pos.filter((_, i) => i % 3 === d)
    return Math.round(Math.max(...a) - Math.min(...a))
  })
  assert.deepEqual(dims, expected[name])
  assert(index.every((i) => i < pos.length / 3))
  assert(col.some((c) => c > 200) && col.some((c) => c < 22))
  assert(code.some((c) => c > 1))
  for (let j = 0; j < nrm.length; j += 3)
    assert(Math.abs(Math.hypot(nrm[j], nrm[j + 1], nrm[j + 2]) - 127) < 1.2)
  triangles += index.length / 3
}
assert.equal(triangles, 58396)

const { chart, routes } = await chartworld('cameraProof/terminal')
assert.equal(chart.terminal.parts.filter((p) => p.kind === 'shore').length, 4)
const boat = new T.Vector3()
for (const way of tenderWays()) {
  // Check every track, including echelon offsets at the tightest bend.
  // 9 m sampling, enclosing sphere (wingtips are at +/-17.6 m).
  let bands = 0
  for (const { center, size, turn = 0, lean = 0, round } of chart.terminal.parts) {
    const basis = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
      .setPosition(...center)
      .invert()
    const half = new T.Vector3(...size).multiplyScalar(0.5)
    const box = new T.Box3(half.clone().negate(), half)
    const list = way.knots
    if (!list.some((p) => box.distanceToPoint(boat.copy(p).applyMatrix4(basis)) < 136)) continue
    bands++
    for (let i = 0; i < list.length - 1; i++)
      for (let j = 0; j < way.count; j++) {
        surveyBoat(way, j, (way.span * i) / (list.length - 1), boat)
        boat.applyMatrix4(basis)
        const d = round
          ? Math.max(Math.abs(boat.y) - half.y, Math.hypot(boat.x, boat.z) - half.x)
          : box.distanceToPoint(boat)
        assert(d > 29, 'inspection boat swept clearance ' + d)
      }
  }
  assert(bands > 0)
}
const guard = boomGuard(chart.terminal)
const placed = new T.Matrix4().makeTranslation(0, -391, 1300)
const behind = new T.Vector3(0, 0, -300)
guard(behind, placed, 0, true)
assert(behind.length() > 110 && behind.length() < 112)
const under = new T.Vector3(0, 0, -300)
guard(under, placed.makeTranslation(0, -147, 1300), 0.1, true)
assert.equal(under.length(), 300)

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1110, 730, 0)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    for (const quality of ['compat', 'high']) {
      const report = await p.evaluate(fly, { chart, path: routes[1], quality })
      console.log('Tidal lift', quality, report)
      assert.equal(report.gl, 0)
      assert.equal(report.frames, 17)
      assert.equal(report.terminalOff, false)
      assert(report.terminalOn)
      assert.equal(report.patrolBatches, 2)
      assert(report.batches - report.patrolBatches > 6 && report.batches - report.patrolBatches < 22)
      assert(report.instances > 35000 && report.instances < 46000)
      assert.equal(report.castings, 4)
      assert.equal(report.service, 22)
      assert(report.iron > 0 && report.iron <= 105)
      assert.equal(report.distantIron, 0)
      if (report.supported) assert(report.dockPasses >= 17)
      assert(report.drift > 3850)
      assert(report.ready)
      assert(report.room > 0)
      assert(report.dark > 450)
      assert(report.live > 500)
      assert(report.motion > 0)
      assert(report.depthPasses > 0)
      assert(report.cleanup >= 4)
      if (report.setting === 'high') assert.equal(report.tours, 7)
      if (process.argv.includes('--require-device')) assert.equal(report.setting, quality)
    }
    assert.deepEqual(errors, [])
    console.log('PASS through passage, wall clearance, sun, plant load, motion and disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function fly({ chart, path, quality }) {
  const { landscape } = await import('./landscape.js')
  const { rangeBearing, offsetPoint } = await import('./geodesy.js')
  const box = document.createElement('div')
  const canvas = document.createElement('canvas')
  document.body.appendChild(box).append(canvas)
  const view = await landscape(canvas, chart, undefined, quality)
  const gl = view.gl.getContext()
  const next = () => new Promise(requestAnimationFrame)
  const { bearing, datum } = chart.terminal
  const x = Math.cos(bearing),
    y = Math.sin(bearing)
  const at = (i, j) => offsetPoint(chart.home, i * x - j * y, -i * y - j * x, chart.radius)
  const makePose = (i, j, h) => ({ ...path[0], at: at(i, j), height: h + datum, yaw: bearing })
  const opt = { quality, preload: 'max', cut: true, weather: { seconds: 100, preset: 'clear' } }
  const draw = async (state, t, options = opt) => {
    await next()
    view.render(state, t, options)
  }
  // Compare the WebGL source before the optional atmospheric compositor.
  // This measures the metal's illumination independently of sky motion.
  const pixels = () => {
    const data = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return data
  }
  const brighter = (a, b) => {
    let sum = 0
    for (let k = 0; k < a.length; k += 4)
      if (a[k] + a[k + 1] + a[k + 2] - b[k] - b[k + 1] - b[k + 2] > 31) sum++
    return sum
  }
  const orig = view.gl.render
  let depthPasses = 0,
    dockPasses = 0,
    shadow = true
  view.gl.render = function (scene, ...args) {
    if (scene.children?.[0]?.material?.uniforms?.terminalLight) {
      if (!shadow) return
      depthPasses++
    }
    const u = scene.children?.[0]?.material?.uniforms
    if (u?.viewToPort && u?.distanceMap && u?.millFire && !this.getRenderTarget()) dockPasses++
    return orig.call(this, scene, ...args)
  }
  const result = { frames: 0, batches: 0, instances: 0, cleanup: 0 }
  try {
    view.resize(896, 560, 1)
    await new Promise((r) => view.startAtlas(r, 1024))
    await view.prepare(path[0], 'max')
    const root = view.scene.getObjectByName('A-01 / Tidal lift')
    // The two optional airframes finish independently of terrain warmup.
    const until = performance.now() + 12000
    while (!root.getObjectByName('K-8 / patrol') && performance.now() < until)
      await new Promise((next) => setTimeout(next, 30))
    root.traverse((node) => {
      if (node.isInstancedMesh) {
        result.batches++
        result.instances += node.count
      }
      node.geometry?.addEventListener('dispose', () => result.cleanup++)
    })
    const machined = root.children.filter((m) => m.name.startsWith('Machined / '))
    result.patrolBatches = ['inspection', 'patrol'].filter(
      (name) => root.getObjectByName('K-8 / ' + name)?.isInstancedMesh,
    ).length
    result.castings = machined.length
    result.supported = !!(
      gl.getContextAttributes().stencil &&
      gl.getParameter(gl.DEPTH_BITS) === 24 &&
      chart.air > 0.03
    )
    const detail = () => machined.reduce((n, m) => n + (m.visible ? m.count : 0), 0)
    result.iron = 0
    view.frontSeat(true)
    const wheel = root.children[0].children.find((n) => n.isGroup)
    for (let i = 0; i < path.length; i += 4) {
      await draw(path[i], 101 + i / 5)
      if (!root.visible) throw Error('missing harbour on approach')
      result.iron = Math.max(result.iron, detail())
      result.frames++
    }
    result.service = ['tenders', 'inspection', 'patrol'].reduce(
      (sum, kind) => sum + (root.getObjectByName('K-8 / ' + kind)?.count ?? 0), 0,
    )
    result.motion = wheel.rotation.y
    result.drift = rangeBearing(chart.home, path.at(-1).at, chart.radius).range
    result.ready = view.groundReady()
    result.setting = view.lightStatus()
    view.frontSeat(false)
    chart.ports.built = 0
    const state = makePose(0, -2245, 248)
    const camera = { ...opt, camera: [0, 38, 0], target: [980 * y, 564, -980 * x] }
    await draw(state, 117, camera)
    result.terminalOff = root.visible
    chart.ports.built = 1
    await draw(state, 117, camera)
    result.terminalOn = root.visible
    const warm = pixels()
    const code = chart.ports.mills[0]
    chart.ports.mills[0] = 0
    await draw(state, 117, camera)
    const cold = pixels()
    result.live = brighter(warm, cold)
    const still = wheel.rotation.y
    await draw(state, 118, camera)
    if (wheel.rotation.y !== still) throw Error('idle wheel moved')
    const far = makePose(0, 19650, 106)
    await draw(far, 119)
    result.distantIron = detail()
    result.dockPasses = dockPasses
    result.room = root.children[0].children.filter((m) => !m.visible).length
    chart.ports.mills[0] = code
    const overview = makePose(1780, -1540, 2151)
    const sight = { ...opt, camera: [0, 114, 0], target: [-1780 * x + 730 * y, -1740, -1780 * y - 730 * x] }
    const sameFrame = async (mask) => {
      chart.ports.built = 0
      await draw(overview, 120, sight)
      shadow = mask
      chart.ports.built = 1
      await draw(overview, 120, sight)
      return pixels()
    }
    const plain = await sameFrame(false)
    const lit = await sameFrame(true)
    result.dark = brighter(plain, lit)
    result.depthPasses = depthPasses
    if (result.setting === 'high') {
      // Hold two real frame notifications while we switch views. The
      // ship remains at the berth even when the camera is airborne.
      const { towerStart, towerViews } = await import('./factorymark.js')
      const queue = GPUQueue.prototype
      const done = queue.onSubmittedWorkDone
      const signals = []
      queue.onSubmittedWorkDone = () => new Promise((resolve) => signals.push(resolve))
      try {
        await draw(overview, 121, { ...sight, parked: true })
        await draw(overview, 121.016, { ...sight, parked: true })
        if (signals.length !== 2) throw Error('missing lighting signals')
        const busy = () => view.busyAtRest(121.032, quality)
        if (busy()) throw Error('ship view lost its third slot')
        for (let i = 0; i < towerViews.length; i++) {
          view.serviceCamera(towerStart + i)
          if (!view.holdTower() || busy()) throw Error('reduced motion moved ' + towerViews[i])
          view.holdTower(false)
          if (!busy()) throw Error('no pacing for ' + towerViews[i])
          view.holdTower(true)
          if (busy()) throw Error('view held ' + towerViews[i])
        }
        view.holdTower(false)
        signals[0]()
        await Promise.resolve()
        if (busy()) throw Error('completed frame still blocks the camera')
        result.tours = towerViews.length
      } finally {
        queue.onSubmittedWorkDone = done
        for (const release of signals) release()
      }
    }
    result.gl = gl.getError()
  } finally {
    view.gl.render = orig
    view.dispose()
    box.remove()
  }
  return result
}
