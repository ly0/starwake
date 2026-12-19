import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { sightline } from '../web/altitudeindex.js'
const phone = process.argv.includes('--phone')
const tag = phone ? 'compact-' : ''
const [w, h] = phone ? [393, 852] : [1920, 1080]
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, snapshot, close } = await pilot(w, h, 0)
    const pane = p.locator('#vista')
    const key = (k) => p.keyboard.press(k)
    const control = async (name) =>
      phone
        ? await pane.locator('[data-eye=' + name + ']').tap()
        : await click('#vista [data-eye=' + name + ']')
    const loc = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.docked,
      ])
    const shot = async (name, ms = 700) => {
      await p.mouse.move(4, 4)
      await p.waitForTimeout(ms)
      await snapshot('foundry-' + tag + name)
    }
    const frame = (id, way) =>
      wait(
        ([i, n]) => {
          const v = document.querySelector('#vista')
          return (
            v.open &&
            v.dataset.site === i + '/' + n &&
            v.querySelector('[data-aperture]').textContent !== '—'
          )
        },
        [id, way],
        6200,
      )
    const active = (on = true) =>
      wait(
        (b) =>
          document.querySelector('#vista [data-eye=focus]')?.getAttribute('aria-pressed') ===
          String(b),
        on,
        5200,
      )
    const read = () =>
      pane.evaluate((p) => {
        const txt = (s) => p.querySelector(s).textContent
        const rect = (s) => p.querySelector(s).getBoundingClientRect()
        const m = rect('.vista-cross')
        return {
          range: txt('[data-depth]'),
          beacon: txt('[data-beacon]'),
          zoom: parseFloat(txt('[data-optical]')),
          leg: txt('.vista-leg strong'),
          angle: parseFloat(txt('[data-focus-cone]')),
          metres: parseFloat(txt('[data-scale]').split('　').at(-1)),
          bar: rect('.vista-scale i').width,
          centre: [m.left + m.width * 0.5, m.top + m.height * 0.5],
          overflow: [p.scrollWidth - p.clientWidth, p.scrollHeight - p.clientHeight],
        }
      })
    const start = await loc()
    const reading = async (id, n, pair, power = 8) => {
      await active()
      const r = await read()
      console.log(id, n, r)
      assert.match(r.range, /^[0-9,]+ m$/)
      assert.match(r.beacon, /^[0-9,]+ m$/)
      const ports = sightline(id, n).other
      const choice = pair == null ? ports[0] : ports.find((p) => p.way === pair)
      assert.equal(r.leg, choice.au.toFixed(4) + ' AU')
      if (pair === 0 && n === 34) {
        assert.equal(ports[0].way, 20)
        assert.equal(ports[0].au.toFixed(4), '9.4999')
        assert.ok(ports[0].km < choice.km)
      }
      assert.equal(r.zoom, Number(power.toFixed(1)))
      assert.ok(Math.abs(r.centre[0] - w * 0.5) < 0.02 && Math.abs(r.centre[1] - h * 0.46) < 0.02)
      assert.ok(r.overflow.every((n) => n <= 1))
      if (!phone) {
        const tan = Math.tan((51 * Math.PI) / 360) / power
        assert.ok(Math.abs(r.angle - (360 / Math.PI) * Math.atan(tan)) < 0.005)
        const path = parseInt(r.range.replaceAll(',', ''))
        const width = ((2 * path * tan) / h / Math.hypot(1, 0.08 * tan)) * r.bar
        assert.ok(Math.abs(width / r.metres - 1) < 0.001)
      }
      return r
    }
    const zoom = async (out = false) => {
      const old = (await read()).zoom
      await p.mouse.wheel(0, out ? 540 : -530)
      await wait(
        (v) => parseFloat(document.querySelector('[data-optical]').textContent) !== v,
        old,
        2400,
      )
    }
    try {
      await click('#services [data-vista-id="0"]')
      await frame(0, 0)
      await shot('panorama')
      if (phone) await control('focus')
      else await key('f')
      const entry = await reading(0, 0)
      await shot('pier')
      await zoom()
      const larger = await reading(0, 0, null, 8 * Math.exp(0.33))
      assert.ok(larger.zoom > entry.zoom)
      assert.equal(larger.range, entry.range)
      assert.equal(larger.beacon, entry.beacon)
      await key('h')
      await shot('promenade')
      await key('h')
      await key('ArrowLeft')
      await p.waitForTimeout(150)
      await control('focus')
      await active(false)
      if (!phone) {
        await p.mouse.dblclick(598, 591)
        await reading(0, 0)
        await shot('click')
        await key('r')
        await active(false)
        await p.mouse.dblclick(1360, 512)
        await p.waitForTimeout(180)
        await active(false)
      }
      await control('focus')
      assert.equal((await reading(0, 0)).range, entry.range)
      await key('Space')
      await frame(0, 34)
      await active(false)
      await control('focus')
      await reading(0, 34, 0)
      await shot('gateway')
      await key('m')
      await wait(() =>
        document.querySelector('.orbit-separation.measured')?.innerText.includes('11.55 AU'),
      )
      await close()
      await open('map')
      const field = p.locator('.route-find input')
      await field.fill('云雀渡口 跨影界')
      await p.locator('.route-results .solar-option').first().waitFor({ timeout: 4500 })
      await field.press('Enter')
      const sel = '.orbit-target [data-vista-id="2996"][data-vista-way="13"]'
      await p.locator(sel).waitFor({ timeout: 5200 })
      await click(sel)
      await frame(2996, 13)
      await key('l')
      await wait(() => document.querySelector('#vista')?.classList.contains('vista-split'))
      await key('f')
      await reading(2996, 13)
      assert.equal(await pane.locator('.vista-pins').isVisible(), false)
      await shot('limb')
      await key('h')
      await shot('limb-natural')
      await key('h')
      await key('f')
      await active(false)
      assert.equal(await pane.locator('.vista-sun').isVisible(), true)
      await control('exit')
      await close()
      assert.deepEqual(await loc(), start)
      assert.deepEqual(errors, [])
      console.log('PASS optical inspection, return to orbit, navigation anchored', tag)
    } catch (e) {
      console.log(errors.slice(0, 3))
      await shot('error', 140)
      throw e
    }
  },
  { gpu: true, states: [{ Docked: true }], touch: phone },
)
