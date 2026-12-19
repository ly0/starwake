import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { beamView, volumeBox } from '../web/radiogram.js'
import { radioSites, sampling } from '../web/beam.js'
import { stars } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'

await game(
  async (pilot, errors) => {
    const { p, wait, close, snapshot, dock } = await pilot(1440, 840)
    const box = p.locator('#longwave')
    const chart = box.locator('canvas')
    const btn = (k) => box.locator('[data-wave="' + k + '"]')
    const key = (k) => p.keyboard.press(k)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    // Change two controls synchronously after a request was sent but before
    // the next server tick, without injecting or rewriting a reply.
    await p.evaluate(() => {
      document.querySelector('#overview [data-act=longwave]').click()
      document.querySelector('#longwave [data-distance="24"]').click()
      document.querySelector('#longwave [data-width="3600"]').click()
    })
    await wait(
      () => messages.echoes && !document.querySelector('#longwave').hasAttribute('aria-busy'),
    )
    assert.equal(await box.getAttribute('data-state'), 'preview')
    assert.equal(await box.getAttribute('data-tab'), '1')
    assert.equal(await box.getAttribute('data-angle'), '3600')
    assert.equal(await box.getAttribute('data-range'), String(Math.round(24 * KM_AU)))
    assert.equal(await box.locator('.lw-crew,[data-line-code]').count(), 0)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await btn('fire').click()
    await wait(() => document.querySelector('#longwave').dataset.state === 'live')
    // The response changes the state before the canvas replaces the previous
    // hit map on its next render. Wait for a painted frame before aiming.
    await chart.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const msg = await p.evaluate(() => messages.echoes)
    const b = sampling(msg.eye, msg.axis, msg.rangeKm, msg.angle)
    const sites = radioSites(stars[0], 0, b)
    const rect = await chart.boundingBox()
    const aim = sites.find((q) => q.i === msg.aim)
    const projection = volumeBox(rect.width, rect.height, b, beamView(b), aim)
    // At 24 AU a moving liner can occupy the same pixel as several sites.
    // Use the visible tooltip to find a different fixed contact before
    // clicking, just as a pilot would. Never retry a failed click.
    const tooltip = box.locator('.lw-help')
    const origin = projection.position(aim.d)
    const points = sites.map((g) => projection.position(g.d))
    const gap = (spot) => Math.hypot(spot.x - origin.x, spot.y - origin.y)
    let point
    for (const spot of points.sort((a, b) => gap(b) - gap(a))) {
      if (gap(spot) < 14) continue
      if (spot.x < 8 || spot.x > rect.width - 8 || spot.y < 27 || spot.y > rect.height - 28)
        continue
      const x = Math.round(spot.x + rect.x),
        y = Math.round(spot.y + rect.y)
      await p.mouse.move(x, y)
      if (!(await tooltip.isVisible())) continue
      const title = (await tooltip.innerText()).split('　')[0]
      const target = sites.find((q) => q.title === title)
      if (target && target.i !== msg.aim) {
        point = { x, y }
        break
      }
    }
    assert.ok(point, 'expected a visible fixed contact distinct from the current aim')
    await p.mouse.click(point.x, point.y)
    const contact = +(await box.getAttribute('data-aim'))
    assert.ok(sites.some((q) => q.i === contact))
    assert.notEqual(contact, msg.aim)
    assert.equal(await box.getAttribute('data-state'), 'preview')
    await box.locator('[data-fix]').selectOption('33')
    await box.locator('[data-width="300"]').click()
    await btn('point').click()
    await wait(() => document.querySelector('#longwave').dataset.state === 'live')
    const start = await box.getAttribute('data-frame')
    const transform = () =>
      chart.evaluate((el) => {
        const c = el.getContext('2d'),
          pixels = c.getImageData(0, 0, el.width, el.height).data
        let h = 7
        for (let i = 0; i < pixels.length; i += 28)
          h = (Math.imul(h, 17) + pixels[i] + pixels[i + 1]) >>> 0
        return h
      })
    await p.mouse.move(rect.x + 52, rect.y + 100)
    await p.waitForTimeout(230)
    const before = await transform()
    await p.mouse.down()
    await p.mouse.move(rect.x + 264, rect.y + 199, { steps: 14 })
    await p.mouse.up()
    await p.mouse.wheel(0, -200)
    await p.waitForTimeout(220)
    const after = await transform()
    assert.notEqual(before, after)
    assert.equal(await box.getAttribute('data-aim'), '33')
    assert.equal(await box.getAttribute('data-frame'), start)
    assert.equal(await box.locator('[data-wave=axial]').getAttribute('aria-pressed'), 'false')
    await btn('axial').click()
    await wait(() => document.querySelector('#longwave canvas').dataset.mode === 'axial')
    await btn('reset').click()
    await btn('in').click()
    await btn('out').click()
    await snapshot('wave-control')
    await btn('volume').click()
    await box.locator('[data-width="3600"]').click()
    await btn('cycle').click()
    await wait(() => document.querySelector('#longwave [data-line-code]'), null, 24000)
    await btn('cycle').click()
    const service = box.locator('[data-line-code]').first()
    const code = await service.getAttribute('data-line-code')
    await service.click()
    assert((await box.locator('.lw-card').innerText()).includes(code))
    await p.mouse.move(6, 60)
    await snapshot('wave-public')
    await btn('schedule').click()
    await wait((id) => document.querySelector('.packet-desk')?.dataset.focused === id, code)
    assert.equal(await box.isVisible(), false)
    await close()
    const last = await p.evaluate(() => messages.echoes.frame)
    await p.waitForTimeout(1890)
    assert.equal(await p.evaluate(() => messages.echoes.frame), last)
    await dock()
    await key('Shift+d')
    await p.waitForTimeout(400)
    assert.equal(await box.isVisible(), false)
    assert.equal(await p.evaluate(() => messages.echoes.frame), last)
    assert.deepEqual(errors, [])
    console.log(
      'PASS changed in flight, no synthetic evidence, orientation and zoom independent, public schedule',
      code,
      ', close and dock',
    )
  },
  { gpu: false },
)
