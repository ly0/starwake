import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
import { game } from './harness.mjs'

const way = orbitalAddress(0, 7)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1440, 900, 0)
    const key = (k) => p.keyboard.press(k)
    const action = (k) => click('#sw-landing [data-air=' + k + ']')
    await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
    await p.evaluate(async () => {
      const T = await import('three')
      const probe = (window.seatProbe = { visible: false, bank: 0, draws: 0, frames: 0, text: [] })
      const observe = T.Scene.prototype.onBeforeRender
      const eye = new T.Vector3(-0.435, 1.125, -2.57)
      const centre = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.231)
      const fill = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        if ([1024, 2048].includes(this.canvas.width) && this.canvas.height * 2 === this.canvas.width) {
          probe.text.push(String(args[0]))
          if (probe.text.length > 500) probe.text.shift()
        }
        return fill.apply(this, args)
      }
      const middle = new T.Vector3()
      let deck
      T.Scene.prototype.onBeforeRender = function (renderer, scene, cam, ...args) {
        if (renderer.domElement.classList?.contains('da-sky') && !renderer.getRenderTarget()) {
          const found = this.getObjectByName('Sandpiper instruments')
          if (found) {
            if (deck && found !== deck) throw Error('duplicate instruments')
            deck = found
            probe.frames++
            probe.visible = deck.visible
            if (deck.visible) {
              const hull = deck.parent
              const local = hull.worldToLocal(cam.position.clone())
              if (eye.distanceTo(local) > 1e-5) throw Error('pilot outside cabin ' + local.toArray())
              const look = hull.quaternion.clone().invert().multiply(cam.quaternion)
              probe.offset = look.angleTo(centre)
              probe.bank = Math.max(probe.bank, Math.abs(hull.rotation.z))
              probe.fov = cam.getEffectiveFOV()
              // Project the actual centre of the attitude display.
              middle.set(-0.435, 0.822, -2.989).applyMatrix4(hull.matrixWorld).project(cam)
              probe.meter = [middle.x, middle.y]
              if (Math.hypot(middle.x, middle.y) < 1e-5) {
                const mesh = deck.children[1]
                const corners = mesh.geometry.getAttribute('position')
                probe.bounds = [0, 1, 2, 5].map((i) => {
                  middle.fromBufferAttribute(corners, i).applyMatrix4(mesh.matrixWorld).project(cam)
                  return [(1 + middle.x) / 2, (1 - middle.y) / 2]
                })
              }
              probe.draws++
            }
          }
        }
        return observe.call(this, renderer, scene, cam, ...args)
      }
    })
    const seated = async (on = true) => {
      const frames = await p.evaluate(() => seatProbe.frames)
      await wait(
        ([v, f]) => {
          const b = document.querySelector('#sw-landing [data-air=pilot]')
          return (
            b?.getAttribute('aria-pressed') === String(v) && seatProbe.frames > f && seatProbe.visible === v
          )
        },
        [on, frames],
        7500,
      )
    }
    await click('#planet-call')
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await action('launch')
    await wait(() => messages.self.descent?.ref && document.querySelector('#sw-landing [data-air=pilot]'))
    await key('0')
    await seated()
    await wait(() => seatProbe.text.includes('ALT') && seatProbe.text.includes('AUTO'))
    await snapshot('pilot-transfer')
    await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    await key('x')
    await wait(() => !messages.self.descent?.auto && messages.self.descent?.groundSpeed < 1)
    await seated()
    await wait(
      () => seatProbe.text.includes('AGL') && seatProbe.text.includes('MAN') && seatProbe.offset < 1e-5,
    )
    const wide = await p.evaluate(() => seatProbe.fov)
    assert(wide > 64 && wide < 98)
    await snapshot('pilot-air')
    const meter = () =>
      p.evaluate(() => {
        const [x, y] = seatProbe.meter
        const b = document.querySelector('#sw-landing .da-sky').getBoundingClientRect()
        return [b.left + ((x + 1) * b.width) / 2, b.top + ((1 - y) * b.height) / 2]
      })
    const focused = () => wait(() => Math.hypot(...seatProbe.meter) < 1e-5 && seatProbe.offset > 0.2)
    const reset = () => wait(() => seatProbe.offset < 1e-5)
    async function clearDisplay() {
      await wait(() => document.querySelector('#sw-landing .da-instruments.da-reading'))
      const report = await p.evaluate(() => {
        const root = document.querySelector('#sw-landing')
        const focus = root.querySelector('.da-sky').getBoundingClientRect()
        const x = seatProbe.bounds.map(([u]) => focus.left + u * focus.width)
        const y = seatProbe.bounds.map(([, v]) => focus.top + v * focus.height)
        const items = '.da-path, .da-tally, .da-tele, .da-ranging, .da-instruments button'
        const seen = []
        const misses = []
        for (const el of root.querySelectorAll(items)) {
          if (!el.offsetHeight) continue
          const b = el.getBoundingClientRect()
          const label = el.dataset.air ?? el.dataset.stick ?? el.className
          if (el.tagName === 'BUTTON' && !el.disabled) {
            const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
            if (!el.contains(top)) misses.push(label + ' covered')
          }
          const dx = Math.min(b.right, Math.max(...x)) - Math.max(b.left, Math.min(...x))
          const dy = Math.min(b.bottom, Math.max(...y)) - Math.max(b.top, Math.min(...y))
          if (dx > 1 && dy > 1) misses.push(label + ' on display')
          seen.push(label)
        }
        return { misses, seen }
      })
      assert.deepEqual(report.misses, [])
      for (const item of ['da-path', 'pilot', 'gear', 'brake', '0', '6', '7'])
        assert(report.seen.includes(item), 'missing ' + item)
    }
    const heading = () =>
      p.evaluate(() => {
        const { target, ref, yaw } = messages.self.descent
        return { target, ref, yaw }
      })
    const before = await heading()
    await p.mouse.click(...(await meter()))
    await focused()
    assert((await p.evaluate(() => seatProbe.fov)) < wide - 20)
    await clearDisplay()
    await snapshot('pilot-instrument')
    await p.mouse.click(...(await meter()))
    await reset()
    await wait(() => !document.querySelector('#sw-landing .da-reading'))
    assert.deepEqual(await heading(), before)
    const [px, py] = await meter()
    await p.mouse.move(px, py)
    await p.mouse.down()
    await p.mouse.move(px - 82, py, { steps: 4 })
    await p.mouse.up()
    await wait((v) => seatProbe.offset > 0.15 && Math.abs(seatProbe.fov - v) < 1e-6, wide)
    await key('Home')
    await reset()
    await p.mouse.move(735, 387)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(390, 461, { steps: 5 })
    await p.mouse.up({ button: 'right' })
    await p.mouse.wheel(0, -280)
    await wait((v) => seatProbe.fov < v - 5 && seatProbe.offset > 0.6, wide)
    await snapshot('pilot-side')
    assert.deepEqual(await heading(), before)
    await key('Home')
    await wait((v) => seatProbe.offset < 1e-5 && Math.abs(seatProbe.fov - v) < 1e-6, wide)
    await seated()
    await p.mouse.click(...(await meter()))
    await focused()
    await key('b')
    await seated(false)
    await wait(() => document.querySelector('#sw-landing [data-air=lens][aria-pressed=true]'))
    await action('pilot')
    await seated()
    await wait(() => document.querySelector('#sw-landing [data-air=lens][aria-pressed=false]'))
    await reset()
    await key('f')
    await wait(() => messages.self.descent?.phase === 'ground')
    await seated()
    await wait(() => seatProbe.text.includes('PARK'))
    await key('u')
    await wait(() => document.querySelector('#sw-landing.da-hidden'))
    await seated()
    await snapshot('pilot-cabin')
    await key('u')
    // Check the newly widened camera toolbar with the ground vehicles
    // available and after the flight controls have changed to takeoff.
    const sizes = [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [873, 656],
      [844, 390],
      [390, 844],
      [360, 700],
      [320, 568],
    ]
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await seated()
      const covered = await p.evaluate(() => {
        const list = document.querySelectorAll(
          '#sw-landing .da-audio button, #sw-landing .da-keyline button, #sw-landing .da-posts button, #sw-landing .da-touch button',
        )
        const misses = []
        for (const btn of list) {
          if (!btn.offsetWidth) continue
          const r = btn.getBoundingClientRect()
          const box = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
          if (
            r.left < 0 ||
            r.right > innerWidth + 0.5 ||
            r.top < 0 ||
            r.bottom > innerHeight + 0.5 ||
            !btn.contains(box)
          )
            misses.push(btn.dataset.air)
        }
        return misses
      })
      if (width === 390) {
        await p.locator('#sw-landing [data-air=hud]').tap()
        await wait(() => document.querySelector('#sw-landing.da-hidden'))
        const fov = await p.evaluate(() => seatProbe.fov)
        const parked = await heading()
        // A narrow screen starts with a slightly lower line of sight.
        const base = await p.evaluate(() => seatProbe.offset)
        assert(Math.abs(base - 0.09) < 1e-5)
        await p.touchscreen.tap(...(await meter()))
        await focused()
        assert((await p.evaluate(() => seatProbe.fov)) < fov - 5)
        await snapshot('pilot-instrument-portrait')
        for (const [w, h] of [[844, 390], [390, 844]]) {
          await p.setViewportSize({ width: w, height: h })
          await wait((width) => document.querySelector('#sw-landing .da-sky').clientWidth === width, w)
          await seated()
          await focused()
          assert(await p.locator('#sw-landing.da-hidden').count())
          await key('u')
          await clearDisplay()
          await snapshot('pilot-read-' + w)
          await key('u')
          await wait(() => document.querySelector('#sw-landing.da-hidden'))
        }
        await p.touchscreen.tap(...(await meter()))
        await wait((v) => Math.abs(seatProbe.offset - v) < 1e-5, base)
        assert.deepEqual(await heading(), parked)
        const input = await p.context().newCDPSession(p)
        const gesture = (type, points) =>
          input.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
          })
        try {
          const [x, y] = await meter()
          await gesture('touchStart', [
            [x, y],
            [x + 104, y],
          ])
          await gesture('touchMove', [
            [x - 122, y],
            [x + 104, y],
          ])
          await gesture('touchEnd', [])
          await wait((v) => seatProbe.fov < v - 15, fov)
          assert(Math.abs((await p.evaluate(() => seatProbe.offset)) - base) < 1e-5)
          assert.deepEqual(await heading(), parked)
          assert(await p.locator('#sw-landing.da-hidden').count())
          await key('Home')
          await wait((v) => Math.abs(seatProbe.fov - v) < 1e-6, fov)
        } finally {
          await input.detach()
        }
        await p.touchscreen.tap(185, 342)
        await wait(() => !document.querySelector('#sw-landing.da-hidden'))
        await seated()
      }
      await snapshot('pilot-ground-' + width)
      assert.deepEqual(covered, [], width + ' × ' + height)
    }
    await p.setViewportSize({ width: 1440, height: 900 })
    await key('z')
    await seated(false)
    await key('Numpad0')
    await seated()
    await key('F1')
    const light = p.locator('#sw-landing select[data-land-light]')
    const status = (mode) =>
      wait((m) => document.querySelector('#sw-landing [data-light-status]')?.dataset.mode === m, mode)
    if (process.argv.includes('--require-device')) {
      await light.selectOption('high')
      await status('high')
      await seated()
    }
    await light.selectOption('compat')
    await status('compat')
    await key('Escape')
    await seated()
    await key('f')
    await wait(() => messages.self.descent?.phase === 'air')
    await seated()
    // A climb directly over A-01 puts the first survey marker behind
    // the attitude indicator. Check both its canvas ink and its hit box.
    await p.evaluate(() => {
      const sky = document.querySelector('#sw-landing .da-scope').getContext('2d')
      const write = sky.fillText.bind(sky)
      const clear = sky.clearRect.bind(sky)
      seatProbe.marks = []
      sky.clearRect = (...args) => {
        seatProbe.marks = []
        return clear(...args)
      }
      sky.fillText = (label, ...args) => {
        if (String(label).endsWith(' · 01')) seatProbe.marks.push(sky.getTransform().f / devicePixelRatio)
        return write(label, ...args)
      }
    })
    await wait(() => seatProbe.marks.length === 1)
    const clearSky = await heading()
    await p.keyboard.down('i')
    try {
      await wait(() => messages.self.descent.skids > 193)
    } finally {
      await p.keyboard.up('i')
    }
    await wait(() => Math.abs(messages.self.descent.vs) < 0.25)
    await seated()
    assert.deepEqual(await p.evaluate(() => seatProbe.marks), [])
    await key('0')
    await seated(false)
    await wait(() => seatProbe.marks.length === 1)
    await key('0')
    await seated()
    await wait(() => !seatProbe.marks.length)
    await snapshot('pilot-guard')
    await p.evaluate(checkWarnings)
    await p.mouse.click(...(await meter()))
    await focused()
    assert.deepEqual(await heading(), clearSky)
    assert.deepEqual(await p.evaluate(() => seatProbe.marks), [])
    await key('Home')
    await reset()
    await p.keyboard.down('w')
    await p.keyboard.down('d')
    try {
      await wait(() => seatProbe.bank > 0.05 && messages.self.descent?.groundSpeed > 18, null, 8000)
      await snapshot('pilot-turn')
    } finally {
      await p.keyboard.up('w')
      await p.keyboard.up('d')
    }
    await key('x')
    await key('Escape')
    await seated(false)
    await key('0')
    await seated()
    await key('0')
    await seated(false)
    const { draws, bank } = await p.evaluate(() => seatProbe)
    assert(draws > 30 && bank > 0.05)
    assert.deepEqual(errors, [])
    console.log(
      'PASS pilot seat, transfer, cabin instruments, panel zoom, touch, independent look, landing, lighting, return and bank',
      { draws, bank },
    )
  },
  { touch: true, school: true, states: [{ Orbit: way, X: 0, Z: 1 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Test a separate HUD with an artificial ridge across the flight path.
// Keep a held control in place, then surface the live warning when released.
async function checkWarnings() {
  const { landingHUD, controls } = await import('./landinghud.js')
  const plan = messages.descentChart
  const box = document.createElement('div')
  box.className = 'da-instruments'
  box.innerHTML = controls(plan)
  document.querySelector('#sw-landing').append(box)
  const hud = landingHUD(box, plan)
  try {
    const state = { ...messages.self.descent, phase: 'air', height: 800, speed: 45, groundSpeed: 45 }
    let ridge = 820
    const view = {
      c: { R: plan.chart.radius, chart: plan.chart, solid: true, level: () => ridge },
      readingPanel: () => true,
      project: () => null,
      soundings: () => null,
    }
    const stick = box.querySelector('[data-stick="6"]')
    const impact = box.querySelector('[data-read=impact]')
    const margin = box.querySelector('[data-read=margin]')
    hud.update(state)
    stick.classList.add('da-held')
    hud.draw(state, view, 1, false)
    if (box.classList.contains('da-reading') || impact.textContent) throw Error('moved held control')
    stick.classList.remove('da-held')
    hud.draw(state, view, 2, false)
    if (!box.classList.contains('da-reading')) throw Error('missed release')
    if (!impact.offsetHeight || !impact.textContent || impact.textContent !== margin.textContent)
      throw Error('missing terrain warning')
    ridge = 100
    hud.draw(state, view, 3, false)
    if (impact.textContent || impact.offsetHeight) throw Error('stale terrain warning')
  } finally {
    hud.dispose()
    box.remove()
  }
}
