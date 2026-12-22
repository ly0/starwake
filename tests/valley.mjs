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
          const deer = life.filter((q) => q.kind === 3)
          if (
            deer.length !== 7 ||
            deer.filter((q) => q.small).length !== 2 ||
            deer.some(
              (q) =>
                q.feet?.length !== 4 ||
                q.feet.some(
                  (row) =>
                    row.length !== 6 || row[4] < 0 || row[4] > 1000 || row.some((x) => !Number.isInteger(x)),
                ),
            )
          )
            throw Error('hoof telemetry')
          const cats = life.filter((q) => q.kind === 4)
          if (
            cats.length !== 2 ||
            cats.some(
              (q) =>
                !Number.isFinite(q.stroke) ||
                Math.abs(q.curl || 0) > 1 ||
                (q.power || 0) > 1 ||
                [q.feet, q.halfStep].some(
                  (step) =>
                    step?.length !== 4 ||
                    step.some((p) => p.length !== 6 || p[4] < 0 || p[4] > 1000 || !p.every(Number.isInteger)),
                ),
            )
          )
            throw Error('paw telemetry')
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
      for (const fix of [18, 17, 16]) {
        await seat.p.keyboard.press('j')
        await seat.click('.da-overlay [data-fix="' + fix + '"]')
        await seat.wait((k) => messages.self.descent.target === k, fix)
        await seat.p.keyboard.press('o')
        await seat.wait(() => document.querySelector('.da-watching'))
        await seat.snapshot(fix === 18 ? 'above' : fix === 17 ? 'cat' : 'below')
        const observer = seat.p.locator('.da-members')
        assert(await observer.isVisible())
        const horizontal = async () =>
          assert(
            await observer.evaluate((node) => {
              const [prev, status, next] = [...node.children].map((n) => n.getBoundingClientRect())
              const heading = node.previousElementSibling.getBoundingClientRect()
              const card = node.closest('.da-bio').getBoundingClientRect()
              return (
                heading.height < 40 &&
                heading.right <= prev.left &&
                prev.right <= status.left &&
                status.right <= next.left &&
                next.right <= card.right + 0.5 &&
                Math.abs(prev.y - next.y) < 1
              )
            }),
          )
        const ordinal = () => observer.locator('span').textContent()
        const start = await ordinal()
        const count = Number(start.split('/')[1])
        assert.equal(count, fix === 18 ? 5 : fix === 17 ? 2 : 7)
        const title = seat.p.locator('.da-bio [data-read=animal]')
        const distinct = new Map()
        const track = () =>
          seat.p.evaluate(() => {
            const s = messages.self.descent
            return { target: s.target, legs: s.legs, phase: s.phase }
          })
        const original = await track()
        for (let j = 0; j < count; j++) {
          await horizontal()
          distinct.set(await ordinal(), await title.textContent())
          if (j % 2) await seat.p.keyboard.press(']')
          else await seat.click('.da-members [data-air=memberNext]')
          assert.deepEqual(await track(), original)
        }
        assert.equal(await ordinal(), start)
        assert.equal(distinct.size, count)
        if (fix === 16) {
          for (const label of ['幼体', '长角'])
            assert.equal([...distinct.values()].filter((s) => s.includes(label)).length, 2)
        }
        await seat.p.keyboard.press('[')
        assert.notEqual(await ordinal(), start)
        await seat.click('.da-members [data-air=memberNext]')
        assert.equal(await ordinal(), start)
        if (fix === 16 && seat === a) {
          const size = seat.p.viewportSize()
          for (const [width, height] of [
            [390, 844],
            [720, 390],
            [320, 568],
          ]) {
            await seat.p.setViewportSize({ width, height })
            await seat.p.waitForFunction(() => document.querySelector('.da-members').offsetWidth > 50)
            await horizontal()
            await seat.snapshot('watch' + width)
          }
          await seat.p.setViewportSize(size)
        }
        await seat.p.keyboard.press('Escape')
        await seat.wait(() => !document.querySelector('.da-watching'))
      }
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
