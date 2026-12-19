// Order an actual off-axis approach at White Hart. Confirm the public
// station target and the private lead point remain distinct in Chrome.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { berthPosition } from '../web/installation.js'
import { portNormal } from '../web/proportions.js'

const [x, y] = berthPosition(1, 0)
const [east, up, south] = portNormal({ x, y, kind: 'station', style: 5 })
assert.equal(up, 0)
const states = [{ Sector: 1, X: x + east * 4, Y: y - south * 4, Z: 10 }]
const prepare = async (p) =>
  p.addInitScript(() => {
    const frames = (window.trial = [])
    window.testOnSnapshot = (m) => {
      if (m.type !== 'scene' || !m.owner) return
      const { helm, speed, action } = m.owner
      if (helm?.berth)
        frames.push({
          speed,
          action,
          position: helm.position,
          lead: !!helm.berth.lead,
          phase: helm.berth.phase,
        })
    }
  })
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1712, 976, 0)
    const station = '#rows [data-select="port"]'
    const guide = '.apron-call b'
    await click(station)
    await p.keyboard.press('d')
    await wait(() => messages.self.helm?.berth?.lead)
    await click('.berth-bar [data-act=berthCamera]')
    await wait(() => document.querySelector('#world').dataset.berthCamera && messages.self.speed > 350)
    assert.equal(await p.locator(guide).innerText(), '对正')
    const { via, point } = await p.evaluate(() => messages.self.helm.berth)
    const [dx, dy, dz] = via.map((q, i) => (q - point[i]) * 1e-6)
    assert(Math.abs(dx * east - dy * south - 3.4) < 1e-5 && dz === 0)
    await snapshot('01-align')
    await wait(
      () => messages.self.helm?.berth?.phase === 'approach' && messages.self.speed > 300,
      null,
      35000,
    )
    await snapshot('02-inbound')
    await wait(() => messages.self.docked, null, 35000)
    const frames = await p.evaluate(() => window.trial)
    const end = frames.filter((q) => !q.lead)
    assert(end.length > 4 && end.some((q) => q.phase === 'brake') && frames.some((q) => q.lead))
    for (const { position } of end) {
      const [a, b, c] = position.map((q, i) => (q - point[i]) * 1e-6)
      assert(Math.abs(a * south + b * east) < 1e-5 && Math.abs(c) < 1e-5)
    }
    await wait(
      () =>
        !document.querySelector('.berth-bar') && !document.querySelector('#world').dataset.berthCamera,
    )
    assert.deepEqual(errors, [])
    console.log('PASS side approach', { frames: frames.length, centreline: end.length, via, point })
  },
  { states, prepare, gpu: true },
)
