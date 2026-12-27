// Share the compile request across focus changes. A device can disappear
// while its kernels are pending. Neither late success nor a failure may
// resurrect a disposed camera or disable unrelated landscape lighting.
import assert from 'node:assert/strict'
import { portraitCamera } from '../web/telephoto.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

for (const outcome of ['closed', 'rejected', 'ready']) {
  const { promise, resolve } = Promise.withResolvers()
  const stages = new Map()
  let scopes = 0
  function compile({ label }) {
    assert(!stages.has(label))
    stages.set(label, 1)
    return promise.then(() => {
      if (outcome === 'rejected') throw Error('Test lens unavailable')
      return {}
    })
  }
  const camera = portraitCamera(
    {
      pushErrorScope(kind) {
        assert.equal(kind, 'validation')
        assert.equal(scopes++, 0)
      },
      async popErrorScope() {
        assert.equal(--scopes, 0)
      },
      createShaderModule() {
        assert.equal(scopes, 1)
        return { getCompilationInfo: async () => ({ messages: [] }) }
      },
      createComputePipelineAsync: compile,
      createRenderPipelineAsync: compile,
    },
    'rgba8unorm',
  )
  const control = { mode: 1 }
  const setup = camera.prepare()
  assert.equal(camera.prepare(), setup)
  assert.equal(scopes, 0)
  assert.equal(camera.begin(control), undefined)
  assert.equal(control.warming, true)
  camera.drop()
  if (outcome === 'closed') camera.dispose()
  resolve()
  await setup
  assert.equal(stages.size, 4)
  if (outcome !== 'ready') {
    assert.equal(camera.begin(control), undefined)
    assert.equal(!!control.failed, outcome === 'rejected')
    assert.equal(control.mode, outcome === 'rejected' ? 0 : 1)
    if (outcome === 'rejected') assert.equal(control.warming, false)
  } else assert.equal(camera.prepare(), setup)
  camera.dispose()
  assert.equal(camera.prepare(), undefined)
}
const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(980, 614, 0)
    const state = await p.evaluate(measure, { chart, ship: routes[9][10] })
    if (!state) {
      assert(!process.argv.includes('--require-device'))
      return
    }
    console.log('First portrait', state)
    assert.deepEqual(state.late, [])
    assert.equal(state.before, 4)
    assert.equal(state.idleSurfaces, 0)
    assert.deepEqual(state.frames, [1, 1, 1, 1, 2])
    assert.deepEqual(state.resident, [5, 5, 0, 0, 5, 0])
    assert.equal(state.focus, false)
    assert.equal(state.gl, 0)
    const failed = await p.evaluate(measure, { chart, ship: routes[9][10], invalid: true })
    console.log('Optional shader failure', failed)
    assert.deepEqual(failed, { lighting: 'high', retry: false, picture: null, surfaces: 0, gl: 0 })
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Watch the first exposure in a real landscape, not a standalone pipeline.
// Once the view accepts focus, drawing must not start a compile request.
async function measure({ chart, ship, invalid = false }) {
  if (!navigator.gpu || !window.GPUDevice) return
  const { landscape } = await import('./landscape.js')
  const stamps = new Set(['Centre autofocus', 'Split CoC', 'Aperture coverage', 'Film plate'])
  const ready = new Set()
  const late = []
  let running = false,
    surfaces = 0
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const hooks = new Map()
  const proto = GPUDevice.prototype
  const hold = (name, watch) => {
    const fn = proto[name]
    hooks.set(name, fn)
    proto[name] = function (...args) {
      const result = fn.apply(this, args)
      watch(args[0]?.label, result)
      return result
    }
  }
  let view
  try {
    for (const name of ['createComputePipelineAsync', 'createRenderPipelineAsync']) {
      hold(name, (label, pending) => {
        if (!stamps.has(label)) return
        if (running) late.push(label)
        pending.then(
          () => ready.add(label),
          () => late.push(label),
        )
      })
    }
    const live = new Set()
    const layers = new Set(['Lit scene', 'Before focus', 'Behind focus', 'Near layers', 'Far layers'])
    hold('createTexture', (name, texture) => {
      if (!layers.has(name)) return
      if (name === 'Lit scene') surfaces++
      live.add(texture)
      const release = texture.destroy
      texture.destroy = function () {
        if (!live.delete(this)) throw Error('Repeated lens release')
        release.call(this)
      }
    })
    if (invalid) {
      // The main lighting shaders are still valid. Exercise a real GPU
      // validation failure, not just a rejected pipeline promise.
      const fn = proto.createShaderModule
      hooks.set('createShaderModule', fn)
      proto.createShaderModule = function (desc) {
        if (desc.label === 'Film plate') desc = { ...desc, code: 'test invalid shader' }
        return fn.call(this, desc)
      }
    }
    view = await landscape(canvas, chart, undefined, 'high')
    view.resize(928, 570, 1)
    const pose = {
      ...ship,
      at: chart.sites[0].at,
      height: chart.sites[0].h + 173,
      phase: 'air',
      legs: undefined,
    }
    await new Promise((ok) => view.startAtlas(ok, 1024))
    await view.prepare(pose, 'max')
    view.lens(true)
    let t = 460
    const frame = async () => {
      await new Promise(requestAnimationFrame)
      view.render(pose, (t += 1 / 30), { weather: { seconds: t, preset: 'clear' }, preload: 'max' })
    }
    for (let i = 0; i < 120 && !view.opticReading()?.picture; i++) await frame()
    if (!view.opticReading()?.picture) {
      if (view.lightStatus() === 'high') throw Error('Lens not attached')
      return
    }
    const before = ready.size,
      idleSurfaces = live.size,
      resident = [],
      frames = []
    running = true
    async function change() {
      if (!view.focusLens()) throw Error('Focus control was not ready')
      await frame()
      frames.push(surfaces)
      resident.push(live.size)
    }
    await change()
    if (invalid) {
      for (let i = 0; i < 5; i++) await frame()
      return {
        lighting: view.lightStatus(),
        retry: view.focusLens(),
        picture: view.opticReading().picture,
        surfaces,
        gl: view.gl.getContext().getError(),
      }
    }
    const focus = view.opticReading().picture.warming
    await change()
    await change()
    await frame()
    frames.push(surfaces)
    resident.push(live.size)
    await change()
    const gl = view.gl.getContext().getError()
    view.dispose()
    view = undefined
    resident.push(live.size)
    return { before, idleSurfaces, late, frames, resident, focus, gl }
  } finally {
    view?.dispose()
    canvas.remove()
    for (const [key, fn] of hooks) proto[key] = fn
  }
}
