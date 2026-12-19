import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { bandSearch } from '../web/bandindex.js'
import { stars } from '../web/galaxy.js'
import { bandOrbit, bandCamera, bandFraming } from '../web/bandorbit.js'
import { ephemeris } from '../web/orbitalframe.js'
const small = process.argv.includes('--phone')
const reduced = process.argv.includes('--reduced')
const flat = process.argv.includes('--flat')
const tag = small ? 'phone-' : flat ? 'flat-' : reduced ? 'instant-' : ''
assert.equal(bandSearch('星环', 10000).length, 5961)
assert.equal(bandSearch('繁星环'), null)
assert.equal(bandSearch('空间站环距', 10000).length, 2708)
assert.equal(bandSearch('星门 环距', 10000).length, 3253)
assert.equal(bandSearch('星门 星环')[0].id, 2174)
assert.equal(bandSearch('曙光 信风门 环距')[0].way, 34)
assert.equal(bandSearch('双泽自由港 星环')[0].id, 3982)
assert.equal(bandSearch('#0000 星门星环')[0].id, 0)
await game(
  async (pilot, errors) => {
    const { p, click, open, wait, close, snapshot } = await pilot(
      ...(small ? [320, 720] : [1920, 1080]),
    )
    const where = () =>
      p.evaluate(() => [messages.scene.sector.id, messages.scene.sector.orbit || 0])
    const start = await where()
    const snap = async (name, t = 920) => {
      await p.mouse.move(18, 24)
      await p.waitForTimeout(t)
      await snapshot('equator-' + tag + name)
    }
    const visible = async (r, mode = 'cut', state = false) =>
      wait(
        ([way, mode, state]) => {
          const a = document.querySelector('.spin-bands')
          return (
            a &&
            !a.hidden &&
            a.dataset.mode === mode &&
            document.querySelector('.spin-info').dataset.way === String(way) &&
            a.querySelector('[data-lens=bandFit]').getAttribute('aria-pressed') === String(state)
          )
        },
        [r.way, mode, state],
        6000,
      )
    const dims = async () => {
      const el = p.locator('.local-sky')
      return el.evaluate((e) => {
        const c = e.querySelector('canvas')
        const w = c.clientWidth,
          h = c.clientHeight
        const b = e.querySelector('[data-lens=bandFit]')
        const box = b.getBoundingClientRect()
        return [
          w,
          h,
          Number(e.dataset.gapPixels),
          b.innerText,
          document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === b,
          b.scrollWidth - b.clientWidth,
        ]
      })
    }
    const measure = async (r) => {
      const s = stars[r.id],
        b = bandOrbit(s, ephemeris(s).sites[r.way])
      const [w, h, pixels, label, hit, overflow] = await dims()
      const view = bandFraming(bandCamera(b, 'cut'), b, w, h, false)
      const expected = b.gap * view.px
      console.log(r.id, r.way, w, h, r.km, pixels, expected, label, hit, overflow)
      assert.ok(hit && overflow <= 1)
      assert.ok(expected > 35 && Math.abs(expected - pixels) < 0.1)
    }
    for (const [term, id, name] of [
      ['环距', 3982, 'clearance'],
      ['星门环距', 2174, 'outboard'],
      ['雨林镜 环距', 230, 'inboard'],
      ['曙光 信风门 环距', 0, 'signal'],
    ]) {
      await open('map')
      const field = p.locator('.route-find input')
      await field.fill(term)
      const r = bandSearch(term)[0]
      assert.equal(r.id, id)
      const choice = p.locator('.solar-option.active')
      assert.equal(await choice.getAttribute('data-route-id'), String(id))
      if (name === 'clearance') {
        assert.match(await choice.textContent(), /43\.4 km/)
        await snap('finder', 430)
      }
      if (name === 'signal') await choice.click()
      else await field.press('Enter')
      try {
        await visible(r)
      } catch (e) {
        console.log(
          await p
            .locator('#dialog')
            .innerText()
            .then((t) => t.slice(0, 290)),
          errors,
        )
        throw e
      }
      if (name === 'clearance') await snap('overhead')
      const press = (v) => click('.spin-bands [data-lens=' + v + ']')
      await press('bandFit')
      await visible(r, 'cut', true)
      await snap(name)
      await measure(r)
      if (name === 'clearance') {
        if (small) {
          for (const [width, height] of [
            [393, 852],
            [778, 530],
            [320, 720],
          ]) {
            await p.setViewportSize({ width, height })
            await snap('resize-' + width, 340)
            await measure(r)
          }
        }
        await press('bandPole')
        await visible(r, 'pole')
        await snap('overlap')
        await press('bandFit')
        await visible(r, 'cut', true)
        await p.waitForTimeout(920)
        await measure(r)
        await press('bandFit')
        await visible(r)
        await p.waitForTimeout(800)
        assert.ok((await dims())[2] < 1)
      }
      assert.deepEqual(await where(), start)
      await close()
    }
    console.log('PASS ring clearance lookup through close-up and back with unmoved ship', tag)
    assert.deepEqual(errors, [])
  },
  {
    gpu: !flat,
    prepare: reduced ? async (p) => p.emulateMedia({ reducedMotion: 'reduce' }) : undefined,
  },
)
