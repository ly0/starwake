import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { markerAngle } from '../web/flightdial.js'
import { changeOfCourse } from '../web/keelpanel.js'
import assert from 'node:assert/strict'
const earlier = process.env.SW_EARLIER_KEEL
const flat = process.argv.includes('--flat')
const small = process.argv.includes('--touch')
const tag = 'keel-' + (small ? 'phone' : flat ? 'chart' : 'view')
const ids = ['u0000000000009131', 'u0000000000009132', 'u0000000000009133']
const inputs = []
const prepare = async (p) => {
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const c = JSON.parse(payload)
      if (['cruise', 'stop', 'move', 'hold', 'trim'].includes(c.op)) inputs.push([c.op, c.value])
    }),
  )
  await p.addInitScript(() => {
    window.sightings = []
    window.testOnSnapshot = (q) => {
      const k = messages.self?.helm?.keel
      if (!q.skims || !k || sightings.at(-1)?.event.frame === k.frame) return
      const { self, scene } = messages
      sightings.push({
        event: k,
        hull: self.hull,
        shield: self.shield,
        action: self.action,
        visible: scene.skims,
        at: scene.frame,
        drift: self.speed,
      })
    }
  })
}
await game(
  async (pilot, errors, companion, upgrade) => {
    if (earlier) {
      const oldB = await companion(1)
      const old = await pilot(1280, 800, 0)
      await old.click('#rows [data-select="' + ids[1] + '"]')
      await old.p.keyboard.press('Alt+r')
      await old.wait(() => !document.querySelector('#passing').hidden)
      assert.equal(await old.p.evaluate(() => testKeel), false)
      assert.equal(await old.p.locator('.close-pass').count(), 0)
      assert.equal(await old.p.locator('#keel-readout').isVisible(), false)
      await old.p.close()
      oldB.close()
      const pilots = (await upgrade()).sort((a, b) => a.X - b.X)
      assert.deepEqual(
        pilots.map((s) => [s.X, s.Y, s.Z]),
        [
          [10, 35, 13],
          [16, 35, 14],
          [21.52, 35.062, 13.054],
        ],
      )
      assert.deepEqual(
        pilots.map((s) => s.Credits),
        [28500, 28500, 28500],
      )
      assert.deepEqual(pilots.find((s) => s.X > 20).Career.installed[0], [5, 0, 0, 0, 0, 0])
      assert(!/"(keel|skims|wake)"/.test(JSON.stringify(pilots)))
      console.log(
        'PASS old cockpit protocol without moving-hull feature, signed checkpoint retained positions and fit',
      )
    }
    const b = await companion(1)
    const observer = await companion(2, 's1')
    const { p, wait, snapshot } = await pilot(small ? 390 : 1600, small ? 844 : 958, 0)
    assert.equal(await p.evaluate(() => testKeel), true)
    const shot = (name) => snapshot(tag + '-' + name)
    const press = (key) => p.keyboard.press(key)
    const choose = async (q) => (small ? p.locator(q).first().tap() : p.locator(q).first().click())
    const hold = (ms) => p.waitForTimeout(ms)
    const status = async (label) =>
      console.log(
        label,
        ...(await p.evaluate(() => [
          messages.self.speed,
          messages.self.action,
          document.querySelector('.pass-status')?.textContent,
          document.querySelector('#keel-readout')?.innerText,
        ])),
      )
    // Read the two streams independently. A frame may already be gone
    // from one connection by the time the other one receives it.
    const samples = []
    const publicFrames = new Map()
    b.onSnapshot = () => {
      const k = b.self.helm?.keel
      if (k && samples.at(-1)?.frame !== k.frame) samples.push(k)
    }
    observer.onSnapshot = (q) => {
      if (q.skims) publicFrames.set(q.frame, { shared: q.skims, private: observer.self.helm?.keel || null })
    }
    try {
      const stats = await p.evaluate(() => [messages.self.hull, messages.self.shield, messages.self.credits])
      await hold(840)
      if (await p.locator('#overview.collapsed').count()) await choose('[data-act=collapseList]')
      await choose('#rows [data-select="' + ids[1] + '"]')
      await choose('#subject .meet-link')
      await wait(() => document.querySelector('#passing:not([hidden])'))
      await choose('[data-path=current]')
      if (!flat) {
        await choose('[data-pass=pair]')
        await wait(() => document.querySelector('#world').dataset.wing === 'true')
      }
      if (small && (await p.locator('#overview:not(.collapsed)').count()))
        await choose('#overview [data-act=collapseList]')
      const r = await p.locator('.speed').boundingBox()
      const angle = ((markerAngle(84) - 90) * Math.PI) / 180
      const dial = [
        r.x + r.width * (0.5 + (Math.cos(angle) * 66) / 160),
        r.y + r.height * (0.5 + (Math.sin(angle) * 66) / 160),
      ]
      if (small) await p.touchscreen.tap(...dial)
      else await p.mouse.click(...dial)
      await wait(() => messages.self.action === 'cruise', null, 3500)
      b.send('cruise', { mode: 'along', value: 49, x: -1, y: 0, z: 0, origin: 1 })
      await status('launch')
      await wait(
        () => document.querySelector('[data-path=current]')?.classList.contains('close-pass'),
        null,
        13500,
      )
      await status('predicted approach')
      await shot('advice')
      await wait(() => {
        const a = messages.scene.entities.find((e) => e.id === messages.self.id),
          b = messages.scene.entities.find((e) => e.id === 'u0000000000009132')
        return b.x - a.x < 2.35
      })
      b.send('stop')
      await press('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 100)
      await status('cut')
      await wait(() => sightings.length > 0, null, 5000)
      await wait(() => !document.querySelector('#keel-readout').hidden)
      if (!flat) await wait(() => +document.querySelector('#world').dataset.keelShells >= 2, null, 2400)
      await hold(100)
      await shot('contact')
      await status('deflected')
      await hold(1070)
      await shot('log')
      const [one] = await p.evaluate(() => sightings)
      assert(one.event.before[0] > 0)
      assert(one.event.after[1] < 0 && one.event.after[2] < 0)
      assert.equal(one.event.peer, ids[1])
      assert.equal(one.event.mass, 1200000)
      assert.equal(one.event.count, 1)
      assert.equal(one.action, 'idle')
      assert.equal(one.hull, stats[0])
      assert.equal(one.shield, stats[1])
      assert.equal(samples.length, 1)
      const k = samples[0]
      assert.equal(publicFrames.size, 1)
      const { shared, private: localData } = publicFrames.get(k.frame)
      assert.equal(k.peer, ids[0])
      assert.equal(k.mass, 1584000)
      assert.equal(k.frame, one.event.frame)
      assert.equal(k.at, one.event.at)
      assert.equal(localData, null)
      assert.deepEqual(shared, one.visible)
      assert.deepEqual(Object.keys(shared[0]).sort(), ['a', 'axis', 'b', 'point', 'power'])
      for (let i = 0; i < 3; i++) {
        const residual =
          (one.event.after[i] - one.event.before[i]) * one.event.mass + (k.after[i] - k.before[i]) * k.mass
        assert(Math.abs(residual) <= one.event.mass + k.mass)
      }
      assert.equal(await p.locator('#world').getAttribute('data-keel-shells'), null)
      assert.equal(await p.evaluate(() => messages.self.credits), stats[2])
      assert.equal(await p.evaluate(() => sightings.length), 1)
      await wait(() => document.querySelector('#keel-readout').hidden, null, 5400)
      assert.deepEqual(
        inputs.map((c) => c[0]),
        ['cruise', 'stop'],
      )
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        tag,
        'two coasting pilots, impulse, public S1, private S3, no extra order',
        JSON.stringify({ one, other: k, change: changeOfCourse(one.event), inputs }),
      )
    } catch (e) {
      await status('halt')
      await shot('halt')
      console.log(
        'orders',
        JSON.stringify(inputs),
        'samples',
        JSON.stringify(samples).slice(0, 420),
        errors.slice(0, 3),
      )
      throw e
    } finally {
      await b.close()
      await observer.close()
    }
  },
  {
    prepare,
    serverBinary: earlier ? resolve(earlier) : undefined,
    pilotIds: ids,
    pilotNames: ['青岚', '松弦', '望台'],
    states: [
      { X: 10, Y: 35, Z: 13, Face: [9000, 0] },
      {
        X: 21.52,
        Y: 35.062,
        Z: 13.054,
        Face: [27000, 0],
        Career: { active: 0, devices: 1 << 5, installed: [[5]] },
      },
      { X: 16, Y: 35, Z: 14 },
    ],
    touch: small,
    gpu: !flat,
  },
)
