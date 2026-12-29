// Hard depth case. With a 3 m near plane, two lit façades one metre
// apart at 150 km collapse onto the same standard 24-bit depth value.
import { strict as assert } from 'node:assert'
import * as T from 'three'
import { orbitalDepth, clearDepth } from '../web/depthrange.js'
import { game } from './harness.mjs'

const camera = new T.PerspectiveCamera(49, 1.51, 0.003, 1200)
const pilot = new T.Group()
const other = new T.Group()
const targets = new Map([['wing', { obj: other, model: 0 }]])
camera.position.set(5, 0, 0)
other.visible = false
assert(clearDepth(camera, pilot, 2, targets) > 0.12)
assert.equal(clearDepth(camera, pilot, 13.68, targets), 0.003)
other.position.set(5.006, 0, 0)
other.visible = true
other.scale.setScalar(0.004)
assert.equal(clearDepth(camera, pilot, 2, targets), 0.003)
other.position.set(5.11, 0, 0)
camera.setViewOffset(1000, 700, 90, 0, 910, 650)
const near = clearDepth(camera, pilot, 2, targets)
assert(near > 0.003 && near < 0.05)
const scene = new T.Scene()
const pass = orbitalDepth(
  {
    render(s, c) {
      assert.equal(s, scene)
      assert.equal(c, camera)
    },
  },
  scene,
)
assert(!pass.supports(0) && !pass.draw(scene, camera, true))

await game(async (pilot, errors) => {
  const { p } = await pilot(1280, 800)
  const report = await p.evaluate(async () => {
    const T = await import('three')
    const { orbitalDepth } = await import('./depthrange.js')
    const { diaphragm } = await import('./diaphragm.js')
    const r = new T.WebGLRenderer({ alpha: true, antialias: false })
    const ctx = r.getContext()
    r.setSize(80, 80, false)
    r.setClearColor(0, 0)
    const s = new T.Scene()
    const test = orbitalDepth(r, s)
    const lens = diaphragm()
    const view = new T.PerspectiveCamera(42, 1, 0.003, 1200)
    view.updateMatrixWorld(true)
    const clone = view.projectionMatrix.clone()
    const closer = new T.Mesh(new T.PlaneGeometry(64, 64), new T.MeshBasicMaterial({ color: 0x00ff00 }))
    const behind = new T.Mesh(closer.geometry, new T.MeshBasicMaterial({ color: 0xff0000 }))
    closer.position.z = -150
    behind.position.z = -150.001
    behind.renderOrder = 1
    s.add(closer, behind)
    const sun = {
      light: { spectral: 0, half: 0.01, tint: 0xffffff },
      normal: new T.Vector3(0, 0, -1),
      gain: 1,
    }
    const results = []
    for (const samples of [0, 4]) {
      if (r.capabilities.maxSamples < samples) continue
      for (const rev of [false, true]) {
        if (rev && !test.supports(samples)) continue
        const dst = new T.WebGLRenderTarget(80, 80, {
          samples,
          depthTexture: new T.DepthTexture(80, 80, rev ? T.FloatType : T.UnsignedIntType),
        })
        r.setRenderTarget(dst)
        const compiled = test.compile(closer, s, view, rev)
        if (r.state.buffers.depth.getReversed() || ctx.getParameter(ctx.DEPTH_CLEAR_VALUE) !== 1)
          throw Error('compile leaked depth')
        await compiled
        const prepared = r.properties.get(closer.material).currentProgram
        r.setRenderTarget(null)
        const run = (empty, world = s) => {
          closer.visible = behind.visible = !empty
          r.setRenderTarget(dst)
          lens.prepare(world, view, sun, dst)
          const active = test.draw(world, view, rev)
          if (!empty && r.properties.get(closer.material).currentProgram !== prepared)
            throw Error('first draw missed the prepared depth variant')
          r.setRenderTarget(null)
          const out = new Uint8Array(4)
          r.readRenderTargetPixels(dst, 40, 40, 1, 1, out)
          if (
            !view.projectionMatrix.equals(clone) ||
            view.reversedDepth ||
            r.state.buffers.depth.getReversed() ||
            ctx.getParameter(ctx.DEPTH_CLEAR_VALUE) !== 1
          )
            throw Error('depth escaped pass')
          return { active, p: Array.from(out) }
        }
        results.push({
          samples,
          rev,
          solid: run(false),
          sky: run(true),
          again: run(false),
          chart: run(true, new T.Scene()),
        })
        dst.dispose()
      }
    }
    const supported = test.supports(0)
    if (supported) {
      const original = r.render
      let caught = false
      r.render = () => {
        throw Error('driver')
      }
      try {
        test.draw(s, view, true)
      } catch (e) {
        caught = e.message === 'driver'
      } finally {
        r.render = original
      }
      if (!caught || r.state.buffers.depth.getReversed() || ctx.getParameter(ctx.DEPTH_CLEAR_VALUE) !== 1)
        throw Error('exception leaked')
    }
    const error = ctx.getError()
    r.dispose()
    return { supported, error, results }
  })
  console.log(JSON.stringify(report))
  assert.equal(report.error, 0)
  assert(report.results.length)
  for (const row of report.results) {
    assert.deepEqual(row.solid, row.again)
    assert.equal(row.solid.active, row.rev)
    assert.equal(row.solid.p[3], 0)
    assert.equal(row.sky.p[3], 255)
    assert.equal(row.chart.active, false)
    assert.equal(row.chart.p[3], 255)
    if (row.rev) assert.deepEqual(row.solid.p, [0, 255, 0, 0])
  }
  if (process.env.REQUIRE_REVERSE_Z)
    assert(report.supported && report.results.some((row) => row.rev && row.samples === 4))
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    report.supported ? 'float depth + fallback' : 'standard fallback only',
    'aperture masking, camera scope and exception isolation',
  )
})
