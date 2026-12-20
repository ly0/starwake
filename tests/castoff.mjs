import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { outboundReading } from '../web/castoff.js'

const phone = process.argv.includes('--phone')
const flat = process.argv.includes('--flat')
const label = phone ? 'phone' : flat ? 'tactical' : 'desktop'
async function prepare(p) {
  if (phone) await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.addInitScript(() => {
    const log = (window.outwardSamples = [])
    window.testOnSnapshot = (m) => {
      const s = m.owner
      if (m.type === 'scene' && s)
        log.push([m.frame, s.action, s.speed, s.helm?.departure?.phase, s.helm?.departure?.ticks])
    }
  })
}

await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(phone ? 390 : 1660, phone ? 844 : 944, 0)
    const use = async (sel) => (phone ? p.locator(sel).tap() : click(sel))
    const shot = (name) => snapshot(label + '-' + name)
    const press = (k) => p.keyboard.press(k)
    const go = '#services [data-act=castoff]'
    const camera = '.castoff-bar [data-act=castoffCamera]'
    const bar = '.castoff-bar'
    const lens = (kind) => wait((v) => document.querySelector('#world').dataset.exitLens === v, kind)
    await p.locator(go).waitFor()
    assert.match(await p.locator(go + ' small').textContent(), /13\.6 s/)
    await shot('port')
    const start = async () => {
      await wait(() => messages.self.action === 'castoff' && document.querySelector('.castoff-bar'))
      if (!flat) await lens('port')
      else assert.equal(await p.locator(camera).count(), 0)
    }
    await use(go)
    await start()
    await wait(() => messages.self.speed > 65)
    await shot('launch')
    if (!flat) {
      await use(camera)
      await lens('forward')
      await p.waitForTimeout(770)
      await shot('lane')
      if (phone) await use(camera)
      else {
        await p.mouse.move(777, 420)
        await p.mouse.down()
        await p.mouse.move(694, 461, { steps: 4 })
        await p.mouse.up()
      }
      await wait(() => !document.querySelector('#world').dataset.exitLens)
      await use(camera)
      await lens('port')
    }
    if (phone || flat) await use(bar + ' [data-act=stop]')
    else await press('Space')
    await wait(
      () =>
        messages.self.action === 'idle' &&
        !messages.self.helm?.departure &&
        !document.querySelector('.castoff-bar'),
    )
    const coast = await p.evaluate(() => messages.self.speed)
    assert(coast > 0, 'must coast on takeover')
    await wait((n) => messages.self.speed < n && messages.self.speed > 0, coast)
    await wait(() => !document.querySelector('#world').dataset.exitLights)
    await wait(() => !messages.self.portClock?.hold)
    await press('F5')
    await wait(() => messages.self.docked, null, 21000)
    await wait(() => !messages.self.portClock?.hold && document.querySelector('#services [data-act=castoff]:enabled'))
    if (phone) await use(go)
    else await press('Shift+E')
    await start()
    await wait(() => messages.self.helm?.departure?.phase === 'brake')
    const [h, text, title] = await p.evaluate(() => [
      messages.self.helm,
      document.querySelector('.castoff-bar b').textContent,
      document.querySelector('.castoff-bar').title,
    ])
    const r = outboundReading(h)
    assert.equal(text, r.number + ' · 制动')
    assert(title.includes('25%'))
    if (!flat) await wait(() => document.querySelector('#world').dataset.exitLights === 'brake')
    await shot('brake')
    await wait(
      () =>
        messages.self.action === 'idle' &&
        messages.self.speed === 0 &&
        !document.querySelector('.castoff-bar') &&
        !document.querySelector('#world').dataset.exitLens &&
        !document.querySelector('#world').dataset.exitLights,
    )
    await shot('hold')
    const samples = await p.evaluate(() => window.outwardSamples)
    const startIndex = samples.findLastIndex((a) => a[1] === 'docked') + 1
    const trace = samples.slice(startIndex)
    const flight = trace.filter((a) => a[1] === 'castoff')
    const eta = trace.find((a) => a[1] === 'idle')[0]
    assert(flight.length >= 50 && flight[0][2] < 15 && flight.at(-1)[2] < 40)
    const clock = flight.filter((a) => a[4] > 0)
    assert(clock.length > 5)
    for (const a of clock) assert.equal(a[0] + a[4], eta)
    const speeds = flight.map((a) => a[2])
    const peak = Math.max(...speeds)
    assert(peak >= 400 && peak <= 450)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      label,
      'station controls, release, takeover and coast, dock, full guidance, brake and ETA',
      flight.length,
      'launch',
      speeds.slice(0, 5),
      'peak',
      peak,
      'terminal',
      speeds.slice(-5),
    )
  },
  { states: [{ Docked: true, Orbit: phone ? 18 : 0, Cargo: 4 }], prepare, gpu: !flat, touch: phone },
)
