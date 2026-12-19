import { game } from './harness.mjs'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
import { leg, separation } from '../web/astrometry.js'
import { gateKey, gateWay, stars } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const name = small ? 'phone' : flat ? 'flat' : 'wide'
const system = 0,
  to = 35,
  far = stars[0].links[to - stars[0].gates[0]]
const code = '霜隼'
const states = [
  { Career: { chapter: 3, owned: 254, active: 1 } },
  { X: -0.38, Y: 1.42, Z: 0.52, Career: { chapter: 3, owned: 254, active: 2 } },
  { X: -1.87, Y: -1.95, Z: -0.65 },
]
const ids = states.map((_, i) => 'u000000000000070' + i)
await game(
  async (pilot, errors) => {
    const [a, b, c] = await Promise.all(
      ids.map((_, i) => pilot(i ? 1270 : small ? 390 : 1720, i ? 826 : small ? 844 : 1010, i)),
    )
    const key = (u, k) => u.p.keyboard.press(k)
    const pilots = [a, b, c]
    const pair = [a, b]
    const read = (u, fn) => u.p.evaluate(fn)
    const shot = async (u, k, ms = 340) => {
      await u.p.mouse.move(10, 61)
      await u.p.waitForTimeout(ms)
      if (errors.length) throw new Error(errors[0])
      const [w, x, issue, action, phase] = await read(u, () => {
        const container = document.querySelector('#content')
        const problem = Array.from(
          container.querySelectorAll(
            '.wing-cover,.wing-port,.wing-choice,.wing-people,.wing-room,.wing-status,.wing-note,.wing-foot,.wing-tabs',
          ),
        ).find((e) => e.scrollWidth > e.clientWidth + 2)
        return [
          container.clientWidth,
          container.scrollWidth,
          problem?.className || '',
          messages.self.action,
          messages.self.phase,
        ]
      })
      await u.snapshot('wing-' + name + '-' + k)
      console.log(k, w, x, issue, action, phase)
      assert.ok(x <= w + 2 && !issue)
    }
    const op = (u, mode) => u.click('button[data-do=sail][data-mode=' + mode + ']')
    const waitWing = (u, n) => u.wait((n) => messages.fleet.wing?.members.length === n, n)
    const submit = async (u, i) => {
      await key(u, 'f')
      await u.p.fill('#fleetName', code)
      await u.p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members.length === n, i + 1)
      await u.tab('wing')
    }
    for (let i = 0; i < pilots.length; i++) await submit(pilots[i], i)
    await a.p.locator('.wing-ports .wing-port').filter({ hasText: '长夜之冠' }).first().click()
    const q = leg(0, 0, to, 2),
      span = separation(q.au)
    assert.equal(await a.p.locator('.wing-measures b').textContent(), span)
    await shot(a, 'choose')
    await op(a, 'offer')
    await waitWing(b, 1)
    await shot(b, 'invite')
    await op(b, 'join')
    await waitWing(a, 2)
    await shot(a, 'pair')
    await a.wait(() => messages.fleet.wing?.members.every((m) => m.ready))
    assert.equal(await read(a, () => messages.fleet.wing.pace), 2)
    assert.match(
      await a.p.locator('.wing-measures').innerText(),
      new RegExp((q.time - 2.6).toFixed(1)),
    )
    await op(a, 'fire')
    await b.wait(() => messages.fleet.wing?.countdown > 0)
    await shot(b, 'cancel', 120)
    await key(b, 'Space')
    for (const u of pilots) {
      await u.wait(() => !messages.fleet.wing && messages.self.action === 'idle')
      assert.equal(await read(u, () => messages.self.energy), 100)
    }
    await op(a, 'offer')
    await waitWing(b, 1)
    await op(b, 'join')
    await waitWing(a, 2)
    await b.close()
    await shot(b, 'helm')
    await a.wait(() => messages.fleet.wing?.members.every((m) => m.ready))
    await shot(a, 'ready')
    await op(a, 'fire')
    await b.wait(() => messages.fleet.wing?.countdown > 0)
    await shot(b, 'timer', 120)
    await Promise.all(
      pair.map((u) => u.wait(() => messages.self.action === 'cross' && !!messages.self.wing)),
    )
    assert.equal(await read(c, () => messages.self.action), 'idle')
    await a.wait(() => !document.querySelector('#dialog').open)
    for (const [i, u] of pair.entries()) {
      const q = await read(u, () => messages.self)
      assert.equal(q.wing.pace, 2)
      assert.equal(q.class, i + 1)
      assert.deepEqual(
        q.wing.seats.map((r) => r.pilot),
        ids.slice(0, 2),
      )
    }
    await shot(a, 'away')
    await shot(c, 'stay')
    await a.wait(() => messages.self.phase >= 0.24)
    await key(a, 'Shift+h')
    await key(a, 'Alt+h')
    await shot(a, 'group')
    if (!flat) {
      await a.wait(() => !!document.querySelector('canvas[data-formation-eye]'))
      for (const u of pair) {
        const eye = await read(u, () => {
          const canvas = document.querySelector('canvas[data-formation-eye]')
          return (
            canvas && [
              canvas.dataset.formation.split(' ').map(Number),
              canvas.dataset.formationEye.split(' ').map(Number),
              innerWidth,
              innerHeight,
            ]
          )
        })
        console.log('formation', eye)
        assert.equal(eye[0].length, 2)
        assert.ok(Math.max(...eye[0]) > 0)
        for (let i = 0; i < 6; i += 3) {
          assert.ok(
            eye[1][i] > 0 && eye[1][i] < eye[2] && eye[1][i + 1] > 0 && eye[1][i + 1] < eye[3],
          )
          assert.ok(Math.abs(eye[1][i + 2]) < 1)
        }
      }
    }
    await shot(b, 'cross')
    const readings = await Promise.all(
      pilots.map((u) =>
        read(u, () => [
          messages.scene.frame,
          messages.self.phase,
          messages.self.action,
          !!messages.self.wing,
        ]),
      ),
    )
    console.log(span, readings)
    assert.deepEqual(
      readings.map((q) => q[3]),
      [true, true, false],
    )
    for (const row of readings.slice(0, 2))
      assert.ok(
        Math.abs((row[1] - readings[0][1]) * (q.time - 2.6) * 5 - (row[0] - readings[0][0])) < 0.01,
      )
    await a.wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.85, null, Math.ceil(1000*q.time)+2500)
    await shot(a, 'near', 110)
    await Promise.all(
      pair.map((u) =>
        u.wait((to) => messages.scene.sector.orbit === to && messages.self.action === 'idle', to),
      ),
    )
    await shot(a, 'gate')
    await shot(b, 'escort')
    assert.equal(await read(a, () => !!document.querySelector('canvas[data-formation]')), false)
    const results = await Promise.all(
      pilots.map((u) =>
        read(u, () => {
          const e = messages.scene.entities.find((e) => e.id === messages.self.id)
          const gate = messages.scene.entities.find((e) => e.kind === 'gate')
          return [
            messages.scene.sector.id,
            messages.scene.sector.orbit || 0,
            gate?.id || '',
            e.x,
            e.y,
            e.z || 0,
            messages.self.wing ?? null,
            gate?.rimM,
          ]
        }),
      ),
    )
    console.log('positions', results)
    for (const row of results.slice(0, 2)) {
      assert.deepEqual(row.slice(0, 3), [system, to, gateKey(system, far)])
      const first = await checkGateCoast(pair[results.indexOf(row)].p,system,row[2],7.8)
      assert.equal(first.drop.exit,100)
      const after = Math.hypot(row[3] + 7.8, row[4] - 10.4, row[5]) - row[7] / 1000
      assert.ok(after < 7.8 && after > 7, JSON.stringify(row))
      assert.equal(row[6], null)
    }
    assert.deepEqual(results[2].slice(0, 3), [0, 0, ''])
    console.log(
      'PASS consent, abort, slowest pace, two coordinated arrivals, observer left in port, manual gate',
    )
  },
  { states, pilotIds: ids, gpu: !flat, prepare: watchGateArrivals },
)
