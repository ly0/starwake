import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { stars, wayAt } from '../web/galaxy.js'
import { reachKind, stellarAngle, stellarWay, reachLabel, moorBody } from '../web/reach.js'
import { stellarRadius } from '../web/parallax.js'

let total = 0
for (const s of stars) {
  const w = s.ways[4]
  const addr = (n) => 2 ** 27 + (n << 8) + (26 << 3)
  if (s.security !== 0) {
    assert.equal(wayAt(s, addr(1)), undefined)
    continue
  }
  for (const i of [addr(0), addr(360), addr(1) + 1, addr(60) + 2 ** 26])
    assert.equal(wayAt(s, i), undefined)
  for (let a = 1; a < 360; a++) {
    const way = addr(a)
    const p = wayAt(s, way)
    assert(
      !!p && stellarWay(way) && stellarAngle(way) === a && reachKind(way) === 12 && moorBody(way) === 0,
    )
    assert(Math.abs(Math.hypot(p[0], p[1]) - Math.hypot(w[0], w[1])) < 1e-6 && p[6] === w[6])
    const angle = (Math.atan2(w[0] * p[1] - w[1] * p[0], p[0] * w[0] + p[1] * w[1]) * 180) / Math.PI
    assert.equal(Math.round(angle + 360) % 360, a)
    total++
  }
}
console.log('PASS longitude, privacy and rotation', total)
const setup = await chartworld('stellar')
await game(async (pilot, errors) => {
  const a = await charter(pilot, 0, 1600, 1000)
  const { p, hit, wait, peek, read, click, stable, snapshot } = a
  const report = async (angle) => {
    await wait(
      (n) =>
        document.querySelector('.sc-court[data-status="净空通过"]') &&
        messages.workshop.pages.stead?.survey?.checks.find((x) => x.item === 5129)?.solar?.longitude ===
          n,
      angle,
    )
    const y = (await peek()).pages.stead
    const row = y.survey.checks.find((x) => x.item === 5129)
    assert(!row.site && !row.why)
    const q = row.solar,
      s = stars[y.system],
      w = s.ways[4],
      t = wayAt(s, q.way)
    assert.equal(q.way, +(await p.locator('.sc-court').getAttribute('data-point')))
    assert.equal(q.radius, Math.round(Math.hypot(t[0], t[1], t[6]) * 1000))
    assert.equal(q.chord, Math.round(Math.hypot(t[0] - w[0], t[1] - w[1]) * 1000))
    assert.equal(
      q.clearance,
      Math.floor((Math.hypot(t[0], t[1], t[6]) - stellarRadius[s.star] - 45) * 1000),
    )
    assert.equal(await a.ct('placeBody').count(), 0)
    console.log('Report', s.name, reachLabel(s, q.way), q.chord)
    return { s, q, row }
  }
  try {
    await a.shortcut('stead', 'o')
    await hit('postTab', '锚定许可')
    await wait(() => document.querySelectorAll('[data-permit-row]').length === 64)
    await click('[data-permit-row="5129"] button')
    await wait(() => document.querySelector('[data-permit-item="5129"]')?.innerText.includes('主星锚地'))
    await stable('register')
    await hit('usePermit')
    const { s } = await report(60)
    const specs = await p.locator('.ct-window').innerText()
    assert.match(specs, /设施外缘半径\s+45,000 m/)
    assert.match(specs, /信号半径\s+4,000 m/)
    await stable('orbit')
    const circle = p.locator('.sc-circle')
    const box = await circle.boundingBox()
    const ref = s.ways[4]
    const az = Math.atan2(ref[1], ref[0]) + (123 * Math.PI) / 180
    await circle.click({
      position: {
        x: box.width * (0.5 + 0.36 * Math.cos(az)),
        y: box.height * (0.5 + 0.36 * Math.sin(az)),
      },
    })
    await report(123)
    await circle.press('Enter')
    await report(124)
    for (const n of [0, 360, -1, 1.5]) {
      await a.input('solarLongitude', n)
      await wait(() => document.querySelector('.sc-court')?.dataset.status === '角度无效')
      assert(await a.qFor('yardDeploy').first().isDisabled())
    }
    await a.input('solarLongitude', 359)
    await report(359)
    await hit('solarSet', '+1°')
    await report(1)
    await hit('solarSet', '180°')
    await report(180)
    await stable('transit')
    await hit('inspectPortfolio')
    await wait(() => document.querySelector('[data-permit-item="5129"]')?.innerText.includes('180°'))
    await hit('usePermit')
    await report(180)
    for (const [width, height] of [
      [1180, 840],
      [780, 920],
      [390, 844],
      [1600, 1000],
    ]) {
      await p.setViewportSize({ width, height })
      await p.locator('.sc-court').scrollIntoViewIfNeeded()
      await stable('layout-' + width)
      assert.equal(
        await p.locator('.sc-court').evaluate((el) => el.scrollWidth > el.clientWidth + 1),
        false,
      )
    }
    await a.input('naming', '暮光总署')
    await a.input('solarLongitude', 244)
    const { q, row } = await report(244)
    await stable('site')
    const quote = await a.quote('yardDeploy')
    assert.match(quote.warning, /主星锚地 244°/)
    assert.equal(quote.wait, row.seconds)
    assert.equal(quote.charge, row.haul)
    await snapshot('sign')
    await a.sign('yardDeploy')
    await wait(() => messages.workshop.pages.stead?.current?.item === 5129)
    const rec = (await peek()).pages.stead.current
    assert(rec.chain && !rec.admin && !rec.allowed && rec.way === q.way && !rec.planet)
    await wait((id) => messages.scene.navigation?.district === id, rec.id)
    assert.equal(await read(() => messages.scene.navigation.districtWay), rec.way)
    assert(!(await read(() => messages.scene.entities.some((e) => e.variant === 5129))))
    await stable('moored')
    const tag = '.orbital-row[data-way="' + rec.way + '"]'
    await p.getByRole('button', { name: '星系图定位', exact: true }).first().click()
    await wait(() => document.querySelector('.orbit-target')?.innerText.includes('主星锚地 244°'))
    assert.equal(await p.locator(tag).count(), 1)
    await p.waitForTimeout(500)
    const travelTime = async (selector) =>
      (await p.locator(selector).innerText()).match(/(\d+\.\d+) 秒/)?.[1]
    const measured = await travelTime('.orbit-separation')
    assert(measured)
    assert.equal(await travelTime('.orbit-ruler'), measured)
    console.log('Matched fitted travel time', measured)
    await snapshot('chart')
    await p.keyboard.press('Escape')
    await p.keyboard.press('5')
    await wait(() => !messages.self.docked)
    await p.keyboard.press('.')
    await wait(() => document.querySelector('.orbit-target'))
    if (!(await p.locator(tag).count()))
      await p.locator('[data-do=pick]').filter({ hasText: '天体' }).first().click()
    await click(tag)
    await wait(() => document.querySelector('.orbit-target [data-district]'))
    await snapshot('bearing')
    await click('.orbit-target [data-district]')
    await wait(() => messages.self.action === 'cross', null, 65000)
    await snapshot('flight')
    await wait(
      (way) =>
        messages.scene.sector.orbit === way &&
        messages.scene.entities.some((e) => e.variant === 5129 && e.rimM === 45000),
      rec.way,
      120000,
    )
    await p.waitForTimeout(1200)
    await snapshot('arrival')
    await a.shortcut('stead', 'o')
    await wait(() => messages.workshop.pages.stead?.list.some((u) => u.item === 5129 && u.here))
    const arrived = (await peek()).pages.stead.list.find((u) => u.item === 5129)
    assert(arrived.distance > 0 && arrived.distance <= 3 && arrived.way === q.way)
    assert.deepEqual(errors, [])
    console.log('PASS placed neutral district, measured, travelled and arrived', arrived.distance)
  } catch (e) {
    await snapshot('failure')
    console.log(
      await read(() => ({
        text: document.querySelector('#content')?.innerText.slice(-540),
        notice: messages.notice,
        action: messages.self?.action,
        docked: messages.self?.docked,
        orbit: messages.scene?.sector?.orbit,
        nav: messages.scene?.navigation,
      })),
      errors,
    )
    throw e
  }
}, setup)
