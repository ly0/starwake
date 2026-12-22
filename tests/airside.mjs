// Replay complete Go routes, with all door and lift positions, through the
// shipped Blender meshes and through the same frame blend as the chase camera.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as T from 'three'
import { readRoad, carModels, servicePose } from '../web/airside.js'
import { flightBlend } from '../web/flightbuffer.js'

const folder = await mkdtemp(join(tmpdir(), 'starwake-apron-'))
const binary = process.env.SW_TEST_PROJECTOR
const tape = join(folder, 'routes.json')
let routes
try {
  execFileSync(
    binary || 'go',
    binary
      ? ['-test.run=^TestTerrainServiceRuns$']
      : ['test', '-count=1', '-run', '^TestTerrainServiceRuns$', './internal/sim'],
    { env: { ...process.env, SW_TEST_SERVICE: tape }, stdio: 'inherit' },
  )
  routes = JSON.parse(await readFile(tape, 'utf8'))
} finally {
  await rm(folder, { recursive: true, force: true })
}
const raw = await readFile(new URL('../web/media/descent/airside.bin', import.meta.url))
const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
assert.throws(() => readRoad(data.slice(0, -1)))
const parts = readRoad(data)
const fleet = carModels(parts)
const limits = [
  [Infinity, 0],
  [Infinity, 0],
]
const pt = new T.Vector3(),
  world = new T.Matrix4(),
  fix = new T.Matrix4()
let tested = 0,
  samples = 0,
  drift = 0,
  height = 0,
  floor = 1
for (const [i, line] of routes.entries()) {
  const radius = [47.55, 44.45][i]
  const frame = (service) => ({ service: [service], at: [0, 0], yaw: 0, ref: 19 })
  const { root, pose } = fleet.vehicles[i]
  const previous = frame(line[0])
  const detailed = root.getObjectByName('Road detail'),
    far = root.getObjectByName('Distant vehicle')
  for (const [distance, close] of [
    [30, true],
    [400, true],
    [450, false],
    [410, false],
    [371, false],
    [290, true],
  ]) {
    pose(line[0], distance)
    assert.equal(detailed.visible, close)
    assert.equal(far.visible, !close)
  }
  const cam = new T.PerspectiveCamera(51, 1.6, 0.05, 1000)
  const target = new T.Vector3(),
    view = new T.Matrix4()
  const state = { surface: { site: 0 }, service: [] },
    chart = { sites: [{ h: 0 }] }
  const edge = [39.24, 60.99]
  let near = 1e3,
    high = 0
  assert(!flightBlend(previous, frame({ ...line[0], id: i + 3 }), 0.43).service[0].open)
  let open = 0
  for (let k = 0; k < line.length - 1; k++) {
    const a = line[k],
      b = line[k + 1]
    if (a.open === 1) open++
    for (let t = 0; t < 20; t++) {
      const q = flightBlend(frame(a), frame(b), t / 20).service[0]
      if (q.speed > 0) assert(!q.open)
      drift = Math.max(drift, Math.abs(Math.hypot(q.x, q.z) - radius))
      assert(Math.cos(q.turn - a.turn) > 0.999)
      samples++
    }
    state.service = [a]
    for (const yaw of [0, 0.11, 1.39, 2.31, 3.14, 3.6, 4.7, 5.89]) {
      for (const scale of [0.42, 1, 1.7, 3.3]) {
        servicePose(i + 1, state, chart, view, cam, target, yaw, -1.45, scale)
        const c = cam.position
        const r = Math.hypot(c.x, c.z)
        assert(r >= edge[0] && r < edge[1] && c.y > 1.35)
        assert(Math.hypot(c.x - target.x, c.z - target.z) <= 18.601)
        assert(c.distanceTo(target) >= 5.17)
        near = Math.min(near, r)
        high = Math.max(high, c.y)
        for (let step = 0; step < 11; step++) {
          pt.lerpVectors(c, target, step / 11)
          if (Math.hypot(pt.x, pt.z) < 37.75) assert(pt.y > 4.51, 'road camera intersects landing deck')
        }
      }
    }
    pose(a, 10, 1)
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if (!o.geometry || !o.visible) return
      const p = o.geometry.attributes.position
      for (let w = 0; w < (o.isInstancedMesh ? o.count : 1); w++) {
        world.copy(o.matrixWorld)
        if (o.isInstancedMesh) {
          o.getMatrixAt(w, fix)
          world.multiply(fix)
        }
        let low = 3
        for (let j = 0; j < p.count; j++) {
          pt.fromBufferAttribute(p, j).applyMatrix4(world)
          const r2 = pt.x * pt.x + pt.z * pt.z
          limits[i][0] = Math.min(limits[i][0], r2)
          limits[i][1] = Math.max(limits[i][1], r2)
          low = Math.min(low, pt.y)
          height = Math.max(height, pt.y)
          floor = Math.min(floor, pt.y)
          tested++
        }
        if (o.isInstancedMesh) assert(Math.abs(low) < 0.005, 'wheel not on the road ' + low)
      }
    })
  }
  assert(open >= 36)
  console.log({ car: i, near, high })
}
const r = limits.map(([lo, hi]) => [Math.sqrt(lo), Math.sqrt(hi)])
const clearance = r[0][0] - r[1][1]
console.log({ r, clearance, height, floor, drift, samples, tested })
assert(height <= 3.75 && floor > -0.004 && height > 2.8)
assert(drift < 0.0043 && clearance - 0.009 > 0.425)
assert(r[0][1] < 49.65 && r[1][0] > 42.35)
fleet.dispose()
