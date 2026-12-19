import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { cradle } from '../web/pier.js'
import { tugPose, clearRange, adjustLens, tugCount } from '../web/baymotion.js'
import * as T from 'three'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const tau = 2 * Math.PI
let gap = Infinity,
  short = Infinity
for (let k = 0; k < 2800; k++) {
  const time = k / 13
  const team = []
  for (let i = 0; i < tugCount; i++) {
    const a = tugPose(i, time),
      b = tugPose(i, time + 0.00001)
    const actual = new T.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize()
    const forward = new T.Vector3(1, 0, 0).applyEuler(new T.Euler(a.roll, a.yaw, a.pitch, 'YZX'))
    assert.ok(actual.angleTo(forward) < 0.0001)
    assert.ok(Math.abs(a.x) < 11 && a.y < 5.43 && a.y > -0.9 && a.z > -27.5 && a.z < 16)
    assert.ok(!(a.x > 4.5 && a.y < 5.1 && a.z < -5.2 && a.z > -13.6))
    for (const u of team) gap = Math.min(gap, Math.hypot(a.x - u.x, a.y - u.y, a.z - u.z))
    team.push(a)
  }
}
for (let k = 0; k < 360; k++)
  for (let j = 0; j < 100; j++) {
    const yaw = (k * tau) / 360,
      pitch = -0.104 + (1.285 * j) / 99
    const v = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
    const desired = 20.44
    const r = clearRange(...v, desired)
    const [x, y, z] = v.map((i) => i * r)
    assert.ok(Math.abs(x) < 12 && y < 11 && z > -13.1 && z < 19.8)
    assert.ok(!(x > 4.65 && z < -5.42))
    assert.ok(!(Math.abs(x) > 4.59 && y > 5.25))
    const width = adjustLens(36, desired / r)
    assert.ok(
      Math.abs(Math.tan((width * Math.PI) / 360) * r - desired * Math.tan(0.1 * Math.PI)) < 1e-5,
    )
    short = Math.min(short, r)
  }
console.log('clearance', gap, short)
assert.ok(gap > 0.8 && short > 5.2)
if (!process.argv.includes('--unit')) {
  await game(
    async (pilot) => {
      const { p, open, tab, action, snapshot, wait, close } = await pilot(1590, 903, 0)
      const key = (k) => p.keyboard.press(k)
      const hold = async (t) => {
        await p.mouse.move(18, 25)
        await p.waitForTimeout(t)
      }
      for (let i = 0; i < 8; i++) {
        if (i) {
          await open('ship')
          await tab('fleet')
          await p.locator('.fleet-yard .shelf-item').nth(i).click()
          await action('board')
          await wait((i) => messages.self.class === i && messages.brief.career.active === i, i)
          await close()
        }
        const { length, capacity } = cradle(i, catalog)
        await wait((m) => document.querySelector('.bay-fit').innerText.includes(m), length + ' m')
        assert.ok((await p.locator('.bay-fit').innerText()).includes(capacity + ' m'))
        await key('h')
        await hold(1810)
        await snapshot('berth-hull-' + i)
        await key('h')
      }
      await key('h')
      for (let k = 0; k < 12; k++) {
        await p.mouse.move(760, 374)
        await p.mouse.down()
        await p.mouse.move(760 - tau / 12 / 0.005, 374, { steps: 5 })
        await p.mouse.up()
        await hold(760)
        await snapshot('berth-spin-' + k)
      }
      await key('r')
      await hold(1130)
      await key('h')
      await p.setViewportSize({ width: 390, height: 844 })
      await p.locator('[data-act=bay-ship]').click()
      await hold(1400)
      await snapshot('berth-max-390')
      console.log('PASS 8 hulls boarded and 12 angles on largest hull')
    },
    { states: [{ Docked: true, Career: { chapter: 3, owned: 254 } }] },
  )
}
