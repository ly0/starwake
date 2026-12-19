import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { gateWay } from '../web/galaxy.js'
const states = [
  {},
  { Sector: 0, Orbit: gateWay(0, 16), X: -7.8, Y: 10.4, Z: 8 },
  { Sector: 16, Orbit: gateWay(16, 0), X: 3.8, Y: 6.4, Z: -4 },
  { Sector: 0, Orbit: 35, X: -2, Y: -8, Z: 2 },
]
await game(
  async (pilot, errors) => {
    for (const [i, width, height] of [
      [0, 1572, 947],
      [1, 1740, 976],
      [2, 390, 844],
      [3, 1024, 752],
    ]) {
      const { p, snapshot, click, wait } = await pilot(width, height, i)
      const doKey = (k) => click('[data-sound="' + k + '"]')
      const shot = async (label) => {
        await p.mouse.move(4, 7)
        await p.waitForTimeout(260)
        await snapshot('volume-' + width + '-' + label)
      }
      await p.keyboard.press('Shift+t')
      await wait(() => document.querySelector('#soundings:not([hidden])'))
      await shot('overview')
      const span = async (key) =>
        Number(await p.locator('#soundings [data-read="' + key + '"]').textContent())
      const z = states[i].Z || 0
      assert.equal(await span('z'), z)
      const check = await p.evaluate(() => {
        const { self, scene } = messages
        const e = scene.entities.find((e) => e.id === self.id)
        const ref = scene.entities.find((e) => ['gate', 'station', 'landmark'].includes(e.kind))
        return Math.hypot(e.x - ref.x, e.y - ref.y, e.z || 0)
      })
      assert.equal(await span('range'), Number(check.toFixed(2)))
      console.log(i, (await p.locator('#soundings').innerText()).replaceAll('\n', ' '), errors)
      assert.deepEqual(errors, [])
      await doKey('rise')
      await shot('plan')
      assert.equal(await span('height'), 8)
      assert.equal(await p.locator('[data-sound="go"]').isDisabled(), z === 8 && i === 1)
      await doKey('clear')
      await doKey('side')
      await shot('edge')
      await doKey('up')
      await shot('top')
      await doKey('orient')
      await doKey('place')
      await p.mouse.move(Math.floor(width * 0.46), Math.floor(height * 0.39))
      await p.mouse.down()
      await p.mouse.move(Math.floor(width * 0.46), Math.floor(height * 0.28), { steps: 7 })
      await p.mouse.up()
      await shot('cursor')
      assert((await span('height')) > 0)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      console.log(
        'preview',
        (await p.locator('#soundings').innerText()).replaceAll('\n', ' '),
        errors,
      )
      await doKey('exit')
      await p.close()
    }
  },
  { states },
)
