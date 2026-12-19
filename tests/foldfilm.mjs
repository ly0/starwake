// A single flight with three different cameras. Two stay in their original
// grids for the entire crossing. They can only see the ship at their own end.
import { game } from './harness.mjs'
import { prepare } from './capture.mjs'
import { begin, stats, sample } from './framescope.mjs'
const profile = !!process.env.SW_LOOKOUT_PROFILE
import { rolling, assemble } from './crosstake.mjs'
import { endPoint } from '../web/endpoints.js'
import { gateKey } from '../web/galaxy.js'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const film = process.env.SW_LOOKOUT_FILM
const pilotIds = ['u0000000000000661', 'u0000000000000662', 'u0000000000000663']
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const at = endPoint(0, 0, 34, pilotIds[0], catalog, {})
const states = [
  { X: -0.23, Y: 1.95, Z: 0.62, Career: { chapter: 3, owned: 254, active: 6 } },
  { X: 0, Y: 0, Z: 0 },
  { Orbit: 34, X: at.x + 1.25, Y: at.y - 1.6, Z: (at.z || 0) - 0.28 },
]
const press = (p, key) => p.p.keyboard.press(key)
const steer = async (u) => {
  await u.click('#tabs [data-filter=system]')
  await u.click('[data-directory="0"]')
  await u.click('#rows [data-address="16"]')
  await press(u, 'Shift+w')
}
const observe = async (u, id) => {
  await u.click('#tabs [data-filter=all]')
  await u.click('#rows [data-select="' + id + '"]')
  await press(u, 'Shift+v')
}
const moveAway = (u) => u.p.mouse.move(50, 790)
const wing = (u) => u.wait(() => document.querySelector('#world').dataset.wingEye)
const ready = (u) => u.wait(() => messages.self.action === 'standby' && messages.self.phase === 1)
await game(
  async (pilot, errors) => {
    const [a, b, c] = await Promise.all([0, 1, 2].map((n) => pilot(1920, 1080, n)))
    const step = async (u, ms, k, min = 1100) => {
      await moveAway(u)
      await u.p.waitForTimeout(film ? ms : Math.min(ms, min))
      if (errors.length) throw Error(errors[0])
      if (k && !film && !profile) await u.snapshot('coast-' + k)
    }
    for (const [i, u] of [a, b, c].entries()) {
      await press(u, 'f')
      await u.p.fill('#fleetName', '远潮')
      await u.p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members.length === n, i + 1)
      await u.close()
      await moveAway(u)
    }
    await steer(b)
    await observe(b, pilotIds[0])
    await ready(b)
    await wing(b)
    await press(b, 'h')
    await moveAway(b)
    await press(c, 'h')
    await moveAway(c)
    const take = async (mark) => {
      mark('岚港 · 两艘舰船', 1)
      await step(b, 1970, 'start')
      await steer(a)
      await ready(a)
      await step(b, 2480, 'standby', 1800)
      mark('选定曙光 VI 高轨的信风门', 0)
      await step(a, 3260, 'heading')
      mark('从岚港看离场', 1)
      await step(b, 1450)
      const reading =
        process.env.SW_LOOKOUT_PROFILE === 'probe'
          ? await Promise.all([a, b].map((u) => sample(u.p)))
          : []
      await a.click('#banner [data-act=commitFold]')
      await moveAway(a)
      await b.wait(() => document.querySelector('#world').dataset.foldLight === '1 0')
      await step(b, 235, 'depart')
      await Promise.all(reading.map((fn, i) => fn('cpu' + i)))
      await step(b, 1130)
      const shipHere = (u) =>
        u.p.evaluate(
          (id) => messages.scene.entities.some((e) => e.id === id && e.action !== 'cross'),
          pilotIds[0],
        )
      assert.equal(await shipHere(b), false)
      assert.equal(await shipHere(c), false)
      mark('折航中 · 11.55 AU', 0)
      await step(a, 710, 'journey')
      await a.wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.68)
      mark('从星门看抵达', 2)
      await c.wait(() => document.querySelector('#world').dataset.foldLight === '0 1', null, 15000)
      await step(c, 170, 'arrival')
      await step(c, 2240, 'clear')
      await press(c, 'h')
      await observe(c, pilotIds[0])
      await wing(c)
      await step(c, 3250, 'side', 2030)
      await press(c, 'h')
      await step(c, 3120, 'twins')
      await press(c, 'h')
      await press(c, 'Shift+v')
      await c.click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await press(c, 'Shift+v')
      await c.wait(() => document.querySelector('#world').dataset.pair)
      await step(c, 2280, 'station', 2050)
      await press(c, 'h')
      await step(c, 3870, 'end')
      mark('留在岚港 · 相隔 11.55 AU', 1)
      await press(b, 'h')
      await press(b, 'f')
      await b.wait(
        () =>
          [...document.querySelectorAll('.crew-range b')].filter((e) => e.innerText === '11.55 AU')
            .length === 2,
      )
      await step(b, 4950, 'distance')
      await b.close()
      await step(b, 1600)
      assert.equal(await shipHere(b), false)
      assert.equal(await shipHere(c), true)
      const orbits = await Promise.all(
        [a, b, c].map((u) => u.p.evaluate(() => messages.scene.sector.orbit || 0)),
      )
      assert.deepEqual(orbits, [34, 0, 34])
      console.log('PASS three views on a single server at both ends', orbits)
    }
    if (profile) await Promise.all([a, b, c].map((u) => begin(u.p)))
    if (film) await rolling(film, [a.p, b.p, c.p], take)
    else await take(() => {})
    if (profile) for (const [i, u] of [a, b, c].entries()) await stats(u.p, i)
  },
  { states, pilotIds, gpu: true, prepare: film ? prepare : undefined },
)
if (film) assemble(film, 'docs/lookout.mp4', '星潮 · 两端')
