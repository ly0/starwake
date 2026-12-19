// Real flight and a real activation through the normal system console.
// The browser does not set any pilot, controller or clock state here.
import assert from 'node:assert/strict'
import { scene, show, mount } from './systempilot.mjs'
import { coastFor } from '../web/coast.js'
import { glide, rangeLabel, tonnes } from '../web/propulsion.js'
import { speedMetres } from '../web/vectorhelm.js'

const reading = async (a) =>
  a.read(() => {
    const { self: m, scene, brief } = messages
    const ship = scene.entities.find((e) => e.id === m.id)
    const ui = Object.fromEntries(
      [...document.querySelectorAll('[data-helm]')].map((el) => [el.dataset.helm, el.textContent]),
    )
    const keys = [
      ...document.querySelectorAll(
        '#drive-console [data-thrust],#drive-console [data-aim],#drive-slider,.speed',
      ),
    ]
    const bounds = document.querySelector('#drive-console')
    return {
      frame: scene.frame,
      origin: { x: ship.x, y: ship.y, z: ship.z || 0 },
      m,
      d: brief.stats.drive,
      ui,
      locked: keys.filter((el) => el.disabled).length,
      controls: keys.length,
      width: bounds.scrollWidth - bounds.clientWidth,
      rects: [
        '#drive-tab',
        '#motion',
        '#speed-unit',
        '#modules .fc-line:last-of-type .fc-rack',
        '.vitals .stats',
      ].map((k) => {
        const r = document.querySelector(k)?.getBoundingClientRect()
        return r ? [r.x, r.y, r.right, r.bottom].map(Math.round) : []
      }),
      ring: document.querySelector('.speed').title,
      state: document.getElementById('motion').textContent,
      forecast: document.querySelector('#drive-console [data-forecast]').hidden,
    }
  })
await scene('lance', async (a) => {
  await a.p.keyboard.press('Alt+a')
  await a.click('[data-thrust="100"]')
  await a.wait(() => messages.self.action === 'cruise' && messages.self.speed >= 9, undefined, 25000)
  const before = await reading(a)
  await a.p.keyboard.press('Alt+a')
  await show(a)
  await mount(a, 1)
  await a.cmd('fire').filter({ hasText: '启动一轮' }).first().click()
  await a.wait(() => document.querySelector('#dialog [data-do=yes]'))
  const cycleText = () => a.p.locator('#checkBody.ss-inertial').innerText()
  const original = await cycleText()
  await a.p.waitForTimeout(1450)
  const prompt = await cycleText()
  assert.notEqual(original, prompt, 'stale coast while acceleration continues')
  await a.snapshot('before-siege')
  const mass = tonnes(before.d.mass * 10)
  assert(
    prompt.includes(mass) && prompt.includes('预计滑行') && prompt.includes('300 秒'),
    prompt.slice(-500),
  )
  await a.click('#dialog [data-do=yes]')
  await a.wait(() => messages.self.helm?.ballast?.id === 7619)
  await a.close()
  await a.p.keyboard.press('Alt+a')
  await a.wait(
    () =>
      !document.getElementById('drive-console').hidden && document.getElementById('drive-slider').disabled,
  )
  const first = await reading(a)
  assert(speedMetres(first.m) > speedMetres(before.m) * 0.98)
  const prediction = coastFor(first.d, first.origin, first.m)
  console.log('prediction', first.frame, JSON.stringify(prediction))
  for (const [i, width] of [
    1616, 1441, 1440, 1360, 1280, 1161, 1160, 1024, 902, 900, 899, 680, 601, 600, 430, 393, 360, 320,
  ].entries()) {
    await a.p.setViewportSize({ width, height: width < 700 ? 852 : width <= 1024 ? 768 : 938 })
    await a.p.waitForTimeout(i ? 480 : 2750)
    const x = await reading(a)
    const { frame, m, d, origin, ui } = x
    const b = m.helm.ballast
    const run = m.systems.runs.find((r) => r.id === 7619)
    const speed = speedMetres(m)
    assert.equal(b.mass, d.mass * 10)
    assert.equal(b.ticks, run.left - 1)
    assert.equal(m.action, 'idle')
    assert.equal(x.controls, x.locked)
    assert(x.controls >= 9 && x.forecast)
    assert.equal(m.boostTicks || 0, 0)
    assert.equal(d.mass, before.d.mass)
    assert.match(x.state, /^会战 /)
    const drift = coastFor(d, origin, m)
    const cold = glide(d, speed)
    assert(drift.metres > 1.5 * cold.metres)
    const tau = b.mass * b.inertia * 1e-6
    const expected = speedMetres(first.m) * Math.exp(-(frame - first.frame) / 5 / tau)
    assert(Math.abs(speed - expected) < 0.003, JSON.stringify({ speed, expected }))
    assert(!m.helm.strike && !drift.boundary)
    assert.equal(ui.distance, rangeLabel(drift.metres))
    assert.equal(ui.time, drift.time.toFixed(1) + ' s')
    assert.equal(ui.limit, '质量 ×10')
    assert(ui.setting.includes(mass) && x.ring.includes(mass))
    assert(ui.advice.includes('本轮结束后停机') && ui.mode.includes('推进锁定'))
    assert(x.width <= 2, 'horizontal overflow ' + x.width)
    if ([1616, 1024, 900, 680, 393, 320].includes(width)) await a.snapshot('inertia-' + width)
    const [tab, ...avoid] = x.rects
    const overlaps = ([a, b, c, d], [e, f, g, h]) =>
      Math.min(c, g) > Math.max(a, e) && Math.min(d, h) > Math.max(b, f)
    assert(!avoid.some((r) => overlaps(tab, r)), width + ' ' + JSON.stringify(x.rects))
    assert(!overlaps(avoid[0], avoid[1]), 'countdown and speed units ' + width)
    assert.equal(+ui.speed, +speed.toFixed(2))
    console.log(
      'coasting',
      width,
      frame,
      speed.toFixed(3),
      'm/s',
      ui.distance,
      'vs',
      rangeLabel(cold.metres),
      ui.time,
      mass,
    )
  }
  if (!process.argv.includes('--coast')) return
  await a.p.setViewportSize({ width: 1520, height: 936 })
  // Keep the own-ship channel untouched until its observed rest frame.
  await a.wait(() => messages.self.helm?.ballast?.ticks <= 24, undefined, 330000)
  await a.snapshot('last-burn')
  const last = await reading(a)
  assert(last.m.helm?.ballast && speedMetres(last.m) > 1)
  await a.wait(
    () => !messages.self.helm?.ballast && !document.querySelector('#drive-slider').disabled,
    undefined,
    12000,
  )
  const release = await reading(a)
  assert(release.m.speed > 0)
  assert(release.frame - first.frame >= first.m.helm.ballast.ticks + 1)
  assert(!release.state.includes('会战'))
  assert(!release.ui.setting.includes('运行质量'))
  assert(release.locked <= 1)
  assert.deepEqual(first.d, release.d)
  console.log(
    'release',
    last.frame,
    release.frame,
    speedMetres(release.m),
    release.state,
    release.ui.distance,
  )
  await a.snapshot('free-coast')
  await a.wait(() => messages.self.speed === 0, null, 230000)
  const still = await reading(a)
  const error = Math.hypot(...['x', 'y', 'z'].map((k) => prediction.end[k] - still.origin[k])) * 1000
  const delta = (still.frame - first.frame) / 5 - prediction.time
  console.log(
    'rest',
    still.frame,
    JSON.stringify({ errorMetres: error, errorSeconds: delta, at: still.origin }),
  )
  // Public speed is rounded to 1 m/s, private components to 1 mm/s.
  // A long coast amplifies 0.5 mm/s per axis into decimetres.
  assert(error < 0.4)
  assert(Math.abs(delta) < 0.201)
  assert.equal(still.m.action, 'idle')
  assert.equal(still.ui.distance, '0 m')
  await a.snapshot('stopped')
  await a.click('[data-thrust="100"]')
  await a.wait(() => messages.self.action === 'cruise' && messages.self.speed > 0)
})
