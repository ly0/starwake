// One real pilot, one witness, two gates, two scales of navigation.
// A map route may finish inside the arrival grid, but only at its point.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateWay, gateKey, stars, edgeLength } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { markTime } from '../web/mooring.js'

const folder = process.env.SW_PINS
const gate = gateWay(0, 16),
  lunar = 18
const pilotIds = ['u0000000000000591', 'u0000000000000592']
const label = '信风门 · 上方八公里'
const second = '月面精炼所 · 货运泊位'
const route = leg(0, gate, lunar)
const length = edgeLength(stars[0], stars[16])
const traces = new WeakMap()
async function attach(p) {
  if (folder) await prepare(p)
  const commands = []
  traces.set(p, commands)
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      try {
        const { op, origin, item, value, slot, z } = JSON.parse(payload)
        if (
          ['returnMark', 'jump', 'dock', 'undock', 'transferOrbit', 'move', 'bookmark'].includes(op)
        )
          commands.push({ op, origin, item, value, slot, z })
      } catch {}
    }),
  )
}
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, snapshot, action } = await pilot(1920, 1080, 0)
    const witness = await pilot(1192, 751, 1)
    const key = (k) => p.keyboard.press(k)
    const event = (q) => wait((fn) => messages.self.action === fn, q, 19500)
    const rest = async (ms = 1670) => {
      await p.mouse.move(8, 818)
      await p.waitForTimeout(folder ? ms : Math.min(ms, 280))
    }
    const still = async (name, ms) => {
      await rest(ms)
      await snapshot('pin-' + name)
    }
    async function fix(i) {
      await key('Shift+b')
      await wait(() => document.querySelector('.pin-lens canvas[data-renderer]'))
      if (i != null) await click('.markerrow[data-index="' + i + '"]')
    }
    async function save(name, i) {
      await p.fill('#markName', name)
      await rest(600)
      await p.locator('#markName').press('Enter')
      await wait(([n, i]) => messages.brief.career.markers?.[i]?.name === n, [name, i])
      await wait((n) => document.querySelector('.pin-title h3')?.textContent === n, name)
    }
    const isPrivate = async () => {
      assert(!(await witness.p.evaluate((n) => JSON.stringify(messages).includes(n), label)))
      assert(!(await witness.p.evaluate(() => messages.self.fix || messages.brief.career.markers)))
    }
    const state = () =>
      p.evaluate(() => {
        const { scene, self } = messages
        const { x, y, z = 0 } = scene.entities.find((e) => e.id === self.id)
        return [
          scene.sector.id,
          scene.sector.orbit,
          x,
          y,
          z,
          self.action,
          !!self.docked,
          scene.reception?.[self.id] || 0,
        ]
      })
    async function above() {
      await wait(
        (g) => {
          const { scene, self } = messages
          return (
            scene.sector.id === 0 &&
            scene.sector.orbit === g &&
            self.action === 'idle' &&
            !self.docked &&
            !self.fix &&
            scene.entities.find((e) => e.id === self.id)?.z === 8 &&
            !document.querySelector('.plan-dest')
          )
        },
        gate,
        22000,
      )
      const result = await state()
      assert.deepEqual(result, [0, gate, -7.8, 10.4, 8, 'idle', false, 0])
      console.log('arrived', result)
      await isPrivate()
    }
    async function shot(mark) {
      await above()
      mark('曙光 VI　·　信风门上方 8 公里')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await still('exterior', 2050)
      await fix()
      await save(label, 0)
      await still('start', 2180)
      await click('[data-pin-mode=section]')
      await still('section', 1530)
      await close()
      await click('#tabs [data-filter=system]')
      await click('[data-directory="1"]')
      await click('#rows [data-address="' + lunar + '"]')
      await rest(1040)
      mark('前往月面精炼所　·　' + route.au.toFixed(2) + ' AU')
      await click('#commands [data-flyto=warp]')
      await event('cross')
      await wait(
        (n) => messages.scene.sector.orbit === n && messages.self.action === 'idle',
        lunar,
        (await p.evaluate(() => messages.self.inbound.ticks)) * 200 + 4500,
      )
      await still('moon', 1050)
      await click('#modules [data-act=dock]')
      await wait(
        () => messages.self.docked && document.querySelector('#services button'),
        null,
        19500,
      )
      await still('hangar', 1780)
      await fix()
      await save(second, 1)
      await still('refinery', 1980)
      await click('.markerrow[data-index="0"]')
      const stats = await p.locator('.pin-stats').innerText()
      console.log('qualified', stats)
      assert(stats.includes(route.au.toFixed(2) + ' AU'))
      assert(stats.includes('+8.00 km'))
      await still('remote', 2460)
      mark('由港内出发　·　回到原来的高度')
      await p.evaluate((gate) => {
        window.testOnSnapshot = (m) => {
          if (!window.firstExit && m.type === 'scene' && m.owner?.action === 'idle' && m.sector.orbit === gate) {
            const e = m.entities.find((q) => q.id === m.owner.id)
            window.firstExit = [e.z, m.owner.speed]
          }
        }
      }, gate)
      await action('moveMark')
      await event('spool')
      const endpoint = await p.evaluate(() => messages.self.fix)
      assert.deepEqual(endpoint, { name: label, id: 0, orbit: gate, x: -7.8, y: 10.4, z: 8 })
      await event('cross')
      await isPrivate()
      await wait(() => messages.self.phase > 0.47)
      await still('crossing', 330)
      await above()
      await click('[data-channel=log]')
      // The first public frame already contains the initial sublight
      // coast. Automatic return then brings the ship back to the exact
      // saved XYZ on local thrust. The log records the earlier snapshot.
      const [z, speed] = await p.evaluate(() => window.firstExit)
      assert.ok(z < 8 && z > 7.8 && speed > 0)
      await wait(() => document.querySelector('#messages').innerText.includes('距预定落点'))
      const text = await p.locator('#messages').innerText()
      assert(text.includes(label) && text.includes('Z ' + z.toFixed(2) + ' km'))
      await still('arrival', 2560)
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      mark('穿过星门　·　相邻两颗主星相距 ' + length.toFixed(3) + ' 光年')
      await key('d')
      await event('jump')
      await wait(
        () => messages.scene.sector.id === 16 && messages.scene.reception?.[messages.self.id] > 0,
      )
      await still('inbound', 2340)
      const exit = await state()
      console.log('receiver', exit)
      assert.equal(exit[1], gateWay(16, 0))
      assert(Math.abs(Math.hypot(exit[2] + 7.8, exit[3] - 10.4, exit[4]) - 13.333) < 0.008)
      await fix(0)
      const across = await p.locator('.pin-stats').innerText()
      console.log('outside', across)
      assert(across.includes('光年') && across.includes('需经星门'))
      await still('interstellar', 2390)
      await action('moveMark')
      await wait(() => document.querySelector('.landing-select select')?.value === 'p0')
      const last = await p.locator('.terminal-leg').innerText()
      assert.match(last, /14\.42 km/)
      assert.match(await p.locator('.pin-warning').innerText(), /离门保护/)
      assert.equal(await p.locator('.route-hop').count(), 1)
      assert.equal(await p.locator('.route-summary .btn').innerText(), '导航至航标')
      mark('计划返程　·　穿门后还有 14.42 公里')
      await still('itinerary', 2750)
      await click('.route-summary .btn')
      await event('jump')
      await wait(() => messages.scene.sector.id === 0 && messages.self.action === 'move')
      const moving = await state()
      assert(!moving[7])
      const velocity = await p.evaluate(() => messages.self.maxSpeed)
      assert.equal(moving[1], gate)
      console.log('last', moving, 'ETA', markTime(Math.hypot(8, 12), velocity))
      mark('曙光 VI　·　从离门点飞回航标')
      await wait(() => document.querySelector('#banner').textContent.includes('常规推进 · 距航标'))
      assert(!/折航/.test(await p.locator('#banner').innerText()))
      await still('maneuver', 1740)
      await fix(0)
      assert.match(await p.locator('.pin-stats').innerText(), /常规推进/)
      await still('approach', 2150)
      await above()
      await wait(() => document.querySelector('.pin-stats').innerText.includes('已在航标处'))
      await still('home', 1950)
      await close()
      await key('h')
      await still('end', 2100)
      const commands = traces.get(p)
      console.log('commands', commands)
      assert.deepEqual(
        commands.filter((q) => q.op === 'jump').map((q) => q.value),
        [16, 0],
      )
      assert.deepEqual(
        commands.filter((q) => q.op === 'returnMark').map((q) => q.item),
        // One cross-grid flight and exactly one local correction,
        // then the independent approach from the receiving gate.
        [lunar, gate, gate],
      )
      assert.deepEqual(commands.filter((q) => q.op === 'undock').length, 1)
      assert.equal(commands.filter((q) => q.op === 'dock').length, 1)
      assert.deepEqual(errors, [])
    }
    await key('h')
    await key('h')
    await p.bringToFront()
    await p.waitForTimeout(1640)
    if (folder) await record(p, resolve(folder), shot)
    else await shot(() => {})
    console.log('PASS full pin route from dock, two gate transits, witness and arrival manoeuvre')
  },
  {
    prepare: attach,
    states: [
      { Sector: 0, Orbit: gate, X: -7.8, Y: 10.4, Z: 8 },
      { Sector: 0, Orbit: gate, X: -4, Y: 5 },
    ],
    pilotIds,
  },
)
if (folder) {
  const temp = resolve(folder, 'marks.mp4')
  encode(folder, temp, true)
  chapters(folder, temp, 'docs/returnpoint.mp4', '星潮 · 回到信风门上方八公里')
}
