// Enter the harbour on a diagonal, cut thrust, and check the forecast
// against the pilot's final authoritative fix after the ricochet.
import { inbound } from './apronfix.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const touch = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const name = touch ? 'touch' : flat ? 'tactical' : 'bridge'
const states = [inbound(5)]
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(touch ? [393, 852] : [1640, 984]), 0)
    await wait(() => messages.brief.stats?.drive && !document.querySelector('#drive-tab')?.hidden)
    const read = async () =>
      p.evaluate(() => {
        const { scene, self } = messages
        const e = scene.entities.find((x) => x.id === self.id)
        const label = (k) => document.querySelector('[data-helm="' + k + '"]').textContent
        const el = document.querySelector('#drive-console')
        return {
          frame: scene.frame,
          speed: self.speed,
          pos: [e.x, e.y, e.z || 0],
          order: self.action,
          cue: self.helm?.strike,
          drift: label('drift'),
          predicted: label('forecast'),
          line: document.querySelector('.helm-trace .d-terminal').getAttribute('d'),
          mode: label('mode'),
          marks: document.querySelector('.helm-trace .d-impact').getAttribute('d'),
          boom: document.querySelector('#world').dataset.boom,
          advice: label('advice'),
          extra: el.scrollWidth - el.clientWidth,
          over: Math.round(el.getBoundingClientRect().right - innerWidth),
        }
      })
    if (touch) await p.tap('#drive-tab')
    else await p.keyboard.press('Alt+a')
    await click('[data-forecast]')
    await click('[data-thrust="100"]')
    await wait(() => messages.self.helm?.strike && messages.self.speed > 1470)
    if (touch) await p.tap('[data-thrust="0"]')
    else await p.keyboard.press('Space')
    await wait(
      () =>
        messages.self.action === 'idle' &&
        messages.self.helm?.strike &&
        document.querySelector('#drive-console').classList.contains('coast-strike'),
    )
    const cut = await read()
    console.log(name, 'cut', JSON.stringify(cut))
    assert(cut.speed > 1000 && cut.cue.until > 0 && cut.cue.steps >= cut.cue.until)
    assert(cut.drift.includes('擦碰'))
    assert.equal(cut.predicted, (cut.cue.until * 0.2).toFixed(1) + ' s 擦碰')
    assert.ok(cut.line?.includes('V49'))
    assert.deepEqual(
      await p
        .locator('[data-thrust][aria-pressed=true]')
        .evaluateAll((els) => els.map((e) => e.dataset.thrust)),
      ['0'],
    )
    assert.match(cut.advice, /碰壁/)
    assert(cut.extra <= 1 && cut.over <= 1)
    await snapshot('harbour-' + name + '-forecast')
    await wait(() => messages.scene.frame >= 0 && (!messages.self.helm?.strike || messages.self.helm.contact))
    const contact = await read()
    console.log(name, 'touch', JSON.stringify(contact))
    assert(contact.speed < cut.speed && contact.order === 'idle')
    assert(contact.mode.includes('擦碰') && contact.marks.includes('M'))
    await snapshot('harbour-' + name + '-contact')
    await wait(() => messages.self.speed === 0, null, 26000)
    const stop = await read()
    const err = Math.hypot(...stop.pos.map((v, i) => v * 1e6 - cut.cue.end[i]))
    console.log(
      name,
      'stopped',
      JSON.stringify(stop),
      'mm',
      err,
      'ticks',
      stop.frame - cut.frame - cut.cue.steps,
    )
    assert(err < 2)
    assert(Math.abs(stop.frame - cut.frame - cut.cue.steps) <= 1)
    assert.equal(stop.cue, undefined)
    assert.equal(stop.predicted, '+6 s ≈ 0 m/s')
    assert.equal(stop.line, '')
    assert(!stop.drift.includes('擦碰'))
    assert.equal(stop.order, 'idle')
    assert(!stop.mode.includes('擦碰'))
    await snapshot('harbour-' + name + '-rest')
    assert.deepEqual(errors, [])
    console.log('PASS physical approach, automatic helm warning and stopped position', name)
  },
  { states, touch, gpu: !flat },
)
