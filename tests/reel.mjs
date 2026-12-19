import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { finalApproach } from '../web/approachplan.js'
import { gateDest, stars } from '../web/galaxy.js'
const small = process.argv.includes('--phone'),
  flat = process.argv.includes('--flat'),
  quiet = process.argv.includes('--quiet')
const w = small ? 390 : 1920,
  h = small ? 844 : 1080
const list =
  quiet || flat
    ? [[0, 35]]
    : [
        [0, 35],
        [0, 34],
        [0, 33],
        [0, 32],
        [0, 0],
        [0, 18],
        [16, 28],
        [3967, 27],
        [3999, 0],
      ]
const states = list.map(([Sector, Orbit]) => {
  const plan = gateDest(stars[Sector], Orbit) != null && finalApproach(Sector, Orbit, 'camera', {})
  const point = plan?.gate ? plan.point(Sector ? 12 : 7.8) : { x: 0, y: 0 }
  return { Sector, Orbit, X: point.x, Y: point.y }
})
await game(
  async (pilot, errors) => {
    for (const [i, [id, way]] of list.entries()) {
      const { p, wait, snapshot, click } = await pilot(w, h, i)
      if (quiet) await p.emulateMedia({ reducedMotion: 'reduce' })
      const key = (k) => p.keyboard.press(k)
      const button = p.locator('[data-act=reel]')
      const read = () => p.locator('#world').evaluate((e) => ({ ...e.dataset }))
      const stage = (small ? 'small' : quiet ? 'quiet' : 'wide') + '-' + id + '-' + way
      const still = (n) => snapshot('reel-' + stage + '-' + n)
      await p.waitForTimeout(425)
      if (!i) await still('before')
      await key('Alt+h')
      if (flat) {
        assert.equal(await button.isVisible(), false)
        assert.equal(await p.locator('body.tactical').count(), 1)
        assert.equal(await p.locator('body.cinema').count(), 0)
        return console.log('PASS optional camera without WebGL')
      }
      await wait(() => document.querySelector('#world').dataset.reelEye, null, 5800)
      const name = [id, way, gateDest(stars[id], way) != null ? 'gate' : 'port'].join('/')
      const a = await read()
      assert.equal(a.reel, name)
      await p.waitForTimeout(740)
      const b = await read()
      const [ox, oy, x, y, fov, r, d, gap, face] = b.reelEye.split(' ').map(Number)
      console.log(stage, b.reel, b.reelEye)
      assert.ok(ox > 0 && ox < w && oy > 0 && oy < h && x > 0 && x < w && y > 0 && y < h)
      assert.ok(Number.isFinite(fov) && fov > 0 && fov < 150 && d > 0 && r > 8)
      if (quiet) assert.equal(a.reelEye, b.reelEye)
      if (name.endsWith('gate')) {
        assert.ok(face > 0.51)
        assert.ok(gap > 0)
        assert.ok(Math.abs(+a.reelEye.split(' ').at(-1) - face) < 0.0002)
      }
      assert.deepEqual(
        await p.evaluate(() => [
          messages.self.action,
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
        ]),
        ['idle', id, way],
      )
      await still('scene')
      await key('Shift+h')
      await p.waitForTimeout(345)
      if (!i || way === 34 || way === 0) await still('caption')
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
      assert.equal(await p.locator('#flightStrip').isVisible(), true)
      if (i % 3 === 0) {
        await key('Alt+h')
        assert.equal(await p.locator('body.cinema').count(), 0)
      } else if (i % 3 === 1) {
        await key('h')
        assert.equal(await p.locator('body.cinema').count(), 0)
        await key('h')
        await click('[data-act=reel]')
        await wait(() => document.querySelector('#world').dataset.reelEye)
        await p.mouse.move(w / 2, h * 0.34)
        await p.mouse.down()
        await p.mouse.move(w * 0.32, h * 0.27, { steps: 4 })
        await p.mouse.up()
      } else {
        await p.mouse.move(w * 0.42, h * 0.3)
        await p.mouse.wheel(0, 80)
      }
      await wait(() => !document.querySelector('#world').dataset.reel)
      assert.equal(await button.getAttribute('aria-pressed'), 'false')
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS public gates and berths, captions, camera-only controls and exit')
  },
  { states, gpu: !flat },
)
