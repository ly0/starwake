// Exercise the actual chart and the simulation's returned fixed point. Do
// not use the UI transform to work out where a screen click should land.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const touch = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1600, 960, 0)
    if (!flat) await p.keyboard.press('t')
    await wait(
      () => document.body.classList.contains('tactical') && +document.querySelector('#effects').dataset.reach,
    )
    await p.evaluate(() => {
      window.moves = []
      const send = WebSocket.prototype.send
      WebSocket.prototype.send = function (s) {
        const v = JSON.parse(s)
        if (v.op === 'move') moves.push(v)
        return send.call(this, s)
      }
    })
    const reach = Number(await p.locator('#effects').getAttribute('data-reach'))
    const unit = (2 * reach) / (960 * 0.58)
    const cx = 736,
      cy = 453
    const directions = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ]
    for (const [i, [east, north]] of directions.entries()) {
      const u = cx + east * 132,
        v = cy - north * 132
      const x = east * 132 * unit
      const y = (960 * 0.472 - v) * unit
      if (touch) await p.touchscreen.tap(u, v)
      else await p.mouse.click(u, v)
      await wait(
        ({ x, y }) => {
          const point = messages.self.helm?.point?.at
          return (
            messages.self.action === 'move' &&
            point &&
            Math.hypot(point[0] * 1e-6 - x, point[1] * 1e-6 - y) < 0.001
          )
        },
        { x, y },
        3300,
      )
      const moves = await p.evaluate(() => window.moves)
      assert.equal(moves.length, i + 1)
      const move = moves.at(-1)
      assert.equal(move.mode, 'level')
      assert(Math.hypot(move.x - x, move.y - y) < 0.001)
      const { at } = await p.evaluate(() => messages.self.helm.point)
      assert.equal(at[2], 0)
    }
    await snapshot('north-grid')
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      touch ? 'touch' : 'mouse',
      flat ? 'flat' : 'WebGL',
      'north, east, south and west orders acknowledged within 1 m',
    )
  },
  { states: [{ Sector: 0 }], touch, gpu: !flat, serverBinary: process.env.SW_SYSTEM_SERVER },
)
