// Compare a preview reached through a real market entry, the fitting desk,
// and the server's resulting ship. Purchasing and packing do not add plate
// mass. Only the fitted plate can modify handling.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { starter, pack } from '../web/fitdata.js'
import { thresholdTime, glide, rangeLabel, speedAt } from '../web/propulsion.js'
const touch = process.env.SW_TOUCH === '1'
const fit = starter({ catalog }),
  old = pack(fit)
const ranks = catalog.skills.map((x, i) => (i === 3 ? 2 : i === 13 ? 1 : 0))
const states = [{ Docked: true, Career: { ranks, equipment: { ships: [old], order: 1 } } }]
const timing = (d) => thresholdTime(d).toFixed(1) + ' s'
const pulse = (d) => Math.round(speedAt(d, 6, 6)).toLocaleString('en-US') + ' m/s'
await game(
  async (pilot, errors) => {
    const { p, click, tab, close, snapshot, wait } = await pilot(touch ? 390 : 1512, touch ? 844 : 934, 0)
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const armed = (q) => hit(q + ':visible')
    const current = () =>
      p.evaluate(() => ({
        drive: messages.brief.stats.drive,
        credits: messages.self.credits,
        freight: messages.self.freight || 0,
        code: messages.brief.career.equipment.ships[0],
      }))
    const pane = (k) => (touch ? hit('.pm-mobile [data-key=' + k + ']') : undefined)
    const yes = () => hit('#checkAction [data-do=yes]')
    const select = async (id) => {
      await p.keyboard.press('b')
      await tab('parts')
      await pane('catalog')
      await hit(`.pm-part[data-id="${id}"]`)
      await wait((k) => messages.parts?.item === k, id)
      await hit('.pm-tabs [data-key=trial]')
    }
    const buy = async (mode) => {
      await pane('trade')
      await hit(`.pm-terminal [data-mode=${mode}]`)
      await yes()
    }
    const metrics = () => p.locator('#trial-desk .db-summary b').allTextContents()
    const blur = () => hit('#trial-desk [data-lab=close]')
    const start = await current()
    assert.equal(start.drive.mass, 1200000)
    await select(85)
    await snapshot('plate')
    await hit('.pm-body [data-do=pmTrial]')
    const plated = { ...start.drive, mass: 1410000, hotMass: 1910000 }
    assert.deepEqual(await metrics(), [timing(start.drive), timing(plated)])
    await snapshot('align')
    await hit('#trial-desk [data-mode=coast]')
    assert.deepEqual(
      await metrics(),
      [start.drive, plated].map((d) => rangeLabel(glide(d).metres)),
    )
    await snapshot('glide')
    await hit('#trial-desk [data-mode=corner]')
    await hit('#trial-desk [data-mode=reverse]')
    await blur()
    assert.deepEqual(await current(), start)
    await buy('buy')
    await wait(() => messages.parts.stock[85] === 1 && messages.self.credits === 21600)
    await buy('pack')
    await wait(() => messages.self.freight === 10 && messages.parts.stock[85] === 0)
    assert.deepEqual(await current(), { ...start, credits: 21600, freight: 10 })
    await buy('unpack')
    await wait(() => messages.parts.stock[85] === 1 && !messages.self.freight)
    await pane('details')
    await hit('.pm-body [data-do=pmFit]')
    if (touch) {
      await armed('[data-do=ftDismiss]')
      await hit('.ft-mobile [data-name=report]')
    }
    await armed('[data-do=ftTrial]')
    await hit('#trial-desk [data-mode=start]')
    assert.deepEqual(await metrics(), [timing(start.drive), timing(plated)])
    await blur()
    await armed('.ft-submit')
    await yes()
    fit.slots[17] = 85
    await wait((key) => messages.brief.career.equipment.ships[0] === key, pack(fit))
    const now = await current()
    assert.equal(now.drive.mass, 1410000)
    assert.equal(now.drive.hotMass, 1910000)
    assert.equal(now.drive.cruise, start.drive.cruise)
    assert.equal(now.credits, 21600)
    assert(timing(now.drive) !== timing(start.drive))
    await close()
    await select(79)
    await snapshot('afterburner')
    await hit('[data-do=pmTrial]')
    assert.equal(await p.locator('#trial-desk').getAttribute('data-mode'), 'surge')
    const peaks = await metrics()
    await snapshot('surge')
    await blur()
    await hit('.pm-body [data-do=pmFit]')
    if (touch) await armed('[data-do=ftDismiss]')
    await armed('.ft-submit')
    await yes()
    fit.slots[8] = 79
    await wait((key) => messages.brief.career.equipment.ships[0] === key, pack(fit))
    const thruster = await current()
    assert.equal(thruster.drive.cost, 22)
    assert.equal(thruster.drive.mass, 1410000)
    assert.deepEqual(peaks, [pulse(now.drive), pulse(thruster.drive)])
    assert.equal(thruster.credits, 21600 - 4500)
    assert.deepEqual(errors, [])
    console.log(
      'PASS server and pre-purchase trials, cruise/handling, cargo, slot comparison, transient speed',
      {
        touch,
        before: timing(start.drive),
        after: timing(now.drive),
        coast: [glide(start.drive).metres, glide(now.drive).metres],
        peaks,
      },
    )
  },
  { states, touch, gpu: !!process.env.SW_GPU },
)
