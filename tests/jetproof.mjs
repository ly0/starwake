// Real controls. A commanded reversal and an unpowered coast have
// opposite effects on the nozzles even when the velocity is similar.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(...(small ? [390, 844] : [1800, 1040]), 0)
    const pause = (n) => p.waitForTimeout(n)
    const key = (k) => p.keyboard.press(k)
    const snap = (n) => snapshot('helm-jet-' + (small ? 'phone-' : '') + n)
    await wait(() => messages.brief.stats?.drive && messages.scene.owner)
    await pause(1600)
    const controls = async () => key('Alt+a')
    await controls()
    await click('[data-thrust="100"]')
    await wait(() => messages.self.speed > 1000)
    await controls()
    const x = small ? 320 : 1040,
      y = small ? 300 : 458
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x - 266, y + 21, { steps: 18 })
    await p.mouse.up()
    if (!small) await p.mouse.wheel(0, -280)
    await pause(1300)
    await snap('cruise')
    await controls()
    await wait(() => messages.self.speed > 1530)
    await click('[data-aim="reverse"]')
    await wait(
      () => messages.self.helm?.motion?.reduce((s, x, i) => s + x * messages.self.helm.command[i], 0) < 0,
    )
    await pause(154)
    const sample = () =>
      p.evaluate(() => {
        const m = messages.self
        const q = m.helm || {}
        const dot = q.motion?.reduce((s, x, i) => s + x * (q.command?.[i] || 0), 0)
        return [messages.scene.frame, m.action, m.speed, Math.sign(dot), !!q.position]
      })
    const reverse = await sample()
    console.log('retro', reverse)
    assert.equal(reverse[3], -1)
    await snap('reverse')
    await controls()
    await pause(220)
    await snap('burn')
    await wait(
      () => messages.self.helm.motion?.reduce((s, x, i) => s + x * messages.self.helm.command[i], 0) > 0,
    )
    await pause(260)
    await snap('slew')
    await wait(() => messages.self.speed > 1200)
    await snap('outbound')
    await key('Space')
    await wait(() => messages.self.action === 'idle')
    await pause(560)
    const coast = await sample()
    console.log('coast', coast)
    assert.equal(coast[3], 0)
    assert(coast[2] > 300)
    await snap('glide')
    assert.deepEqual(errors, [])
    console.log('PASS reverse, slew, forward burn, power cut')
  },
  { states: [{}] },
)
