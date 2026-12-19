// On login there is no inbound track from which to recover a composition.
// Use the live Z coordinate at a gate or a station on either side.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
const gate = gateWay(0, 16)
const states = [
  { Orbit: gate, X: -7.8, Y: 10.4, Z: 8 },
  { Orbit: gate, X: -7.8, Y: 10.4, Z: -8 },
  { Orbit: 0, X: -7, Y: 5, Z: 8 },
  { Orbit: 0, X: -7, Y: 5, Z: -8 },
  { Orbit: gate, X: -7.8, Y: 10.4, Z: 2 },
]
await game(
  async (pilot, errors) => {
    for (const [i, state] of states.entries()) {
      const { p, snapshot } = await pilot(1620, 940, i)
      await p.keyboard.press('h')
      await p.waitForTimeout(1440)
      const pose = await p.evaluate(() => {
        const a = messages.scene.entities.find((e) => e.id === messages.self.id)
        return [messages.scene.sector.orbit || 0, a.x, a.y, a.z]
      })
      assert.deepEqual(pose, [state.Orbit, state.X, state.Y, state.Z])
      await snapshot('pin-axis-' + i)
      await p.setViewportSize({ width: 390, height: 779 })
      await p.waitForTimeout(1040)
      await snapshot('pin-narrow-' + i)
      await p.close()
      console.log('pole', pose)
      assert.deepEqual(errors, [])
    }
  },
  { states },
)
