// A marked object completely above the main frustum still has an image
// on the bay. Test actual pixels in each renderer, not just the matrix.
import assert from 'node:assert/strict'
import * as T from 'three'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { apronLens } from '../web/rainmirror.js'
import { surveyViews } from '../web/woodline.js'
import { waterResolution, waterOverscan } from '../web/planarwater.js'

const plane = new T.Vector3(0, -71, 0)
const axes = new T.Matrix4()
const cam = new T.PerspectiveCamera(48, 16 / 9, 0.33, 460000)
const scale = waterOverscan
const { mirror, aim } = apronLens({ radius: 6700, distance: 14000, ceiling: 1860, offset: 0, overscan: scale })
const project = surveyViews()
let checked = 0
for (const angle of [0, 0.34, -1.23, 1.5]) {
  cam.position.set(0, -65, 0)
  cam.lookAt(0, -89, -97)
  cam.rotateZ(angle)
  cam.setViewOffset(1728, 900, angle < 0 ? 0 : 80, 13, 1600, 855)
  cam.updateMatrixWorld()
  assert.ok(aim(cam, plane, axes))
  const view = project(axes, cam, null, mirror).view
  for (let x = -33; x < 36; x += 3) {
    const p = new T.Vector3(x, plane.y, -76)
    const a = p.clone().project(cam)
    const b = p.clone().project(mirror)
    assert.ok(Math.abs(a.x + b.x * scale) < 1e-6 && Math.abs(a.y - b.y * scale) < 1e-6)
    assert.ok(p.clone().setY(-72).project(mirror).z < -1)
    assert.ok(p.clone().setY(-70).project(mirror).z > -1)
    checked++
  }
  if (!angle) {
    const post = new T.Sphere(new T.Vector3(0, -39, -76), 2)
    assert.ok(!project(axes, cam).view.intersectsSphere(post))
    assert.ok(view.intersectsSphere(post) && view.intersectsBox(post.getBoundingBox(new T.Box3())))
  }
}
assert.ok(checked >= 90)
console.log('PASS reflected frustum, film offsets, roll and waterline', checked)

const { chart, routes } = await chartworld('cameraProof/terminal')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1036, 721, 0)
    const results = await p.evaluate(measure, { chart, pose: routes[0][0] })
    if (process.argv.includes('--require-device')) assert.equal(results.length, 3)
    for (const r of results) {
      console.log('Reflected marker', r)
      assert.equal(r.gl, 0)
      assert.equal(r.visible, false)
      assert.deepEqual(r.size, waterResolution(r.width, r.height, r.mode === 'high'))
      assert.ok(r.sun && r.clipped && r.dry && r.disposed && r.hidden && r.restored)
      assert.ok(r.area > 600 && r.moved > 600)
      assert.ok(Math.abs(r.shift - r.expected) < 13)
      assert.ok(r.ripple > 120)
      assert.ok(r.drift < r.area * 0.005)
    }
    assert.deepEqual(errors, [])
    console.log('PASS moving offscreen image, wave distortion, fallback, resize and release')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure({ chart, pose }) {
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const grab = document.createElement('canvas')
  const ctx = grab.getContext('2d', { willReadFrequently: true })
  const view = await landscape(canvas, exerciseSky({ chart }, 'day').chart, undefined, 'high')
  const state = {
    ...pose,
    at: offsetPoint(pose.at, 930, 8, chart.radius),
    height: 71,
    pitch: 0,
    bank: 0,
    skids: 64.373,
  }
  const post = new T.Mesh(new T.BoxGeometry(19, 13, 1), new T.MeshBasicMaterial({ color: 0xff00aa }))
  post.position.set(0, -39, -76)
  const results = []
  const blocker = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshBasicMaterial())
  blocker.position.set(0, -65, -1)
  blocker.visible = false
  let count = 0,
    target
  try {
    view.resize(864, 512, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    await view.prepare(state, 'max')
    view.scene.add(post, blocker)
    const draw = view.gl.render
    view.gl.render = function (scene, camera) {
      const t = this.getRenderTarget()
      if (scene === view.scene && t?.texture.name === 'Shore / reflected daylight') {
        if (camera === view.cam || this.shadowMap.autoUpdate) throw Error('Recursive water or shadow')
        count++
        target = t
      }
      return draw.call(this, scene, camera)
    }
    let camera, look
    const normal = () => {
      camera = [0, -65, 0]
      look = [0, -89, -97]
    }
    for (const [index, quality] of ['high', 'auto', 'compat'].entries()) {
      normal()
      view.resize(864 - 73 * index, 512 - 39 * index, 1)
      const render = async (time = 202) => {
        await new Promise(requestAnimationFrame)
        view.render(state, time, {
          camera, target: look, quality, preload: 'max', cut: true,
          weather: { seconds: time, preset: 'clear' },
        })
      }
      for (let i = 0; i < (index ? 5 : 49); i++) await render(201 + i / 60)
      const mode = view.lightStatus()
      if (mode === 'unavailable') continue
      if (mode !== (quality === 'auto' ? 'balanced' : quality)) throw Error('Water mode ' + mode)
      const { width, height } = canvas
      grab.width = width
      grab.height = height
      const output = canvas.parentNode.querySelector('.da-uplight:not([hidden])') || canvas
      const pixels = async (x, t) => {
        post.visible = x != null
        post.position.x = x ?? 0
        await render(t)
        ctx.drawImage(output, 0, 0)
        return ctx.getImageData(0, 0, width, height).data
      }
      const base = await pixels(null)
      const left = await pixels(-13)
      const right = await pixels(13)
      const repeat = await pixels(-13)
      const off = await pixels(null, 203.6)
      const wave = await pixels(-13, 203.6)
      const bounds = new T.Box3().setFromObject(post)
      const frustum = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(view.cam.projectionMatrix, view.cam.matrixWorldInverse),
      )
      const visible = frustum.intersectsBox(bounds)
      const xAt = (x) => new T.Vector3(x, -103, -76).project(view.cam).x * width * 0.5
      let area = 0,
        moved = 0,
        lx = 0,
        rx = 0,
        ripple = 0,
        drift = 0
      for (let i = 0; i < base.length; i += 4) {
        const x = (i >> 2) % width
        const a = left[i] - base[i] > 19
        if (a) {
          area++
          lx += x
        }
        if (right[i] - base[i] > 19) {
          moved++
          rx += x
        }
        if (a !== (wave[i] - off[i] > 19)) ripple++
        if (a !== (repeat[i] - base[i] > 19)) drift++
      }
      const record = {
        width, height, mode, visible, area, moved, ripple, drift,
        shift: rx / moved - lx / area,
        expected: xAt(13) - xAt(-13),
        size: [target.width, target.height],
        sun: view.gl.shadowMap.autoUpdate,
        disposed: false,
      }
      target.addEventListener('dispose', () => { record.disposed = true })
      const old = count
      camera = [0, -74, 0]
      await render()
      record.clipped = count === old
      camera = [0, 0, 0]
      look = [0, 430, -65]
      await render()
      record.dry = count === old
      // A dry foreground occludes the entire bay. Its depth query
      // must save the mirror draw, but must never hide a new sight line.
      normal()
      blocker.visible = true
      for (let i = 0; i < 11; i++) await render()
      const blocked = count
      await render()
      await render()
      record.hidden = count === blocked
      blocker.visible = false
      look[0] = 33
      await render()
      record.restored = count > blocked
      record.gl = view.gl.getContext().getError()
      results.push(record)
    }
  } finally {
    view.scene.remove(post, blocker)
    blocker.material.dispose()
    blocker.geometry.dispose()
    post.geometry.dispose()
    post.material.dispose()
    view.dispose()
    canvas.remove()
  }
  return results
}
