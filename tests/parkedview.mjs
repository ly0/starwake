import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
import { game } from './harness.mjs'

const way = orbitalAddress(0, 7)
await game(
  async (pilot) => {
    const { p, wait, click } = await pilot(1280, 800, 0)
    await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
    const device = await p.evaluate(() => {
      const probe = (window.probe = { marks: [], frames: 0, hold: false })
      const gl = WebGL2RenderingContext.prototype
      const clear = gl.clear
      gl.clear = function (...args) {
        if (this.canvas.classList?.contains('da-sky')) probe.frames++
        return clear.apply(this, args)
      }
      if (!window.GPUQueue) return false
      const gpu = GPUQueue.prototype
      const done = gpu.onSubmittedWorkDone
      gpu.onSubmittedWorkDone = function (...args) {
        probe.marks.push(document.querySelector('#sw-landing')?.dataset.phase)
        return probe.hold ? new Promise(() => {}) : done.apply(this, args)
      }
      return true
    })
    const count = () => p.evaluate(() => probe.marks.length)
    const draw = async () => {
      const target = await p.evaluate(() => probe.frames + 6)
      await wait((n) => probe.frames >= n, target)
    }
    await click('#planet-call')
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await click('#sw-landing [data-air=launch]')
    await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    await draw()
    assert.equal(await count(), 0)
    await p.keyboard.press('f')
    await wait(() => messages.self.descent?.phase === 'ground')
    await draw()
    const gpu = device && (await count()) > 0
    if (process.argv.includes('--require-device')) assert(gpu)
    if (gpu) {
      // Stall the notifications only. Rendering, changes of lighting mode,
      // and takeoff must all work with an unresponsive old queue.
      const start = await p.evaluate(() => {
        probe.hold = true
        return probe.marks.length
      })
      await wait((n) => probe.marks.length >= n, start + 5)
      await draw()
      assert((await count()) - start <= 6)
      await p.keyboard.press('F1')
      const select = p.locator('#sw-landing select[data-land-light]')
      const status = (mode) =>
        wait((m) => document.querySelector('#sw-landing [data-light-status]')?.dataset.mode === m, mode)
      await select.selectOption('compat')
      await status('compat')
      const held = await count()
      await draw()
      assert.equal(await count(), held)
      await p.evaluate(() => (probe.hold = false))
      await select.selectOption('high')
      await status('high')
      await wait((n) => probe.marks.length > n, held)
      await select.selectOption('auto')
      await status('balanced')
      await p.keyboard.press('Escape')
      const last = await p.evaluate(() => {
        probe.hold = true
        return probe.marks.length
      })
      await wait((n) => probe.marks.length >= n, last + 2)
    }
    await p.keyboard.press('f')
    await wait(() => messages.self.descent?.phase === 'air')
    const air = await count()
    await draw()
    assert.equal(await count(), air)
    assert(await p.evaluate(() => probe.marks.every((phase) => phase === 'ground')))
    console.log('PASS parked view, lighting and takeoff', { gpu, air })
  },
  { school: true, states: [{ Orbit: way, X: 0, Z: 1 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
