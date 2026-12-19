// Use only normal controls. Store each visible forecast before comparing
// it with the server frame six seconds later, never a local clock reading.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { markerAngle } from '../web/flightdial.js'
const small = process.argv.includes('--small')
const touch = small
const flat = process.argv.includes('--flat')
const tag = small ? 'touch' : flat ? 'tactical' : 'bridge'
const ranks = Array(14).fill(0)
ranks[12] = 3
ranks[13] = 2
const career = { active: 0, devices: (1 << 19) | (1 << 17), installed: [[17, 19]], ranks }
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(small ? 390 : 1680, small ? 844 : 980, 0)
    const key = (k) => p.keyboard.press(k)
    const shot = (n) => snapshot('response-' + tag + '-' + n)
    const box = p.locator('#drive-console'),
      out = p.locator('[data-helm=forecast]')
    const choose = async (query) => (touch ? p.tap(query) : click(query))
    await choose('#drive-tab')
    await box.waitFor()
    await wait(() => document.querySelector('#drive-console [data-forecast]')?.offsetWidth > 0)
    await p.waitForTimeout(670)
    assert.equal(await out.isHidden(), true)
    const slider = await p.locator('#drive-slider').boundingBox()
    const cdp = touch ? await p.context().newCDPSession(p) : null
    const drag = (type, x) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x ? [{ x, y: slider.y + slider.height / 2 }] : [],
      })
    if (touch) {
      await drag('touchStart', slider.x + 12)
      for (let n = 1; n <= 16; n++) await drag('touchMove', slider.x + 12 + ((slider.width - 13) * n) / 16)
    } else {
      await p.mouse.move(slider.x + 12, slider.y + slider.height / 2)
      await p.mouse.down()
      await p.mouse.move(slider.x + slider.width - 1, slider.y + slider.height / 2, { steps: 14 })
    }
    await wait(() => document.querySelector('#drive-slider').value === '100')
    await out.waitFor()
    await p.waitForTimeout(610)
    const preview = await out.innerText()
    const state = await p.evaluate(() => [
      messages.self.action,
      messages.self.speed,
      messages.brief.stats.drive,
    ])
    assert.equal(state[0], 'idle')
    assert.equal(state[1], 0)
    const d = state[2]
    const result = Math.round(d.cruise * (1 - Math.exp(-6e6 / (d.inertia * d.mass))))
    assert.ok(preview.includes(String(result)), [preview, result])
    if (small) {
      assert.equal(d.cost, 60)
      assert.ok(d.inertia < 1.2)
    }
    console.log('held at rest', tag, state[0], state[1], preview, d)
    await shot('hold')
    if (touch) await drag('touchEnd')
    else await p.mouse.up()
    await wait(() => messages.self.action === 'cruise' && messages.self.target === '100')
    await choose('[data-forecast]')
    await out.waitFor()
    const inspect = async () =>
      p.evaluate(() => {
        const panel = document.querySelector('#drive-console')
        const svg = panel.querySelector('.helm-trace')
        return {
          history: svg.querySelector('.d-past').textContent,
          now: svg.querySelector('.d-current').getAttribute('cx'),
          future: svg.querySelector('.d-forecast').getAttribute('d'),
          paused: svg.querySelector('.d-expiry').getAttribute('d'),
          forecast: panel.querySelector('[data-helm=forecast]').textContent,
          frame: messages.scene.frame,
          changed: panel.querySelector('[data-helm=setting]').textContent,
          speed: messages.self.speed,
          overflow: [panel, ...panel.querySelectorAll('header,.helm-scale,.helm-heading,.helm-foot,button')]
            .filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 1)
            .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
        }
      })
    const check = async (tag) => {
      const q = await inspect()
      assert.deepEqual(q.overflow, [], tag + JSON.stringify(q.overflow))
      assert.equal(q.history, '−6 s')
      assert.equal(q.now, '142')
      assert.equal(q.future.match(/L/g)?.length, 30)
      assert.match(q.forecast, /\+6 s ≈ \d+ m\/s/)
      assert.ok(!q.future.includes('NaN'))
      return q
    }
    // Observe the chart independently of the commands. Websocket and DOM
    // samples must agree about this frame's speed before recording a hint.
    await p.evaluate(() => {
      const list = (window.measurements = [])
      let last = -1
      const sample = () => {
        requestAnimationFrame(sample)
        const m = messages.self,
          f = messages.scene.frame
        if (f === last || Number(document.querySelector('[data-helm=speed]').textContent) !== m.speed) return
        const q = document.querySelector('[data-helm=forecast]')
        const v = q.hidden ? null : q.textContent.match(/≈ (\d+)/)
        if (!v) return
        list.push({ f, v: +v[1], actual: m.speed, hot: m.boostTicks ?? 0 })
        last = f
      }
      sample()
    })
    const verify = async (label, frame) => {
      await wait((f) => measurements.at(-1)?.f >= f + 34, frame, 20000)
      const records = await p.evaluate((f) => measurements.filter((r) => r.f >= f), frame)
      const pairs = records.flatMap((r) => {
        const other = records.find((t) => t.f === r.f + 30)
        return other ? [[r.f, r.v, other.actual, r.hot]] : []
      })
      console.log(label, pairs.length, pairs.at(0))
      assert.ok(pairs.length >= 2, JSON.stringify(records))
      for (const [t, predicted, actual] of pairs)
        assert.ok(Math.abs(predicted - actual) <= 1, [label, t, predicted, actual])
    }
    const first = await check('launch')
    await shot('launch')
    await verify('launch', first.frame + 1)
    if (!small) {
      const ring = await p.locator('.speed').boundingBox()
      const angle = ((markerAngle(25) - 90) * Math.PI) / 180
      await p.mouse.move(
        ring.x + ring.width * (0.5 + (66 * Math.cos(angle)) / 160),
        ring.y + ring.height * (0.5 + (66 * Math.sin(angle)) / 160),
      )
      await p.mouse.down()
      await wait(() => document.querySelector('[data-helm=setting]').textContent.includes('试调'))
      const test = await check('dial')
      assert.equal(await p.evaluate(() => messages.self.target), '100')
      assert.ok(test.changed.includes('450'), test.changed)
      await shot('ring')
      await p.mouse.move(5, 5)
      await p.mouse.up()
      await p.waitForTimeout(410)
      assert.equal(await p.evaluate(() => messages.self.target), '100')
    }
    await choose('[data-aim=reverse]')
    await wait(() => messages.self.helm?.motion?.[0] > 0 && messages.self.helm?.command?.[0] < 0)
    const start = await check('reverse')
    await shot('reverse')
    await verify('reverse', start.frame + 1)
    if (touch) await p.tap('#modules [data-act=boost]')
    else await key('3')
    await wait(() => messages.self.boostTicks > 9 && messages.self.boostTicks < 22)
    const boosted = await check('pulse')
    assert.ok(boosted.paused)
    await shot('pulse')
    await verify('pulse', boosted.frame + 1)
    if (touch) await p.tap('[data-thrust="0"]')
    else await key('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 100)
    const glide = await check('coast')
    await shot('coast')
    await verify('drift', glide.frame + 1)
    await choose('[data-forecast]')
    assert.equal(await out.isHidden(), true)
    assert.equal((await inspect()).now, '282')
    assert.equal((await inspect()).history, '12 s')
    if (small) {
      await p.setViewportSize({ width: 320, height: 666 })
      await choose('[data-forecast]')
      await p.waitForTimeout(300)
      await check('narrow')
      await shot('minimum')
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      'preview while held, server fixes 30 ticks later, reversal, pulse tail, drift and trace',
    )
  },
  {
    states: [{ X: 13, Y: -52, Z: 32, Face: [4000, 350], ...(small ? { Career: career } : {}) }],
    touch,
    gpu: !flat,
  },
)
