import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { quayLines, azimuth } from '../web/quayline.js'
import { initialYaw } from '../web/proportions.js'
const doors = JSON.parse(readFileSync('internal/sim/port_lanes.json', 'utf8'))
const mode = process.argv[2] || 'city'
const small = process.argv.includes('--small')
const onDeck = mode === 'pier'
const fixture = await chartworld(onDeck ? 'precinct-transfer' : 'precinct-map')
fixture.pilotNames = ['江亭', '海烟', '荧光']
const kind = mode === 'yard' ? 5343 : 5334
const calc = (item, bearing) => quayLines({ item, doors: doors[item - 5332] }, bearing)
const mod = (n, d) => ((n % d) + d) % d
for (let item = 5332; item <= 5345; item++) {
  for (const face of [0, 1, 83, 107, 180, 359, 360]) {
    const lines = calc(item, face)
    for (const [i, row] of lines.entries()) {
      const [x, y, z, dx, dy] = doors[item - 5332][i]
      const old = Math.atan2(dx, dy)
      const delta = item <= 5343 ? Math.PI - (face * Math.PI) / 180 - initialYaw : 0
      assert.equal(row.angle, mod(Math.round(((old - delta) * 18000) / Math.PI), 36000) || 36000)
      assert(Math.abs(Math.hypot(...row.exit) - 1) < 1e-7)
      assert(Math.abs(row.exit[2] - z) < 1e-10)
      assert(
        Math.abs(
          (row.exit[0] - row.start[0]) * row.axis[1] - (row.exit[1] - row.start[1]) * row.axis[0],
        ) < 1e-6,
      )
      assert(Math.abs(x * dy - y * dx - (row.pos[0] * row.axis[1] - row.pos[1] * row.axis[0])) < 1e-8)
    }
  }
}
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, ...(small ? [390, 844] : [1660, 1000]))
    const { p, wait, read } = a
    const shot = async (label) => {
      await p.waitForTimeout(240)
      const over = await read(() =>
        [
          ...document.querySelectorAll(
            '.pl-controls,.pl-pier,.pl-sheet,.pl-rail,.pl-board,.bay-pilot,.berth-address',
          ),
        ]
          .filter(
            (q) =>
              q.clientWidth &&
              (q.scrollWidth > q.clientWidth + 2 || q.getBoundingClientRect().right > innerWidth + 2),
          )
          .map((q) => [
            q.className,
            q.clientWidth,
            q.scrollWidth,
            Math.round(q.getBoundingClientRect().right),
          ]),
      )
      await a.snapshot(mode + '-' + label)
      assert.deepEqual(over, [])
    }
    try {
      if (mode === 'transit') {
        await wait(
          () => messages.self?.docked && messages.brief?.citadels?.some((q) => q.name === '浮云船坞'),
        )
        const [x, y] = await read(() =>
          ['海岬前港', '浮云船坞'].map((name) => messages.brief.citadels.find((q) => q.name === name)),
        )
        await p.keyboard.press('d')
        await wait(() => !messages.self.docked)
        await a.click('#sky-index')
        await a.click('[data-sk-tab=citadels]')
        for (const site of [y, x, y]) {
          const row = p.locator('[data-sk-berth="' + site.id + '"]')
          await row.click({ button: 'right' })
          assert.equal(await row.getAttribute('aria-pressed'), 'true')
          assert.equal(await p.locator('[data-sk-berth][aria-pressed=true]').count(), 1)
        }
        await shot('chart')
        await a.click('[data-sky-op=citadelDock]')
        await wait(
          () => messages.self?.action === 'cross' && messages.self.inbound?.port?.id,
          null,
          120000,
        )
        const leg = await read(() => messages.self.inbound)
        assert.equal(leg.port.id, 'yard-' + y.id.toString(16))
        const door = leg.pier
        assert(door?.berth, 'no exit line ' + JSON.stringify(leg))
        assert.deepEqual(door.out, [calc(y.variant, 271)[door.berth - 1].angle, 0])
        console.log('arrival', door, leg.gap)
        await wait(() => messages.self.phase > 0.83 && messages.self.action === 'cross', null, 110000)
        await shot('flight')
        await wait(() => messages.self.action === 'dock' || messages.self.docked, null, 100000)
        if (leg.gap > 1070) {
          const tip = await read(
            () => messages.scene.entities.find((e) => e.id === messages.self.id)?.face,
          )
          assert.equal(tip[1], 0)
          assert(Math.abs(mod(tip[0] - door.out[0], 36000) - 18000) <= 2)
          await p.waitForSelector('.berth-bar[data-pier="' + door.berth + '"]')
          await shot('landing')
        }
        await wait((id) => messages.self.docked && messages.self.citadel === id, y.id, 180000)
        await shot('arrived')
        console.log(
          'PASS two facilities on one orbital address, independent selection, approach',
          door.berth,
        )
      } else if (onDeck) {
        await wait(
          () => messages.self.docked && messages.self.pier && document.querySelector('.bay-pilot'),
        )
        const { berth, total, out } = await read(() => messages.self.pier)
        assert.equal(total, 3)
        const home = await read(() =>
          messages.brief.citadels.find((e) => e.id === messages.self.citadel),
        )
        const claim = calc(home.variant, 83)[berth - 1]
        assert.deepEqual(out, [claim.angle, 0])
        const text = await p.innerText('.bay-pilot')
        assert(text.includes(azimuth(out[0])))
        await shot('clearance')
        await wait(() => !messages.self.portClock?.hold)
        await p.keyboard.press('d')
        await wait(
          () =>
            !messages.self.docked &&
            messages.scene.entities.some((e) => e.id === messages.self.id && !e.docked && e.face?.[0]),
        )
        const hull = await read(() => messages.scene.entities.find((e) => e.id === messages.self.id))
        assert.deepEqual(hull.face, out)
        const [x, y, z] = home.pad
        const [dx, dy] = claim.axis
        const [ox, oy, oz] = claim.pos.map((n) => n * 45)
        assert(Math.abs((hull.x - x - ox) * dy - (hull.y - y - oy) * dx) < 0.02)
        assert(Math.abs(hull.z - z - oz) < 0.02)
        await shot('hull')
        console.log('PASS released from', home.name, berth, azimuth(out[0]))
      } else {
        await a.shortcut('stead', 'o')
        await a.hit('postTab', '部署')
        await a.pick('base:select', kind)
        await a.pick('placeBody', 10)
        await wait(
          (n) =>
            document.querySelector('[data-cmd=plotEdit]') &&
            messages.workshop.pages.stead.survey?.chart?.item === n &&
            messages.workshop.pages.stead.survey?.planet === 10,
          kind,
        )
        await a.hit('plotEdit')
        await p.waitForSelector('.pl-board canvas[data-mounted=cast]')
        await wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course)
        const sheet = async () => (await a.peek()).pages.stead.survey.chart
        const body = await sheet()
        assert.deepEqual(body.doors, doors[kind - 5332])
        const n = body.doors.length
        await shot('layout')
        await a.hit('plotPorts')
        await wait((q) => Number(document.querySelector('.pl-board canvas').dataset.lanes) === q, n)
        const check = async (i, bearing) => {
          const target = calc(kind, bearing)[i]
          await wait(
            ([idx, angle]) => {
              const q = document.querySelector('.pl-pier')
              return Number(q?.dataset.portal) === idx + 1 && Number(q?.dataset.bearing) === angle
            },
            [i, target.angle],
          )
        }
        const original = body.course
        await check(0, original.bearing)
        await shot('first')
        for (let i = 1; i <= n; i++) {
          await a.hit('plotGate', '›')
          await check(i % n, original.bearing)
          if (mode === 'city' && !small) await shot('bay-' + (i % n))
        }
        await a.hit('plotGate', '‹')
        await check(n - 1, original.bearing)
        await a.hit('plotView', '俯视')
        await shot('plan')
        await a.hit('plotView', '侧视')
        await shot('side')
        assert.deepEqual((await sheet()).course, original)
        await a.hit('plotRotate', '↻')
        const next = mod(original.bearing + 15, 360)
        await wait((b) => messages.workshop.pages.stead.survey.chart.course?.bearing === b, next)
        await check(n - 1, next)
        await a.hit('plotGate', '›')
        await shot('turned')
        await a.hit('plotPorts')
        await wait(
          () =>
            !document.querySelector('.pl-pier') &&
            !document.querySelector('.pl-board canvas').dataset.lanes,
        )
        assert.deepEqual((await sheet()).course, { ...original, bearing: next })
        await shot('return')
        console.log('PASS aligned', kind, n, 'doors', original.bearing, next, small)
      }
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        'client',
        await read(() => [
          messages.self?.action,
          messages.self?.pier,
          document.querySelector('.pl-pier')?.outerHTML?.slice(0, 310),
          document.querySelector('.ct-signal')?.textContent,
        ]),
        errors.slice(0, 4),
      )
      await a.snapshot(mode + '-failure')
      throw e
    }
  },
  { ...fixture, gpu: true, touch: small, serverBinary: process.env.SW_SYSTEM_SERVER },
)
