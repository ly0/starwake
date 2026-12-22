import assert from 'node:assert/strict'
import { canAim, eyeLevel, pitchStop, pointLens, scopeLimit, sightline } from '../web/gimbal.js'
import { headingDelta, offsetPoint, rangeBearing } from '../web/geodesy.js'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'

// The first accepted B press outlives the last buffered entry frame.
const entry = { ref: 12, phase: 'entry', tick: 130, legs: [{ left: 1 }] }
const free = { ref: 12, phase: 'air', tick: 131 }
assert.equal(canAim(entry), false)
assert.equal(canAim(entry, free), true)
assert.equal(canAim(free, entry), false)
assert.equal(canAim(free, { ...free, phase: 'climb' }), false)
assert.equal(canAim(free, { ...free, legs: entry.legs }), false)
assert.equal(canAim(free, { ...free, ref: 13 }), false)
for (const phase of ['air', 'ground', 'settle', 'lift']) assert.ok(canAim({ ...free, phase }))

assert.equal(eyeLevel(110, 106), 107.57)
assert.equal(eyeLevel(100, 8), 94.82)
assert.equal(pitchStop(-5), -1.26)
assert.equal(pitchStop(4), 1.562)
const flat = { solid: true, levelXYZ: () => 0, R: 5489000 }
const R = flat.R
const origin = { at: [0, 0], height: 240 }
assert.equal(sightline({ ...flat, solid: false }, origin, 0, 0.5), null)
assert.equal(sightline(flat, origin, 0, 0.001), null)
assert.equal(sightline(flat, origin, 0, -0.05), null)
assert.equal(sightline(flat, origin, 0, 0.65, 155), null)
assert.equal(sightline(flat, { ...origin, height: scopeLimit + 1 }, 0, 1.56, 20000), null)
assert.equal(sightline(flat, { ...origin, height: -2 }, 0, 0.6), null)
assert.equal(sightline(flat, origin, NaN, 1), null)
let rays = 0,
  worst = 0
for (const lat of [0, 1.38, Math.PI / 2, -Math.PI / 2]) {
  for (const lon of [Math.PI - 0.00001, -Math.PI + 0.00001, 0]) {
    for (const heading of [0, 1.2, 2.4, -0.46]) {
      for (const h of [1.57, 46, 231, 961]) {
        for (const pitch of [0.129, 0.233, 0.59, 1.37, 1.526]) {
          const at = [lat, lon]
          const hit = sightline(flat, { at, height: h }, heading, pitch)
          const r = R + h
          const expected = r * Math.sin(pitch) - Math.sqrt(R * R - (r * Math.cos(pitch)) ** 2)
          assert.ok(hit && hit.range < scopeLimit)
          worst = Math.max(worst, Math.abs(hit.range - expected))
          const target = { focus: { at: hit.at, h: 0 }, at, target: 20 }
          for (const yaw of [-8, -2.1, 0.7, 5, 31]) {
            const point = pointLens({ yaw: 0.254 }, { ...target, yaw }, h, R)
            if (rangeBearing(at, hit.at, R).range >= 0.47)
              assert.ok(Math.abs(headingDelta(yaw + point.yaw, heading)) < 1e-6)
            worst = Math.max(worst, Math.abs(point.range - expected))
            assert.ok(Math.abs(point.tilt - pitch) < 1e-6)
          }
          rays++
        }
      }
    }
  }
}
assert.ok(worst < 0.00006)
const clamp = { yaw: 0 }
assert.equal(pointLens(clamp, { at: [0, 0], focus: { at: [0, Math.PI], h: 0 } }, 240, R), null)
assert.equal(pointLens(clamp, { at: [0, 0], focus: { at: [0, 0], h: 240 } }, 240, R), null)
assert.equal(pointLens(clamp, { at: [0, 0], focus: { at: [0, 0], h: 800 } }, 240, R), null)
assert.equal(pointLens(clamp, { at: [0, 0], focus: { at: [0, 0.00003], h: 2 }, target: 5 }, 240, R), null)
const steep = pointLens({ yaw: 0.44 }, { at: [0, 0], yaw: 0.7, focus: { at: [0, 0], h: 10 } }, 240, R)
assert.equal(steep.tilt, pitchStop(Math.PI / 2))
assert.equal(steep.yaw, 0.44)
// A narrow crest with a vertical rim lies in front of a broad valley.
// The marker must stop on the first wall and use its top as the fix.
const ledge = { ...flat, levelXYZ: (x, y) => (y > 166.3 && y < 168.7 ? 61 : 0) }
const hit = sightline(ledge, { at: [0, 0], height: 77 }, 0, 0.188)
assert.ok(hit.range > 166.3 && hit.range < 170)
assert.equal(hit.height, 61)
assert.ok(rangeBearing(hit.at, offsetPoint([0, 0], 0, 166.3, R), R).range < 0.01)
console.log({ rays, worst, ledge: hit.range })

if (!process.argv.includes('--data')) {
  const way = orbitalAddress(0, 10)
  await game(
    async (pilot) => {
      const { p, wait, click, snapshot } = await pilot(1440, 900, 0)
      const key = (k) => p.keyboard.press(k)
      const hud = '#sw-landing '
      const button = (k) => p.locator(hud + '[data-air=' + k + ']:visible').first()
      await wait(
        (w) =>
          messages.scene.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
        way,
      )
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      await button('launch').click()
      await wait(() => messages.self.descent?.phase === 'air', null, 56000)
      await key('x')
      await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
      await key('F1')
      const help = p.locator(hud + '.da-manual')
      await help.waitFor()
      assert.match(await help.innerText(), /跟随所选目标/)
      await key('Escape')
      await key('b')
      const camera = p.locator(hud + '.da-camera')
      const locked = p.locator(hud + '.da-optics.da-locked')
      await camera.waitFor()
      const sky = await p.locator(hud + '.da-sky').boundingBox()
      const drag = async (yaw, pitch) => {
        const x = sky.x + sky.width * 0.5,
          y = sky.y + sky.height * 0.48
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x - (yaw * sky.height) / 3.2, y + (pitch * sky.height) / 3.2, { steps: 15 })
        await p.mouse.up()
      }
      await drag(-0.77, -0.8)
      await wait(() => document.querySelector('#sw-landing [data-air=place]').disabled)
      const previous = await p.evaluate(() => messages.self.descent.target)
      await key('g')
      await p.waitForTimeout(450)
      assert.equal(await p.evaluate(() => messages.self.descent.target), previous)
      await drag(-1.03, 1.203)
      await wait(() => !document.querySelector('#sw-landing [data-air=place]').disabled)
      await button('place').click()
      await wait(() => messages.self.descent.target === 20)
      const selected = await p.evaluate(() => messages.self.descent)
      assert.ok(!selected.auto && selected.distance > 30 && selected.distance < 1000)
      await key('t')
      await locked.waitFor()
      const value = (k) => camera.locator('[data-read=' + k + ']').innerText()
      const start = parseFloat(await value('azimuth'))
      await p.keyboard.down('d')
      try {
        await wait((yaw) => Math.abs(messages.self.descent.yaw - yaw) > 0.38, selected.yaw, 6500)
      } finally {
        await p.keyboard.up('d')
      }
      await p.waitForTimeout(1200)
      const end = parseFloat(await value('azimuth'))
      assert.ok(Math.abs(headingDelta((end * Math.PI) / 180, (start * Math.PI) / 180)) <= 0.04)
      await p.mouse.move(sky.x + sky.width * 0.5, sky.y + sky.height * 0.5)
      await p.mouse.wheel(0, -320)
      await wait(() => Number(document.querySelector('#sw-landing [data-air=lens]').dataset.zoom) > 1)
      assert.ok(await locked.isVisible())
      await snapshot('tracked')
      await key('u')
      await p.waitForSelector('#sw-landing.da-hidden')
      await key('u')
      await drag(0.13, -0.06)
      await locked.waitFor({ state: 'hidden' })
      await button('frame').click()
      await locked.waitFor()
      await key('r')
      await wait(() => messages.self.descent.auto)
      await key('g')
      await p.waitForTimeout(400)
      assert.deepEqual(await p.evaluate(() => messages.self.descent.focus?.at), selected.focus.at)
      await wait(() => !messages.self.descent.auto, null, 36000)
      await snapshot('reached')
      await key('Home')
      await camera.waitFor({ state: 'hidden' })
      await key('b')
      await camera.waitFor()
      assert.equal(await p.locator(hud + '[data-air=frame]').getAttribute('aria-pressed'), 'false')
      await key('b')
      await camera.waitFor({ state: 'hidden' })
      await key('b')
      await camera.waitFor()
      await button('return').click()
      await wait(() => messages.self.descent?.recall)
      await camera.waitFor({ state: 'hidden' })
      await key('b')
      await p.waitForTimeout(350)
      assert.equal(await camera.isVisible(), false)
      console.log(
        'Chrome bearing, occlusion, target, independent slew, zoom, drag, autopilot and reset',
        start,
        end,
      )
    },
    { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
