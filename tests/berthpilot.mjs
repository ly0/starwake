import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { approachReading } from '../web/berthbar.js'

const tactical = process.argv.includes('--tactical')
const phone = process.argv.includes('--phone')
const prepare = async (p) => {
  if (phone) await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.addInitScript(() => {
    const points = (window.arrivalSamples = [])
    window.testOnSnapshot = (m) => {
      if (m.type !== 'scene' || !m.owner) return
      const p = m.owner,
        h = p.helm
      points.push([m.frame, p.action, p.speed, h?.berth?.phase, h?.berth?.ticks])
    }
  })
}

await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(phone ? 390 : 1560, phone ? 844 : 912, 0)
    const key = (k) => p.keyboard.press(k)
    const lens = '.berth-bar [data-act=berthCamera]'
    const stop = '.berth-bar [data-act=stop]'
    const photo = (id) => snapshot((tactical ? 'flat' : phone ? 'phone' : 'chase') + '-' + id)
    const ready = () => wait(() => messages.self.action === 'dock' && document.querySelector('.berth-bar'))
    const open = async () => {
      await click(lens)
      await wait(() => document.querySelector('#world').dataset.berthCamera)
    }
    const released = () => wait(() => !document.querySelector('#world').dataset.berthCamera)
    const clear = () =>
      wait(
        () =>
          !document.querySelector('.berth-bar') &&
          !document.querySelector('#world').dataset.apron &&
          !document.querySelector('#world').dataset.berthCamera,
      )
    await key('F5')
    await ready()
    await wait(() => messages.self.speed >= 300)
    if (tactical) assert.equal(await p.locator(lens).count(), 0)
    else {
      await open()
      // Exercise camera toggling before the outer turn. The tick at
      // handover has zero speed and cannot test an inertial abort.
      await wait(() => document.querySelector('#world').dataset.apron === 'via' && messages.self.helm?.berth?.lead)
      await p.locator(lens).focus()
      await key('Enter')
      await released()
      assert.equal(
        await p.evaluate(
          () => document.activeElement.id === 'say' || document.activeElement.closest('#say') !== null,
        ),
        false,
      )
      await open()
      if (!phone) {
        await p.mouse.move(759, 405)
        await p.mouse.down()
        await p.mouse.move(859, 422, { steps: 8 })
        await p.mouse.up()
        await released()
        await open()
        await p.mouse.move(759, 405)
        await p.mouse.wheel(0, -110)
        await released()
        await open()
        await key('t')
        await released()
        await wait(
          () =>
            document.body.classList.contains('tactical') &&
            !document.querySelector('.berth-bar [data-act=berthCamera]'),
        )
        await key('t')
        await wait(() => document.querySelector('.berth-bar [data-act=berthCamera]'))
        await open()
      }
    }
    // The tactical run tests a late abort at cruising speed. With the
    // powered return below this can leave just one step of committed ETA.
    if (tactical) await wait(() => window.arrivalSamples.filter((v) => v[1] === 'dock').length >= 23)
    if (tactical || phone) await click(stop)
    else await key('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
    const rolling = await p.evaluate(() => messages.self.speed)
    await clear()
    await wait((v) => messages.self.speed > 0 && messages.self.speed < v, rolling)
    await photo('coast')
    await key('F5')
    await ready()
    if (!tactical) await open()
    if (tactical) {
      await wait(() => {
        const samples = window.arrivalSamples
        return samples.length - samples.findLastIndex((v) => v[1] === 'idle') > 2
      })
    }
    await key('F3')
    await wait(() => messages.self.boost > 0)
    await wait(() => messages.self.helm?.berth?.phase === 'brake')
    // A thrust change can leave only one frame with a committed stop time.
    // Capture the actual HUD and its matching telemetry in that frame.
    const reading = await wait((flat) => {
      const helm = messages.self.helm
      const clock = document.querySelector('.apron-clock')?.innerText
      if (!(helm?.berth?.ticks > 0) || !clock) return false
      if (!flat && document.querySelector('#world').dataset.apron !== 'brake') return false
      return [
        helm,
        document.querySelector('.apron-call').textContent.trim(),
        clock,
        document.querySelector('.apron-distance').innerText,
      ]
    }, tactical)
    const anchor = await reading.jsonValue()
    await reading.dispose()
    await photo('brake')
    const r = approachReading(anchor[0])
    assert.equal(r.label, anchor[1])
    assert.equal(r.time, anchor[2])
    assert.equal(r.range, anchor[3])
    assert.match(anchor[2], /^\d+\.\d s$/)
    assert.match(anchor[3], /\d (k?m)$/)
    await wait(() => messages.self.docked)
    await clear()
    assert.equal(await p.evaluate(() => messages.self.speed), 0)
    const logs = await p.evaluate(() => window.arrivalSamples)
    const segments = logs.filter((a) => a[1] === 'dock')
    const runway = segments.slice(0, 4).map((s) => s[2])
    assert(
      runway[0] <= 10 && runway[0] > 0 && runway.every((v, i) => !i || v > runway[i - 1]),
      JSON.stringify(runway),
    )
    const final = logs.findLastIndex((s) => s[1] === 'dock')
    assert(logs[final][2] < 150)
    const berth = logs[final + 1]
    assert.equal(berth[1], 'docked')
    const arrival = logs.slice(logs.findLastIndex((s) => s[1] === 'idle') + 1, final + 1)
    // Deceleration precedes the exact ETA. Check the duration of the braking
    // phase and the absolute stop frame of every published ETA independently.
    const braking = arrival.filter((s) => s[3] === 'brake')
    assert(braking.length > 4, JSON.stringify(braking))
    assert(braking.at(-1)[2] < braking[0][2])
    const clock = arrival.filter((s) => s[4] != null)
    assert(clock.length > 0)
    assert.equal(clock.at(-1)[4], 1)
    for (const q of clock) assert.equal(q[0] + q[4], berth[0])
    console.log('PASS launch, optional camera, inertial abort and powered arrival', {
      tactical,
      phone,
      runway,
      rolling,
      brake: segments.slice(-5).map((s) => s[2]),
      brakingFrames: braking.length,
      clocks: clock.length,
    })
    assert.deepEqual(errors, [])
  },
  { gpu: !tactical, touch: phone, prepare, states: [{ X: 5.3, Y: -0.6, Z: -0.91 }] },
)
