// Flight controls and focus mode must remain independent. Run in a
// private valley with the normal landing desk and a real WebGPU surface.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
const sizes = [
  [1920, 1080], [1801, 1000], [1680, 900], [1561, 900], [1440, 900], [1420, 900], [1280, 720], [1195, 700], [1190, 801], [1024, 768], [900, 721], [843, 710], [821, 709], [800, 650], [769, 648], [699, 600], [769, 430], [680, 440], [812, 375], [688, 520], [681, 525], [844, 390],
  [720, 390], [568, 320], [390, 844], [360, 700], [320, 568], [320, 507], [390, 470], [420, 422], [568, 258],
]
function blocked(selector) {
  const covered = []
  for (const btn of document.querySelectorAll(selector)) {
    const r = btn.getBoundingClientRect()
    if (!r.width) continue
    const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5 ||
        !btn.contains(hit)) covered.push([btn.dataset.air, Math.round(r.x), Math.round(r.y), hit?.className])
  }
  if (selector.includes('da-posts')) {
    const a = document.querySelector('.da-posts').getBoundingClientRect()
    const b = document.querySelector('.da-audio').getBoundingClientRect()
    if(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      covered.push(['rect', a.right, b.left, a.top, b.bottom])
  }
  return covered
}
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1240, 816, 0)
    const key = (v) => p.keyboard.press(v)
    const station = p.locator('.da-audio [data-air=eyeFocus]')
    const field = p.locator('.da-bio [data-air=flowerFocus]')
    await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
    await click('#planet-call')
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await click('#sw-landing [data-air=launch]')
    await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    await key('f')
    await wait(() => messages.self.descent?.phase === 'ground' && messages.self.descent.crew?.length === 4)
    assert(await station.isHidden())
    await key('2')
    await wait(() => document.querySelector('[data-air=watch2][aria-pressed=true]'))
    if (!(await station.isVisible()) && !process.argv.includes('--require-device')) return
    await station.waitFor({ state: 'visible', timeout: 8000 })
    const cycle = async (b) => {
      assert.equal(await b.getAttribute('aria-pressed'), 'true')
      await key('F2')
      assert.equal(await b.getAttribute('aria-pressed'), 'false')
      await b.click()
      assert.equal(await b.getAttribute('aria-pressed'), 'true')
    }
    await cycle(station)
    async function check(name, list) {
      const misses = []
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
        const hits = await p.evaluate(blocked, list)
        if (hits.length) misses.push({ width, height, hits })
        if (hits.length || width === 1440 || width === 390) await snapshot(name + width)
      }
      await p.setViewportSize({ width: 1240, height: 816 })
      console.log(name, 'controls', sizes.length, 'blocked', JSON.stringify(misses))
      assert.deepEqual(misses, [])
    }
    assert(await p.locator('.da-touch').isHidden())
    await check('platform', '#sw-landing .da-audio button, #sw-landing .da-posts button, #sw-landing .da-actions button, #sw-landing .da-circuit')
    if (process.argv.includes('--touch')) {
      await p.setViewportSize({width: 320, height: 507})
      await p.locator('.da-audio [data-air=hud]').tap()
      await wait(() => document.querySelector('#sw-landing.da-hidden'))
      await p.touchscreen.tap(160, 255)
      await wait(() => !document.querySelector('#sw-landing.da-hidden'))
      await station.waitFor({ state: 'visible' })
      await p.setViewportSize({width: 1240, height: 816})
    }
    await key('Home')
    await wait(() => !document.querySelector('.da-posts button[aria-pressed=true]'))
    assert(await station.isHidden())
    await key('j')
    await click('.da-overlay [data-fix="16"]')
    await wait(() => messages.self.descent.target === 16)
    await key('o')
    await wait(() => document.querySelector('.da-watching'))
    await cycle(field)
    await check('wildlife', '#sw-landing .da-bio button')
    await key('5')
    await wait(() => document.querySelector('.da-bio.da-flower'))
    await field.click()
    assert.equal(await field.getAttribute('aria-pressed'), 'false')
    await key('5')
    await wait(() => !document.querySelector('.da-bio.da-flower'))
    assert.equal(await field.getAttribute('aria-pressed'), 'true')
    await key('Escape')
    await wait(() => !document.querySelector('.da-watching'))
    assert(await field.isHidden())
    assert.equal(await p.evaluate(() => messages.self.descent.phase), 'ground')
    assert.deepEqual(errors, [])
    console.log('PASS platform, wildlife and flower aperture controls', p.context().browser().version())
  },
  {
    school: true,
    states: [{ Sector: 1, Orbit: orbitalAddress(0, 10), X: 0, Z: 1 }],
    serverBinary: process.env.SW_SYSTEM_SERVER,
    touch: process.argv.includes('--touch'),
  },
)
