import { coastFrame } from './coastframe.mjs'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateKey } from '../web/galaxy.js'
import { leg, KM_AU } from '../web/astrometry.js'
const flat = process.argv.includes('--flat')
const mobile = process.argv.includes('--phone')
const reduced = process.argv.includes('--reduced')
const tag = mobile ? 'phone' : flat ? 'flat' : reduced ? 'quiet' : 'live'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1680, 970, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const snap = async (name) => {
      const state = await p.evaluate(() => ({
        ...document.querySelector('#radar').dataset,
        fx: document.querySelector('#effects').dataset.view,
        phase: messages.self.phase || 0,
        frame: messages.scene.frame,
        speed: messages.self.speed,
      }))
      console.log(name, state)
      await snapshot('flight-' + tag + '-' + name)
      return state
    }
    const tactical = () => p.evaluate(() => document.body.classList.contains('tactical'))
    const reach = (n) =>
      wait((n) => messages.self.action === 'cross' && (messages.self.phase || 0) >= n, n, 25000)
    const check = (on) =>
      wait((on) => Boolean(document.querySelector('#effects').dataset.view) === on, on, 3000)
    if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await tactical(), flat)
    await wait(() => document.querySelector('#radar').dataset.range)
    await p.waitForTimeout(410)
    const port = await snap('local')
    assert(!port.contact?.includes('gate') && Number(port.range) >= 30)
    const gate = 16
    const row = p.locator('#rows [data-hop="' + gateKey(0, gate) + '"]')
    await row.click({ button: 'right' })
    await click('#context [data-flyto=nearGate]')
    await p.mouse.move(41, 46)
    await wait(() => messages.self.action === 'spool')
    assert.equal(await p.locator('#radar').getAttribute('data-view'), null)
    if (mobile) await p.setViewportSize({ width: 390, height: 844 })
    await wait(() => document.querySelector('#radar').dataset.view)
    const coast = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
    const start = await snap('out')
    assert.equal(start.to, '34')
    assert.equal(start.range, undefined)
    assert.equal(start.contact, undefined)
    assert(await p.isHidden('#ls-panel'))
    assert.equal(await p.locator('#local-scope [data-select]').count(), 0)
    assert(Math.abs(+start.km - leg(0, 0, 34).au * KM_AU) < 0.001)
    if (!flat) {
      await p.keyboard.press('t')
      await check(true)
    }
    if (!reduced && !mobile) {
      await click('#flightLens')
      await wait(() => document.querySelector('#effects').dataset.view === 'course')
      await snap('fixed')
      await click('#flightLens')
    }
    await reach(0.14)
    if (!reduced)
      assert(
        await p.locator('#flightLens').evaluate((el) => {
          const b = el.getBoundingClientRect()
          return (
            b.width >= el.scrollWidth - 1 &&
            b.height >= el.scrollHeight - 1 &&
            document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === el
          )
        }),
      )
    await snap('near')
    await reach(0.3)
    await snap('clear')
    await reach(0.45)
    const mid = await snap('all')
    assert.equal(mid.fx, 'course')
    await reach(0.65)
    if (mobile) await p.setViewportSize({ width: 820, height: 390 })
    await snap('past')
    await reach(0.84)
    if (mobile) await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForTimeout(80)
    const tail = await snap('entry')
    assert.equal(tail.fx, reduced ? 'course' : 'following')
    if (!flat) {
      await p.keyboard.press('t')
      await check(false)
      const b = await snap('in')
      assert(+b.fraction >= +tail.fraction)
      if (!reduced) assert(+b.px > +mid.px)
    }
    await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle')
    await wait(() => !document.querySelector('#radar').dataset.view)
    await check(false)
    assert(await p.locator('#flightLens').isHidden())
    await wait(() => document.querySelector('#radar').dataset.contact?.includes('gate'))
    await p.waitForTimeout(168)
    const landing = await snap('arrival')
    const glide = coast(landing.frame)
    assert.equal(landing.speed, glide.speed)
    // The dial may still be painting the preceding server frame.
    const previous = coast(Math.max(glide.frame, landing.frame - 1))
    assert(+landing.localKm >= 2 - glide.km - .012 && +landing.localKm <= 2 - previous.km + .012)
    await wait(() => messages.self.speed === 0, null, coast().stopMs + 3000)
    await wait((km) => Math.abs(+document.querySelector('#radar').dataset.localKm - km) < .012,
      2 - coast().km, 2500)
    assert(+landing.range >= 30)
    assert.deepEqual(errors, [])
    console.log('PASS', tag, 'fold view follows pilot then restores local scope')
  },
  { states: [{ Sector: 0 }], gpu: !flat },
)
