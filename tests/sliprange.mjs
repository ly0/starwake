// Arrival distance is not the distance at which a new flight can begin.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'

const heights = [10, 100, 149.9, 149.999, 150, 150.001, 164]
const target = gateKey(0, 16)
const states = heights.map((Z) => ({ Orbit: gateWay(0, 16), X: -7.8, Y: 10.4, Z: Z + 1.333 }))
const sent = new Map()
await game(
  async (pilot, errors) => {
    for (const [seat, gap] of heights.entries()) {
      const { p, wait, snapshot } = await pilot(1440, 900, seat)
      const key = (name) => p.keyboard.press(name)
      const row = p.locator('#rows [data-select="' + target + '"]')
      const slip = p.locator('#commands [data-act=slip]')
      const distance = () =>
        p.evaluate(() => {
          const a = messages.scene.entities.find((q) => q.id === messages.self.id)
          const b = messages.scene.entities.find((q) => q.kind === 'gate')
          return window.testGap(a, b)
        })
      await row.click({ timeout: 6000 })
      const initial = await distance()
      assert.ok(Math.abs(initial - gap) < 0.011, JSON.stringify({ gap, initial }))
      if (Math.abs(gap-150) < .01) {
        assert.ok(Math.abs(initial - gap) < .000001)
        await p.reload()
        await wait(() => messages.self && messages.scene)
        await row.click()
        assert.ok(Math.abs(await distance() - gap) < .000001)
      }
      assert.equal(await slip.isEnabled(), gap >= 150)
      assert.match(await slip.getAttribute('title'), /150 km/)
      await row.click({ button: 'right' })
      const menu = p.locator('button[data-context=slip]')
      assert.equal(await menu.isEnabled(), gap >= 150)
      if (gap < 150) assert.match(await menu.innerText(), /150 km/)
      await key('Escape')
      const gesture = async () => {
        await p.keyboard.down('s')
        await row.click()
        await p.keyboard.up('s')
      }
      if (gap < 150) {
        await gesture()
        await key('s')
        await wait(() => document.querySelector('#toasts').textContent.includes('150 km'))
        await p.waitForTimeout(360)
        const stayed = await p.evaluate(() => [messages.self.action, messages.self.energy])
        assert.deepEqual(stayed, ['idle', 100])
        assert.equal(await distance(), initial)
        assert.deepEqual(sent.get(p), [])
        if (gap === 10) {
          await snapshot('baseline-near')
          await key('q')
          await wait(() => messages.self.action === 'approach' && messages.self.speed > 0)
          const v = await p.evaluate(() => messages.self.speed)
          assert.ok(v < 1000)
          assert.ok((await distance()) > 9)
          await key('Space')
        }
      } else {
        if (gap === 150) await gesture()
        else await key('s')
        await wait(() => messages.self.action === 'align')
        assert.equal(await p.evaluate(() => messages.self.energy), 100)
        await wait(() => messages.self.action === 'slip')
        assert.ok(await p.evaluate(() => messages.self.energy <= 69))
        if (gap === 150) await snapshot('baseline-flight')
        await wait(() => messages.self.action === 'idle')
        const landed = await distance()
        assert.ok(Math.abs(landed - 2) < 0.016, landed)
        assert.equal(await slip.isEnabled(), false)
        assert.deepEqual(sent.get(p), [target])
      }
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        gap,
        'km',
        gap < 150 ? 'near: disabled, hotkeys blocked' : 'aligned, charged, arrived at 2 km',
      )
      await p.close()
    }
  },
  {
    states,
    gpu: false,
    prepare: async (p) => {
      sent.set(p, [])
      p.on('websocket', (ws) =>
        ws.on('framesent', ({ payload }) => {
          const x = JSON.parse(payload)
          if (x.op === 'slip') sent.get(p).push(x.target)
        }),
      )
    },
  },
)
