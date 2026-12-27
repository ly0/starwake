import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 10)

async function checkDisplays(p, radarVisible) {
  const readings = await p.evaluate(() => {
    const d = Math.min(2, devicePixelRatio)
    return ['.da-scope', '.da-bearing canvas', '.da-profile canvas', '.da-plot canvas'].map((key) => {
      const el = document.querySelector('#sw-landing ' + key)
      if (!el.clientWidth || !el.clientHeight) return 'hidden'
      return el.width === Math.floor(el.clientWidth * d) && el.height === Math.floor(el.clientHeight * d)
    })
  })
  assert.deepEqual(readings, [true, true, true, radarVisible ? true : 'hidden'])
}

await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1440, 864, 0, 1.25)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const marker = await p.evaluate(async () => {
      const { label } = await import('./flightcards.js')
      const name = label(messages.descentChart, 8)
      // Discover the actual point painted by Chrome without importing the
      // picking implementation. The detector never sends a flight command.
      const paint = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (text === name && this.canvas.classList.contains('da-scope')) {
          const m = this.getTransform(),
            r = this.canvas.getBoundingClientRect()
          window.sampleMark = [
            r.left + (m.e * r.width) / this.canvas.width,
            r.top + (m.f * r.height) / this.canvas.height,
          ]
        }
        return paint.call(this, text, ...args)
      }
      return name
    })
    await click('#sw-landing [data-air=launch]')
    await wait(() => messages.self.descent?.phase === 'entry', null, 28000)
    await wait(() => messages.self.descent?.phase === 'air' && !messages.self.descent.risk, null, 28000)
    await wait(() => document.querySelectorAll('.da-checks [data-pass=true]').length === 5)
    const read = (k) => p.locator('.da-instruments [data-read="' + k + '"]').textContent()
    assert.equal(await read('margin'), '条件满足')
    await p.waitForTimeout(1500)
    await snapshot('hover')
    // Looking towards the nearest observed sample should reveal a marker.
    const [dx, dy] = await p.evaluate(async () => {
      const { headingDelta, rangeBearing } = await import('./crust.js')
      const { chart } = messages.descentChart,
        s = messages.self.descent,
        sample = chart.samples[0]
      const { az, range } = rangeBearing(s.at, sample.at, chart.radius)
      return [
        (-headingDelta(az, s.yaw) * innerHeight) / 3.2,
        ((Math.atan2(s.height - sample.h - 21, range) - 1.229) * innerHeight) / 3.2,
      ]
    })
    await p.mouse.move(720 - dx / 2, 432 - dy / 2)
    await p.mouse.down()
    await p.mouse.move(720 + dx / 2, 432 + dy / 2, { steps: 15 })
    await p.mouse.up()
    await wait(() => window.sampleMark)
    const pointer = async () => {
      const [x, y] = await p.evaluate(() => window.sampleMark)
      await p.mouse.move(x, y)
      await wait(() => document.querySelector('.da-sky.da-pointing'))
      return [x, y]
    }
    const [x, y] = await pointer()
    await p.mouse.down()
    await p.mouse.move(x + 27, y - 2, { steps: 5 })
    await p.mouse.up()
    await p.waitForTimeout(450)
    assert.equal(await p.evaluate(() => messages.self.descent.target), 0)
    await p.keyboard.press('u')
    await wait(() => document.querySelector('#sw-landing.da-hidden'))
    await p.mouse.click(x, y)
    await p.waitForTimeout(420)
    assert.equal(await p.evaluate(() => messages.self.descent.target), 0)
    await p.keyboard.press('u')
    await p.waitForTimeout(240)
    await p.mouse.click(...(await pointer()))
    await wait(() => messages.self.descent.target === 8)
    await wait(() => document.querySelector('.da-vector:not([hidden])'))
    assert.equal(await read('label'), marker)
    assert.equal(await p.evaluate(() => !!messages.self.descent.auto), false)
    assert.match(await read('turn'), /左转|右转|已对准/)
    assert.equal(await read('closing'), '静止')
    await snapshot('pick')
    await click('#sw-landing .da-audio [data-air=reset]')
    // Reapply thrust while the server still carries the acknowledgement.
    // The status line and dial must agree in the same displayed frame.
    await p.keyboard.press('x')
    await wait(
      () =>
        document.querySelector('.da-instruments [data-read=message]').textContent === '悬停制动 · 油门归零',
    )
    assert.equal(await read('throttle'), '0%')
    await p.evaluate(() => {
      const text = document.querySelector('.da-instruments [data-read=speed]').firstChild
      const initial = text.data
      window.speedChangedInPlace = () => text.isConnected && text.data !== initial
    })
    await p.keyboard.down('w')
    try {
      await wait(
        () => parseInt(document.querySelector('.da-instruments [data-read=throttle]').textContent) > 0,
      )
      assert.equal(await p.evaluate(() => messages.self.descent.message), '悬停制动 · 油门归零')
      assert.equal(await read('message'), '')
      await wait(
        () =>
          document.querySelector('.da-profile[data-mode=track]') &&
          document.querySelector('[data-read=ahead]').textContent.includes('航迹预判'),
      )
    } finally {
      await p.keyboard.up('w')
    }
    await wait(() => /接近|远离|横向/.test(document.querySelector('[data-read=closing]').textContent))
    assert.ok(await p.evaluate(() => window.speedChangedInPlace()))
    assert.match(await read('margin'), /余量|当前| s/)
    await p.waitForTimeout(700)
    await checkDisplays(p, true)
    // Count synchronous layout reads during steady flight, after the
    // pointer test, when all four instruments have begun painting.
    const reads = await p.evaluate(async () => {
      const panels = [...document.querySelectorAll('#sw-landing .da-instruments canvas')]
      const keys = ['clientWidth', 'clientHeight']
      let count = 0
      for (const key of keys) {
        const { get } = Object.getOwnPropertyDescriptor(Element.prototype, key)
        for (const el of panels)
          Object.defineProperty(el, key, {
            configurable: true,
            get() {
              count++
              return get.call(this)
            },
          })
      }
      try {
        for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
        return [panels.length, count]
      } finally {
        for (const el of panels) for (const key of keys) delete el[key]
      }
    })
    assert.deepEqual(reads, [4, 0])
    await snapshot('track')
    for (const [width, height] of [
      [1260, 720],
      [963, 600],
      [390, 844],
      [1440, 864],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(360)
      await checkDisplays(p, width > 1010)
      const metrics = await p.evaluate(() => {
        const rect = (k) => document.querySelector(k).getBoundingClientRect()
        const r = rect('.da-profile canvas')
        const a = rect('.da-tele'),
          b = rect('.da-ranging')
        return {
          visible: r.width > 110 && r.height > 23,
          fit: a.left > 0 && b.right < innerWidth && a.right < b.left,
          overrun: ['.da-vector', '.da-profile>div:first-child'].filter((k) => {
            const q = document.querySelector(k)
            return q.scrollWidth > q.clientWidth + 1
          }),
        }
      })
      await snapshot('width-' + width)
      assert.deepEqual(metrics, { visible: true, fit: true, overrun: [] })
    }
    await p.keyboard.press('x')
    await wait(
      () =>
        document.querySelector('.da-instruments [data-read=message]').textContent === '悬停制动 · 油门归零',
    )
    assert.equal(await read('throttle'), '0%')
    await wait(() => document.querySelector('.da-profile[data-mode=hold]'), null, 12500)
    assert.equal(await p.isVisible('.da-profile canvas'), false)
    await p.setViewportSize({ width: 1440, height: 864 })
    await p.keyboard.press('l')
    await wait(() => document.querySelector('.da-waylist [data-fix="0"]'))
    await click('.da-waylist [data-fix="0"]')
    await wait(() => messages.self.descent.target === 0)
    await p.keyboard.press('l')
    await p.keyboard.press('r')
    await wait(() => messages.self.descent.auto)
    await wait(() => document.querySelector('.da-vector[hidden]'))
    await wait(
      () => messages.self.descent.distance < 20 && !messages.self.descent.auto && !messages.self.descent.risk,
      null,
      32000,
    )
    await p.keyboard.press('f')
    await wait(() => messages.self.descent.phase === 'ground', null, 12000)
    assert.equal(await p.isVisible('.da-profile'), false)
    console.log(
      'PASS Chrome hover checks, drag/click, hidden instruments, course preview, responsive readout and guided return',
    )
  },
  { school: true, states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
