import { entryPair } from './fieldseat.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const which = ['u0000000000012811', 'u0000000000012812']
const other = which[1]
const contact = (id) => '#rows [data-select="' + id + '"]'
const toggle = '#sight-follow'
const deg = 180 / Math.PI
function between(a, b) {
  const cosine = a.axis.reduce((s, v, i) => s + v * b.axis[i], 0)
  return deg * Math.acos(Math.min(1, Math.max(-1, cosine)))
}
// Probe only the test server response. Observe the actual lens, including
// camera collision offsets, rather than approximating it from pointer data.
async function prepare(p) {
  if (flat) return
  await p.addInitScript(() => {
    window.lensTrace = []
  })
  await p.route('**/orbit.js', async (r) => {
    const file = await r.fetch(),
      body = await file.text()
    const tag = '    drawLightRun(s, cam, center, length, w, h, t, reduced.matches)'
    assert(body.includes(tag))
    const code = `
    if (s.me) window.lensTrace.push({
      axis:cam.getWorldDirection(new T.Vector3()).toArray(), t, dt,
      zoom:range, action:m.action, speed:m.speed, pos:center.toArray(), manual, throttle,
      look:canvas.dataset.sightSubject, selected:s.selected, id:m.id, pivot:pivot.distanceTo(center)
    })
    `
    await r.fulfill({ response: file, body: body.replace(tag, code + tag) })
  })
}
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const { p, click, wait, snapshot } = await pilot(small ? 390 : 1536, small ? 844 : 900, 0)
    const trace = () => p.evaluate(() => lensTrace)
    const tracking = (id) =>
      wait((id) => (document.querySelector('#world').dataset.sightSubject || '') === id, id)
    const active = async (on) =>
      assert.equal(await p.locator(toggle).getAttribute('aria-pressed'), String(on))
    if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    await wait(() => messages.self && messages.scene)
    await click(contact('o14-a3'))
    if (flat) {
      assert(!(await p.locator(toggle).isVisible()))
      await p.keyboard.press('Shift+c')
      await p.waitForTimeout(300)
      await active(false)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      return
    }
    await wait(() => lensTrace.length >= 12)
    if (!small) {
      await click('#commands [data-act=mine]')
      await wait(() => lensTrace.some((q) => q.action === 'mine') && messages.self.speed > 300)
      await p.keyboard.press('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
      await p.waitForTimeout(850)
      const rows = await trace(),
        k = rows.findIndex((q) => q.action === 'mine'),
        prev = rows[k - 1]
      const stop = rows.findIndex((q, i) => i > k && q.action === 'idle')
      assert(k > 0 && stop > k)
      const first = rows[k]
      assert(between(first, prev) <= 0.5 * 3.6 * deg * first.dt ** 2 + 0.01)
      const rate = rows.slice(k, stop).map((q, i) => between(q, rows[k + i - 1]) / q.dt)
      assert(Math.max(...rate) < 61)
      assert(first.speed >= 0 && first.speed < 32 && first.throttle < 0.12)
      const coast = rows.slice(stop)
      assert(coast.length > 2 && coast.at(-1).speed < coast[0].speed)
      assert(between(coast.at(-1), coast[0]) < 2.8)
      assert(coast.at(-1).throttle < 0.015)
      console.log('automatic head', {
        firstYaw: between(first, prev),
        peak: Math.max(...rate),
        coast: between(coast.at(-1), coast[0]),
      })
      await click('#locks [data-unlock="o14-a3"]')
      await wait(() => !document.querySelector('#locks [data-contact]'))
      await p.mouse.move(420, 372)
      await p.mouse.down()
      await p.mouse.move(792, 458, { steps: 15 })
      await p.mouse.up()
      await p.mouse.wheel(0, 374)
      await p.waitForTimeout(1540)
      const held = (await trace()).at(-1)
      assert(held.manual && held.zoom > 0.6)
      for (const op of ['orbit', 'approach', 'mine']) {
        await click('#commands [data-act=' + op + ']')
        await wait((op) => messages.self.action === op && lensTrace.at(-1).action === op, op)
        await p.waitForTimeout(370)
        const now = (await trace()).at(-1)
        assert(now.manual && between(now, held) < 0.6)
        assert(Math.abs(now.zoom - held.zoom) < 0.008)
      }
      await snapshot('hand')
      await p.keyboard.press('Space')
      await wait(() => messages.self.action === 'idle')
      await click('#locks [data-unlock="o14-a3"]')
      await wait(() => !document.querySelector('#locks [data-contact]'))
      await p.keyboard.press('r')
      await wait(() => !lensTrace.at(-1).manual)
    }
    await click(contact(other))
    if (small) await p.locator(toggle).tap()
    else await p.keyboard.press('Shift+c')
    await tracking(other)
    await active(true)
    assert.equal(await p.locator('#locks [data-contact]').count(), 0)
    await p.waitForTimeout(520)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await click(contact('o14-a3'))
    await tracking('o14-a3')
    await p.waitForTimeout(220)
    await click(contact(other))
    await tracking(other)
    await p.waitForTimeout(3400)
    const ship = (await trace()).at(-1)
    assert(ship.pivot < 0.0002)
    assert(!ship.manual)
    await snapshot('twin')
    // A held sensor channel does not own the target of the camera.
    await click('#commands [data-act=lock]')
    await wait((id) => document.querySelector('#locks [data-acquiring="' + id + '"]'), other)
    await click(contact('o14-a3'))
    await tracking('o14-a3')
    await wait((id) => document.querySelector('#locks [data-locked="' + id + '"]'), other)
    assert.equal(await p.locator('#locks [data-contact]').count(), 1)
    await snapshot('separate')
    await click('#locks [data-select="' + other + '"]')
    await tracking(other)
    if (small) await p.locator(toggle).tap()
    else {
      await p.mouse.move(385, 367)
      await p.mouse.down()
      await p.mouse.move(489, 315, { steps: 6 })
      await p.mouse.up()
    }
    await tracking('')
    await active(false)
    await p.locator(contact(other)).click({ button: 'right' })
    await click('[data-context=followSight]')
    await tracking(other)
    await p.keyboard.press('t')
    await tracking('')
    assert(!(await p.locator(toggle).isVisible()))
    await p.keyboard.press('t')
    await click(toggle)
    await tracking(other)
    peer.close()
    await wait((id) => !messages.scene.entities.some((v) => v.id === id), other, 17000)
    await tracking('')
    await active(false)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.keyboard.press('r')
    await click(contact('o14-a3'))
    await p.waitForTimeout(1250)
    await p.keyboard.press('F2')
    await wait(() => lensTrace.at(-1).action === 'mine' && lensTrace.at(-1).speed > 520)
    const reduced = (await trace()).slice(-90).filter((q) => q.action === 'mine')
    const firstMoving = reduced.findIndex((q) => q.speed > 0)
    assert(firstMoving >= 0)
    assert(between(reduced[firstMoving], reduced.at(-1)) < 0.25)
    await p.keyboard.press('Space')
    console.log(
      'PASS optical tracking, release, selection, stopped drive and independent lock',
      small,
      errors,
    )
  },
  { states: entryPair(), pilotIds: which, gpu: !flat, prepare, touch: small },
)
