import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1024, 664, 0)
    for (const mode of ['high', 'compat', 'fault']) {
      const r = await p.evaluate(storm, { chart, state: routes[157][10], mode })
      console.log('Windscreen', r)
      assert.equal(r.error, 0)
      if (process.argv.includes('--require-device')) assert.equal(r.quality, mode === 'compat' ? 'compat' : 'high')
      assert.equal(r.requests, 1)
      if (mode === 'high') assert(r.hidden && r.seeded && r.retained)
      if (mode === 'compat') assert(!r.hidden && !r.seeded && r.cancelled)
      assert.equal(r.deckCount, 1)
      if (mode === 'fault') {
        assert.equal(r.seated, true)
        assert.equal(r.draws + r.images, 0)
        continue
      }
      assert(r.prepared && r.sameShader)
      assert.deepEqual([r.exterior, r.after, r.dry], [0, 0, 0])
      assert.equal(r.images, r.draws)
      assert.equal(r.images, r.visible)
      assert.equal(r.disposed, 4)
      assert(r.cover > 300 && r.cover < 960 * 360 * .2)
      assert.equal(r.panel, 0)
      assert(r.mobile > 5 && r.drizzle > 5 && r.draws > 86)
      assert(r.captured === 1 && r.amend < r.total && r.amend > 0)
      assert(r.single && r.finite)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function storm({ chart, state, mode }) {
  const { landscape } = await import('./landscape.js')
  const site = chart.sites[0]
  const aircraft = {
    ...state, phase: 'ground', at: site.at, height: site.h + 11.0272,
    skids: 0, gear: 1, yaw: 1.12, pitch: 0, bank: 0, speed: 0, vs: 0,
    groundSpeed: 0, side: 0, wind: [2, -4],
    surface: { site: 0, level: site.h, ceiling: site.h, grade: 0, roll: 0, pitch: 0, spread: 0 },
  }
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, mode === 'compat' ? 'compat' : 'high')
  const gl = view.gl
  const ctx = gl.getContext()
  const prepare = gl.compileAsync
  const copy = gl.copyFramebufferToTexture
  const render = gl.render
  const stats = {
    requests: 0, images: 0, draws: 0, disposed: 0, captured: 0, cover: 0, panel: 0,
    visible: 0, single: true, sameShader: true, finite: true,
  }
  // Give one flight spare time, then enter before any spare time in the
  // second flight. Keep the timing deterministic even on a busy GPU.
  const request = window.requestIdleCallback
  const cancel = window.cancelIdleCallback
  const pending = new Map()
  let idleHandle = 0
  const buffers = new Set()
  let handle, sheet, t = 202, before, capture
  const pixels = () => {
    const { width, height } = canvas
    const data = new Uint8Array(width * height * 4)
    ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, data)
    return data
  }
  gl.compileAsync = function (root, ...rest) {
    const node = root.children[0]
    if (node?.name === 'Rain on glass') {
      sheet = node
      stats.requests++
      if (mode === 'fault') return Promise.reject(Error('Synthetic weather shader error'))
      if (node.geometry.getAttribute('bead') || node.material.uniforms.outside.value)
        throw Error('Wet data allocated before entering the cockpit')
    }
    return prepare.call(this, root, ...rest)
  }
  gl.copyFramebufferToTexture = function (image, ...rest) {
    if (image === sheet?.material.uniforms.outside.value) {
      if (!buffers.has(image)) {
        image.addEventListener('dispose', () => stats.disposed++)
        buffers.add(image)
      }
      stats.images++
      if (image.image.width !== canvas.width || image.image.height !== canvas.height)
        throw Error('Wrong cockpit resolution')
      if (capture) before = pixels()
    }
    return copy.call(this, image, ...rest)
  }
  gl.render = function (scene, camera) {
    const pane = scene.children[0] === sheet && !!sheet
    if (pane) {
      const buffer = sheet.geometry.getAttribute('bead').data
      stats.amend = buffer.updateRanges.reduce((s, range) => s + range.count, 0)
      stats.total = buffer.array.length
      if (!stats.draws || capture) stats.finite &&= buffer.array.every(Number.isFinite)
    }
    const result = render.call(this, scene, camera)
    if (pane) {
      stats.draws++
      stats.single &&= this.info.render.calls === 1
      stats.sameShader &&= this.properties.get(sheet.material).currentProgram === handle
      if (capture) {
        stats.captured++
        const { width, height } = canvas
        const after = pixels()
        for (let i = 0; i < after.length; i += 4) {
          if (before[i] === after[i] && before[i+1] === after[i+1] && before[i+2] === after[i+2]) continue
          const x = (i/4 % width) / width
          const y = Math.floor(i/4 / width) / height
          if (y < .34 && x > .26 && x < .74) stats.panel++
          if (y > .42) stats.cover++
        }
      }
    }
    return result
  }
  async function frames(n, preset, step = 1 / 60, photograph = false) {
    const old = stats.draws
    for (let it = 0; it < n; it++) {
      await new Promise(requestAnimationFrame)
      t += step
      capture = photograph && it === n - 1
      view.render(aircraft, t, { weather: { seconds: t, preset }, preload: 'max' })
      if (mode === 'high') {
        const next = pending.entries().next().value
        if (next) {
          pending.delete(next[0])
          next[1]({ timeRemaining: () => 10 })
        }
      }
      if (sheet?.material.uniforms.outside.value) stats.visible++
    }
    return stats.draws - old
  }
  try {
    view.resize(960, 600, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    await view.prepare(aircraft, 'max')
    handle = sheet && gl.properties.get(sheet.material).currentProgram
    stats.prepared = !!handle
    window.requestIdleCallback = (run) => {
      pending.set(idleHandle, run)
      return idleHandle++
    }
    window.cancelIdleCallback = (id) => {
      if (pending.delete(id)) stats.cancelled = true
    }
    stats.exterior = await frames(15, 'squall')
    const panels = () => view.craft.node.children.filter((o) => o.name === 'Sandpiper instruments')
    const [panel] = panels()
    stats.hidden = panel?.visible === false
    const samples = sheet?.geometry.getAttribute('bead')
    stats.seeded = !!samples
    stats.seated = view.frontSeat(true)
    window.requestIdleCallback = request
    window.cancelIdleCallback = cancel
    await frames(15, 'squall', 1/60, true)
    stats.deckCount = panels().length
    stats.retained = panel?.visible && panel === panels()[0] && sheet.geometry.getAttribute('bead') === samples
    if (mode !== 'fault') {
      view.drag(.61, -.17)
      view.resize(390, 844, 1)
      stats.mobile = await frames(9, 'squall')
      view.frontSeat(false)
      stats.after = await frames(5, 'squall')
      view.frontSeat(true)
      await frames(87, 'clear', .1)
      stats.dry = await frames(7, 'clear', .1)
      stats.drizzle = await frames(38, 'drizzle', .1)
    }
    view.frontSeat(false)
    stats.quality = view.lightStatus()
    stats.error = ctx.getError()
    return stats
  } finally {
    window.requestIdleCallback = request
    window.cancelIdleCallback = cancel
    gl.compileAsync = prepare
    gl.copyFramebufferToTexture = copy
    gl.render = render
    view.dispose()
    canvas.remove()
  }
}
