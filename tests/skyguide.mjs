import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'

const world = 1073
const way = orbitalAddress(0, 16)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
    const result = await p.evaluate(sweep)
    console.log(result)
    assert(result.targets > 1300 && result.locked > 900 && result.synthetic === 5 && result.rejected > 0)
    assert(result.peak < 1e-10 && result.cancelled > 600 && result.size > 0)
    const key = (k) => p.keyboard.press(k)
    const layer = p.locator('#sw-landing')
    const btn = (k) => layer.locator('[data-air="' + k + '"]:visible').first()
    await wait(
      (w) => messages.scene.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const pad = layer.locator('.da-prep [data-fix="1"]')
    assert.match(await pad.innerText(), /月弦谷/)
    await pad.click()
    await btn('launch').click()
    await wait(() => messages.self.descent?.phase === 'air', null, 56000)
    await key('x')
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
    const list = layer.locator('.da-star-list'),
      badge = layer.locator('.da-star-link')
    assert.equal(await list.isVisible(), false)
    await key('b')
    await btn('skyMenu').waitFor()
    await key('F3')
    await list.waitFor()
    const rows = list.locator('.da-star-rows button:enabled')
    assert((await rows.count()) > 1)
    assert.match(await rows.first().innerText(), /天琴月 IV\s/)
    assert.match(await rows.first().innerText(), /059° \/ 27\.6°/)
    assert.match(await rows.first().innerText(), /有环/)
    const active = () => p.evaluate(() => document.activeElement.dataset.air)
    const first = await active()
    assert.equal(await rows.first().getAttribute('data-air'), first)
    await key('ArrowDown')
    assert.notEqual(await active(), first)
    await key('ArrowUp')
    assert.equal(await active(), first)
    await snapshot('sky-list')
    await key('Enter')
    await list.waitFor({ state: 'hidden' })
    await badge.waitFor()
    await wait(() => document.querySelector('.da-star-link span')?.textContent.includes('亮面'))
    const pointing = async () => {
      assert.match(await badge.innerText(), /天琴月 IV/)
      assert.equal(await layer.locator('[data-read=azimuth]').innerText(), '059°')
      assert.equal(await layer.locator('[data-read=pitch]').innerText(), '仰 27.6°')
      const state = await p.evaluate(() => {
        const s = messages.self.descent
        return [s.target, s.auto || false, s.phase]
      })
      assert.deepEqual(state, [1, false, 'air'])
    }
    await pointing()
    await snapshot('sky-guide')
    await p.keyboard.down('a')
    await p.waitForTimeout(1280)
    await p.keyboard.up('a')
    await p.waitForTimeout(650)
    await pointing()
    const centre = await layer.locator('.da-sky').boundingBox()
    await p.mouse.move(centre.width * 0.5, centre.height * 0.5)
    await p.mouse.wheel(0, -515)
    await p.waitForTimeout(330)
    await pointing()
    await btn('skyMenu').click()
    await list.waitFor()
    await key('Escape')
    await list.waitFor({ state: 'hidden' })
    await pointing()
    await p.mouse.move(centre.width * 0.5, centre.height * 0.5)
    await p.mouse.down()
    await p.mouse.move(centre.width * 0.4, centre.height * 0.55, { steps: 8 })
    await p.mouse.up()
    await badge.waitFor({ state: 'hidden' })
    for (const [width, height] of [
      [1200, 740],
      [810, 488],
      [390, 844],
      [360, 670],
      [1512, 944],
    ]) {
      await p.setViewportSize({ width, height })
      await btn('skyMenu').click()
      await list.waitFor()
      const bad = await list.evaluate((el) =>
        [el, ...el.querySelectorAll('button')].some((node) => node.scrollWidth > node.clientWidth + 1),
      )
      assert.equal(bad, false, width + ' overflow')
      const box = await list.boundingBox()
      assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1)
      await snapshot('index-' + width)
      await rows.first().click()
      await list.waitFor({ state: 'hidden' })
      await badge.waitFor()
      await badge.click()
      await badge.waitFor({ state: 'hidden' })
    }
    await key('F3')
    await list.waitFor()
    await key('u')
    await list.waitFor({ state: 'hidden' })
    await key('u')
    assert.equal(await list.isVisible(), false)
    await key('b')
    await layer.locator('.da-optics').waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log('PASS celestial camera, keyboard, headings, release, five dimensions')
  },
  { school: true, states: [{ Sector: world, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function sweep() {
  const { skyFamily, skyDirection } = await import('/satellites.js')
  const { candidates, acquire, pointOrb } = await import('/skyfinder.js')
  const { localFrame } = await import('/lowerair.js')
  const { stars } = await import('/galaxy.js')
  const { unitPoint, polar } = await import('/geodesy.js')
  const { orbitalAddress } = await import('/reach.js')
  const T = await import('three')
  let targets = 0,
    locked = 0,
    rejected = 0,
    cancelled = 0,
    occultations = 0,
    peak = 0,
    size = 0
  const { PI, sin, cos } = Math
  for (let i = 0; i < 132; i++) {
    const sector = (i * 443) % 4096
    const home = stars[sector]
    const k = (i * 37) % home.bodies.length
    const [x, y, z, r] = home.bodies[k]
    const way = orbitalAddress(0, k + 5)
    const family = skyFamily({ sector, way, sun: polar([-x, -z, -y]) })
    const radius = r * 1000
    for (const height of [86, 2307, 106000]) {
      const pos = [Math.asin(2 * ((i + 0.5) / 132) - 1), i % 3 === 0 ? PI - 1e-7 : i * 0.894]
      const reading = { at: pos, height, bearing: 2 * PI - 1e-6, tilt: 0.3 }
      const eye = new T.Vector3(...unitPoint(pos)).multiplyScalar((radius + height) * 0.001)
      for (const row of candidates(family, reading, radius)) {
        targets++
        const o = { power: 10, reading, tracking: true }
        const got = acquire(o, family, radius, row.key)
        if (!got) {
          if (!(row.horizon || row.high) || !o.tracking) throw Error('lost selection')
          rejected++
          continue
        }
        if (o.tracking || !row.visible) throw Error('ground track')
        const frame = localFrame(pos)
        const q = skyDirection(row.body, eye)
        for (const yaw of [-PI + 1e-6, 2 * PI + 0.41, 1]) {
          const point = pointOrb(o, family, pos, height, radius, yaw, 7)
          if (!point || point.key !== row.key) throw Error('target')
          pointOrb(o, family, pos, height, radius, yaw, 9)
          const head = o.yaw + yaw
          const ray = new T.Vector3(
            cos(o.tilt) * sin(head),
            -sin(o.tilt),
            -cos(o.tilt) * cos(head),
          ).applyMatrix3(frame)
          peak = Math.max(peak, ray.distanceTo(q.n))
        }
        if (row.foreground) occultations++
        if (row.dust) size++
        locked++
        if (!acquire(o, family, radius, row.key) || o.aim) throw Error('cancel')
        cancelled++
      }
    }
  }
  // At the prime meridian, the ray to true north has zero X.
  // Move the foreground body across that ray without changing the host.
  const reading = { at: [0, 0], height: 0, bearing: PI * 2 - 0.01, tilt: 0.03 }
  const moon = (key, y, z) => ({
    offset: new T.Vector3(0, y, z),
    radius: 1,
    key,
    code: key,
    light: [1, 0, 0],
  })
  const outer = moon('far', 100, 101),
    inner = moon('near', 20, 21)
  const fixed = { bodies: [outer, inner, moon('down', 0, -11), moon('zenith', 0, 81)] }
  const lens = { power: 2, reading }
  const test = () => candidates(fixed, reading, 1000)
  const back = () => test().find((q) => q.key === 'far')
  if (back().foreground !== 'near' || test().some((q) => q.key === 'down')) throw Error('occultation')
  inner.offset.x = 1.001
  if (back().foreground || acquire(lens, fixed, 1000, 'zenith')) throw Error('grazing ray')
  inner.offset.x = -0.999
  if (back().foreground !== 'near' || !acquire(lens, fixed, 1000, 'far')) throw Error('return')
  pointOrb(lens, fixed, reading.at, 0, 1000, 0, 0)
  pointOrb(lens, fixed, reading.at, 0, 1000, 0, lens.aim.duration * 0.5)
  if (Math.abs(lens.yaw + 0.005) > 1e-9) throw Error('crossing north')
  if (pointOrb(lens, fixed, [0, PI], 0, 1000, 0, 5) || lens.aim) throw Error('below horizon')
  return { targets, locked, rejected, cancelled, peak, occultations, size, synthetic: 5 }
}
