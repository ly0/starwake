// A reflected point on the deck must occupy the same physical pixel,
// including when the pilot rolls and when only a cropped sensor is used.
import * as T from 'three'
import { roadVelocity } from '../web/rainfall.js'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { apronLens, wetApron, tyreSeeds, wheelHistory, tyreWater } from '../web/rainmirror.js'
import { carAxles } from '../web/airside.js'

const sensor = new T.PerspectiveCamera(57, 1.6, 0.012, 4000000)
const { aim, screen, mirror } = apronLens()
const axis = new T.Matrix4(),
  base = new T.Vector3(0, 4.4, 0)
let tested = 0,
  alignment = 0
for (let k = 0; k < 64; k++) {
  axis.makeRotationFromEuler(new T.Euler(Math.sin(k * 2) * 0.28, k * 0.316, Math.cos(k * 1.7) * 0.62))
  axis.setPosition(k * 17 - 300, 8 - k * 2, 79 + k * 0.52)
  base.set(0, 4.4, 0).applyMatrix4(axis)
  const target = new T.Vector3(0, 0, 0).applyMatrix4(axis)
  sensor.position
    .set(3.91 * Math.cos(k), 0.21 + k * 0.984, 11 + 31 * Math.abs(Math.sin(k)))
    .applyMatrix4(axis)
  sensor.up.setFromMatrixColumn(axis, 1)
  sensor.lookAt(target)
  sensor.rotateZ(Math.sin(0.61 * k) * 0.9)
  sensor.layers.mask = 1 | (1 << (k % 19))
  sensor.zoom = 0.85 + (k % 12)
  if (k % 2) sensor.setViewOffset(3200, 2000, 455 + k * 3, 500 - k, 2010, 1380)
  else sensor.clearViewOffset()
  sensor.filmOffset = (k % 7) - 3
  sensor.updateProjectionMatrix()
  sensor.updateMatrixWorld()
  assert(aim(sensor, base, axis))
  assert.equal(mirror.layers.mask, sensor.layers.mask)
  for (let i = -7; i <= 7; i++)
    for (let j = -7; j <= 7; j++) {
      const pt = new T.Vector3(i * 0.33, 0, j * 0.29).applyMatrix4(axis)
      const p = pt.clone().project(sensor)
      const q = pt.clone().applyMatrix4(screen)
      const behind = new T.Vector3(i * 0.33, -0.05, j * 0.29).applyMatrix4(axis).project(mirror)
      const above = new T.Vector3(i * 0.33, 0.05, j * 0.29).applyMatrix4(axis).project(mirror)
      alignment = Math.max(alignment, Math.abs(p.x + q.x), Math.abs(p.y - q.y))
      assert(behind.z < -1 && above.z > -1 && above.z < 1)
      tested++
    }
}
assert(alignment < 1e-8)
axis.identity()
base.set(0, 4.4, 0)
function pose(y, z, up = 0) {
  sensor.position.set(0, y, z)
  sensor.up.set(0, 1, 0)
  sensor.lookAt(0, up, 0)
  sensor.clearViewOffset()
  sensor.filmOffset = 0
  sensor.zoom = 1
  sensor.updateProjectionMatrix()
  sensor.updateMatrixWorld()
  return aim(sensor, base, axis)
}
assert(!pose(0.01, 10))
assert(!pose(-1, 10))
assert(!pose(205, 10))
assert(!pose(5, 405))
assert(!pose(4, 10, 2000))
assert(pose(15, 166))
sensor.lookAt(0, 14, 1200)
sensor.updateMatrixWorld()
assert(!aim(sensor, base, axis))
assert(pose(4, 11))

// Exercise exception cleanup, visibility and resource lifetime without
// relying on any specific browser's support for float render targets.
{
  const station = { root: new T.Group(), wash: { deck: { value: base } }, trackSpan: [] }
  const u = { storm: { value: new T.Vector4() } }
  const film = {
    trackSpan: { value: [] },
    puddleScale: { value: new T.Vector3() },
    puddleScreen: { value: null },
    puddleMatrix: { value: new T.Matrix4() },
  }
  const scene = new T.Scene(),
    floor = new T.Group(),
    craft = new T.Group(),
    hidden = new T.Group()
  hidden.visible = false
  scene.add(station.root, floor, craft, hidden)
  const saved = {},
    sky = new T.Color(0.6, 0.7, 0.8)
  let target = saved,
    alpha = 0.41,
    draws = 0,
    freed = 0,
    interrupt = false
  const renderer = {
    domElement: { width: 2560, height: 1610 },
    extensions: { has: () => false },
    getRenderTarget: () => target,
    setRenderTarget: (t) => (target = t),
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getClearAlpha: () => alpha,
    getClearColor: (c) => c.copy(sky),
    setClearColor: (c, a) => {
      sky.set(c)
      alpha = a
    },
    clear() {},
    render() {
      draws++
      assert(!floor.visible && craft.visible && !hidden.visible && station.root.visible)
      assert(!this.shadowMap.autoUpdate && !this.shadowMap.needsUpdate)
      assert.equal(alpha, 0)
      assert.equal(target.texture.type, T.UnsignedByteType)
      assert(target.width * target.height < 459000)
      if (interrupt) throw Error('interrupted shot')
      target.addEventListener('dispose', () => freed++)
    },
  }
  const panel = wetApron(renderer, station, u, film, (obj) => obj === craft)
  panel.reflect(scene, sensor)
  assert.equal(draws, 0)
  u.storm.value.z = 1
  station.root.visible = false
  panel.reflect(scene, sensor)
  assert.equal(draws, 0)
  station.root.visible = true
  panel.reflect(scene, sensor)
  assert.equal(film.puddleScale.value.z, 1)
  assert.equal(draws, 1)
  interrupt = true
  assert.throws(() => panel.reflect(scene, sensor), /interrupted shot/)
  assert.equal(film.puddleScale.value.z, 0)
  assert.equal(target, saved)
  assert.equal(alpha, 0.41)
  assert(sky.equals(new T.Color(0.6, 0.7, 0.8)))
  assert(floor.visible && craft.visible && !hidden.visible)
  assert(renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate)
  panel.dispose()
  panel.dispose()
  assert.equal(freed, 1)
  assert.equal(film.puddleScreen.value, null)
}

// Replay both complete service routes from the server. At intermediate
// times the distance carried by a wheel agrees with the swept arc, even
// while opening a door, braking and restarting in the opposite lane.
const folder = await mkdtemp(join(tmpdir(), 'starwake-puddles-'))
let lines
try {
  const file = join(folder, 'road.json')
  const binary = process.env.SW_TEST_PROJECTOR
  execFileSync(
    binary || 'go',
    binary
      ? ['-test.run=^TestTerrainServiceRuns$']
      : ['test', '-count=1', '-run', '^TestTerrainServiceRuns$', './internal/sim'],
    { env: { ...process.env, SW_TEST_SERVICE: file }, stdio: 'inherit' },
  )
  lines = JSON.parse(await readFile(file, 'utf8'))
} finally {
  await rm(folder, { recursive: true, force: true })
}
const offsets = [0.18, 0.58, 1.31, 2.86]
let marks = 0,
  peak = 0,
  braking = 0,
  dry = 0,
  seedsTested = 0
for (const [j, route] of lines.entries()) {
  const travel = (t) => {
    const tick = Math.max(0, Math.min(route.length - 1, t * 5))
    const i = Math.floor(tick)
    const p = route[i],
      q = route[Math.min(i + 1, route.length - 1)]
    return p.travel + (q.travel - p.travel) * (tick - i)
  }
  for (const hz of [17, 30, 60, 144]) {
    const history = wheelHistory()
    for (let k = 0; k <= ((route.length - 1) * hz) / 5; k++) {
      const now = k / hz,
        at = travel(now),
        state = route[Math.floor(5 * now)]
      history.mark(now, { ...state, travel: at })
      const v = history.span.toArray()
      for (let i = 0; i < 4; i++) {
        const error = Math.abs(v[i] - (at - travel(now - offsets[i])))
        peak = Math.max(peak, error)
        assert(v[i] >= 0 && v[i] < 7 * offsets[i] + 0.001)
        if (i) assert(v[i] + 1e-7 >= v[i - 1])
        marks++
      }
      if (!state.speed && state.brake && v[3] > 0.1) braking++
      if (!state.speed && v[3] === 0) dry++
    }
    history.mark(0, { id: 8, travel: 130, speed: 4 })
    history.mark(0.1, { id: 8, travel: 130.2, speed: 0 })
    assert(Math.abs(history.span.w - (0.2 + 4 * 2.76)) < 1e-9)
    history.mark(0.2, { id: 10, travel: 130.2, speed: 0 })
    assert.equal(history.span.length(), 0)
    history.mark(0.4, undefined)
    assert.equal(history.span.length(), 0)
  }
  const axles = carAxles[j]
  const g = 9.81
  const { wheel, seeds, n } = tyreSeeds(axles, g)
  assert.equal(n, 576)
  for (let i = 0; i < n; i++) {
    assert(Math.abs(Math.abs(wheel[2 * i]) - 0.935) < 1e-6)
    assert(axles.some((x) => Math.abs(x - wheel[2 * i + 1]) < 1e-6))
    const hz = seeds[4 * i + 3],
      flight = 64 / hz
    assert(Number.isInteger(hz) && flight > 0 && (g * flight ** 2) / 8 <= 0.316)
    seedsTested++
  }
  const root = new T.Group(),
    sky = { storm: { value: new T.Vector4() }, starTime: { value: 0 }, baseLight: { value: 1 } }
  const spray = tyreWater(root, axles, j ? -44.45 : 47.55, g, sky)
  const fan = root.getObjectByName('Tyre spray')
  for (const [speed, wet, dist, expected] of [
    [5, 0, 30, false],
    [0, 1, 30, false],
    [5, 1, 204, false],
    [5, 1, 15, true],
  ]) {
    sky.storm.value.z = wet
    spray.run({ speed }, dist)
    assert.equal(fan.visible, expected)
  }
  spray.dispose()
  assert.equal(root.children.length, 0)
}
let motionChecks = 0,
  worstSpeed = 0
// Compare the curved trajectory of two chase cameras with a small
// central difference on a rotated and translated piece of tarmac.
const frame = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.23, -0.64, 0.32))
frame.setPosition(23, 51, 66)
for (const [index, row] of lines.entries()) {
  const lane = index ? -44.45 : 47.55
  for (const car of row) {
    const R = Math.abs(lane) + (index ? -4.16 : 5.32)
    const a = Math.atan2(car.z, car.x) + 0.11
    const at = (t) => {
      const b = a - (t * car.speed) / lane
      return new T.Vector3(R * Math.cos(b), 4.8, R * Math.sin(b)).applyMatrix4(frame)
    }
    const expected = at(0.001).sub(at(-0.001)).multiplyScalar(500)
    const analytic = roadVelocity(new T.Vector3(), at(0), frame, car, index + 1)
    worstSpeed = Math.max(worstSpeed, analytic.distanceTo(expected))
    motionChecks++
  }
}
assert(worstSpeed < 2e-7)
console.log({ motionChecks, worstSpeed, tested, alignment, marks, peak, braking, dry, seedsTested })
assert(peak < 0.02 && braking > 0 && dry > 0)

// Read the actual main canvas with and without the reflected colour pass.
// Vehicle, exposure, camera, rain time and surface mesh remain identical.
const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1096, 746, 0)
    const results = await p.evaluate(throughRain, { chart, state: routes[157][10], lines })
    console.log(results)
    assert.equal(results.gl, 0)
    assert.equal(results.dryPasses, 0)
    assert.equal(results.links, 0, 'first reflected draw linked an unprepared shader')
    if (results.parallel) assert.equal(results.queries, 0, 'first reflected draw queried shader uniforms')
    assert(results.draws >= 16 && results.fans > 0 && results.still === 0)
    // The first coach view is behind a roof. Check both unobstructed views.
    assert(results.pixels[1] > 140 && results.pixels[2] > 140)
    assert(results.width * results.height <= 459000)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function throughRain({ chart, state, lines }) {
  const { landscape } = await import('./landscape.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const site = chart.sites[0]
  const pose = {
    ...state,
    phase: 'ground',
    at: site.at,
    height: site.h + 11.0272,
    skids: 0,
    gear: 1,
    yaw: -2.77,
    pitch: 0,
    bank: 0,
    speed: 0,
    vs: 0,
    groundSpeed: 0,
    side: 0,
    surface: { site: 0, level: site.h, ceiling: site.h, grade: 0, roll: 0, pitch: 0, spread: 0 },
  }
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const view = await landscape(canvas, exerciseSky({ chart }, 'night').chart, undefined, 'high')
  const renderer = view.gl
  const gl = renderer.getContext()
  const draw = renderer.render,
    direct = renderer.renderBufferDirect
  const result = { draws: 0, fans: 0, still: 0, width: 0, height: 0, dryPasses: 0, pixels: [0, 0, 0], gl: 0 }
  const link = gl.linkProgram,
    query = gl.getActiveUniform
  let inReflection = false
  result.links = 0
  result.queries = 0
  result.parallel = renderer.extensions.has('KHR_parallel_shader_compile')
  gl.linkProgram = function (program) {
    if (inReflection) result.links++
    return link.call(this, program)
  }
  gl.getActiveUniform = function (program, index) {
    if (inReflection && index === 0) result.queries++
    return query.call(this, program, index)
  }
  let blank = false,
    parked = false
  const next = () => new Promise(requestAnimationFrame)
  try {
    const cars = lines.map((line) => line.find((q) => q.speed > 4.2))
    pose.service = cars
    view.resize(960, 600, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    const prior = renderer.getRenderTarget()
    await view.prepare(pose, 'max')
    if (renderer.getRenderTarget() !== prior) throw Error('Changed target during preparation')
    renderer.render = function (scene, camera) {
      const active = this.getRenderTarget()
      const film = active?.texture?.name === 'Apron reflection'
      if (!film) return draw.call(this, scene, camera)
      result.draws++
      result.width = active.width
      result.height = active.height
      if (blank) return
      inReflection = true
      try {
        draw.call(this, scene, camera)
      } finally {
        inReflection = false
      }
    }
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (object.name === 'Tyre spray') {
        result.fans++
        if (parked) result.still++
      }
      return direct.call(this, camera, scene, geometry, material, object, group)
    }
    function frame(t, preset = 'squall', cut = false) {
      view.render(pose, t, { weather: { seconds: t, preset }, preload: 'max', cut, force: cut })
    }
    view.serviceCamera(1)
    for (let i = 0; i < 32; i++) {
      await next()
      frame(180 + i / 30, 'clear', i === 0)
    }
    result.dryPasses = result.draws
    const read = () => {
      const buf = new Uint8Array(canvas.width * canvas.height * 4)
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      return buf
    }
    for (let j = 0; j < 3; j++) {
      if (j === 2) cars[0] = lines[0].find((q) => q.speed > 5.5 && q.z < 0 && Math.abs(q.x) <= 1.1)
      view.serviceCamera((j % 2) + 1)
      view.drag(-0.28, -0.146)
      view.zoom(0.72)
      const time = 210 + j * 10
      for (let k = 0; k < 16; k++) {
        await next()
        frame(time + k / 4, 'squall', k === 0)
      }
      for (let k = 0; k < 3; k++) {
        const t = time + 4 + k / 5
        await next()
        frame(t)
        const ref = read()
        blank = true
        frame(t)
        const black = read()
        blank = false
        frame(t)
        const rerun = read()
        for (let i = 0; i < ref.length; i += 4) {
          let changed = 0,
            control = 0
          for (let c = i; c < i + 3; c++) {
            changed += Math.abs(ref[c] - black[c])
            control += Math.abs(ref[c] - rerun[c])
          }
          if (control <= 3 && changed >= 12) result.pixels[j]++
        }
      }
    }
    parked = true
    pose.service = lines.map((line) => line[0])
    for (let k = 0; k < 5; k++) frame(230 + k * 0.05, 'squall', k === 0)
    result.gl = gl.getError()
    return result
  } finally {
    gl.linkProgram = link
    gl.getActiveUniform = query
    renderer.render = draw
    renderer.renderBufferDirect = direct
    view.dispose()
    canvas.remove()
  }
}
