// Visibility must fail open at tile changes, at the near plane, and
// for partial angular bins. Never let an unmeasured bin hide a cloud.
import * as T from 'three'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { bins, crestFrame, skyline } from '../web/treeline.js'
import { seamFaces, screenSheet } from '../web/viewshed.js'
import { half, line, stride, indices, fillParents } from '../web/heightfield.js'
const cells = line - 1
const radius = 2420000
const edge = cells * 2 + 1
let rays = 0,
  covered = 0

// Compare the angular bound against an independent ray/box test.
let seed = 813057
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
function axis(a, b, v) {
  if (!v) return a <= 0 && b >= 0 ? [-Infinity, Infinity] : [Infinity, -Infinity]
  return v > 0 ? [a / v, b / v] : [b / v, a / v]
}
const mask = skyline()
for (let i = 0; i < 2400; i++) {
  const x = -800 + random() * 1600,
    z = -800 + random() * 1600
  const right = x + random() * 440,
    bottom = z + random() * 440,
    y = -120 + random() * 320
  mask.clear()
  mask.cover(x, right, z, bottom, y)
  for (let j = 0; j < mask.data.length; j++) {
    const slope = mask.data[j]
    if (slope < -1e5) continue
    covered++
    const face = Math.floor(j / bins)
    for (const q of [0, 0.27, 0.5, 0.81, 1]) {
      const s = (((j % bins) + q) * 2) / bins - 1
      const [nearX, farX] = axis(x, right, face < 2 ? s : face === 2 ? 1 : -1)
      const [nearZ, farZ] = axis(z, bottom, face > 1 ? s : face === 0 ? 1 : -1)
      const near = Math.max(3, nearX, nearZ),
        far = Math.min(farX, farZ)
      assert(near <= far + 1e-8)
      assert(slope <= y / (y > 0 ? near : far) + 1e-5)
      rays++
    }
  }
}
assert(covered > 60000)
mask.clear()
mask.cover(-0.1, 0.1, 101, 201, 900)
mask.cover(2, 3, 30, 40, NaN)
assert(mask.data.every((v) => v < -1e5))

const geometry = new T.BufferGeometry()
geometry.setIndex(new T.BufferAttribute(indices(), 1))
const hills = screenSheet(geometry, 4)
const survey = new Float32Array((line * line + 2) * stride)
for (let j = 0; j < line; j++)
  for (let i = 0; i < line; i++) {
    const k = (j * line + i) * stride
    survey[k] = (i - half) * 2
    survey[k + 1] = j > half + 50 ? 51 : 0
    survey[k + 2] = (j - half) * 2
    survey[k + 20] = 0.5
  }
fillParents(survey, line)
const posts = new Uint32Array(edge * edge)
const bare = seamFaces(survey)
assert.equal(bare.length, 6 * cells)
// A retained peak is not on its old chord. Close only the two half
// edges. Verify the directed edges, not just the new triangle count.
const middle = line * line
survey[stride + 11] = 17
posts[1] = middle
posts[3] = middle + 1
for (let j = 0; j < 2; j++)
  for (let k = 10; k < 13; k++) {
    survey[(middle + j) * stride + k] = (survey[j * stride + k] + survey[(j + 1) * stride + k]) * 0.5
  }
const caps = seamFaces(survey, posts)
assert.equal(caps.length, bare.length + 3)
assert.deepEqual([...caps.slice(0, 6)], [0, middle, 1, 1, middle + 1, 2])
assert(caps.every((x) => x >= 0 && x <= middle + 1))
const full = new T.Frustum()
for (const p of full.planes) p.setComponents(0, 1, 0, 1000)
hills.load({ vertices: survey }, posts)
const tile = { x: 0, z: 0, limits: hills, stone: { visible: true } }
const ground = new T.Group()
const material = new T.MeshStandardMaterial()
const view = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
const basis = new T.Matrix3()
view.position.set(0, 10, 0)
const ridge = crestFrame(radius, ground, [tile], material)
const frame = (h = 10) => ridge(view, h, basis)
const initial = hills.select(full)
assert.equal(initial.drawRange.count, geometry.index.count + caps.length)
assert.deepEqual([...initial.index.array.slice(geometry.index.count, initial.drawRange.count)], [...caps])
assert.equal(frame(), undefined)
assert.equal(hills.build(143, radius, true), 143)
assert.equal(frame(), undefined)
assert.equal(hills.build(1, radius, true), 1)
const lineOfSight = frame()
assert(lineOfSight?.length === 4 * bins)
// The centre ray lies exactly on an inset boundary between patches.
assert(lineOfSight[bins / 2] < -1e5)
assert(lineOfSight[bins / 2 + 1] > 0.28)
assert(lineOfSight[bins * 1.5] < 0)
assert(basis.equals(new T.Matrix3()))
assert.equal(frame(2710), undefined)
assert.equal(frame(-1), undefined)
tile.stone.visible = false
assert.equal(frame(), undefined)
tile.stone.visible = true
material.opacity = 0.99
assert.equal(frame(), undefined)
material.opacity = 1
material.depthWrite = false
assert.equal(frame(), undefined)
material.depthWrite = true
view.position.y = 0.1
assert.equal(frame(), undefined)
view.position.y = 12
view.near = 2
assert.equal(frame(), undefined)
view.near = 0.33
view.position.z = 152
assert.equal(frame(), undefined)
view.position.z = 0
tile.left = 0
tile.top = 0
assert.equal(frame(), undefined)
delete tile.left
delete tile.top
assert(frame())
hills.load({ vertices: survey })
assert.equal(frame(), undefined)
geometry.dispose()
assert.equal(frame(), undefined)
material.dispose()
console.log({ rays, covered, patches: 144, edges: caps.length / 3 })

// Render the real volumetric pass twice at one pose. On any ray that
// remains visible the whole RGBA result must match the reference.
const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1096, 746, 0)
    const result = await p.evaluate(ridgeViews, { chart, state: routes[157][10] })
    console.log(result)
    assert.equal(result.gl, 0)
    assert(result.views >= 8 && result.samples > 120000)
    assert(result.covered > 10000 && result.kept > 10000)
    assert.equal(result.other, 0)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function ridgeViews({ chart, state }) {
  const { landscape } = await import('./landscape.js')
  const { Crust, rangeBearing } = await import('./crust.js')
  const { riverPoint } = await import('./river.js')
  const terrain = new Crust(chart)
  const channel = terrain.channels[0]
  const at = riverPoint(channel, terrain.R, 176)
  const target = riverPoint(channel, terrain.R, 182)
  const yaw = rangeBearing(at, target, terrain.R).az
  const height = terrain.level(at) + 18
  const pose = {
    ...state,
    at,
    yaw,
    height,
    skids: 18,
    groundSpeed: 0,
    speed: 0,
    pitch: 0,
    bank: 0,
    vs: 0,
    side: 0,
  }
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const view = await landscape(canvas, chart, undefined, 'high')
  const renderer = view.gl
  const draw = renderer.render
  const gl = renderer.getContext()
  let inspect = false,
    views = 0,
    samples = 0,
    covered = 0,
    kept = 0,
    other = 0
  let a, b
  const next = () => new Promise(requestAnimationFrame)
  try {
    view.resize(960, 600, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    await view.prepare(pose, 'max')
    renderer.render = function (scene, cam) {
      const cloud = scene.children.length === 1 && scene.children[0].material
      const margin = cloud?.uniforms?.margin
      const sheet = renderer.getRenderTarget()
      if (!inspect || !cloud?.defines?.RIDGE_LINE || !sheet || !(margin?.value > 0))
        return draw.call(this, scene, cam)
      const { width, height } = sheet
      const n = width * height
      if (a?.length !== 4 * n) {
        a = new Uint8Array(4 * n)
        b = new Uint8Array(4 * n)
      }
      const render = (buf) => {
        renderer.clear()
        cloud.uniformsNeedUpdate = true
        draw.call(renderer, scene, cam)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      }
      const saved = margin.value
      try {
        margin.value = 0
        render(a)
      } finally {
        margin.value = saved
      }
      render(b)
      const ref = new Uint32Array(a.buffer),
        test = new Uint32Array(b.buffer)
      for (let j = 0; j < n; j++) {
        if (test[j] === ref[j]) {
          if (a[4 * j + 3]) kept++
        } else if (test[j] === 0) covered++
        else other++
      }
      views++
      samples += n
    }
    for (let i = -50; i < 18; i++) {
      await next()
      if (i === 0) {
        view.lens(true)
        view.drag(0, -0.3)
      }
      if (i === 6) view.zoom(0.19)
      if (i === 12) view.zoom(0.3)
      if (i > 0) view.drag(0.42, 0)
      inspect = i >= 0
      view.render(pose, 220 + i / 60, {
        preload: 'max',
        cut: i === -50,
        weather: { seconds: 220 + i / 60, preset: 'squall' },
      })
    }
    return { views, samples, covered, kept, other, gl: gl.getError() }
  } finally {
    renderer.render = draw
    view.dispose()
    canvas.remove()
  }
}
