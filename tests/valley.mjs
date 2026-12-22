import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const a = await pilot(1380, 888, 0)
    const b = await pilot(1220, 786, 1)
    const start = async (seat) => {
      const { p, wait, click } = seat
      await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), way)
      await click('#planet-call')
      await click('#planet-desk [data-globe=descent]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      await click('#sw-landing [data-air=launch]')
      await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    }
    await start(a)
    await a.p.keyboard.press('f')
    await a.wait(() => messages.self.descent?.phase === 'ground')
    await a.snapshot('valley')
    await start(b)
    const record = ({ p }) =>
      p.evaluate(async () => {
        const set = new Set()
        const until = performance.now() + 2450
        while (performance.now() < until) {
          const { life } = messages.self.descent
          if (!life || life.length !== 14) throw Error('missing valley animals')
          const birds = life.filter((q) => q.kind === 5)
          if (
            birds.length !== 5 ||
            birds.some(
              (q) => !(q.power > 0 && q.power <= 1) || !Number.isFinite(q.stroke + q.yaw + q.bank + q.pitch),
            )
          )
            throw Error('bird telemetry')
          set.add(JSON.stringify(life))
          await new Promise((r) => setTimeout(r, 57))
        }
        return [...set]
      })
    const [aFeed, bFeed] = await Promise.all([record(a), record(b)])
    const shared = aFeed.filter((q) => bFeed.includes(q))
    assert(shared.length >= 4)
    console.log('shared valley', aFeed.length, bFeed.length, shared.length)
    for (const seat of [a, b]) {
      await seat.p.keyboard.press('j')
      await seat.click('.da-overlay [data-fix="18"]')
      await seat.wait(() => messages.self.descent.target === 18)
      await seat.p.keyboard.press('o')
      await seat.wait(() => document.querySelector('.da-watching'))
      await seat.snapshot('above')
      await seat.p.keyboard.press('Escape')
      await seat.wait(() => !document.querySelector('.da-watching'))
    }
    assert.equal(await a.p.evaluate(() => messages.self.descent.phase), 'ground')
    assert.equal(await b.p.evaluate(() => messages.self.descent.phase), 'air')
  },
  {
    states: [
      { Sector: 1, Orbit: way, X: 0, Z: 1 },
      { Sector: 1, Orbit: way, X: 19, Z: 23 },
    ],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
