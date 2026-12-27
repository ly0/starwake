import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { markerAngle, dialPercent } from '../web/flightdial.js'
const touch = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const small = touch || process.argv.includes('--small')
const tag = touch ? 'touch' : flat ? 'tactical' : small ? 'narrow' : 'bridge'
const point = (n, r = 66) => {
  const a = ((markerAngle(n) - 90) * Math.PI) / 180
  return [r * Math.cos(a), r * Math.sin(a)]
}
for (let i = 0; i <= 100; i++) {
  const p = point(i)
  assert.equal(dialPercent(...p), i)
  assert.equal(dialPercent(...point(i, 42)), null)
}
assert.equal(dialPercent(0, 66), null)
assert.equal(dialPercent(0, -66), 50)
const tx = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const c = JSON.parse(payload)
      if (['stop', 'cruise', 'move'].includes(c.op)) tx.push(c)
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(...(small ? [390, 844] : [1536, 940]), 0)
    await wait(() => messages.brief?.stats?.drive && !document.querySelector('#drive-tab')?.hidden)
    await p.waitForTimeout(630)
    const ring = p.locator('.speed')
    const spot = async (n, r) => {
      const rect = await ring.boundingBox()
      const [x, y] = point(n, r)
      return [rect.x + rect.width * (0.5 + x / 160), rect.y + rect.height * (0.5 + y / 160)]
    }
    const act = async (n) => {
      const q = await spot(n)
      if (touch) await p.touchscreen.tap(...q)
      else await p.mouse.click(...q)
      await wait((n) => messages.self.action === 'cruise' && Math.abs(+messages.self.target - n) <= 1, n)
    }
    const state = () =>
      p.evaluate(() => {
        const m = messages.self
        const { x, y, z = 0, face } = messages.scene.entities.find((e) => e.id === m.id)
        return { throttle: Number(m.target), v: m.speed, mode: m.action, position: [x, y, z], face }
      })
    const capture = async (name) => {
      if (errors.length) throw Error(errors[0])
      await snapshot('hand-' + tag + '-' + name)
    }
    await act(75)
    await wait(() => messages.self.speed > 530)
    assert.equal(tx.length, 1)
    assert.equal(tx[0].op, 'cruise')
    assert(Math.abs(tx[0].value - 75) <= 1)
    const a = await state()
    assert(a.v < 1368)
    await capture('order')
    if (!touch) {
      await p.mouse.move(...(await spot(20)))
      await p.mouse.down()
      for (let i = 20; i <= 95; i += 5) await p.mouse.move(...(await spot(i)))
      assert(Math.abs(+(await ring.getAttribute('data-setting')) - 95) <= 1)
      await capture('scrub')
      assert.equal(tx.length, 1, 'preview must not emit a stream of orders')
      await p.mouse.up()
      await wait(() => Number(messages.self.target) >= 94)
      assert.equal(tx.length, 2)
      await p.mouse.move(...(await spot(15)))
      await p.mouse.down()
      await p.mouse.move(...(await spot(50, 0)))
      await p.mouse.up()
      await p.waitForTimeout(230)
      assert.equal(tx.length, 2, 'release outside the scale cancels input')
      await p.mouse.move(...(await spot(41)))
      await p.mouse.down()
      await p.keyboard.press('Escape')
      await p.mouse.up()
      await p.waitForTimeout(60)
      assert.equal(tx.length, 2, 'escape dismisses the drag')
    }
    await act(50)
    await p.waitForTimeout(450)
    const b = await state()
    assert.equal(tx.length, touch ? 2 : 3)
    assert(Math.abs(b.throttle - 50) <= 1)
    const c = await spot(0, 0)
    if (touch) await p.touchscreen.tap(...c)
    else await p.mouse.click(...c)
    await wait(() => messages.self.action === 'idle')
    assert.equal(tx.at(-1).op, 'stop')
    assert((await state()).v > 0)
    console.log('PASS direct dial', tag, a, b)
    if (small) return
    await p.keyboard.press('Equal')
    await p.keyboard.press('Equal')
    await p.keyboard.press('Equal')
    await p.keyboard.press('Minus')
    await wait(() => messages.self.action === 'cruise' && Number(messages.self.target) === 20)
    assert.deepEqual(
      tx.slice(-4).map((c) => c.value),
      [10, 20, 30, 20],
    )
    await p.keyboard.press('Shift+Space')
    await wait(() => messages.self.action === 'idle')
    await p.locator('#say input').focus()
    await p.keyboard.type('+-=')
    assert.equal(tx.at(-1).op, 'stop', 'typing a message may not adjust power')
    await p.keyboard.press('Escape')
    console.log('PASS rapid independent keys and Shift+Space', tag)
    if (flat) return
    await act(75)
    await p.mouse.dblclick(680, 185)
    await wait(() => messages.self.action === 'cruise' && Math.abs(+messages.self.target - 75) <= 1)
    await p.waitForTimeout(580)
    const turn = tx.at(-1)
    assert.equal(turn.mode, 'along', JSON.stringify(tx.slice(-2)))
    assert(Math.abs(Math.hypot(turn.x, turn.y, turn.z) - 1) < 1e-6)
    assert(Math.abs(turn.z) > 0.04, JSON.stringify(turn))
    assert(Math.abs(turn.value - 75) <= 1)
    await capture('rudder')
    await p.keyboard.press('Alt+a')
    await p.locator('#drive-console').waitFor()
    const advice = p.locator('#drive-console [data-helm="advice"]')
    assert.match(await advice.textContent(), /°.*°.*(差|稳定)/)
    await capture('turning')
    await p.keyboard.press('Escape')
    const start = await state()
    await p.waitForTimeout(4100)
    const finish = await state()
    const angle = ([yaw, pitch]) => {
      const a = (yaw * Math.PI) / 18000,
        b = (pitch * Math.PI) / 18000
      return [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)]
    }
    const [x, y, z] = angle(finish.face)
    assert(x * turn.x + y * turn.y + z * turn.z > 0.98, JSON.stringify({ turn, start, finish }))
    assert((finish.position[2] - start.position[2]) * Math.sign(turn.z) > 0)
    await capture('turn')
    await p.keyboard.down('Shift')
    // Launch puts the orbital port across the left window. Aim to
    // starboard so the level order gets a clear ray past the station.
    await p.mouse.dblclick(1055, 544)
    await p.keyboard.up('Shift')
    console.log('last input', tx.at(-1))
    await wait(() => messages.self.action === 'move')
    assert.equal(tx.at(-1).op, 'move')
    assert.equal(tx.at(-1).mode, 'level')
    const altitude = (await state()).position[2]
    await wait(() => messages.self.action === 'idle', null, 85000)
    const last = await state()
    assert.equal(last.v, 0)
    assert(Math.abs(last.position[2] - altitude) < 0.15, JSON.stringify({ altitude, last }))
    console.log('PASS steering in 3D and level stop', turn, start, finish, last)
  },
  { gpu: !flat, states: [{}], prepare, touch },
)
