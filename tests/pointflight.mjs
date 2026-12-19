import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { entryPair } from './fieldseat.mjs'
const ids = ['u0000000000017591', 'u0000000000017592']
const touch = process.argv.includes('--touch')
const sent = []
async function prepare(p) {
  p.on('websocket', (socket) =>
    socket.on('framesent', (event) => {
      if (typeof event.payload !== 'string') return
      const c = JSON.parse(event.payload)
      if (['move', 'cruise', 'stop', 'approach', 'slip', 'dock', 'jump', 'lock', 'attack'].includes(c.op))
        sent.push(c)
    }),
  )
  await p.route('**/orbit.js', async (r) => {
    const f = await r.fetch(),
      src = await f.text()
    const tag = '    const nose = place({}, ship.localToWorld'
    assert(src.includes(tag))
    await r.fulfill({
      response: f,
      body: src.replace(
        tag,
        `
    if (s.me) {
      window.instrumentReady = dial?.ease === 1
      window.projectDeck = (x,y,z) => {
        const world = {x:rendered.x+x,y:rendered.y+y,z:(rendered.z||0)+z}
        const v=projectLocal(world)
        return [v.x/v.depth,v.y/v.depth]
      }
    }
    ` + tag,
      ),
    })
  })
}
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const { p, click, wait, snapshot } = await pilot(touch ? 390 : 1536, touch ? 844 : 930, 0)
    const phase = (stage) =>
      wait((stage) => (document.querySelector('#viewport').dataset.steering || '') === stage, stage, 4800)
    const ready = () => wait(() => window.instrumentReady === true)
    const pick = async (x, y) =>
      touch ? p.touchscreen.tap(Math.round(x), Math.round(y)) : p.mouse.click(x, y)
    const key = (code) => p.keyboard.press(code)
    const shot = (s) => snapshot((touch ? 'touch-' : 'desktop-') + s)
    const info = () =>
      p.evaluate(() => ({
        input: document.activeElement.id,
        steering: document.querySelector('#viewport').dataset.steering,
        action: messages.self.action,
        speed: messages.self.speed,
        point: messages.self.helm?.point,
        mark: document.querySelector('#range-console').hidden,
      }))
    const selection = '#rows [data-select=o14-a3]'
    const button = '[data-point-helm]'
    try {
      if (touch) await click('[data-act=collapseList]')
      await click(selection)
      if (touch) await p.locator('#range-toggle').tap()
      else await key('Control+d')
      await ready()
      await p.waitForTimeout(360)
      const start = touch ? [237, 413] : [810, 468]
      const [x, y] = start
      const lift = touch ? 57 : 127
      const begin = async () => {
        if (touch) await p.locator(button).tap()
        else {
          await p.mouse.move(x, y)
          await p.keyboard.down('q')
        }
        await phase('bearing')
      }
      await begin()
      await shot('bearing')
      await pick(x, y)
      await phase('tilt')
      assert.equal((await info()).action, 'idle')
      assert.equal(sent.length, 0)
      if (touch) await p.locator(button).tap()
      else {
        await key('Escape')
        await p.keyboard.up('q')
      }
      await phase('')
      assert(!(await info()).mark)
      assert.equal(sent.length, 0)
      if (!touch) {
        await begin()
        await pick(x, y)
        await phase('tilt')
        await p.keyboard.up('q')
        await phase('')
        await begin()
        await p.mouse.click(x, y, { button: 'right' })
        await p.keyboard.up('q')
        await phase('')
        assert(await p.locator('#context').isHidden())
        assert.equal(sent.length, 0)
      }
      await begin()
      await pick(x, y)
      await phase('tilt')
      if (!touch) await p.mouse.move(x + 9, y - lift, { steps: 16 })
      await p.waitForTimeout(320)
      await shot('tilt')
      assert.equal(sent.length, 0)
      await pick(x + 9, y - lift)
      if (!touch) await p.keyboard.up('q')
      await phase('')
      await wait(() => messages.self.action === 'move' && messages.self.helm?.point)
      const initial = await info()
      const origin = entryPair()[0]
      const v = sent[0]
      console.log('plot', initial, v)
      assert.equal(sent.length, 1)
      assert.equal(v.op, 'move')
      assert.equal(v.mode, 'offset')
      assert.equal(v.origin, 1)
      assert.equal(v.item, 14)
      const length = Math.hypot(v.x, v.y, v.z)
      assert(length > 0.005 && v.z > 0)
      const angle = Math.asin(v.z / length)
      assert(Math.abs(angle - ((lift - 3) * Math.PI) / (2 * (touch ? 844 : 930) * 0.29)) < 1e-6)
      for (const [i, component] of ['X', 'Y', 'Z'].entries()) {
        assert(
          Math.abs(initial.point.at[i] / 1e6 - origin[component] - v[component.toLowerCase()]) < 0.00001,
        )
      }
      if (!touch) {
        const flat = [v.x / Math.cos(angle), v.y / Math.cos(angle)]
        const pix = await p.evaluate((xy) => projectDeck(...xy, 0), flat)
        assert(Math.hypot(pix[0] - x, pix[1] - y) < 1.5, JSON.stringify({ pix, x, y }))
      }
      await wait(() => messages.self.speed > 70)
      await shot('course')
      assert.equal(peer.self.action, 'idle')
      assert.equal(peer.self.helm?.point, undefined)
      assert.equal(sent.length, 1)
      if (touch) {
        await key('Space')
        await wait(() => messages.self.action === 'idle')
      } else {
        await key('Control+d')
        await wait(() => !window.instrumentReady)
        await p.waitForTimeout(1080)
        await shot('helm')
        await wait(
          () => messages.self.action === 'idle' && !messages.self.helm?.point && !messages.self.speed,
          null,
          40000,
        )
        assert.equal(sent.length, 1)
        await click(selection)
        await key('q')
        await wait(() => messages.self.action === 'approach' && messages.self.target === 'o14-a3')
        assert.equal(sent.length, 2)
        assert.equal(sent.at(-1).op, 'approach')
        await key('Space')
        await wait(() => messages.self.action === 'idle')
        await p.keyboard.down('q')
        await click('#rows [data-select="' + ids[1] + '"]')
        await p.keyboard.up('q')
        await wait((id) => messages.self.action === 'approach' && messages.self.target === id, ids[1])
        assert.equal(sent.filter((c) => c.op === 'move').length, 1)
        await key('Space')
        await wait(() => messages.self.action === 'idle')
        await p.mouse.move(482, 508)
        await p.keyboard.down('q')
        await phase('bearing')
        await p.mouse.dblclick(482, 508, { delay: 20 })
        await p.keyboard.up('q')
        await phase('')
        await wait(() => messages.self.action === 'move')
        assert.equal(sent.filter((c) => c.op === 'move').length, 2)
        assert.equal(sent.filter((c) => c.op === 'cruise').length, 0)
        assert.equal(sent.at(-1).z, 0)
      }
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        touch ? 'touch' : 'desktop',
        'offset, altitude, movement, isolation, cancellation',
        sent.map((x) => x.op),
      )
    } catch (err) {
      console.log(
        await info(),
        sent.map((x) => x.op),
        errors.slice(0, 2),
      )
      throw err
    } finally {
      peer.close()
    }
  },
  { states: entryPair(), pilotIds: ids, prepare, touch, serverBinary: process.env.SW_SYSTEM_SERVER },
)
