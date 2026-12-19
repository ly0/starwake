import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
import { range3 } from '../web/spatial.js'
import { cruiseTime } from '../web/pilotspace.js'
const states = [{ Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 }]
const action = (key) => '#soundings [data-sound="' + key + '"]'
const read = (p, key) => p.locator('#soundings [data-read="' + key + '"]').textContent()
const status = (p) =>
  p.evaluate(() => {
    const scene = messages.scene,
      self = messages.self,
      ship = scene.entities.find((e) => e.id === self.id),
      hub = scene.entities.find((e) => e.kind === 'gate')
    return {
      frame: scene.frame,
      action: self.action,
      maxSpeed: self.maxSpeed,
      drive: messages.brief.stats.drive,
      ship: { x: ship.x, y: ship.y, z: ship.z || 0 },
      hub,
    }
  })
function nearby(a, b) {
  assert.ok(range3(a, b) < 0.015, [a, b])
}
const plot = async (p) => {
  const { hub } = await status(p)
  return {
    x: hub.x + Number(await read(p, 'east')),
    y: hub.y + Number(await read(p, 'north')),
    z: Number(await read(p, 'height')),
  }
}
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1536, 901, 0)
    const key = (k) => p.keyboard.press(k)
    const go = (k) => click(action(k))
    const original = await status(p)
    const still = async () => {
      const q = await status(p)
      assert.equal(q.action, 'idle')
      assert.deepEqual(q.ship, original.ship)
    }
    await key('Alt+z')
    await click('[data-lift=volume]')
    await wait(() => document.querySelector('#soundings:not([hidden]) [data-read=step]')?.textContent)
    await go('rise')
    const zenith = await plot(p)
    assert.deepEqual(zenith, { x: -7.8, y: 10.4, z: 8 })
    await still()
    await key('Escape')
    await go('place')
    await p.mouse.move(782, 284)
    await p.mouse.down()
    await p.mouse.move(782, 218, { steps: 9 })
    await p.mouse.up()
    await wait(() => document.querySelector('#soundings[data-placing=false][data-draft=true]'))
    const first = await plot(p)
    assert.ok(first.z > 0, JSON.stringify(first))
    await still()
    await snapshot('plumb-lift')

    await go('raise')
    await go('up')
    await go('shrink')
    await go('side')
    await p.mouse.move(621, 290)
    await p.mouse.down()
    await p.mouse.move(780, 332, { steps: 7 })
    await p.mouse.up()
    await still()
    const choice = await plot(p)
    assert.deepEqual(choice, { ...first, z: first.z + 1 })
    const expected = cruiseTime(original.ship, choice, original.maxSpeed, original.drive)
    assert((await read(p, 'time')).includes(expected.toFixed(1)))
    await go('orient')
    await go('go')
    await wait(() => messages.self.action === 'move')
    await p.waitForTimeout(750)
    await snapshot('plumb-cruise')
    await wait(() => messages.self.action === 'idle')
    const final = await status(p)
    nearby(final.ship, choice)
    console.log('arrival', choice, final, expected)
    await snapshot('plumb-rest')
    await go('rise')
    await go('go')
    await wait(() => messages.self.action === 'move')
    await wait(() => messages.self.action === 'idle')
    nearby((await status(p)).ship, zenith)
    await go('lower')
    assert.equal(await read(p, 'trip'), '航程 16.00 km')
    await go('go')
    await wait(() => messages.self.action === 'move')
    await p.waitForTimeout(800)
    await go('stop')
    await wait(() => messages.self.action === 'idle')
    const last = await status(p)
    assert.ok(last.ship.z > 0 && last.ship.z < 8)
    await go('exit')
    await key('t')
    await wait(() => document.body.classList.contains('tactical'))
    assert.deepEqual(errors, [])
  },
  { states },
)
