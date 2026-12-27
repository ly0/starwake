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
    // Shader compilation can deliver a group of scenes between two UI
    // reads. Compare the decoded herds by world frame. The two landers
    // have independent flight clocks.
    for (const { p } of [a, b])
      await p.evaluate(() => {
        const frames = new Map()
        window.testOnSnapshot = (scene) => {
          const view = scene.owner?.descent
          if (scene.type === 'scene' && view?.life?.length && ['air', 'ground'].includes(view.phase))
            frames.set(scene.frame, JSON.stringify(view.life))
        }
        window.valleyFrames = () => [...frames]
      })
    await start(b)
    const record = ({ p }) =>
      p.evaluate(async () => {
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
                    row.length !== 6 ||
                    row[4] < 0 ||
                    row[4] > 1000 ||
                    row.some((x) => !Number.isInteger(x)),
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
                    step.some(
                      (p) => p.length !== 6 || p[4] < 0 || p[4] > 1000 || !p.every(Number.isInteger),
                    ),
                ),
            )
          )
            throw Error('paw telemetry')
          const birds = life.filter((q) => q.kind === 5)
          if (
            birds.length !== 5 ||
            birds.some(
              (q) =>
                !(q.power > 0 && q.power <= 1) || !Number.isFinite(q.stroke + q.yaw + q.bank + q.pitch),
            )
          )
            throw Error('bird telemetry')
          await new Promise((r) => setTimeout(r, 57))
        }
        const rows = window.valleyFrames()
        delete window.testOnSnapshot
        delete window.valleyFrames
        return rows
      })
    const [aFeed, bFeed] = await Promise.all([record(a), record(b)])
    const airborne = new Map(bFeed)
    const shared = new Set()
    for (const [frame, herd] of aFeed) {
      if (!airborne.has(frame)) continue
      assert(Number.isSafeInteger(frame))
      assert.equal(JSON.parse(herd).length, 14)
      assert(airborne.get(frame) === herd, 'Different herd in scene ' + frame)
      shared.add(herd)
    }
    console.log('shared valley', aFeed.length, bFeed.length, shared.size)
    assert(shared.size >= 4)
    async function resized(seat, name) {
      // Check the controls immediately. For the photo wait until Chrome
      // has painted the resized surface before copying its bottom rows.
      await seat.p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      await seat.snapshot(name)
    }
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
        const macro = seat.p.locator('.da-bio [data-air=flowerView]')
        assert.equal(await macro.isVisible(), fix !== 18)
        if (fix === 16) {
          const p = seat.p
          const label = await title.textContent()
          const size = p.viewportSize()
          const sticks = () => p.locator('#sw-landing').evaluate((el) => el.classList.contains('da-sticks'))
          const initial = await sticks()
          await p.keyboard.press('m')
          assert.equal(await sticks(), !initial)
          await p.keyboard.press('m')
          assert.equal(await sticks(), initial)
          if (seat === a) {
            // A member change and a close-up request can land before
            // the browser draws even one frame for the new animal.
            await p.locator('.da-bio').evaluate((card) => {
              card.querySelector('[data-air=memberBack]').click()
              card.querySelector('[data-air=flowerView]').click()
            })
          } else await p.keyboard.press('5')
          await seat.wait(() => document.querySelector('.da-bio.da-flower'))
          const collect = p.locator('.da-bio [data-air=scan]')
          assert.ok(await collect.isHidden())
          const number = Number((await ordinal()).split('/')[1])
          assert.ok(number >= 1 && number <= 8)
          assert.match(await title.innerText(), /金心白花|紫色风铃/)
          if (number > 1) {
            await p.keyboard.press('[')
            assert.equal(await ordinal(), number + ' / ' + number)
            await seat.click('.da-members [data-air=memberNext]')
            assert.equal(await ordinal(), '1 / ' + number)
          }
          const iris = p.locator('.da-bio [data-air=flowerFocus]')
          if (await iris.isVisible()) {
            await p.keyboard.press('F2')
            assert.equal(await iris.getAttribute('aria-pressed'), 'false')
            await iris.click()
            assert.equal(await iris.getAttribute('aria-pressed'), 'true')
          }
          await p.keyboard.press('c')
          assert.deepEqual(await track(), original)
          if (seat === a)
            for (const [width, height] of [
              [390, 844],
              [720, 390],
              [320, 568],
              [568, 320],
            ]) {
              await p.setViewportSize({ width, height })
              if (number > 1) await horizontal()
              assert(
                await p.locator('.da-bio').evaluate((el) => {
                  const card = el.getBoundingClientRect()
                  const buttons = [...el.querySelectorAll('button')]
                    .map((b) => b.getBoundingClientRect())
                    .filter((r) => r.width)
                  return (
                    card.left >= 0 &&
                    card.right <= innerWidth &&
                    card.bottom <= innerHeight &&
                    card.top >= 0 &&
                    buttons.every((r) => r.left >= card.left && r.right <= card.right + 0.5)
                  )
                }),
                'Clipped flower controls ' + width,
              )
              await resized(seat, 'macro' + width)
            }
          await p.setViewportSize(size)
          await p.keyboard.press(seat === a ? 'Escape' : '5')
          if (seat === a) {
            assert.notEqual(await ordinal(), start)
            await p.keyboard.press(']')
          }
          assert.equal(await ordinal(), start)
          assert.equal(await title.textContent(), label)
          assert.ok(await collect.isVisible())
          assert.deepEqual(await track(), original)
          console.log('Flower controls', original.phase, number)
        }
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
            await resized(seat, 'watch' + width)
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
