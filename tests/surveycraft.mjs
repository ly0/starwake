// Match both camera tracks against the same metre-space solids used
// by the approach controller, including the loop seam and long pauses.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chartworld } from './chartworld.mjs'
import { freightLens } from '../web/oretram.js'
import { onTower, patrolStart, nextCargoView } from '../web/factorymark.js'
import { readSurveyCraft, surveyBoat, tenderWays, surveyRange } from '../web/yardtenders.js'

const bytes = new Uint8Array(await readFile(new URL('../web/media/surveycraft.bin', import.meta.url)))
const parts = readSurveyCraft(bytes.buffer)
assert.throws(() => readSurveyCraft(bytes.slice(0, -4).buffer))
assert(bytes.length < 1200000)
for (const [name, triangles] of [['inspection', 24612], ['patrol', 7008]]) {
  const { pos, nrm, code, index } = parts.get(name)
  assert.equal(index.length / 3, triangles)
  const hull = new T.Box3().setFromArray(pos)
  assert.deepEqual(hull.getSize(new T.Vector3()).toArray().map(Math.round), [35, 9, 32])
  const types = new Set()
  for (let k = 0; k < pos.length; k += 3) {
    const x = Math.abs(pos[k]), y = pos[k + 1], z = pos[k + 2]
    types.add(code[2 * k / 3])
    assert(Math.abs(Math.hypot(nrm[k], nrm[k + 1], nrm[k + 2]) - 127) < 1.2)
    assert(z < 11.7 || Math.hypot(x - 7.7, y) > 1.19, 'tailplane across the exhaust')
  }
  assert.deepEqual(types, new Set([0, 1, 2, 3, 4]))
}

const { chart } = await chartworld('cameraProof/terminal')
const plan = chart.terminal
const volumes = plan.parts.map(({ center, size, turn = 0, lean = 0, round, kind }) => {
  const inverse = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
  inverse.setPosition(...center).invert()
  const h = new T.Vector3(...size).multiplyScalar(.5)
  return { inverse, h, box: new T.Box3(h.clone().negate(), h), round, kind }
})
const origin = new T.Matrix4().makeRotationFromEuler(new T.Euler(.213, 1.51, -.97)).setPosition(431, 780, -1882)
const reverse = origin.clone().invert()
const view = freightLens([], plan)
const camera = new T.PerspectiveCamera(60, 16 / 9)
const aim = new T.Vector3(), light = new T.Vector3(), eye = new T.Vector3()
const p = new T.Vector3(), nose = new T.Vector3()
for (const [k, route] of tenderWays().entries()) {
  for (const reverseView of [false, true]) sweep(k, route, reverseView)
}
function sweep(k, route, reverseView) {
  const mode = patrolStart + k
  assert(onTower(mode) && nextCargoView(mode) === 0)
  let wing = reverseView ? 0 : route.count - 1
  const clock = 1700000021.222
  let min = Infinity, peak = 0, turn = 0, kick = 0, near
  const frame = (t, held = false) => {
    const zoom = view(mode, origin, t, 0, camera, aim, 0, 0, 1, false, light, t * .23, held,
      { route, clock: clock + t, reverse: reverseView })
    assert(zoom > 1 && zoom < 1.4)
    assert(Math.abs(aim.distanceTo(camera.position) - 1) < 1e-7)
    eye.copy(camera.position).applyMatrix4(reverse)
    light.applyMatrix4(reverse)
    nose.subVectors(aim, camera.position).normalize()
  }
  function matched(t) {
    let d = Infinity
    for (let i = 0; i < route.squadrons; i++) {
      surveyBoat(route, wing, surveyRange(route, i, wing, clock + t), p)
      d = Math.min(d, p.distanceTo(light))
    }
    assert(d < .001, 'escort lost the last aircraft ' + d)
  }
  const last = new T.Vector3(), bearing = new T.Vector3(), velocity = new T.Vector3()
  const end = Math.ceil(route.span / route.speed * 60)
  for (let i = 0; i <= end; i++) {
    const t = i / 60
    frame(t)
    matched(t)
    if (i) {
      peak = Math.max(peak, eye.distanceTo(last) * 60)
      turn = Math.max(turn, nose.angleTo(bearing) * 60)
      p.subVectors(nose, bearing)
      if (i > 1) kick = Math.max(kick, velocity.distanceTo(p) * 3600)
      velocity.copy(p)
    }
    last.copy(eye)
    bearing.copy(nose)
    for (const v of volumes) {
      p.copy(eye).applyMatrix4(v.inverse)
      const gap = v.round
        ? Math.max(Math.abs(p.y) - v.h.y, Math.hypot(p.x, p.z) - v.h.x)
        : v.box.distanceToPoint(p)
      if (gap < min) { min = gap; near = v.kind }
    }
  }
  console.log('Patrol', k, reverseView ? 'nose' : 'tail', 'clearance', near, min, 'speed', peak, 'rad/s', turn, 'direction change/s²', kick)
  assert(min > 50 && peak < route.speed * 1.25 && turn < 1 && kick < 2)
  let t = end / 60
  for (const pause of [.3, 12, 19, 157]) {
    frame(t, true)
    last.copy(eye)
    t += pause
    frame(t, true)
    assert(eye.equals(last))
    frame(t)
    assert(eye.distanceTo(last) < 1e-4)
    for (let i = 0; i < 36 * 30; i++) {
      t += 1 / 30
      frame(t)
      assert(eye.distanceTo(last) * 30 < route.speed * 2.3)
      last.copy(eye)
    }
    matched(t)
  }
  // A cut while rejoining must immediately centre the live formation.
  frame(t, true)
  t += 6.7
  frame(t)
  reverseView = !reverseView
  wing = reverseView ? 0 : route.count - 1
  frame(t + .1)
  matched(t + .1)
  view(0)
}

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1100, 700, 0)
    const p = await surfaceKit(live, errors)
    const stats = await p.evaluate(inspect, chart)
    await p.close()
    console.log('Inspection craft', stats)
    assert.equal(stats.requests, 4)
    assert(stats.silhouette && stats.late && stats.cleared && stats.grounded)
    assert(stats.visible > 6100 && stats.glass > 70 && stats.marking > 10)
    assert(stats.patrol > 800 && stats.draws <= 5)
    assert.equal(stats.released, 4)
    assert.equal(stats.error, 0)
    assert.deepEqual(errors, [])
    console.log('PASS K-8 routes, pause, camera clearance, fallback, paint, canopy, LOD and cleanup')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function inspect(chart) {
  const T = await import('three')
  const { Crust } = await import('./crust.js')
  const { foundryPaint } = await import('./foundrypaint.js')
  const { tenders, surveyBoat, surveyRange } = await import('./yardtenders.js')
  const { castingGeometry } = await import('./castingstock.js')
  const { readCastings } = await import('./trunnions.js')
  const old = readCastings(await (await fetch('./media/castings.bin')).arrayBuffer()).get('tender')
  const paint = foundryPaint()
  const c = new Crust(chart)
  const root = new T.Group()
  const start = (crust = c) => {
    const proxy = new T.InstancedMesh(castingGeometry(old), paint.mat, 22)
    root.add(proxy)
    return { proxy, fleet: tenders(crust, proxy, root, paint.shared) }
  }
  const stats = { requests: 0, released: 0 }
  const original = window.fetch
  window.fetch = (url, options) => {
    if (String(url).includes('surveycraft.bin') && ++stats.requests <= 3)
      return Promise.resolve(new Response(new Uint8Array(64)))
    return original(url, options)
  }
  const empty = start({ chart, R: c.R, level: () => 35000 })
  stats.grounded = !empty.fleet.patrols.some(Boolean) && stats.requests === 0
  empty.fleet.dispose()

  const damaged = start()
  const clock = 18
  const eye = new T.Vector3()
  damaged.fleet.update(clock, eye, 1)
  stats.silhouette = damaged.proxy.count === 22 && !(await damaged.fleet.ready)
  damaged.fleet.dispose()
  // A new visit can share an in-flight request with a closing view,
  // even if the first three attempts failed to decode.
  const gone = start()
  const { fleet, proxy } = start()
  gone.fleet.dispose()
  stats.late = !(await gone.fleet.ready) && await fleet.ready && root.children.length === 4
  window.fetch = original

  const high = root.getObjectByName('K-8 / inspection')
  const mid = root.getObjectByName('K-8 / patrol')
  for (const item of [high, mid]) item.geometry.addEventListener('dispose', () => stats.released++)
  for (const item of high.material) item.addEventListener('dispose', () => stats.released++)
  if (!(await high.material[0].userData.ready).every(Boolean)) throw Error('paint missing')
  if (!high.material[1].transparent || high.material[1].depthWrite) throw Error('windscreen')
  const route = fleet.patrols[0]
  const pose = surveyBoat(route, 0, surveyRange(route, 0, 0, clock), eye).clone()
  const direction = new T.Vector3().setFromMatrixColumn(pose, 0)
  const probe = new T.Vector3()
  const index = (mesh) => Array.from(mesh.geometry.attributes.flightNumber.array.subarray(0, mesh.count)).includes(0)
  for (const [distance, zoom, expected] of [
    [1500, 1, 0], [770, 1, 0], [720, 1, 1], [810, 1, 1], [195, 1, 2],
    [242, 1, 2], [261, 1, 1], [525, 3, 2], [940, 1, 0],
  ]) {
    fleet.update(clock, probe.copy(eye).addScaledVector(direction, distance), zoom)
    if (high.count + mid.count + proxy.count !== 22) throw Error('lost vessel')
    if (index(high) !== (expected === 2) || index(mid) !== (expected === 1)) throw Error('LOD ' + distance)
  }

  const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true })
  const width = 800, height = 480
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, width / height, .2, 12000)
  const sun = new T.DirectionalLight(0xffdebc, 2.3)
  sun.position.set(4, 5, -3)
  paint.shared.keyDir.value.copy(sun.position).normalize()
  scene.add(root, sun, new T.HemisphereLight(0xcce0ff, 0x44576b, 1.6))
  gl.setSize(width, height, false)
  const pixels = () => {
    gl.render(scene, camera)
    const a = new Uint8Array(width * height * 4)
    const g = gl.getContext()
    g.readPixels(0, 0, width, height, g.RGBA, g.UNSIGNED_BYTE, a)
    return a
  }
  const diff = (a, b) => {
    let n = 0
    for (let i = 0; i < a.length; i += 4)
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 16) n++
    return n
  }
  const move = (x, y, z) => {
    camera.position.set(x, y, z).applyMatrix4(pose)
    camera.lookAt(eye)
    fleet.update(clock, camera.position, 1)
  }
  move(33, 10, -23)
  const near = pixels()
  stats.draws = gl.info.render.calls
  high.material[1].visible = false
  stats.glass = diff(near, pixels())
  high.material[1].visible = true
  high.visible = false
  stats.visible = diff(near, pixels())
  high.visible = true
  const tags = high.geometry.attributes.flightNumber
  tags.setX(0, 17)
  tags.needsUpdate = true
  stats.marking = diff(near, pixels())
  move(248, 61, -49)
  const patrol = pixels()
  mid.visible = false
  stats.patrol = diff(patrol, pixels())
  stats.error = gl.getContext().getError()
  fleet.dispose()
  paint.dispose()
  gl.dispose()
  stats.cleared = !root.children.length
  return stats
}
