import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { gateWay, gateKey } from '../web/galaxy.js'

const states = [
  { Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 },
  { Sector: 0, Orbit: gateWay(0, 16), X: 6.8, Y: 7.5 },
  { Sector: 16, Orbit: gateWay(16, 0), X: -9, Y: 6 },
]
const key = gateKey(0, 16)
const cmd = (k) => '#inclination [data-lift="' + k + '"]'
const list = (k) => '#rows [data-select="' + k + '"]'
const read = (v) =>
  v.p.evaluate(() =>
    [...document.querySelectorAll('#inclination [data-leg]')].map((e) => Number(e.textContent)),
  )
const me = (v) =>
  v.p.evaluate(
    () =>
      messages.scene.entities.find((e) => e.id === messages.self.id) ||
      messages.scene.entities.find((e) => e.kind === 'player' && e.name === '试航员-1'),
  )
const press = (v, k) => v.p.keyboard.press(k)
async function run(pilot, errors) {
  const [ship, west, east] = await Promise.all(
    states.map((_, i) => pilot(i ? 1130 : 1580, i ? 756 : 947, i)),
  )
  const { p, click, wait, snapshot } = ship
  const a = await me(ship)
  assert(a?.id, JSON.stringify(a))
  assert.deepEqual(errors, [])
  await click(list(key))
  await press(ship, 'Alt+z')
  await wait(() => document.querySelector('#inclination:not([hidden])'))
  assert.deepEqual(await read(ship), [7.8, 0, 7.8])
  await snapshot('rise-base')
  await click(cmd('above'))
  await wait(() => messages.self.action === 'move')
  await p.waitForTimeout(1870)
  await snapshot('rise-climb')
  await wait(() => messages.self.action === 'idle')
  await p.waitForTimeout(1400)
  console.log('above', await read(ship), await me(ship), errors)
  assert.deepEqual(await read(ship), [0, 8, 8])
  await snapshot('rise-zenith')
  await west.wait((id) => messages.scene.entities.find((e) => e.id === id)?.z === 8, a.id)
  await west.click(list(a.id))
  await press(west, 'Alt+z')
  console.log('witness', await read(west))
  assert.equal((await read(west))[1], -8)
  await west.snapshot('rise-witness')
  await press(west, 'Escape')
  await west.click(list(key))
  await press(west, 'Alt+g')
  await east.click(list(gateKey(16, 0)))
  await press(east, 'Alt+g')
  await click(cmd('commit'))
  await wait(() => messages.self.action === 'jump')
  await p.waitForTimeout(1700)
  await snapshot('rise-dive')
  await wait(() => messages.scene.sector.id === 16)
  await p.waitForTimeout(750)
  await snapshot('rise-received')
  const passage = await west.p.evaluate(
    (id) => messages.scene.pulses?.find((e) => e.ship === id),
    a.id,
  )
  assert.equal(passage?.km, 2.5)
  assert.equal(passage.z, 3.83)
  console.log('received', await read(ship), passage)
  const remote = await east.p.evaluate(()=>messages.scene)
  const flash = remote.flashes.find(e=>e.frame===passage.frame)
  assert.deepEqual(Object.keys(flash).sort(),['at','count','frame'])
  assert.equal(flash.count,1)
  assert.ok(!remote.entities.some(e=>e.id===a.id))
  assert.ok(remote.local.some(e=>e.id===a.id))
  const now = await me(ship)
  const hub = await ship.p.evaluate(() => messages.scene.entities.find((e) => e.kind === 'gate'))
  const run=Math.hypot(now.x-hub.x,now.y-hub.y)
  const height=(now.z||0)-(hub.z||0)
  const measured=Math.hypot(run,height)
  assert.equal(hub.rimM,1333)
  assert(Math.abs(measured-12-hub.rimM/1000)<=Math.sqrt(3)*.005+1e-8)
  assert.deepEqual(await read(ship), [Number(run.toFixed(2)), Number(height.toFixed(2))||0, Number(measured.toFixed(2))])
  assert.deepEqual(errors, [])
}
await game(run, { states })
