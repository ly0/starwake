// Only native browser actions and the server's published grid drive travel.
import assert from 'node:assert/strict'
import { coastFrame } from './coastframe.mjs'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
import { resolve } from 'node:path'
import { prepare, record, encode, chapters } from './capture.mjs'
const film = process.env.SW_POLAR
const gate = gateWay(0, 16)
const flat = process.argv.includes('--flat')
const small = process.argv.includes('--small')
const old = process.argv.includes('--legacy')
const full = process.argv.includes('--fresh')
const serverBinary = old ? resolve(process.argv[process.argv.indexOf('--legacy') + 1]) : undefined
const name = full ? 'fresh' : old ? 'old' : small ? 'phone' : flat ? 'flat' : 'pc'
const ids = ['u0000000000000790', 'u0000000000000791']
const fix = (name, z, orbit = gate) => ({ id: 0, orbit, name, x: -7.8, y: 10.4, z })
const markers = full
  ? [fix('门顶', 100), fix('门底', -100)]
  : old
    ? [fix('合流', 12)]
    : [fix('站外', 100, 0), fix('门底', -100), fix('近点', 49.95), fix('临界点', 50), fix('门顶', 100)]
const states = [
  full ? {} : { Orbit: gate, X: -7.8, Y: 10.4, Z: old ? -9 : -100, Career: { chapter: 4, markers } },
  { Orbit: gate, X: 2, Y: 3, Z: 3 },
]
await game(
  async (pilot, errors, companion) => {
    const watch = await companion(1, 's3')
    const { p, click, action, snapshot, wait, close } = await pilot(
      ...(small ? [390, 844] : [1920, 1080]),
      0,
    )
    const key = (v) => p.keyboard.press(v)
    const pos = () =>
      p.evaluate(() => {
        const q = messages.scene.entities.find((e) => e.id === messages.self.id)
        return [q.x, q.y, q.z || 0, messages.scene.sector.orbit || 0, messages.self.action]
      })
    const shot = async (label, delay = 1000) => {
      await p.mouse.move(1, 10)
      await p.waitForTimeout(film ? delay : 152)
      if (errors.length) throw Error(errors[0])
      await snapshot('polar-' + name + '-' + label)
    }
    const choose = async (i) => {
      await click('.markerrow[data-index="' + i + '"]')
      await wait((n) => document.querySelector('.pin-title h3')?.textContent === n, markers[i].name)
    }
    const can = async (yes) => assert.equal(await p.locator('[data-do=slipMark]').count(), yes ? 1 : 0)
    const goto = async (i) => {
      await key('Shift+b')
      await choose(i)
      await can(true)
    }
    const peer = () => watch.scene.entities.find((q) => q.id === ids[0])
    const check = () => {
      const q = peer()
      assert(q && !q.target)
      assert(!JSON.stringify(watch.scene).includes('门顶'))
    }
    if (full) {
      const track = async () =>
        coastFrame(...(await p.evaluate(() => [messages.scene, messages.brief.stats.drive])))
      const observe = () => p.evaluate(() => {
        const { self, scene } = messages
        const { x, y, z } = scene.entities.find((e) => e.id === self.id)
        return { frame: scene.frame, speed: self.speed || 0, x, y, z, way: scene.sector.orbit }
      })
      const saved = []
      const leg = async (to, lane) => {
        await click('#tabs [data-filter=system]')
        await click('#directory-tabs [data-directory="' + (to ? 0 : 1) + '"]')
        await click('#rows [data-address="' + (to ? 16 : 0) + '"]')
        await click('#subject [data-flyto=landing]')
        await click('#approach-plan [data-fp-side="' + lane + '"]')
        await p.locator('#approach-plan input').press('End')
        await wait(() => document.querySelector('.fp-lane')?.dataset.range === '100')
        await click('#approach-plan [data-begin]')
        await wait(() => messages.self.action === 'cross')
        const coast = await track()
        await wait(
          (way) => messages.self.action === 'idle' && (messages.scene.sector.orbit || 0) === way,
          to,
          (await p.evaluate(() => messages.self.inbound.ticks)) * 200 + 5000,
        )
        console.log('leg', await pos())
        if (to) {
          const sign = lane === 2 ? 1 : -1
          const first = await observe()
          const drift = coast(first.frame)
          assert.deepEqual([first.x, first.y, first.way], [-7.8, 10.4, gate])
          assert.ok(first.speed > 0)
          assert.equal(first.speed, drift.speed)
          assert.ok(Math.abs(sign * first.z + drift.km - 101.333) < .0051)
          // Saving a position records the ship, not its intended drop.
          // Wait out the coast so the reloaded bookmark has an exact oracle.
          await wait(() => !messages.self.speed)
          const stopped = await observe()
          assert.ok(Math.abs(sign * stopped.z + coast().km - 101.333) < .0051)
          assert.ok(sign * stopped.z < sign * first.z)
          saved.push(stopped.z)
        }
      }
      await wait(() => messages.self.action === 'idle')
      assert.equal((await pos())[3], 0)
      assert(!peer())
      assert.equal(await p.evaluate(() => messages.brief.career.markers?.length || 0), 0)
      const save = async (i) => {
        await key('Shift+b')
        await p.fill('#markName', markers[i].name)
        await p.locator('#markName').press('Enter')
        await wait((n) => messages.brief.career.markers?.length === n, i + 1)
        await close()
      }
      await leg(gate, 2)
      await save(0)
      await leg(0, 0)
      await leg(gate, 3)
      await save(1)
      await p.reload()
      await wait(
        () =>
          messages.self &&
          messages.brief?.career.markers?.length === 2 &&
          document.querySelector('#dossier button'),
      )
      const restored = await p.evaluate(() => messages.brief.career.markers)
      assert.deepEqual(restored.map(({ name, orbit }) => [name, orbit]), [
        ['门顶', gate],
        ['门底', gate],
      ])
      for (const [i, q] of restored.entries()) {
        assert.ok(Math.abs(q.z - saved[i]) < .00051, JSON.stringify({ q, saved }))
      }
      await goto(0)
      await wait(() => document.querySelector('.pin-stats')?.innerText.includes('不会过门'))
      await shot('both')
      await action('slipMark')
      await wait(() => messages.self.action === 'align')
      await wait(() => messages.self.action === 'slip' && messages.self.phase > 0.4)
      const slip = await track()
      check()
      await wait(() => messages.self.action === 'idle')
      const end = await observe()
      const drift = slip(end.frame)
      assert.deepEqual([end.x, end.y, end.way], [-7.8, 10.4, gate])
      assert.equal(end.speed, drift.speed)
      assert.ok(Math.abs(end.z - drift.km - restored[0].z) < .00051, JSON.stringify({ end, drift, restored }))
      console.log(
        'PASS empty log, station to gate above, station back to gate below, save both, rejoin, private fix after coasting from 100 km above the rim',
      )
      return
    }
    await key('Shift+b')
    await wait((n) => document.querySelectorAll('.markerrow').length === n, markers.length)
    if (old) {
      await choose(0)
      await can(false)
      await action('moveMark')
      await wait(() => messages.self.action === 'move')
      console.log('PASS previous server, ordinary approach available')
      return
    }
    console.log(name, await pos())
    for (const i of [0, 1, 2, 3, 4]) {
      await choose(i)
      await can(i >= 3)
    }
    if (!flat && !small && !film) {
      for (const width of [320, 365, 390, 455, 585, 760, 813, 890, 919, 1030, 1300, 1440, 1920]) {
        await p.setViewportSize({ width, height: width === 1920 ? 1080 : 780 })
        await p.waitForTimeout(160)
        const result = await p.evaluate(() =>
          [
            '#content',
            '.pinboard',
            '.pin-detail',
            '.pin-actions',
            '.pin-stats',
            '.pin-info',
            '.pin-cost',
          ].flatMap((sel) => {
            const t = document.querySelector(sel)
            return t.scrollWidth > t.clientWidth + 2 ? [[sel, t.scrollWidth, t.clientWidth]] : []
          }),
        )
        assert.deepEqual(result, [], String(width) + ' ' + JSON.stringify(result))
      }
    }
    await action('moveMark')
    await wait(() => messages.self.action === 'move')
    await key('Space')
    await wait(() => messages.self.action === 'idle')
    // Cancelling thrust retains velocity. Return to the exact saved point,
    // including on ticks where the public position is still rounded.
    const returnToBottom = async () => {
      if ((await pos())[2] === -100 && !(await p.evaluate(() => messages.self.speed))) return
      await key('Shift+b')
      await choose(1)
      await action('moveMark')
      await wait(
        () =>
          messages.scene.entities.find((e) => e.id === messages.self.id).z === -100 &&
          messages.self.action === 'idle' &&
          messages.self.speed === 0,
      )
    }
    await returnToBottom()
    await goto(4)
    await action('slipMark')
    await wait(() => messages.self.action === 'align' && messages.self.speed >= 350)
    await key('Space')
    await wait(() => messages.self.action === 'idle')
    const coast = await pos()
    const cut = await p.evaluate(() => messages.self.speed)
    assert(cut > 0 && coast[2] > -100 && coast[2] < -97)
    await wait((v) => messages.self.speed < v * 0.8, cut)
    const drifting = await pos()
    assert(drifting[2] > coast[2] && drifting[2] < coast[2] + cut * 0.0018 + 0.005)
    assert.deepEqual([drifting[0], drifting[1], ...drifting.slice(3)], [-7.8, 10.4, gate, 'idle'])
    console.log('coasting on Z', coast[2], drifting[2], cut)
    await returnToBottom()
    assert.deepEqual(await pos(), [-7.8, 10.4, -100, gate, 'idle'])
    assert.equal(await p.evaluate(() => messages.self.energy), 100)
    const fly = async (mark) => {
      const trip = async (i, z) => {
        const label = markers[i].name
        mark('选取' + label + '航标')
        await goto(i)
        await p.locator('[data-do=slipMark]').scrollIntoViewIfNeeded()
        await shot(label + '-select', 2000)
        if (small) await p.locator('[data-do=slipMark]').tap()
        else await action('slipMark')
        await wait(() => messages.self.action === 'align')
        await wait((q) => document.querySelector('#banner').innerText.includes(q), label)
        console.log(label, await p.locator('#banner').innerText())
        // Distance to the private fix decreases throughout alignment.
        const [shown, actual] = await p.evaluate(
          (target) => [
            Number(document.querySelector('#banner').innerText.match(/距航标\s*([\d.]+) km/)?.[1]),
            Math.abs(messages.scene.entities.find((e) => e.id === messages.self.id).z - target),
          ],
          z,
        )
        assert(shown < 200.2 && shown > 197 && Math.abs(shown - actual) < 0.012, shown + ' / ' + actual)
        await shot(label + '-align', 640)
        check()
        await wait(() => messages.self.action === 'slip')
        mark('沿垂直轴穿越 200 km')
        await wait(() => messages.self.phase > 0.22)
        check()
        const mid = await pos()
        assert(Math.abs(mid[2]) < 100 && mid[3] === gate)
        await shot(label + '-speed', 220)
        console.log('mid', mid, await p.locator('#banner').innerText())
        await key('Space')
        await wait(() => messages.self.action === 'idle')
        const [x, y, at, grid, state] = await pos()
        assert.deepEqual([x, y, grid, state], [-7.8, 10.4, gate, 'idle'])
        assert.ok(Math.abs(at) >= 100 && Math.abs(at - z) <= .07)
        assert(await p.evaluate(() => messages.self.energy >= 65 && messages.self.energy < 100))
        assert.ok(await p.evaluate(() => messages.self.speed > 0 && messages.self.speed <= 100))
        assert.match(await p.locator('#banner').innerText(),/惯性减速/)
        await p.waitForTimeout(370)
        check()
        assert.ok((peer().z - z) * Math.sign(z) > 0 && Math.abs(peer().z-z) < .19)
        mark(label + '观测点')
        await key('Alt+v')
        await key('5')
        await wait(() => document.querySelector('#quay').dataset.view === 'glass')
        await shot(label + '-view', 2100)
        const measured = parseFloat(await p.locator('#quay [data-rd-text=distance]').innerText())
        const current = (await pos())[2]
        assert.ok(Math.abs(Math.abs(current)-1.333-measured) <= .02)
        await wait(() => !messages.self.speed)
        const stepsToRest = Math.floor(Math.log(100 / .5) * 1.8 * 5) + 1
        const drift = .18 * -Math.expm1(-stepsToRest / 9)
        assert.ok(Math.abs((await pos())[2] - z - Math.sign(z)*drift) < .000001)
        await key('Escape')
      }
      await trip(4, 100)
      await trip(1, -100)
      console.log(
        'PASS',
        name,
        'full 200 km twice, same grid, endpoint, standby cancellation, public position and private mark',
      )
    }
    if (film) await record(p, resolve(film), fly)
    else await fly(() => {})
  },
  {
    states,
    pilotIds: ids,
    gpu: !flat && !old,
    touch: small,
    serverBinary,
    prepare: film ? prepare : undefined,
  },
)
if (film) {
  const raw = resolve(film, 'polar.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/polarflight.mp4', '星潮 · 从门底到门顶')
}
