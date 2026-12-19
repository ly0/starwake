// A single take in one server, including the real jump-free return leg.
// Neither listener injects positions, samples or route commands.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateWay } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { crewTotal } from '../web/reception.js'

const folder = process.env.SW_WAVES
const gate = gateWay(0, 16)
const pilots = ['u0000000000000584', 'u0000000000000585']
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const back = await pilot(1280, 761, 1)
    await back.click('#tabs [data-filter=system]')
    await back.click('[data-directory="1"]')
    await back.click('#rows [data-address="0"]')
    const root = p.locator('#longwave')
    const key = (k) => p.keyboard.press(k)
    const press = (k) => root.locator('[data-wave="' + k + '"]').click()
    const set = (k, n) => root.locator('[data-' + k + '="' + n + '"]').click()
    const rest = async (ms) => {
      await p.mouse.move(10, 815)
      await p.waitForTimeout(folder ? ms : Math.min(ms, 250))
    }
    const still = async (name, ms = 2100) => {
      await rest(ms)
      if (!folder) await snapshot('return-' + name)
    }
    const read = () => p.evaluate(() => messages.echoes)
    let seq = 0
    async function pulse(auto = false) {
      if (!auto) await press('fire')
      await wait((n) => +document.querySelector('#longwave').dataset.frame > n, seq)
      const q = await read()
      assert(q.frame > seq && !q.problem)
      seq = q.frame
      assert.deepEqual(errors, [])
      console.log('listener', q.frame, q.way, q.aim, q.rangeKm, q.beacons.length, q.crews)
      return q
    }
    async function shot(mark) {
      mark('岚港　·　第三颗行星')
      await still('home', 1800)
      await key('Shift+d')
      mark('信风门　·　波束 30° 量程 12 AU')
      const initial = await pulse(true)
      assert.equal(initial.aim, gate)
      assert(initial.beacons.includes(gate))
      assert.equal(crewTotal(initial), 1)
      await still('line', 2700)
      await press('axial')
      await still('cone', 1780)
      mark('缩小量程　·　6 AU')
      await press('volume')
      await set('distance', 6)
      await still('preview', 1250)
      const half = await pulse()
      assert(!half.beacons.includes(gate))
      assert(!crewTotal(half))
      await still('half')
      await set('type', 2)
      await still('compare', 2750)
      await set('type', 0)
      mark('全向　·　24 AU 范围内的两座门')
      await set('distance', 24)
      await set('width', 3600)
      const all = await pulse()
      assert.equal(all.rangeKm, Math.round(24 * KM_AU))
      assert(all.beacons.includes(gate) && all.beacons.includes(33))
      await still('omni', 2660)
      await set('type', 1)
      await set('site', 35)
      await still('outside', 2200)
      await set('site', gate)
      await set('distance', 12)
      await set('width', 120)
      mark('连续测向　·　另一艘船从信风门返航')
      await press('point')
      const narrow = await pulse(true)
      assert.equal(crewTotal(narrow), 1)
      assert.equal(narrow.angle, 120)
      await press('cycle')
      await still('ready', 1660)
      await back.click('#commands [data-flyto=warp]')
      await back.wait(() => messages.self.action === 'spool' || messages.self.action === 'cross')
      await p.bringToFront()
      await wait(() => messages.echoes?.crews?.[0]?.crossing === 1, null, 20000)
      const transit = await read()
      assert(!transit.crews[0].anchored)
      assert(!JSON.stringify(transit).includes(pilots[1]))
      await still('moving', 1700)
      await wait(
        (id) => messages.scene.entities.some((e) => e.id === id && e.action !== 'cross'),
        pilots[1],
        24000,
      )
      mark('抵达岚港　·　从远距信号转入本地总览')
      await wait(
        () =>
          !messages.echoes.crews.length &&
          document.querySelector('#longwave').dataset.state === 'live',
      )
      await press('cycle')
      assert.equal(await root.locator('[data-wave=cycle]').getAttribute('aria-pressed'), 'false')
      const end = await read()
      assert.equal(crewTotal(end), 0)
      assert(end.beacons.includes(gate))
      assert.equal(await back.p.evaluate(() => messages.scene.sector.orbit || 0), 0)
      assert.equal(await back.p.evaluate(() => messages.echoes), undefined)
      await still('local', 1550)
      await press('close')
      await click('#tabs [data-filter=all]')
      await p.locator('#rows [data-select="' + pilots[1] + '"]').click()
      await still('meeting', 2350)
      assert.equal((await read()).frame, end.frame)
      mark('折航至星门　·　11.55 AU')
      await key('Shift+d')
      await wait((n) => messages.echoes.frame > n, end.frame)
      await rest(1630)
      await press('travel')
      assert(!(await root.isVisible()))
      await wait(() => messages.self.action === 'cross', null, 17000)
      await wait(() => messages.self.phase > 0.48)
      await still('flight', 400)
      await wait(
        (g) => messages.scene.sector.orbit === g && messages.self.action === 'idle',
        gate,
        18000,
      )
      assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
      await still('gate', 2010)
      mark('在门区回望岚港')
      await click('#tabs [data-filter=system]')
      await click('[data-directory="1"]')
      await click('#rows [data-address="0"]')
      await rest(1120)
      await key('Shift+d')
      await wait((g) => messages.echoes.way === g, gate)
      const opposite = await read()
      assert.equal(opposite.aim, 0)
      assert.equal(crewTotal(opposite), 1)
      assert(opposite.beacons.includes(0) && !opposite.beacons.includes(gate))
      assert(opposite.axis.every((q, i) => Math.abs(q + initial.axis[i]) < 1e-6))
      assert(!JSON.stringify(opposite).includes(pilots[1]))
      await still('back', 3140)
      await key('Escape')
      await key('h')
      await still('exterior', 2340)
      assert.deepEqual(errors, [])
      console.log(
        'PASS remote ship moved to local, no signals leaked, opposite direction from the gate',
        initial.axis,
        opposite.axis,
      )
    }
    await key('h')
    await key('h')
    await p.bringToFront()
    await p.waitForTimeout(1650)
    if (folder) await record(p, resolve(folder), shot)
    else await shot(() => {})
  },
  {
    prepare: folder ? prepare : undefined,
    states: [{}, { Sector: 0, Orbit: gate, X: -3.12, Y: 4.16 }],
    pilotIds: pilots,
  },
)
if (folder) {
  const temp = resolve(folder, 'marks.mp4')
  encode(folder, temp, true)
  chapters(folder, temp, 'docs/longwave.mp4', '星潮 · 从信风门传来的信号')
}
