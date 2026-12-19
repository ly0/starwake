import { strict as assert } from 'node:assert'
import { components, encounter, rate } from '../web/relative.js'
import { game } from './harness.mjs'
let seed = 26371
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5
for (let i = 0; i < 16384; i++) {
  const x = rand() * 110,
    y = rand() * 122,
    z = rand() * 42,
    u = 1000 * rand(),
    v = 1000 * rand(),
    w = 1000 * rand()
  const r = components(x, y, z, u, v, w)
  const b = components(-x, -y, -z, -u, -v, -w)
  assert.deepEqual(r, b)
  assert(Math.abs(Math.hypot(r.radial, r.cross) - r.speed) < 1e-9)
  assert(Math.abs(r.angular * Math.hypot(x, y, z) * 1000 - r.cross) < 1e-9)
}
assert.equal(rate(components(0, 0, 1, 0, 0, -510), 'radial'), '-510')
assert.equal(rate(components(0, 0, 1, 0, 0, 510), 'radial'), '+510')
assert.equal(rate(components(0, 0, 0, 22, 44, 65), 'angular'), '—')
for (const dt of [200, 400, 1000]) {
  const zero = { x: 0, y: 0 }
  const t = dt * 0.000162
  const r = encounter({ x: 5 * Math.cos(t), y: 0, z: 5 * Math.sin(t) }, zero, { x: 5, y: 0 }, zero, dt)
  assert(Math.abs(r.radial) < 1e-10)
  assert(Math.abs(r.angular - 0.162) < 0.0004)
}
console.log('PASS 16384 velocity decompositions, symmetry and midpoint circular tracks')
const touch = process.argv.includes('--small')
const tag = touch ? 'rates-touch' : 'rates'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(touch ? [390, 844] : [1620, 992]), 0)
    const menu = '#rate-menu',
      button = '#rate-select',
      orbit = '#rows [data-select="port"]'
    const pressed = (q) => p.locator(q).getAttribute('aria-pressed')
    const choice = (k) => menu + ' [data-rate="' + k + '"]'
    const field = async (k) => {
      await click(button)
      if (k === 'radial') {
        assert.equal(await pressed(choice('speed')), 'true')
        await snapshot(tag + '-choose')
      }
      await click(choice(k))
      assert.equal(await p.locator(menu).isVisible(), false)
    }
    const unroll = async () => {
      if (touch && !(await p.locator(orbit).isVisible()))
        await p.locator('[data-act="collapseList"]').first().tap()
    }
    await wait(() => document.querySelector('#rows [data-select="port"]'))
    await unroll()
    await click(orbit)
    await field('radial')
    await p.keyboard.press('q')
    const measure = () =>
      p.evaluate(() => {
        const box = document.querySelector('#rows [data-select="port"] .velocity')
        const choice = document.querySelector('#rate-select')
        return {
          action: messages.self.action,
          heading: choice.textContent,
          measure: box.textContent,
          remote: document.querySelector('#rows [data-hop] .velocity')?.textContent,
          width: box.scrollWidth - box.clientWidth,
          headingOverflow: choice.scrollWidth - choice.clientWidth,
        }
      })
    await wait(() => messages.self.speed > 740)
    const vr = await measure()
    console.log(tag, vr)
    assert.equal(vr.heading, '径向/用时')
    assert(+vr.measure < -705)
    assert.match(vr.remote, / s$/)
    assert(vr.width <= 1 && vr.headingOverflow <= 2)
    await field('cross')
    assert(Math.abs(+(await measure()).measure) < 2)
    await click('[data-filter="asteroid"]')
    assert.equal(await p.locator(button).innerText(), '储量/用时')
    assert(await p.locator(button).isDisabled())
    await click('[data-filter="all"]')
    await click(orbit)
    await p.keyboard.press('w')
    await wait(() => messages.self.action === 'orbit')
    await click(button)
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Enter')
    assert.equal((await measure()).heading, '角速/用时')
    if (touch) await click('[data-act="collapseList"]')
    await click('#drive-tab')
    await p.locator('#drive-console #bearing button').waitFor()
    await wait(
      () =>
        Math.abs(+document.querySelector('[data-helm=radial]').textContent) < 6 &&
        Math.abs(+document.querySelector('[data-helm=cross]').textContent) > 1300,
      null,
      28000,
    )
    const read = async () =>
      p.evaluate(() => {
        const m = messages.self
        const value = (k) => +document.querySelector('[data-helm=' + k + ']').textContent
        const range = document.querySelector('#drive-console #bearing button').getBoundingClientRect()
        const panel = document.querySelector('#drive-console').getBoundingClientRect()
        return {
          v: m.speed,
          p: m.helm?.percent,
          radial: value('radial'),
          cross: value('cross'),
          angular: value('angular'),
          over: range.bottom - panel.bottom,
        }
      })
    const full = await read()
    assert(Math.abs(full.v - full.cross) <= 2)
    assert(Math.abs(full.cross / 5000 - full.angular) < 0.003)
    assert(full.over <= 0)
    console.log(tag, 'orbit', full)
    await snapshot(tag + '-orbit')
    await click('[data-thrust="25"]')
    await wait(
      () =>
        messages.self.helm?.percent === 25 &&
        messages.self.speed < 430 &&
        Math.abs(+document.querySelector('[data-helm=radial]').textContent) < 4,
      null,
      25000,
    )
    const quarter = await read()
    assert(Math.abs(quarter.cross - 427) < 5)
    assert(Math.abs(quarter.angular - 0.085) < 0.002)
    console.log(tag, '25%', quarter)
    await snapshot(tag + '-trim')
    await click('#drive-console #bearing button')
    await p.locator('#orbitRange').waitFor()
    const metric = (k) => p.locator('.circle-bench [data-cv="' + k + '"]').innerText()
    assert.equal(await metric('speed'), '427')
    assert.equal(await metric('angular'), '0.085')
    await snapshot(tag + '-bench')
    await click('[data-try="1"]')
    assert.equal(await p.locator('#orbitRange').inputValue(), '1')
    assert(+(await metric('speed')) < 400)
    assert(+(await metric('angular')) > 0.3)
    await p.locator('#cv-rehearse').focus()
    await p.keyboard.press('End')
    assert.equal(await p.locator('#orbitRange').inputValue(), '24')
    assert(+(await metric('speed')) >= 431)
    await p.locator('#orbitRange').fill('0')
    await p.locator('.circle-bench.cv-invalid').waitFor()
    await click('[data-cv="here"]')
    assert.equal(await p.locator('#orbitRange').inputValue(), '5')
    await p.locator('#orbitRange').fill('2')
    await p.waitForTimeout(1240)
    assert.equal(await p.locator('#cv-rehearse').inputValue(), '2')
    assert.equal(await p.evaluate(() => messages.self.orbitKm), 5)
    const issues = await p
      .locator('.circle-bench')
      .evaluate((b) =>
        [b, ...b.querySelectorAll('button,.circle-values span,.cv-rule,footer')]
          .filter(
            (e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1,
          )
          .map((el) => el.textContent),
      )
    assert.deepEqual(issues, [])
    await snapshot(tag + '-two')
    await p.keyboard.press('Escape')
    await wait(() => messages.self.helm?.percent === 25)
    await p.keyboard.press('Alt+a')
    assert(await p.locator('#bearing button').isVisible())
    await unroll()
    const saved = await measure()
    assert(Math.abs(+saved.measure - 0.085) < 0.003)
    await click(button)
    await p.keyboard.press('Escape')
    assert(!(await p.locator(menu).isVisible()))
    await p.reload()
    await wait(() => messages.self && document.querySelector('#rate-select')?.textContent === '角速/用时')
    assert.deepEqual(errors, [])
    console.log(
      'PASS projected rates, reservation, ore and fold columns, range control and persistence',
      tag,
    )
  },
  { touch, states: [{}], gpu: !touch },
)
