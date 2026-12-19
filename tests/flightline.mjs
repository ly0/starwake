import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateDest } from '../web/galaxy.js'
import { leg, KM_AU, profile } from '../web/astrometry.js'
import { courseFrame, coursePlot } from '../web/course.js'
const routes = [
  [0, 0, 18, 'moon'],
  [2296, 1, 6, 'altitude'],
  [1971, 3, 17, 'vertical'],
  [0, 0, 34, 'gate'],
  [0, 0, 35, 'far'],
  [16, 28, 0, 'inbound'],
  [2179, 1, 7, 'shortest'],
  [0, 0, 1, 'spire'],
  [0, 34, 35, 'between'],
]
const enabled = routes.filter(
  (x) => !process.env.SW_LANES || process.env.SW_LANES.split(',').includes(x[3]),
)
await game(
  async (pilot) => {
    for (const [idx, [id, from, to, name]] of enabled.entries()) {
      const { p, wait, click, snapshot } = await pilot(1640, 965, idx)
      p.on('pageerror', (e) => console.error(e.message))
      await wait(
        ([id, from]) =>
          messages.scene.sector.id === id && (messages.scene.sector.orbit || 0) === from,
        [id, from],
      )
      const star = stars[id],
        exit = gateDest(star, to)
      const page = exit != null ? 0 : star.ways[to][5] ? 1 : to < 5 ? 3 : 2
      await p.keyboard.press(';')
      await click('[data-directory="' + page + '"]')
      await click('#rows [data-address="' + (exit ?? to) + '"]')
      await click('#commands [data-flyto="' + ([0, 1].includes(page) ? 'warp' : 'depart') + '"]')
      await p.mouse.move(3, 4)
      await wait(
        () =>
          messages.self.action === 'cross' &&
          +document.querySelector('#passage canvas')?.dataset.fraction > 0.06,
      )
      const read = async () => {
        const z = await p.evaluate(() => {
          const canvas = document.querySelector('#passage canvas')
          const root = canvas.closest('#passage')
          const ctx = canvas.getContext('2d')
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const value = (x, y) =>
            Array.from(data.subarray((x + y * canvas.width) * 4, (x + y * canvas.width) * 4 + 3))
          const u = Number(canvas.dataset.fraction)
          const x = Math.round((0.12 + 0.76 * u) * canvas.width)
          const y = Math.round(0.524 * canvas.height)
          const probes = []
          for (let i = -5; i <= 5; i++) probes.push(value(x + i, y))
          return {
            u,
            sec: Number(canvas.dataset.phase),
            sample: messages.self.phase || 0,
            inbound: messages.self.inbound,
            km: Number(canvas.dataset.km),
            hull: messages.self.class || 0,
            near: probes.some((pixel) => Math.min(...pixel) > 235),
            banner: document.querySelector('#banner').innerText,
            text: root.innerText.replaceAll('\n', ' '),
            cut: Array.from(
              root.querySelectorAll(
                '.approach-mode,.approach-points,.approach-readout,.heading,.approach-brief',
              ),
            )
              .filter((b) => b.clientWidth && b.scrollWidth > b.clientWidth + 2)
              .map((b) => [b.className, b.clientWidth, b.scrollWidth]),
          }
        })
        console.log(name, z.banner, z.text, z.cut)
        assert.ok(z.inbound?.ticks)
        const t = leg(id, from, to, z.hull,z.inbound)
        assert.ok(Math.abs(z.km - t.au * KM_AU) < 1e-5)
        const dt = (z.sec - z.sample) * (t.time - 2.6)
        assert(
          dt >= -1e-6 && dt <= 0.200001,
          'Displayed clock must stay inside one simulation tick ' + dt,
        )
        const k = profile(t.au, t.time - 2.6, t.rate, z.sec,t.inbound)
        assert.ok(Math.abs(z.u - k.at / t.au) < 1e-7)
        assert.ok(z.banner.includes('折航进度 ' + Math.min(99, Math.round(z.sec * 100)) + '%'))
        assert.ok(z.near)
        const c = courseFrame(star, from, to),
          chart = coursePlot(c, 320, 190)
        assert.ok(Math.abs(chart.point(c.at(z.u)).x - chart.x(z.u)) < 1e-5)
        assert.deepEqual(z.cut, [])
      }
      await read()
      if (name === 'gate' || name === 'far') {
        await click('#passage button[data-lane=chart]')
        await p.mouse.move(3, 4)
        await p.waitForTimeout(190)
        assert.equal(await p.locator('#passage').getAttribute('data-lane'), 'chart')
        await snapshot('chord-' + name + '-compressed')
        await click('#passage button[data-lane=chord]')
        await p.mouse.move(3, 4)
        await read()
      }
      await wait(
        () =>
          messages.self.action === 'cross' &&
          +document.querySelector('#passage canvas')?.dataset.fraction > 0.41,
      )
      await snapshot('chord-' + name)
      await read()
      if (name === 'far') {
        for (const [width, height] of [
          [1160, 688],
          [990, 652],
          [810, 542],
          [430, 784],
        ]) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(125)
          if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
          await p.waitForTimeout(145)
          assert.ok(await p.locator('#passage').isVisible())
          await snapshot('chord-' + width)
          await read()
        }
      }
      await wait(
        (to) => (messages.scene.sector.orbit || 0) === to && messages.self.action !== 'cross',
        to,
        Math.ceil(1000*leg(id,from,to).time)+5000,
      )
      assert.ok(await p.locator('#passage').isHidden())
      await p.close()
    }
  },
  { states: enabled.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
console.log('PASS distance-based HUD and projected pilot in server flight')
