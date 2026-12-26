import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Crust, basis, polar } from '../web/crust.js'
import { patchSurvey, reefSpan, grassStride } from '../web/reefscape.js'
import { reefChart } from '../web/reefchart.js'
import { overlooks } from '../web/overlook.js'
import { silverside, silversides, swim, voyage, shoalRadius } from '../web/silversides.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const body = silverside()
const { position, normal, scaleBand } = body.attributes
const parts = new Set(),
  a = new Vector3(),
  b = new Vector3(),
  d = new Vector3()
for (let i = 0; i < body.index.count; i += 3) {
  const [j, k, l] = body.index.array.subarray(i, i + 3)
  a.fromBufferAttribute(position, j)
  b.fromBufferAttribute(position, k).sub(a)
  d.fromBufferAttribute(position, l).sub(a)
  assert(b.cross(d).lengthSq() > 1e-16, 'collapsed face')
  for (const n of [j, k, l]) {
    assert(Math.abs(a.fromBufferAttribute(normal, n).length() - 1) < 1e-5)
    parts.add(scaleBand.getX(n))
  }
}
assert.deepEqual(parts, new Set([0, 1, 2, 3]))
body.dispose()

const { chart, routes } = await chartworld('cameraProof/coral')
const ground = new Crust(chart)
const pass = (port) => overlooks(chart, port, ground)[0].at
const counts = { lanes: 0, fish: 0, points: 0 }
let floorGap = Infinity,
  surfaceGap = Infinity,
  distance = Infinity,
  error = 0,
  offset = 0
const lanes = []
for (const { at } of chart.sites) {
  const plan = patchSurvey(ground, at),
    other = patchSurvey(ground, at)
  const { u, e, n } = basis(at)
  const [x, , z] = plan.where(pass(at))
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) {
      const i = Math.floor(x / reefSpan) + dx,
        k = Math.floor(z / reefSpan) + dz
      const rows = plan.tile(i, k),
        grass = plan.shoots(i, k, rows)
      const school = plan.shoals(i, k, rows, grass)
      assert.deepEqual(school, other.shoals(i, k, rows, grass))
      assert.deepEqual(rows, other.tile(i, k))
      assert.deepEqual(grass, other.shoots(i, k, rows))
      for (const lane of school) {
        lanes.push(lane)
        counts.lanes++
        counts.fish += lane.count
        assert(lane.count >= 8 && lane.count <= 16 && lane.shallow >= 3.54)
        for (const reef of rows)
          if (reef.depth - reef.top < 2.85)
            assert(Math.hypot(reef.x - lane.x, reef.z - lane.z) > lane.track + 2 + 1.22 * reef.size)
        for (let p = 0; p < grass.length; p += grassStride)
          if (grass[p + 4] - grass[p + 3] < 2.85)
            assert(Math.hypot(grass[p] - lane.x, grass[p + 2] - lane.z) > lane.track + 2)
        for (let j = 0; j < 17; j++) {
          const t = 267.83 + j * 0.907,
            w = voyage(lane, t)
          const previous = voyage(lane, t - 0.0001),
            next = voyage(lane, t + 0.0001)
          const group = []
          for (let m = 0; m < lane.count; m++) {
            const v = swim(lane, w, m, ground.R, {}),
              p = swim(lane, previous, m, ground.R, {}),
              q = swim(lane, next, m, ground.R, {})
            const point = u.map((s, r) => s * (ground.R + v.y) + e[r] * v.x - n[r] * v.z)
            const level = Math.hypot(...point) - ground.R
            floorGap = Math.min(floorGap, level - ground.at(polar(point)))
            surfaceGap = Math.min(surfaceGap, -level)
            offset = Math.max(offset, Math.hypot(v.x - lane.x, v.z - lane.z) - lane.track + v.length * 0.6)
            error = Math.max(
              error,
              Math.abs((q.x - p.x) / 0.0002 - v.speed * v.forwardX),
              Math.abs((q.z - p.z) / 0.0002 - v.speed * v.forwardZ),
              Math.abs((q.y - p.y) / 0.0002 - v.speed * v.slope),
            )
            assert(v.speed > 0 && Math.abs(Math.hypot(v.forwardX, v.forwardZ) - 1) < 1e-8)
            for (const near of group)
              distance = Math.min(distance, Math.hypot(v.x - near.x, v.y - near.y, v.z - near.z))
            group.push(v)
            counts.points++
          }
        }
      }
    }
}
console.log('Tracks', counts, {
  floorGap,
  surfaceGap,
  offset,
  distance,
  error,
  triangles: body.index.count / 3,
})
assert(counts.lanes > 20)
assert(floorGap > 0.73, 'clearance over sand')
assert(surfaceGap > 1.3, 'clearance below still water')
assert(distance > 0.45, 'separation within a school')
assert(offset < 1.75, 'swimming corridor')
assert(error < 0.002, 'head must follow the path tangent')

const port = chart.sites[2].at,
  centre = pass(port)
const fallback = reefChart(ground, port, () => {
  throw Error('worker unavailable')
})
const survey = patchSurvey(ground, port)
let opened = 0
for (let j = 1; j <= 25; j++) {
  const ready = [...fallback.update(centre).tiles.values()].filter((v) => v.rows)
  assert.equal(ready.length, j)
  const { i, k, fish, rows, grass } = ready.at(-1)
  assert.deepEqual(fish, survey.shoals(i, k, rows, grass))
  opened += fish.length
}
fallback.dispose()
assert(opened > 0)

// Force a resize while streaming. Returning to a time and place must
// restore every per-instance field, including the stroke of the tail.
const root = new Group()
const field = silversides(root, { shelfView: { value: new Vector3(0, 0, 1) } }, ground.R)
const [mesh] = root.children
const lane = lanes[0],
  rows = Array(43).fill(lane),
  eye = new Vector3(lane.x, lane.y + 20, lane.z)
const draw = (t, enabled = true, pixels = 920) => {
  field.select(rows, eye, { intersectsSphere: () => enabled }, pixels, 1, t)
  const n = field.flush()
  assert.equal(mesh.visible, n > 0)
  return mesh.geometry.attributes.fishSite.data.array.slice(0, n * 12)
}
const snap = draw(200)
assert.equal(snap.length, lane.count * rows.length * 12)
assert(snap.every(Number.isFinite))
assert.notDeepEqual(snap, draw(200.02), 'swimming over time')
assert.equal(draw(200, false).length, 0)
assert.equal(draw(200, true, 20).length, 0)
assert.deepEqual(snap, draw(200))
eye.y = lane.y + shoalRadius + 1
assert.equal(draw(200, true, 9000).length, 0)
field.dispose()
console.log('PASS worker fallback, replay and range', { opened })

if (!process.argv.includes('--data')) {
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 784, 0)
      const scene = { chart, centre, pose: routes[9][10] }
      function check(v) {
        console.log(v)
        assert.equal(v.gl, 0)
        assert(v.removed && v.restored)
        assert(v.travel > 0.04, 'swimming over time')
        assert.equal(v.covered, v.count, 'optical coverage of school')
        assert(v.count >= 8 && v.calls === 1 && v.shadow === 1)
        assert(v.frozen < 4 && v.seen > 11 && v.bed > 500 && v.wet > 220)
        if (v.gpu === 'high') assert(v.tail < 1.24, 'bright fin repeated through the water')
      }
      const a = await p.evaluate(atSea, scene)
      if (process.argv.includes('--require-device')) assert.equal(a.gpu, 'high')
      check(a)
      if (a.gpu === 'high') {
        await p.evaluate(
          () => Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }) && true,
        )
        const b = await p.evaluate(atSea, scene)
        assert.notEqual(b.gpu, 'high')
        check(b)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function atSea({ chart, centre, pose }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'high')
  const reef = view.scene.getObjectByName('Shallow reef')
  const fish = reef.getObjectByName('Silver reef fish')
  const renderer = view.gl,
    gl = renderer.getContext(),
    original = renderer.renderBufferDirect
  const width = 1140,
    height = 734,
    rad = Math.PI / 180
  const q = {
    ...pose,
    at: offsetPoint(centre, -2.272, 0.503, chart.radius),
    height: 42.7975,
    yaw: -1.35035,
    bank: 0,
    pitch: -0.0005,
    side: 0,
    vs: 0,
    speed: 0,
    groundSpeed: 0,
  }
  const frame = () => new Promise(requestAnimationFrame)
  const draw = (t, quality = 'high') =>
    view.render(q, t, { preload: 'max', quality, weather: { seconds: t, preset: 'clear' } })
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  ctx.canvas.width = width
  ctx.canvas.height = height
  const raw = [0, 1].map(() => new Uint8Array(width * height * 4))
  let pick = -1,
    skip = false,
    calls = 0,
    shadow = 0,
    covered = 0
  function scan(a, b) {
    let changed = 0,
      gold = 0
    for (let i = 0; i < a.length; i += 4) {
      const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
      if (delta > 16) {
        changed++
        if (a[i + 1] > a[i + 2] + 24 && a[i] > a[i + 2]) gold++
      }
    }
    return { changed, gold }
  }
  try {
    view.resize(width, height, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    await view.prepare(q, 'max')
    view.lens(true)
    const turn = 260.946738 * rad - q.yaw
    view.drag(Math.atan2(Math.sin(turn), Math.cos(turn)), 66.27926 * rad - 0.11)
    view.zoom(1 / 14)
    view.polarize()
    for (let i = -84; i < 0; i++) {
      await frame()
      draw(463 + i / 30)
    }
    const gpu = view.lightStatus()
    const snap = () => {
      const source = gpu === 'high' ? canvas.nextElementSibling : canvas
      if (!source || source.hidden) throw Error('ocean not drawn')
      ctx.drawImage(source, 0, 0, width, height)
      return ctx.getImageData(0, 0, width, height).data
    }
    renderer.renderBufferDirect = function (cam, world, g, mat, obj, group) {
      if (obj === fish) {
        if (mat === fish.material) {
          if (skip) return
          calls++
        } else if (mat.isMeshDepthMaterial) shadow++
      }
      if (pick >= 0 && mat.transparent && mat.defaultAttributeValues?.waveEdge) {
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw[pick])
        pick = -1
        const floor = mat.uniforms.reefFloor.value,
          n = floor.extent / 2
        const pos = fish.geometry.attributes.fishSite
        covered = 0
        for (let i = 0; i < fish.geometry.instanceCount; i++) {
          const x = Math.floor(pos.getX(i) - floor.guide.x + n / 2),
            z = Math.floor(pos.getZ(i) - floor.guide.y + n / 2)
          if (floor.swimming && floor.lanes[x + z * n] > 240) covered++
        }
      }
      return original.call(this, cam, world, g, mat, obj, group)
    }
    const ratios = []
    let frozen = 0,
      bed = 0,
      wet = 0,
      travel = 0,
      start,
      stats
    // Keep the same depth pass, light and waves in each pair. Only the
    // fish colour draw is removed. Repeat the control at the same time.
    for (let i = 0; i < 24; i++) {
      const t = 463 + i * 0.167
      await frame()
      calls = shadow = 0
      pick = 0
      skip = false
      draw(t)
      if (pick >= 0) throw Error('missing reef')
      const picture = snap()
      const pos = fish.geometry.attributes.fishSite
      if (!i) {
        start = [pos.getX(0), pos.getZ(0)]
        stats = { calls, shadow, covered, count: fish.geometry.instanceCount }
      }
      travel = Math.max(travel, Math.hypot(pos.getX(0) - start[0], pos.getZ(0) - start[1]))
      pick = 1
      skip = true
      draw(t)
      if (pick >= 0) throw Error('missing control')
      const blank = snap()
      if (i % 8 === 0) {
        draw(t)
        frozen = Math.max(frozen, scan(blank, snap()).changed)
      }
      const before = scan(raw[0], raw[1]),
        after = scan(picture, blank)
      if (before.changed >= 850 && before.gold > 90) {
        ratios.push(after.gold / before.gold)
        bed += before.changed
        wet += after.changed
      }
    }
    ratios.sort((a, b) => a - b)
    skip = false
    draw(467.1, 'medium')
    const removed = !reef.visible
    for (let i = 1; i <= 8; i++) {
      await frame()
      draw(467.1 + i / 30)
    }
    return {
      ...stats,
      gpu,
      frozen,
      seen: ratios.length,
      bed,
      wet,
      tail: ratios[Math.floor(ratios.length * 0.95)],
      travel,
      removed,
      restored: reef.visible && fish.visible,
      gl: gl.getError(),
    }
  } finally {
    renderer.renderBufferDirect = original
    view.dispose()
    canvas.remove()
  }
}
